// ======================= Токенизатор BPE (повторяет tokenizer.py) =======================
const SEP = 2, EOD = 3, PAD = 0, UNK = 1, TXT = 4, NSPEC = 5;
const L = "А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z";
const WORD_RE = new RegExp(` ?[${L}]+| ?[0-9]+| ?[^\\s${L}0-9]+|\\s+`, "g");

class Tokenizer {
  constructor(vocab, merges) {
    this.vocab = vocab;
    this.id = new Map(vocab.map((t, i) => [t, i]));
    this.rank = new Map(merges.map((m, i) => [m[0] + "\u0000" + m[1], i]));
    this.cache = new Map();
  }
  encodeWord(w) {
    if (this.cache.has(w)) return this.cache.get(w);
    if (/^ ?[0-9]+$/.test(w)) {   // числа — по одной цифре, как в tokenizer.py
      const sp = w[0] === " ", head = sp ? w.slice(0, 2) : w[0];
      const ids = [this.id.get(head), ...Array.from(w.slice(sp ? 2 : 1), c => this.id.get(c))];
      this.cache.set(w, ids); return ids;
    }
    let s = Array.from(w);
    while (s.length > 1) {
      let best = -1, br = Infinity;
      for (let k = 0; k < s.length - 1; k++) {
        const r = this.rank.get(s[k] + "\u0000" + s[k + 1]);
        if (r !== undefined && r < br) { br = r; best = k; }
      }
      if (best < 0) break;
      s = s.slice(0, best).concat([s[best] + s[best + 1]], s.slice(best + 2));
    }
    const ids = s.map(x => this.id.has(x) ? this.id.get(x) : UNK);
    this.cache.set(w, ids);
    return ids;
  }
  encode(text) { return (text.match(WORD_RE) || []).flatMap(w => this.encodeWord(w)); }
  piece(i) { return i >= NSPEC ? this.vocab[i] : i === UNK ? "/" : ""; }   // «/» нет в словаре: UNK
}

