"use strict";
// Помощник Аида. Нейросеть не меняется: это обычный код, который
// 1) узнаёт вопрос, заданный другими словами, и берёт ответ из справочника фактов (facts.json);
// 2) по желанию человека ищет ответ в Википедии.

// ---------- слова -> «понятия»: разные слова об одном и том же ----------
// порядок важен: первое подходящее правило выигрывает
const CONCEPTS = [
  ["big", /^(больш|крупн|огромн|величайш|гигантск|biggest|largest|big|large|huge|үлкен|зор)/],
  ["small", /^(мален|мал(ый|ая|ой|енькая)|мельч|мелк|крошечн|крохотн|smallest|small|tiny|кіші|кішкен)/],
  ["high", /^(высок|высоч|highest|tallest|биік)/],
  ["fall", /^(пада|падё|паде|упад|упаст|грохн|свал|рухн|рушит|шлепн|fall|drop|құла)/],
  ["boil", /^(кип|закип|вскип|boil|қайна)/],
  ["freeze", /^(замерз|замёрз|льдом|freez|қата)/],
  ["float", /^(плава|плыв|всплы|тоне|тону|потон|float|sink)/],
  ["hot", /^(жарк|жарч|жара|горяч|hot|ыст)/],
  ["cold", /^(холод|прохлад|cold|суық|салқын)/],
  ["red", /^(красн|рыж|red|қызыл)/],
  ["blue", /^(голуб|син(ий|яя|ее|им|ие|юю|ей)$|blue|көк)/],
  ["fly", /^(лета|лети|лете|летя|полет|полёт|полетел|взлет|взлёт|fly|flew|flight|ұш)/],
  ["walk", /^(ступи|шагн|прош[её]л|прошел|прогул|ходил|высадил|step|walk|басқан)/],
  ["first", /^(перв|first|алғаш|бірінші)/],
  ["appear", /^(появ|возник|образ|берут|берёт|берет|взял|рожда|form|appear|пайда)/],
  ["speed", /^(скорост|быстр|speed|fast|жылдамд)/],
  ["distance", /^(расстоян|далеко|далек|далёк|километр|distance|far|қашықт|алыс)/],
  ["age", /^(возраст|лет$|годик|old|age|жас)/],
  ["moon", /^(лун|moon$|ай$|айға|айдың)/],
  ["sun", /^(солнц|солнеч|sun$|solar|күн$|күннің)/],
  ["earth", /^(земл|земн|earth|жер$|жердің)/],
  ["planet", /^(планет|planet)/],
  ["star", /^(звезд|звёзд|star$|stars|жұлдыз)/],
  ["space", /^(космос|космич|космонав|space|ғарыш)/],
  ["hole", /^(дыр|hole|құрдым)/],
  ["rocket", /^(ракет|rocket|зымыран)/],
  ["work", /^(работа|устро|действ|принцип|work)/],
  ["light", /^(свет($|а|у|ом)|light|жарық)/],
  ["sky", /^(неб[оаеу]|небес|sky|аспан)/],
  ["summer", /^(лет(о|ом)$|летн|summer|жаз$|жазда)/],
  ["winter", /^(зим|winter|қыс)/],
  ["day", /^(день|дня|дни|днём|днем|суток|сутк)/],
  ["night", /^(ноч|night|түн)/],
  ["change", /^(смен|меня|чередов|наступа|приход)/],
  ["water", /^(вод[аыуео]|водой|water$|су$|судың)/],
  ["ice", /^(лед$|лёд|льд|ice$|мұз)/],
  ["air", /^(воздух|воздуш|атмосфер|air$|atmosphere|ауа)/],
  ["mountain", /^(гор[аыуе]$|горой|вершин|mountain|тау)/],
  ["ocean", /^(океан|ocean|мұхит)/],
  ["plant", /^(растен|деревь|plant|өсімдік)/],
  ["oxygen", /^(кислород|oxygen|оттег)/],
  ["rainbow", /^(радуг|rainbow|кемпірқосақ)/],
  ["number", /^(число|количеств|number)/],
  ["cook", /^(свар|приготов|сготов|испеч|выпеч|пожар|жарить|запеч|запек|рецепт|готовить|cook|recipe|make)/],
  ["tea", /^(чай|чая|tea$|шай)/],
];
const STOP = new Set(("а ну и же ли вообще вот это этот эта эти такое такой такая за штука чё че скажи скажите расскажи расскажите объясни объясните подскажи подскажите " +
  "пожалуйста мне нам нас у на в во с со из по к ко о об от до для при не всего всё все ещё еще бы быть есть является какой какая какое какие каких какую каков какова каковы каком " +
  "что чем чего кто как почему отчего зачем когда где сколько скольки откуда куда причине причина причины чему который которая которое которым " +
  "мы вы я ты они он она оно наша наш наши нашей нашего нашу нашем самый самая самое самые самую самой самом самым привет " +
  "получается так такого такому называется назови имя человека человек людей мир мире свете видим происходит бывает становится " +
  "вращается вращаются крутится крутятся движется движутся летает летают вокруг держится держатся небе дышим вырабатывают выделяют делают производят начинает начинают является состоит состоят " +
  "how come number many much looks look get gets there " +
  "the a an of in on is are was were does do did why how what which who when where come to it its our we you me please tell about " +
  "деген дегеніміз не нәрсе қандай қалай неге кім қайда қашан туралы айт айтшы").split(" "));