// ======================= Трансформер (повторяет model.py) =======================
class GPT {
  constructor(meta, buf) {
    this.c = meta.cfg;
    const T = {};
    for (const [name, t] of Object.entries(meta.tensors)) {
      if (t.f32 !== undefined) {
        T[name] = new Float32Array(buf, t.f32, t.shape.reduce((a, b) => a * b));
      } else {                       // int8 + множитель на строку -> float32
        const [rows, cols] = t.shape;
        const sc = new Float32Array(buf, t.scale, rows);
        const q = new Int8Array(buf, t.q, rows * cols);
        const w = new Float32Array(rows * cols);
        for (let r = 0; r < rows; r++) { const s = sc[r], o = r * cols; for (let j = 0; j < cols; j++) w[o + j] = q[o + j] * s; }
        T[name] = w;
      }
    }
    this.T = T;
    const d = this.c.d, L = this.c.n_layers, ctx = this.c.ctx;
    this.K = Array.from({ length: L }, () => new Float32Array(ctx * d));
    this.V = Array.from({ length: L }, () => new Float32Array(ctx * d));
    this.cached = [];      // токены, уже лежащие в KV-кэше
    this.x = new Float32Array(d); this.h = new Float32Array(d); this.qkv = new Float32Array(3 * d);
    this.y = new Float32Array(d); this.up = new Float32Array(4 * d); this.att = new Float32Array(ctx);
    this.logits = new Float32Array(this.c.vocab_size);
    const hdim = this.c.d / this.c.n_heads; this.q = new Float32Array(hdim); this.acc = new Float32Array(hdim);   // запрос и сумма одной головы
  }
  // out = W · x, где W имеет форму [rows, cols]
  // по четыре строки за проход: x[j] читается один раз на четыре строки — в 2 с лишним раза быстрее, результат тот же до бита
  static mv(W, x, out, rows, cols) {
    let r = 0;
    for (; r + 3 < rows; r += 4) {
      const o0 = r * cols, o1 = o0 + cols, o2 = o1 + cols, o3 = o2 + cols;
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      for (let j = 0; j < cols; j++) { const v = x[j]; s0 += W[o0 + j] * v; s1 += W[o1 + j] * v; s2 += W[o2 + j] * v; s3 += W[o3 + j] * v; }
      out[r] = s0; out[r + 1] = s1; out[r + 2] = s2; out[r + 3] = s3;
    }
    for (; r < rows; r++) {
      let s = 0; const o = r * cols;
      for (let j = 0; j < cols; j++) s += W[o + j] * x[j];
      out[r] = s;
    }
  }
  static rms(x, w, out) {
    let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
    const k = 1 / Math.sqrt(s / x.length + 1e-5);
    for (let i = 0; i < x.length; i++) out[i] = x[i] * k * w[i];
  }
  // один токен на позиции pos; возвращает логиты, если нужно
  step(tok, pos, wantLogits) {
    const { d, n_layers: L, n_heads: H, vocab_size: Vs } = this.c, hd = d / H, T = this.T;
    const x = this.x, h = this.h, qkv = this.qkv, y = this.y, up = this.up, att = this.att, q = this.q, acc = this.acc;
    const te = T["tok_emb.weight"], pe = T["pos_emb.weight"];
    for (let i = 0; i < d; i++) x[i] = te[tok * d + i] + pe[pos * d + i];
    const scale = 1 / Math.sqrt(hd);
    for (let l = 0; l < L; l++) {
      const p = `blocks.${l}.`;
      GPT.rms(x, T[p + "n1.w"], h);
      GPT.mv(T[p + "att.qkv.weight"], h, qkv, 3 * d, d);
      const Kc = this.K[l], Vc = this.V[l];
      Kc.set(qkv.subarray(d, 2 * d), pos * d);
      Vc.set(qkv.subarray(2 * d, 3 * d), pos * d);
      for (let hh = 0; hh < H; hh++) {
        const o = hh * hd;
        let mx = -Infinity;
        for (let j = 0; j < hd; j++) q[j] = qkv[o + j] * scale;
        for (let t = 0; t <= pos; t++) {   // четыре суммы параллельно: процессор не ждёт предыдущего сложения
          const ko = t * d + o; let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
          for (let j = 0; j < hd; j += 4) { s0 += q[j] * Kc[ko + j]; s1 += q[j + 1] * Kc[ko + j + 1]; s2 += q[j + 2] * Kc[ko + j + 2]; s3 += q[j + 3] * Kc[ko + j + 3]; }
          const s = (s0 + s1) + (s2 + s3); att[t] = s; if (s > mx) mx = s;
        }
        let sum = 0; for (let t = 0; t <= pos; t++) { att[t] = Math.exp(att[t] - mx); sum += att[t]; }
        acc.fill(0);
        for (let t = 0; t <= pos; t++) {
          const a = att[t], vo = t * d + o;
          for (let j = 0; j < hd; j++) acc[j] += a * Vc[vo + j];
        }
        const inv = 1 / sum; for (let j = 0; j < hd; j++) y[o + j] = acc[j] * inv;
      }
      GPT.mv(T[p + "att.proj.weight"], y, h, d, d);
      for (let i = 0; i < d; i++) x[i] += h[i];
      GPT.rms(x, T[p + "n2.w"], h);
      GPT.mv(T[p + "mlp.up.weight"], h, up, 4 * d, d);
      for (let i = 0; i < 4 * d; i++) { const v = up[i]; up[i] = 0.5 * v * (1 + Math.tanh(0.7978845608 * (v + 0.044715 * v * v * v))); }
      GPT.mv(T[p + "mlp.down.weight"], up, h, d, 4 * d);
      for (let i = 0; i < d; i++) x[i] += h[i];
    }
    if (!wantLogits) return null;
    GPT.rms(x, T["norm.w"], h);
    GPT.mv(te, h, this.logits, Vs, d);
    return this.logits;
  }
  // прогоняем контекст, переиспользуя кэш, если начало совпадает
  prefill(ids) {
    let k = 0;
    while (k < this.cached.length && k < ids.length && this.cached[k] === ids[k]) k++;
    if (k === ids.length) k--;            // последний токен нужно прогнать заново, чтобы получить логиты
    this.cached = ids.slice(0, k);
    let logits = null;
    for (let p = k; p < ids.length; p++) {
      logits = this.step(ids[p], p, p === ids.length - 1);
      this.cached.push(ids[p]);
    }
    return logits;
  }
}

// ======================= Выбор следующего токена =======================
function pick(logits, generated, s) {
  const V = logits.length, l = Float32Array.from(logits);
  l[PAD] = -Infinity; if (!s.code) l[UNK] = -Infinity; l[EOD] = -Infinity; l[TXT] = -Infinity;
  if (s.ban) for (const i of s.ban) l[i] = -Infinity;   // кусочки слов чужого языка
  for (const t of new Set(generated)) l[t] = l[t] > 0 ? l[t] / s.rep : l[t] * s.rep;
  for (let i = 0; i < V; i++) l[i] /= Math.max(s.temp, 1e-5);
  // вероятности до отсечения — для панели «Под капотом»
  let mx = -Infinity; for (let i = 0; i < V; i++) if (l[i] > mx) mx = l[i];
  const p = new Float32Array(V); let sum = 0;
  for (let i = 0; i < V; i++) { p[i] = Math.exp(l[i] - mx); sum += p[i]; }
  for (let i = 0; i < V; i++) p[i] /= sum;
  const order = Array.from({ length: V }, (_, i) => i).sort((a, b) => p[b] - p[a]);
  const keep = []; let cum = 0;
  for (let r = 0; r < Math.min(s.topk, V); r++) {
    const i = order[r];
    if (r > 0 && cum >= s.topp) break;
    keep.push(i); cum += p[i];
  }
  let z = 0; for (const i of keep) z += p[i];
  let u = Math.random() * z, choice = keep[keep.length - 1];
  for (const i of keep) { u -= p[i]; if (u <= 0) { choice = i; break; } }
  return { choice, prob: p[choice], top: order.slice(0, 6).map(i => [i, p[i]]) };
}