// вид вопроса: «почему», «сколько», «кто»… — чтобы «почему небо голубое» не путалось с «что такое небо»
const KINDS = [
  ["why", /почему|отчего|из-за чего|по какой причине|зачем|how come|\bwhy\b|неге/],
  ["temp", /градус|температур|temperature/],
  ["howmany", /сколько|скольки|как(ое|ова) количеств|число|how many|number of|неше|қанша/],
  ["cook", /рецепт|свар|приготов|испеч|пожар|запеч|recipe|how (to|do i) (make|cook)/],
  ["who", /(^|\s)кто|имя человека|\bwho\b|(^|\s)кім/],
];

const norm = t => t.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim();
const ENDINGS = /(иями|ями|ами|ого|его|ому|ему|ыми|ими|ешь|ете|ют|ут|ат|ят|ет|ит|ой|ей|ий|ый|ая|яя|ое|ее|ые|ие|ую|юю|ом|ем|ам|ям|ах|ях|ов|ев|ть|ся|а|я|о|е|ы|и|у|ю|ь)$/;
function stem(w) {
  let s = w.replace(/(ся|сь)$/, "");
  const t = s.replace(ENDINGS, "");
  if (t.length >= 3) s = t;
  return s.length > 7 ? s.slice(0, 7) : s;
}
function concepts(text) {
  const t = norm(text), out = new Set();
  for (const w of t.split(" ")) {
    if (!w) continue;
    const c = CONCEPTS.find(([, r]) => r.test(w));
    if (c) out.add(c[0]);
    else if (!STOP.has(w) && (w.length > 1 || /\d/.test(w))) out.add(stem(w));
  }
  const kind = KINDS.find(([, r]) => r.test(t));
  return { words: out, kind: kind ? kind[0] : "" };
}

// ---------- справочник фактов ----------
function lang(t) {
  if (/[әғқңөұүһі]|(^|\s)(неге|деген|неше)(\s|\?|$)/iu.test(t)) return "kk";   // «не» не годится: в русском это «не»
  return /[а-яё]/i.test(t) ? "ru" : "en";
}
function buildIndex(facts) {   // facts: [[[вопрос, …], ответ], …]
  const rows = [], df = new Map();
  facts.forEach(([qs, a], id) => {
    for (const q of qs) {
      const c = concepts(q);
      if (!c.words.size) continue;
      rows.push({ id, a, q, words: c.words, kind: c.kind, lang: lang(a) });
    }
    for (const w of new Set(qs.flatMap(q => [...concepts(q).words]))) df.set(w, (df.get(w) || 0) + 1);
  });
  const n = facts.length;
  // редкое слово говорит о теме больше частого; незнакомое справочнику слово — значит, вопрос, скорее всего, о другом
  const weight = w => Math.log(1 + n / (1 + (df.get(w) ?? 0)));
  return { rows, weight };
}
const MATCH_MIN = 0.74;
function findFact(index, question, min = MATCH_MIN) {
  const c = concepts(question);
  if (!index || !c.words.size) return null;
  const w = index.weight, total = set => [...set].reduce((s, x) => s + w(x) ** 2, 0);
  const qt = total(c.words);
  let best = null;
  const ql = lang(question);
  for (const r of index.rows) {
    if (r.lang !== ql) continue;          // на казахский вопрос не отвечаем русской статьёй
    let both = 0;
    for (const x of c.words) if (r.words.has(x)) both += w(x) ** 2;
    if (!both) continue;
    let score = both / Math.sqrt(qt * total(r.words));
    if (c.kind && r.kind && c.kind !== r.kind) score *= 0.8;          // «почему» против «сколько»
    else if (c.kind && c.kind === r.kind) score = score * 0.9 + 0.1;
    else if (c.kind && !r.kind && c.kind !== "cook") score *= 0.9;    // спрашивают «сколько», а здесь «что такое»
    if (!best || score > best.score) best = { id: r.id, a: r.a, q: r.q, score };
  }
  return best && best.score >= min ? best : null;
}

// ---------- когда искать в интернете ----------
const ASK_SEARCH = /^\s*(пожалуйста,?\s+)?(найди|поищи|загугли|погугли|посмотри)(\s+(мне|пожалуйста))?(\s+в\s+(интернете|википедии|сети))?[\s,:]+|^\s*(search|google|look up)\s+(for\s+)?|^\s*интернеттен\s+ізде[\s,:]+/iu;
const FACT_Q = /(^|[\s,])(кто|что такое|что за|что значит|что это|почему|отчего|зачем|сколько|когда|где|какой|какая|какое|какие|каков|какова|как называется|как звали|как зовут|как работает|как устроен|расскажи (про|о|об)|столица|who|what|why|when|where|which|how (many|much|does|far|old|tall|big)|tell me about|кім|деген не|дегеніміз не|қайда|қашан|неше|неге)(?![\p{L}\p{N}])/iu;
const PERSONAL = /(^|[^\p{L}])(я|мой|моя|моё|мое|мои|меня|мне|мной|ты|тебя|тебе|твой|твоя|тобой|у нас|сегодня|сейчас|анекдот|шутк|загадк|посоветуй|подарить|посмотреть|i|my|me|you|your|joke|мен|менің|сен|сенің)([^\p{L}]|$)/iu;
const NOT_FACT = /переведи|translate|аудар|напиши|придумай|сделай|посчитай|сколько будет|\d\s*[-+*/×÷^]\s*\d/iu;
function searchAsked(q) { return ASK_SEARCH.test(q); }
function looksFactual(q) {
  return FACT_Q.test(q) && !PERSONAL.test(q) && !NOT_FACT.test(q) && concepts(q).words.size > 0;
}

// ---------- Википедия ----------
const SEARCH_DROP = new Set(("а ну и же ли вообще это такое такой такая за штука что чем чего кто как почему отчего зачем когда где сколько скольки откуда какой какая какое какие каков какова " +
  "называется звали зовут расскажи расскажите объясни объясните подскажи скажи мне пожалуйста про о об что-то the a an of is are was were does do did why how what which who when where " +
  "tell me about please деген дегеніміз не қандай қалай неге кім").split(" "));