// ======================= Ответ: несколько вариантов -> выбор самого связного =======================
// «привет» -> «Привет.»: так выглядят реплики в обучающих диалогах
const QUESTION = new RegExp("^[0-9]+ ?(\\+ ?|плюс |минус |умножить на |разделить на |plus |minus |times |divided by |қосу |алу |көбейту |бөлу )[0-9]+|^(кто|что|где|как|когда|почему|зачем|сколько|какой|какая|какое|какие|куда|откуда|чей|what|who|where|when|why|how|do|does|did|are|is|can|will|would|could|should|have|has)(?![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])|(?<![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])(кім|не|неге|неше|қай|қанша|ма|ме|ба|бе|па|пе)(?![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])|(?<![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])(қалай|қайда|қашан|қандай|қанша|нешін|кімсің|кімнің)|(?<![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])ли(?![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])", "i");
const MATH_W = { ru: { "+": "плюс", "-": "минус", "*": "умножить на", "/": "разделить на" },
  kk: { "+": "қосу", "-": "алу", "*": "көбейту", "/": "бөлу" },
  en: { "+": "plus", "-": "minus", "*": "times", "/": "divided by" } };
const MATH_OP = { "+": "+", "-": "-", "−": "-", "–": "-", "*": "*", "×": "*", "x": "*", "х": "*", "·": "*", "/": "/", ":": "/", "÷": "/" };
function mathWords(t, hint) {   // как math_words в chat.py: «23+45=» -> «23 плюс 45?»
  if (!/[0-9] ?[-+−–*×xх·/:÷] ?[0-9]/.test(t)) return t;
  const lang = /[ӘәҒғҚқҢңӨөҰұҮүҺһІі]/.test(t) ? "kk" : /[A-Za-wyz]/.test(t) ? "en" : /[А-Яа-яЁё]/.test(t.replace(/х/g, "")) ? "ru" : (hint || "ru");
  let prev = null;
  while (prev !== t) { prev = t; t = t.replace(/([0-9]) ?([-+−–*×xх·/:÷]) ?([0-9])/, (m, a, op, b) => `${a} ${MATH_W[lang][MATH_OP[op]]} ${b}`); }
  return t.replace(/ ?= ?\??/g, "?").trim();
}

// язык ответа выбран вручную, а пример задан на другом (как retarget_math в chat.py):
// «Сколько будет 9 минус 7?» при казахском -> «9 алу 7 неше болады?»
const OP_WORD = { "плюс": "+", "қосу": "+", "plus": "+", "минус": "-", "алу": "-", "minus": "-",
  "умножить на": "*", "көбейту": "*", "times": "*", "разделить на": "/", "бөлу": "/", "divided by": "/" };
const ASK = { ru: (a, op, b) => `Сколько будет ${a} ${op} ${b}?`, kk: (a, op, b) => `${a} ${op} ${b} неше болады?`, en: (a, op, b) => `What is ${a} ${op} ${b}?` };
// человек пишет на другом языке, чем выбран для ответа: метка в конце реплики (как crossling.py)
const TAG = { ru: "(по-русски)", kk: "(қазақша)", en: "(in English)" };
function tagged(t, lang) { return t.trimEnd() + " " + TAG[lang]; }
function retargetMath(t, lang) {
  const m = mathWords(t, lang).match(new RegExp("([0-9]+) (" + Object.keys(OP_WORD).join("|") + ") ([0-9]+)", "i"));
  if (!m || langOf(t) === lang) return t;
  return ASK[lang](m[1], MATH_W[lang][OP_WORD[m[2].toLowerCase()]], m[3]);
}
// просьба перевести слово: любую формулировку приводим к той, на которой модель переводит лучше всего (как translate_canon в chat.py)
const TR_TGT = [["en", /по-английски|на английск\p{L}*|ағылшынша\p{L}*|ағылшын тілі\p{L}*|(?:in|to|into) english/iu],
  ["kk", /по-казахски|на казахск\p{L}*|қазақша\p{L}*|қазақ тілі\p{L}*|(?:in|to|into) kazakh/iu],
  ["ru", /по-русски|на русск\p{L}*|орысша\p{L}*|орыс тілі\p{L}*|(?:in|to|into) russian/iu]];