function searchTerms(q) {
  const t = q.replace(ASK_SEARCH, "").replace(/[^\p{L}\p{N}\s-]/gu, " ");
  return t.split(/\s+/).filter(w => w && !SEARCH_DROP.has(w.toLowerCase()));
}
const sentences = text => text.replace(/\s*\([^()]*\)/g, "").replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ")
  .match(/.+?(?:[.!?](?=\s+[\p{Lu}\d«"]|\s*$)|$)/gu) || [];
const hits = (terms, text) => { const t = norm(text); return terms.filter(w => t.includes(stem(norm(w)).slice(0, 5))).length; };

async function wikiSearch(question, lang, fetchFn = (...a) => fetch(...a)) {
  const terms = searchTerms(question);
  if (!terms.length) return null;
  const host = `https://${["ru", "kk", "en"].includes(lang) ? lang : "ru"}.wikipedia.org`;
  const url = host + "/w/api.php?" + new URLSearchParams({ action: "query", format: "json", origin: "*", generator: "search", gsrsearch: terms.join(" "),
    gsrlimit: "5", gsrnamespace: "0", prop: "extracts", exintro: "1", explaintext: "1", exlimit: "5", redirects: "1" });
  const res = await fetchFn(url);
  if (!res.ok) throw new Error("wiki " + res.status);
  const pages = Object.values((await res.json()).query?.pages || {}).map(p => ({ ...p, extract: (p.extract || "").replace(/\u0301/g, "") }))   // знаки ударения («Мурлы́канье») ломают слова
    .filter(p => p.extract && !/может означать|may refer to|значения:/i.test(p.extract.slice(0, 200)));
  // лучшая статья: сколько слов вопроса в названии и тексте; при равенстве — порядок поисковика
  const scored = pages.map(p => ({ p, title: hits(terms, p.title), body: hits(terms, p.title + " " + p.extract) }))
    .sort((a, b) => (b.title * 2 + b.body) - (a.title * 2 + a.body) || a.p.index - b.p.index);
  const top = scored[0];
  if (!top || top.body < Math.ceil(terms.length / 2)) return null;   // статья не о том: лучше не показывать
  const all = sentences(top.p.extract).map(s => s.trim()).filter(Boolean);
  if (!all.length) return null;
  // первое предложение (что это) и то из первых десяти, где больше всего слов вопроса
  let pick = 0, most = 0;
  all.slice(1, 10).forEach((s, i) => { const h = hits(terms, s); if (h > most) { most = h; pick = i + 1; } });
  let text = all[0];
  if (pick) text += " " + all[pick];
  else if (all[1] && text.length < 160) text += " " + all[1];
  if (text.length > 600) text = text.slice(0, 597).replace(/\s+\S*$/, "") + "…";
  return { text, title: top.p.title, url: host + "/wiki/" + encodeURIComponent(top.p.title.replace(/ /g, "_")) };
}

// ---------- поиск через коннектор Claude (версия на claude.ai: там страница не может сама выйти в интернет) ----------
const SEARCH_SERVER = "Parallel Search", SEARCH_TOOL = "web_search";
const plain = md => String(md).replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, " ")
  .replace(/\u0301/g, "").replace(/[#*_`>|]+/g, " ").replace(/\s+/g, " ").trim();
function shortAnswer(terms, raw) {   // пара самых подходящих предложений, не больше 600 знаков
  const all = sentences(plain(raw)).map(s => s.trim()).filter(s => s.length > 25);
  if (!all.length) return plain(raw).slice(0, 600);
  let best = 0;
  all.slice(0, 40).forEach((s, i) => { if (hits(terms, s) > hits(terms, all[best])) best = i; });
  const text = all.slice(best, best + 3).join(" ");
  return text.length > 600 ? text.slice(0, 597).replace(/\s+\S*$/, "") + "…" : text;
}
async function connectorSearch(question, lang, mcp) {
  const terms = searchTerms(question);
  if (!terms.length) return null;
  const asked = question.replace(ASK_SEARCH, "").trim() || question;
  const hint = { ru: " (источники на русском языке)", kk: " (қазақ тіліндегі дереккөздер)" }[lang] || "";
  const res = await mcp.callTool(SEARCH_SERVER, SEARCH_TOOL, { objective: asked + hint, search_queries: [terms.slice(0, 6).join(" ")] });
  let data = res.payload;
  if (typeof data === "string") { try { data = JSON.parse(data); } catch (e) {} }
  if (typeof data === "string") {   // коннектор ответил простым текстом
    const url = (data.match(/https:\/\/[^\s)\]"]+/) || [""])[0], text = shortAnswer(terms, data);
    return text ? { text, title: "результат поиска", url } : null;
  }
  const found = (data && (data.results || data.search_results) || []).slice(0, 5).map(r => ({
    title: plain(r.title || "").slice(0, 80), url: String(r.url || ""), body: [].concat(r.excerpts || r.excerpt || r.snippet || r.content || []).join(" ") }))
    .filter(r => r.body);
  if (!found.length) return null;
  const top = found.reduce((a, b) => hits(terms, b.title + " " + b.body) > hits(terms, a.title + " " + a.body) ? b : a);
  return { text: shortAnswer(terms, top.body), title: top.title || "источник", url: top.url };
}

if (typeof module !== "undefined") module.exports = { concepts, buildIndex, findFact, searchAsked, looksFactual, searchTerms, wikiSearch, connectorSearch, MATCH_MIN };