const TR_ASK = /переве|перевод|как будет|как сказать|как по-|как на |translat|how (?:do you|to|do i) say|what(?: is|'s)|аудар|қалай болады|қалай айтылады|қалай деймін|деген сөз/i;
const TR_FILL = new RegExp("(?<![\\p{L}\\d_])(переведи(?:те)?|перевести|перевод|как|будет|сказать|слово|слова|язык|языке|пожалуйста|мне|а|это|" +
  "translate|translation|of|how|do|you|i|to|say|what|is|what's|the|word|please|in|into|" +
  "аудар|аударшы|аударып|бер|берші|қалай|болады|айтылады|деймін|деген|сөз\\p{L}*|тіліне|тілінде|" +
  "что|значит|означает|переводится|does|mean|meaning|не|дегеніміз|мағынасы)(?![\\p{L}\\d_])", "giu");
// «Что значит window?», «Как переводится слово teacher?» — язык перевода не назван: переводим на язык вопроса
const TR_MEAN = /что (?:значит|означает)|как переводится|перевод слова|what does .+ mean|meaning of|деген (?:не|сөз не)|дегеніміз не|мағынасы/i;
const KK_DICT = new Set(["адал", "адам", "ай", "айна", "айту", "аласа", "алаң", "алма", "алма ағашы", "алмұрт", "алты", "алу", "алыс", "ана", "апай", "апта", "ара", "арал", "арзан", "арман", "арыстан", "арқа", "ас болсын", "ас үй", "аспаз", "аспан", "астана", "ата", "ата-ана", "ауа", "ауа райы", "аула", "ауру", "аурухана", "ауыз", "ауыл", "ауыр", "ауырсыну", "аш", "ашу", "ашулы", "ащы", "аю", "аяқ", "аяқ киім", "аяқтау", "аға", "ағаш", "ақ", "ақша", "ақыл", "ақылды", "ақын", "базар", "бай", "бал", "бала", "балмұздақ", "балық", "бару", "барыс", "бас", "баспалдақ", "бастау", "басты", "бастық", "басы", "батыл", "батыр", "баяу", "баяуырақ сөйле", "баға", "бағасы қанша", "бақ", "бақа", "бақташы", "бақытты", "бейсенбі", "беру", "бес", "бет", "билеу", "биік", "бос", "бостандық", "ботқа", "білу", "білім", "бір", "бірінші", "бүгін", "бүгін ауа райы жақсы", "бүркіт", "бұлт", "бұрыш", "бұғы", "бәрі жақсы", "бөлме", "бөлік", "бөрік", "гүл", "дала", "далада суық", "демалу", "демалыс", "денсаулық", "доп", "дос", "достық", "дүйсенбі", "дүкен", "дұрыс", "дәмді", "дәптер", "дәретхана қайда", "дәрі", "дәрігер", "дәріхана", "егістік", "еден", "екі", "ел", "емтихан", "ер адам", "ерте", "ертегі", "ертең", "ертеңге дейін", "есеп", "ескі", "есте сақтау", "есту", "есік", "есім", "ет", "ешкі", "ешқашан", "жабу", "жаз", "жазу", "жазушы", "жалақы", "жалқау", "жаман", "жан", "жануар", "жапалақ", "жапырақ", "жарық", "жас", "жастық", "жасыл", "жату", "жауап", "жауап беру", "жаға", "жақсы", "жақын", "жақында", "жаңа", "жаңа жылыңызбен", "жаңалық", "жаңбыр", "жаңбыр жауып тұр", "жаңғақ", "жейде", "жексенбі", "жел", "жемістер", "жер", "жеті", "жеу", "жеңу", "жеңіс", "жол", "жолбарыс", "жоғалту", "жоқ", "жуу", "жыл", "жылан", "жылау", "жылдам", "жылы", "жылқы", "жылқы еті", "жүгіру", "жүз", "жүзу", "жүзім", "жүргізуші", "жүрек", "жұлдыз", "жұма", "жұмыртқа", "жұмыс", "жұмыс істеу", "ит", "иық", "иә", "картоп", "кедей", "кейде", "кейін", "келу", "кеме", "кемпірқосақ", "кесе", "кету", "кеш", "кеше", "кешкі ас", "кешіріңіз", "кең", "кеңсе", "киім", "кілем", "кілт", "кітап", "кітапхана", "кішкентай", "күз", "күйеу", "күлгін", "күлу", "күн", "күртке", "күріш", "күту", "күш", "күшті", "кәмпит", "кәстрөл", "көбелек", "көгершін", "көгілдір", "көз", "көзілдірік", "көйлек", "көк", "көктем", "көкөністер", "көл", "көлеңке", "көлік", "көмек", "көмектесу", "көп рахмет", "көпір", "көрпе", "көрсету", "көру", "көрші", "көше", "көңілді", "лас", "май", "маймыл", "мамандық", "махаббат", "маған көмектес", "маған ұнайды", "мақсат", "маңызды", "мейрамхана", "мейірбике", "мейірімді", "мектеп", "мен білмеймін", "мен келісемін", "мен кітап оқығанды жақсы көремін", "мен мектепке барамын", "мен сені жақсы көремін", "мен сені жақсы көремін, анашым", "мен сені күтемін", "мен студентпін", "мен су ішкім келеді", "мен тамақ ішкім келеді", "мен түсінбеймін", "мен түсінемін", "мен шай ішкенді жақсы көремін", "мен шаршадым", "мен қазақстаннанмын", "мен үйдемін", "менің анам", "менің атым аид", "менің басым ауырады", "менің досым", "менің ұйқым келеді", "мереке", "мешіт", "минут", "мойын", "мысық", "мың", "мұз", "мұражай", "мұрын", "мұғалім", "мұңды", "мәселе", "найзағай", "нан", "немере", "нәресте", "ой", "ойлау", "ойнау", "ойын", "он", "оралу", "орман", "ортасы", "орындық", "от", "отан", "отбасы", "отыру", "оқасы жоқ", "оқу", "оқушы", "патша", "пияз", "пойыз", "полицей", "пышақ", "піл", "пәтер", "раушан", "рахмет", "сабақ", "сабын", "салу", "сан", "санау", "сары", "сату", "сатушы", "сатып алу", "сау бол", "сау болыңыз", "саусақ", "саябақ", "сағат", "сағат неше", "сақина", "сегіз", "сейсенбі", "секунд", "секіру", "сен не істеп жатырсың", "сен нешедесің", "сен қайда тұрасың", "сен қайдасың", "сенбі", "сену", "сенің атың кім", "сенің жағдайың қалай", "серуендеу", "серуендеуге барайық", "сиыр", "сиыр еті", "сорпа", "соғыс", "соңы", "соңғы", "стақан", "су", "сурет", "сурет салу", "суретші", "суық", "сыйлық", "сынып", "сүйек", "сүлгі", "сүт", "сүю", "сұр", "сұрау", "сұрақ", "сәбіз", "сәлем", "сәлеметсіз бе", "сәрсенбі", "сәттілік", "сөз", "сөйлем", "сөйлеу", "сөмке", "табиғат", "табу", "таза", "тамақ", "тамақ пісіру", "тамыр", "танысқаныма қуаныштымын", "тар", "тарих", "тас", "тасбақа", "тау", "тауық", "тақта", "таң", "таңғы ас", "теледидар", "терезе", "тері", "теңіз", "толық", "толқын", "тоғыз", "тоңазытқыш", "туу", "туған күн", "туған күніңмен", "тыныш", "тышқан", "тыңдау", "тізе", "тіл", "тіс", "түйе", "түлкі", "түн", "түскі ас", "түсіну", "тұз", "тұман", "тұру", "тұқым", "тәрелке", "тәтті", "төбе", "төлеу", "төрт", "төсек", "уақыт", "халық", "хат", "шай", "шалбар", "шам", "шанышқы", "шаршаған", "шатыр", "шаш", "шебер", "шекара", "шие", "шошқа", "шындық", "шырақ", "шырын", "шұлық", "шөл", "шөп", "ыстық", "іздеу", "ірімшік", "іш", "ішу", "ғимарат", "ғылым", "қабырға", "қаз", "қазір", "қайталашы", "қайырлы кеш", "қайырлы таң", "қайырлы таң, досым", "қайырлы түн", "қайық", "қала", "қалам", "қалау", "қалың қалай", "қамыр", "қан", "қант", "қар", "қара", "қарапайым", "қарау", "қарбыз", "қарындаш", "қарға", "қасық", "қасқыр", "қате", "қатты", "қауын", "қағаз", "қиын", "қияр", "қой", "қой еті", "қол", "қолғап", "қонақ", "қонақүй", "қорқу", "қорқыныш", "қош келдіңіз", "қоян", "қоңыр", "қоңырау шалу", "қуаныш", "қыз", "қыз бала", "қызанақ", "қызыл", "қызықты", "қызғалдақ", "қызғылт", "қызғылт сары", "қымбат", "қымыз", "қырыққабат", "қыс", "қысқа", "қышқыл", "құлақ", "құм", "құмырсқа", "құрылысшы", "құс", "үй", "үй тапсырмасы", "үйрек", "үйрету", "үлкен", "үміт", "үстел", "үш", "үңгір", "ұзын", "ұйықтау", "ұл", "ұл бала", "ұмыту", "ұн", "ұшақ", "ұшу", "әдемі", "әже", "әйел", "әйелі", "әке", "әлем", "әлсіз", "ән", "ән айту", "әнші", "әпке", "әрқашан", "әтеш", "әуежай", "өзен", "өлу", "өмір", "өмір сүру", "өрмекші", "өтінемін", "өтірік"]);
const TR_CANON = { "ru>en": "Как по-английски {w}?", "ru>kk": "Как по-казахски {w}?", "en>ru": "What is {w} in Russian?",
  "en>kk": "Как по-казахски {w}?", "kk>ru": "Переведи на русский: {w}", "kk>en": "Как по-английски {w}?" };
function translateCanon(t) {
  let tgt = null, m = null;
  for (const [lg, re] of TR_TGT) { m = t.match(re); if (m) { tgt = lg; break; } }
  if (!tgt) { if (!TR_MEAN.test(t)) return null; m = { index: 0, 0: "" }; }
  const rest = t.slice(0, m.index) + " " + t.slice(m.index + m[0].length);
  if (!TR_ASK.test(t) && !TR_MEAN.test(t) && rest.trim().split(/\s+/).filter(Boolean).length > 2) return null;
  let w = rest.replace(/[«»"'“”„?!.,:;—()-]/g, " ").replace(TR_FILL, " ").replace(/\s+/g, " ").trim();
  if (!w || w.split(" ").length > 3 || /\d/.test(w)) return null;
  const src = /[A-Za-z]/.test(w) ? "en" : (langOf(w) === "kk" || langOf(rest) === "kk" || KK_DICT.has(w.toLowerCase())) ? "kk" : "ru";
  if (!tgt) {   // язык вопроса без самого слова; «Что значит любовь?» — вопрос о смысле, не перевод
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const q = /деген|дегеніміз|мағынасы/i.test(t) ? "kk" : (langOf(t.replace(new RegExp(esc, "i"), " ")) || "ru");
    if (q === src) return null;
    tgt = q;
  }
  if (src === tgt) return null;
  return TR_CANON[src + ">" + tgt].replace("{w}", w.toLowerCase());
}
function normalize(t, hint) {
  t = t.trim().replace(/\s+/g, " ");
  if (!t) return t;
  const c = translateCanon(t);
  if (c) return c;
  t = mathWords(t, hint);
  t = t[0].toUpperCase() + t.slice(1);
  t = t.replace(/(^|[^A-Za-z])i(?![A-Za-z])/g, "$1I");
  if (!/[.!?]$/.test(t)) t += QUESTION.test(t) ? "?" : ".";
  return t;
}

// ---------- язык ответа (как lang.py) ----------
// Аид отвечает на языке собеседника, если его не попросили о другом.
const KK_LET = /[ӘәҒғҚқҢңӨөҰұҮүҺһІі]/;
const KK_WORDS = new Set(["мен", "сен", "алу", "неше", "болады", "сенің", "менің", "салем", "салам", "рахмет", "жаксы", "калай", "калайсын",
  "кандай", "иа", "жок", "ма", "ме", "ба", "бе", "па", "пе", "атын", "кайда", "кайырлы", "сау"]);
const CYR_RE = /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/, CYR_G = /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/g, LAT_RE = /[A-Za-z]/, LAT_G = /[A-Za-z]/g;
const WANT = [
  ["kk", /по-казахски|на казахск|қазақша|қазақшаға|in kazakh|to kazakh|into kazakh/i],
  ["en", /по-английски|на английск|ағылшынша|ағылшыншаға|in english|to english|into english/i],
  ["ru", /по-русски|на русск|орысша|орысшаға|in russian|to russian|into russian/i],
];
const MEANING = /что значит|что означает|как перевести|деген не|нені білдіреді|what does|mean\b|переведи\b(?!.*на )/i;
function langOf(text) {
  const c = (text.match(CYR_G) || []).length, l = (text.match(LAT_G) || []).length;
  if (!c && !l) return null;
  if (l > c) return "en";
  const words = text.toLowerCase().match(/[а-яёәғқңөұүһі]+/g) || [];
  return KK_LET.test(text) || words.some(w => KK_WORDS.has(w)) ? "kk" : "ru";
}
function userTurns(history) { const u = []; for (let i = history.length - 1; i >= 0; i -= 2) u.push(history[i]); return u; }
function targetLang(history) {
  const last = history[history.length - 1] || "";
  const asked = WANT.filter(([, r]) => r.test(last)).map(([lg]) => lg);
  if (asked.length) return MEANING.test(last) ? null : asked[0];
  for (const t of userTurns(history)) { const lg = langOf(t); if (lg) return lg; }
  return null;
}
function switched(history) {
  const u = userTurns(history);
  if (u.length < 2 || WANT.some(([, r]) => r.test(u[0]))) return false;
  const a = langOf(u[0]); let b = null;
  for (const t of u.slice(1)) { b = langOf(t); if (b) break; }
  return !!(a && b && a !== b);
}
const FOLLOWUP = /(^|[^\p{L}])(это|этот|that|it|this)([^\p{L}]|$)|мұны|осыны|соны|^а /iu;
// вопрос с числами (пример, сравнение, задача) — как is_math в chat.py
const MATH_RE = /[0-9]+\D{1,40}?[0-9]+|(после|after|кейін)\D{0,20}[0-9]+|[0-9]+\D{0,20}(кейін|после|after)/i;
const MATH_VOTES = 9;
function isMath(t) { return MATH_RE.test(t); }
// просят написать программу — как is_code в chat.py: отвечаем кодом, без истории и без штрафа за повторы
const CODE_RE = /(код|программ|скрипт|javascript|(?<!\p{L})js(?!\p{L})|(?<!\p{L})code(?!\p{L})|program|script|бағдарлама)|(угада|отгад|загадыва|guess|санды тап|сан таб|сан ойла|камень.{0,3}ножниц|rock.{0,3}paper|тас.{0,3}қайшы)/iu;
const CODE_ASK = /напиш|сдела|написа|придума|созда|код|write|make|create|code|жаз|жаса|хочу|программ|program|бағдарлама/i;
const CODE_MAX = 300;
function isCode(t) { return CODE_RE.test(t) && CODE_ASK.test(t); }
// просят игру/страничку с интерфейсом — как is_game в chat.py: длинный HTML-ответ
const GAME_RE = /(игр|game|ойын|змейк|змею|змея|snake|жылан|кликер|clicker|крестики|tic.?tac|noughts|секундомер|stopwatch|кубик|dice|сүйек|монетк|coin|тиын|реакци|reaction|викторин|quiz|(?<!\p{L})html(?!\p{L})|интерфейс|браузер|browser|кнопк|button|камень|ножниц|цу-?е-?фа|rock.?paper|scissors|roshambo|қайшы|айқыш|секундамер|засекалк|тапалк|тыкалк|клик|отгада|батырма)/iu;
const GAME_ASK = /переделай|переделать|замени|теперь|вместо|redo|change|turn it|instead|енді|орнына|напиш|сдела|написа|придума|созда|запрограммир|нужен|нужна|нужны|хочу|собер|сверста|закод|наброс|наки|сварган|покаж|изобраз|сгенерир|сооруд|мне бы|можешь|мог бы|давай|жду код|write|make|create|build|code|give me|i need|i want|can you|could you|whip|жаз|жаса|керек|қажет|құрастыр|бағдарлама|(?<!\p{L})html(?!\p{L})|javascript|(?<!\p{L})js(?!\p{L})|браузер|веб|сайт|страничк|browser|web|файл|интерфейс|батырма/iu;
const GAME_NEG = /поигра|сыгра|(?<!\p{L})play(?!\p{L})|ойнайық|ойнаймыз/iu;
const GAME_MAX = 850;
const GAME_PRE = { ru: "Вот игра «", kk: "Міне, «", en: "Here is" };   // начало ответа-игры подсказываем (как в chat.py)
function isGame(t) { return GAME_RE.test(t) && GAME_ASK.test(t) && !GAME_NEG.test(t); }
// просят рассказать подробно или объяснить — как wants_long в chat.py
const LONG_RE = new RegExp("подробн|побольше|расскажи (про|о |об |мне|ещё|еще)|объясни|почему|зачем|как работает|как появляется|как летает|tell me (about|more)|explain|\\bwhy\\b|how does|how do|in detail|go on|толығырақ|кеңірек|түсіндір|туралы айт|неге|қалай жұмыс|тағы айт|^ещё|^еще|посоветуй|дай совет|помоги|help me|advice|кеңес бер|көмектес", "i");
// «Кто такой Гагарин?» — вопрос о мире, на него отвечаем без старого разговора (как knowledge_q в chat.py)
const KNOW_RE = /^\s*(а\s+)?(кто так|кто был|кто написал|что такое|что значит|какая столица|где находится|who (is|was|wrote)(?![\p{L}\p{N}_])|what (is|are|was)(?![\p{L}\p{N}_])|where is(?![\p{L}\p{N}_])|[\p{L}\p{N}_-]+ (кім|деген не|дегеніміз не)(?![\p{L}\p{N}_]))/iu, ME_RE = /(^|[^\p{L}\p{N}_])(я|мой|моя|моё|мое|мои|меня|мне|ты|тебя|тебе|твой|твоя|i|my|me|you|your|мен|менің|маған|мені|сен|сенің|саған)([^\p{L}\p{N}_]|$)/iu;
function knowledgeQ(t) { return KNOW_RE.test(t) && !ME_RE.test(t); }
function wantsLong(t) { return LONG_RE.test(t); }
// «Расскажи подробно про Казахстан» — новая тема (как new_topic в chat.py), «Расскажи подробнее» — продолжение
const FOLLOW_WORDS = new Set("подробнее подробно побольше расскажи объясни мне ещё еще про него нём ней неё них этом этого это об о пожалуйста tell me more about explain in detail go on it him her this that them please толығырақ кеңірек айтып бер түсіндір туралы айт тағы оны ол сол бұл почему зачем why неге а and ну так да".split(" "));
function newTopic(t) { return (t.match(/[\p{L}\p{N}_]+/gu) || []).some(w => !FOLLOW_WORDS.has(w.toLowerCase())); }

function freshContext(history) {   // как fresh_context в lang.py
  const last = history[history.length - 1] || "";
  if (WANT.some(([, r]) => r.test(last))) return (last.match(/[\p{L}\p{N}]+/gu) || []).length > 3 && !FOLLOWUP.test(last);
  return switched(history);
}
function banLists(tok, exclusive) {
  const out = { ru: new Set(), kk: new Set(), en: new Set() };
  if (exclusive) { exclusive[0].forEach(i => out.kk.add(i)); exclusive[1].forEach(i => out.ru.add(i)); }
  tok.vocab.forEach((piece, i) => {
    if (i < 5) return;   // служебные токены не трогаем
    if (LAT_RE.test(piece)) { out.ru.add(i); out.kk.add(i); }
    if (CYR_RE.test(piece)) out.en.add(i);
    if (KK_LET.test(piece)) out.ru.add(i);
  });
  return { ru: [...out.ru], kk: [...out.kk], en: [...out.en] };
}

// ---------- имя собеседника ----------
// Аид учился на диалогах из фильмов и иногда обращается к собеседнику по случайному имени («Привет, Митч.»).
// Если мы знаем имя, подставляем его, а на приветствие отвечаем по имени.
const CAP_WORD = /[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ][a-zа-яёәғқңөұүһі]+/g;
const GREET_IN = /^(привет|здравствуй|здравствуйте|здорово|хай|салам|сәлем|салем|сәлеметсіз|hi|hello|hey|good (morning|evening|afternoon)|добр(ый|ое) (день|вечер|утро)|доброе утро|қайырлы)/i;
const GREET_OUT = /^(Привет|Здравствуй|Здравствуйте|Сәлем|Салем|Сәлеметсіз бе|Hi there|Hello there|Hey there|Hi|Hello|Hey|Доброе утро|Добрый день|Добрый вечер|Good morning|Good evening)(-[a-zа-яәғқңөұүһі]+)?(?=[!.,]|$)/;
const NAME_Q = [
  [/как меня зовут|мо[её] имя\??$|помнишь,? как меня|знаешь,? как меня/i, n => `Тебя зовут ${n}.`],
  [/менің атым кім|менің есімім кім|атымды білесің бе|менің атым қалай/i, n => `Сенің атың ${n}.`],
  [/what('?s| is) my name|do you (know|remember) my name/i, n => `Your name is ${n}.`],
];
function nameAnswer(userText, name, lang) {
  if (!name) return null;
  const order = { ru: 0, kk: 1, en: 2 };   // язык выбран вручную — отвечаем на нём
  for (const [re, f] of NAME_Q) if (re.test(userText)) return lang ? NAME_Q[order[lang]][1](name) : f(name);
  return null;
}
function personalize(text, name, history, keep) {
  if (!name) return text;
  const known = new Set([...(history.join(" ").match(CAP_WORD) || []), ...keep]);
  text = text.replace(/, ([A-ZА-ЯЁӘҒҚҢӨҰҮҺІ][a-zа-яёәғқңөұүһі]{1,14})(?=[.!?,])/g, (m, w) => known.has(w) ? m : ", " + name);
  const last = history[history.length - 1] || "";
  if (GREET_IN.test(last) && !text.includes(name) && !/^[^,.!?]+, [A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]/u.test(text)) text = text.replace(GREET_OUT, (m) => m + ", " + name);
  // «Привет, Нур, Что нового?» -> «Привет, Нур! Что нового?» (но «Нур, Абай был поэтом» не трогаем)
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(esc + ", ([A-ZА-ЯЁӘҒҚҢӨҰҮҺІ][a-zа-яёәғқңөұүһі]*)", "g"),
                      (m, w) => known.has(w) ? m : name + "! " + w);
}

function contextIds(gpt, tok, history, maxNew) {
  let ids = [];
  // длинный прошлый ответ оставляем первым предложением (как shorten в chat.py)
  const shorten = t => t.length <= 120 ? t : ((t.match(/^.+?[.!?](?=\s|$)/) || [t])[0]);
  history.forEach((t, i) => ids.push(SEP, ...tok.encode(" " + (i < history.length - 2 ? shorten(t) : t))));
  ids.push(SEP);
  const limit = gpt.c.ctx - maxNew;
  return ids.length < limit ? [EOD, ...ids] : ids.slice(-limit);   // EOD = «начало разговора»
}

// средний log P(ответ | prefix) на токен, включая завершающий <sep>
function avgLogprob(gpt, prefix, reply) {
  let seq = prefix.concat(reply, [SEP]);
  if (seq.length > gpt.c.ctx) seq = seq.slice(seq.length - gpt.c.ctx);
  const n = reply.length + 1, start = seq.length - n;
  let logits = gpt.prefill(seq.slice(0, start)), sum = 0;
  for (let i = 0; i < n; i++) {
    let mx = -Infinity; for (let j = 0; j < logits.length; j++) if (logits[j] > mx) mx = logits[j];
    let z = 0; for (let j = 0; j < logits.length; j++) z += Math.exp(logits[j] - mx);
    sum += logits[seq[start + i]] - mx - Math.log(z);
    if (i < n - 1) logits = gpt.prefill(seq.slice(0, start + i + 1));
  }
  return sum / n;
}

function generateOne(gpt, ids0, s, maxNew) {
  const ids = ids0.slice(), out = [], infos = [];
  let logits = gpt.prefill(ids);
  for (let n = 0; n < maxNew; n++) {
    const info = pick(logits, out, s);
    if (info.choice === SEP) break;
    out.push(info.choice); infos.push(info); ids.push(info.choice);
    if (ids.length >= gpt.c.ctx) break;
    logits = gpt.prefill(ids);
  }
  return { out, infos };
}
