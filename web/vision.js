// ======================= Зрение Аида (повторяет vision.py) =======================
// Маленькая свёрточная сеть, обученная с нуля на 70 тысячах картинок 32×32 (CIFAR-100 + CIFAR-10)
// и 18 тысячах настоящих фото (Caltech-101, Imagenette, цветы).
// Веса int8, BatchNorm уже влит в свёртки (см. export_vision.py).

// названия 156 категорий в порядке классов: [русский, қазақша, English]
const SEEN = [
  ["яблоко", "алма", "an apple"], ["аквариумная рыбка", "аквариум балығы", "an aquarium fish"], ["малыш", "нәресте", "a baby"],
  ["медведь", "аю", "a bear"], ["бобр", "құндыз", "a beaver"], ["кровать", "төсек", "a bed"], ["пчела", "ара", "a bee"],
  ["жук", "қоңыз", "a beetle"], ["велосипед", "велосипед", "a bicycle"], ["бутылка", "бөтелке", "a bottle"],
  ["миска", "тостаған", "a bowl"], ["мальчик", "ұл бала", "a boy"], ["мост", "көпір", "a bridge"], ["автобус", "автобус", "a bus"],
  ["бабочка", "көбелек", "a butterfly"], ["верблюд", "түйе", "a camel"], ["банка", "банка", "a can"], ["замок", "қамал", "a castle"],
  ["гусеница", "жұлдызқұрт", "a caterpillar"], ["корова", "сиыр", "a cow"], ["стул", "орындық", "a chair"],
  ["шимпанзе", "шимпанзе", "a chimpanzee"], ["часы", "сағат", "a clock"], ["облака", "бұлт", "clouds"],
  ["таракан", "тарақан", "a cockroach"], ["диван", "диван", "a couch"], ["краб", "краб", "a crab"],
  ["крокодил", "қолтырауын", "a crocodile"], ["чашка", "кесе", "a cup"], ["динозавр", "динозавр", "a dinosaur"],
  ["дельфин", "дельфин", "a dolphin"], ["слон", "піл", "an elephant"], ["камбала", "камбала", "a flatfish"], ["лес", "орман", "a forest"],
  ["лиса", "түлкі", "a fox"], ["девочка", "қыз бала", "a girl"], ["хомяк", "атжалман", "a hamster"], ["дом", "үй", "a house"],
  ["кенгуру", "кенгуру", "a kangaroo"], ["клавиатура", "пернетақта", "a keyboard"], ["лампа", "шам", "a lamp"],
  ["газонокосилка", "шөп шапқыш", "a lawn mower"], ["леопард", "леопард", "a leopard"], ["лев", "арыстан", "a lion"],
  ["ящерица", "кесіртке", "a lizard"], ["омар", "омар", "a lobster"], ["мужчина", "ер адам", "a man"], ["клён", "үйеңкі", "a maple tree"],
  ["мотоцикл", "мотоцикл", "a motorcycle"], ["гора", "тау", "a mountain"], ["мышь", "тышқан", "a mouse"],
  ["гриб", "саңырауқұлақ", "a mushroom"], ["дуб", "емен", "an oak tree"], ["апельсин", "апельсин", "an orange"],
  ["орхидея", "орхидея", "an orchid"], ["выдра", "кәмшат", "an otter"], ["пальма", "пальма", "a palm tree"], ["груша", "алмұрт", "a pear"],
  ["пикап", "пикап", "a pickup truck"], ["сосна", "қарағай", "a pine tree"], ["равнина", "жазық дала", "a plain"],
  ["тарелка", "тәрелке", "a plate"], ["мак", "көкнәр", "a poppy"], ["дикобраз", "жайра", "a porcupine"], ["опоссум", "опоссум", "a possum"],
  ["кролик", "қоян", "a rabbit"], ["енот", "енот", "a raccoon"], ["скат", "скат", "a ray"], ["дорога", "жол", "a road"],
  ["ракета", "зымыран", "a rocket"], ["роза", "раушан", "a rose"], ["море", "теңіз", "the sea"], ["тюлень", "итбалық", "a seal"],
  ["акула", "акула", "a shark"], ["землеройка", "жертесер", "a shrew"], ["скунс", "скунс", "a skunk"],
  ["небоскрёб", "зәулім ғимарат", "a skyscraper"], ["улитка", "ұлу", "a snail"], ["змея", "жылан", "a snake"], ["паук", "өрмекші", "a spider"],
  ["белка", "тиін", "a squirrel"], ["трамвай", "трамвай", "a tram"], ["подсолнух", "күнбағыс", "a sunflower"],
  ["сладкий перец", "тәтті бұрыш", "a sweet pepper"], ["стол", "үстел", "a table"], ["танк", "танк", "a tank"],
  ["телефон", "телефон", "a telephone"], ["телевизор", "теледидар", "a TV"], ["тигр", "жолбарыс", "a tiger"],
  ["трактор", "трактор", "a tractor"], ["поезд", "пойыз", "a train"], ["форель", "форель", "a trout"], ["тюльпан", "қызғалдақ", "a tulip"],
  ["черепаха", "тасбақа", "a turtle"], ["шкаф", "шкаф", "a wardrobe"], ["кит", "кит", "a whale"], ["ива", "тал", "a willow tree"],
  ["волк", "қасқыр", "a wolf"], ["женщина", "әйел", "a woman"], ["червяк", "құрт", "a worm"],
  ["самолёт", "ұшақ", "an airplane"], ["машина", "көлік", "a car"], ["птица", "құс", "a bird"], ["кошка", "мысық", "a cat"],
  ["олень", "бұғы", "a deer"], ["собака", "ит", "a dog"], ["лягушка", "бақа", "a frog"], ["лошадь", "жылқы", "a horse"],
  ["корабль", "кеме", "a ship"], ["грузовик", "жүк көлігі", "a truck"],
  // 45 категорий из настоящих фото (Caltech-101, Imagenette, цветы)
  ["ноутбук", "ноутбук", "a laptop"], ["гитара", "гитара", "a guitar"], ["пианино", "фортепиано", "a piano"],
  ["наушники", "құлаққап", "headphones"], ["фотоаппарат", "фотоаппарат", "a camera"], ["наручные часы", "қол сағаты", "a watch"],
  ["пицца", "пицца", "a pizza"], ["клубника", "құлпынай", "a strawberry"], ["футбольный мяч", "футбол добы", "a football"],
  ["зонт", "қолшатыр", "an umbrella"], ["ножницы", "қайшы", "scissors"], ["панда", "панда", "a panda"], ["лама", "лама", "a llama"],
  ["осьминог", "сегізаяқ", "an octopus"], ["морская звезда", "теңіз жұлдызы", "a starfish"], ["вертолёт", "тікұшақ", "a helicopter"],
  ["пирамида", "пирамида", "a pyramid"], ["знак «Стоп»", "«Тоқта» белгісі", "a stop sign"], ["инвалидная коляска", "мүгедектер арбасы", "a wheelchair"],
  ["саксофон", "саксофон", "a saxophone"], ["лотос", "лотос", "a lotus"], ["бонсай", "бонсай", "a bonsai tree"], ["ёж", "кірпі", "a hedgehog"],
  ["носорог", "мүйізтұмсық", "a rhino"], ["стрекоза", "инелік", "a dragonfly"], ["муравей", "құмырсқа", "an ant"], ["скорпион", "шаян", "a scorpion"],
  ["вентилятор", "желдеткіш", "a fan"], ["люстра", "аспашам", "a chandelier"], ["бинокль", "дүрбі", "binoculars"], ["гаечный ключ", "гайка кілті", "a wrench"],
  ["степлер", "степлер", "a stapler"], ["якорь", "зәкір", "an anchor"], ["лицо человека", "адамның беті", "a human face"],
  ["денежная купюра", "банкнота", "a banknote"], ["фламинго", "фламинго", "a flamingo"],
  ["церковь", "шіркеу", "a church"], ["парашют", "парашют", "a parachute"], ["мяч для гольфа", "гольф добы", "a golf ball"],
  ["бензоколонка", "жанармай бағаны", "a gas pump"], ["бензопила", "бензин арасы", "a chainsaw"], ["магнитофон", "магнитофон", "a cassette player"],
  ["валторна", "валторна", "a French horn"], ["ромашка", "түймедақ", "a daisy"], ["одуванчик", "бақбақ", "a dandelion"],
  // фото из iNaturalist и Open Images
  ["шиншилла", "шиншилла", "a chinchilla"],
  // зрение v2 (vision2.py): ещё 82 категории из Open Images — их знает только новая сеть
  ["книга", "кітап", "a book"], ["обувь", "аяқ киім", "shoes"], ["банан", "банан", "a banana"], ["торт", "торт", "a cake"],
  ["хлеб", "нан", "bread"], ["морковь", "сәбіз", "a carrot"], ["помидор", "қызанақ", "a tomato"], ["яйцо", "жұмыртқа", "an egg"],
  ["шляпа", "қалпақ", "a hat"], ["солнечные очки", "күн көзілдірігі", "sunglasses"], ["очки", "көзілдірік", "glasses"],
  ["рюкзак", "рюкзак", "a backpack"], ["сумка", "сөмке", "a handbag"], ["скамейка", "орындық", "a bench"],
  ["светофор", "бағдаршам", "a traffic light"], ["дверь", "есік", "a door"], ["окно", "терезе", "a window"],
  ["плюшевый мишка", "ойыншық аю", "a teddy bear"], ["воздушный шарик", "әуе шары", "a balloon"], ["свеча", "балауыз шам", "a candle"],
  ["ручка", "қалам", "a pen"], ["ложка", "қасық", "a spoon"], ["вилка", "шанышқы", "a fork"], ["нож", "пышақ", "a knife"],
  ["чайник", "шәйнек", "a kettle"], ["холодильник", "тоңазытқыш", "a fridge"], ["раковина", "раковина", "a sink"],
  ["унитаз", "унитаз", "a toilet"], ["ванна", "ванна", "a bathtub"], ["микроволновка", "микротолқынды пеш", "a microwave"],
  ["стиральная машина", "кір жуғыш машина", "a washing machine"], ["коза", "ешкі", "a goat"], ["овца", "қой", "a sheep"],
  ["свинья", "шошқа", "a pig"], ["курица", "тауық", "a chicken"], ["жираф", "керік", "a giraffe"], ["зебра", "зебра", "a zebra"],
  ["обезьяна", "маймыл", "a monkey"], ["брокколи", "брокколи", "broccoli"], ["лимон", "лимон", "a lemon"], ["виноград", "жүзім", "grapes"],
  ["арбуз", "қарбыз", "a watermelon"], ["ананас", "ананас", "a pineapple"], ["картошка", "картоп", "a potato"],
  ["огурец", "қияр", "a cucumber"], ["мороженое", "балмұздақ", "ice cream"], ["пончик", "пончик", "a doughnut"],
  ["гамбургер", "гамбургер", "a hamburger"], ["бутерброд", "бутерброд", "a sandwich"], ["печенье", "печенье", "a cookie"],
  ["кекс", "кекс", "a muffin"], ["блины", "құймақ", "pancakes"], ["макароны", "макарон", "pasta"], ["монитор", "монитор", "a monitor"],
  ["компьютерная мышь", "компьютер тінтуірі", "a computer mouse"], ["планшет", "планшет", "a tablet"],
  ["зубная щётка", "тіс щеткасы", "a toothbrush"], ["новогодняя ёлка", "шырша", "a New Year tree"], ["снеговик", "аққала", "a snowman"],
  ["мяч", "доп", "a ball"], ["воздушный змей", "батпырауық", "a kite"], ["скейтборд", "скейтборд", "a skateboard"],
  ["теннисная ракетка", "теннис ракеткасы", "a tennis racket"], ["пожарный гидрант", "өрт гидранты", "a fire hydrant"],
  ["маяк", "маяк", "a lighthouse"], ["палатка", "шатыр", "a tent"], ["ваза", "ваза", "a vase"], ["подушка", "жастық", "a pillow"],
  ["рамка для фото", "сурет жақтауы", "a picture frame"], ["комнатное растение", "бөлме өсімдігі", "a houseplant"],
  ["монета", "тиын", "a coin"], ["галстук", "галстук", "a tie"], ["платье", "көйлек", "a dress"], ["джинсы", "джинсы", "jeans"],
  ["лестница", "баспалдақ", "stairs"], ["колесо", "дөңгелек", "a wheel"], ["барабан", "барабан", "a drum"],
  ["скрипка", "скрипка", "a violin"], ["труба", "керней", "a trumpet"], ["виолончель", "виолончель", "a cello"],
  ["бокал", "бокал", "a glass"], ["кувшин", "құмыра", "a jug"],
];
const VLI = { ru: 0, kk: 1, en: 2 };

class Vision {
  constructor(j) {
    this.size = j.size || 32;
    const fc = j.ops.filter(o => o[0] === "fc").pop(); this.nClasses = fc ? fc[3] : 0;   // сколько категорий знает сеть   // сторона входной картинки: 32 у первой сети, 64 у второй
    this.ops = j.ops; this.mean = j.mean; this.std = j.std; this.ctxL = j.ctx; this.outL = j.out; this.scales = j.scales; this.biases = j.biases;
    const raw = Uint8Array.fromBase64 ? Uint8Array.fromBase64(j.w) : Uint8Array.from(atob(j.w), c => c.charCodeAt(0));
    const q = new Int8Array(raw.buffer); this.W = []; let off = 0;
    // веса каждого слоя сразу переводим во float32: сеть маленькая (2 млн чисел), так быстрее считать
    for (let l = 0; l < j.scales.length; l++) {
      const s = j.scales[l], co = s.length, per = this.sizeOf(l) / co, w = new Float32Array(co * per);
      for (let o = 0; o < co; o++) for (let i = 0; i < per; i++) w[o * per + i] = q[off + o * per + i] * s[o];
      off += co * per; this.W.push(w);
    }
  }
  sizeOf(l) {
    for (const op of this.ops) {
      if (op[0] === "conv" && op[1] === l) return op[2] * op[3] * 9;
      if (op[0] === "res" && (op[1] === l || op[2] === l)) return op[3] * op[3] * 9;
      if (op[0] === "fc" && op[1] === l) return op[2] * op[3];
    }
    if (l === this.ctxL) return 128 * 128;
    if (l === this.outL) return 256;
  }
  // свёртка 3×3 с отступом 1 + ReLU; x: [cin][h][w]
  conv(x, cin, h, w, l, cout) {
    const W = this.W[l], B = this.biases[l], y = new Float32Array(cout * h * w), hw = h * w;
    for (let o = 0; o < cout; o++) {
      const yo = y.subarray(o * hw, (o + 1) * hw); yo.fill(B[o]);
      for (let c = 0; c < cin; c++) {
        const xc = x.subarray(c * hw, (c + 1) * hw), k = (o * cin + c) * 9;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const wv = W[k + (dy + 1) * 3 + dx + 1]; if (wv === 0) continue;
          const y0 = Math.max(0, -dy), y1 = Math.min(h, h - dy), x0 = Math.max(0, -dx), x1 = Math.min(w, w - dx);
          for (let i = y0; i < y1; i++) {
            const yr = i * w, xr = (i + dy) * w + dx;
            for (let j2 = x0; j2 < x1; j2++) yo[yr + j2] += wv * xc[xr + j2];
          }
        }
      }
      for (let i = 0; i < hw; i++) if (yo[i] < 0) yo[i] = 0;
    }
    return y;
  }
  pool(x, c, h, w) {
    const h2 = h >> 1, w2 = w >> 1, y = new Float32Array(c * h2 * w2);
    for (let k = 0; k < c; k++) for (let i = 0; i < h2; i++) for (let j = 0; j < w2; j++) {
      const a = k * h * w + 2 * i * w + 2 * j;
      y[k * h2 * w2 + i * w2 + j] = Math.max(x[a], x[a + 1], x[a + w], x[a + w + 1]);
    }
    return y;
  }
  // rgb: Float32Array [3][S][S] со значениями 0..255 → логиты категорий
  forward(rgb) {
    // нормировка входа, как при обучении: (x/255 - mean) / std
    const S = this.size, N = S * S;
    let x = new Float32Array(rgb.length), c = 3, h = S, w = S;
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) x[k * N + i] = (rgb[k * N + i] / 255 - this.mean[k]) / this.std[k];
    for (const op of this.ops) {
      if (op[0] === "conv") { x = this.conv(x, c, h, w, op[1], op[3]); c = op[3]; }
      else if (op[0] === "res") { const a = this.conv(x, c, h, w, op[1], c), b = this.conv(a, c, h, w, op[2], c); for (let i = 0; i < x.length; i++) b[i] += x[i]; x = b; }
      else if (op[0] === "pool") { x = this.pool(x, c, h, w); h >>= 1; w >>= 1; }
      else if (op[0] === "gmax") { const y = new Float32Array(c); for (let k = 0; k < c; k++) { let m = -Infinity; for (let i = 0; i < h * w; i++) m = Math.max(m, x[k * h * w + i]); y[k] = m; } x = y; }
      else if (op[0] === "fc") {
        const W = this.W[op[1]], B = this.biases[op[1]], y = new Float32Array(op[3]);
        for (let o = 0; o < op[3]; o++) { let s = B[o]; for (let i = 0; i < op[2]; i++) s += W[o * op[2] + i] * x[i]; y[o] = s; }
        x = y;
      }
    }
    return x;
  }
}

// «Где предмет, а где фон»: карта 16×16 по всему кадру (сеть из objectness.py)
class ObjMap extends Vision {
  map(img) {
    const N = 64, cv = document.createElement("canvas"); cv.width = cv.height = N;
    const g = cv.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, N, N);   // весь кадр, сжатый в квадрат
    return this.mapRGBA(g.getImageData(0, 0, N, N).data);
  }
  mapRGBA(d) {   // d: RGBA 64×64
    const N = 64, out = new Float32Array(256);
    for (const flip of [false, true]) {
      let x = new Float32Array(3 * N * N), c = 3, h = N, w = N;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const p = (i * N + (flip ? N - 1 - j : j)) * 4;
        for (let k = 0; k < 3; k++) x[k * N * N + i * N + j] = (d[p + k] / 255 - this.mean[k]) / this.std[k];
      }
      for (const op of this.ops) {
        if (op[0] === "conv") { x = this.conv(x, c, h, w, op[1], op[3]); c = op[3]; }
        else if (op[0] === "res") { const a = this.conv(x, c, h, w, op[1], c), b = this.conv(a, c, h, w, op[2], c); for (let i = 0; i < x.length; i++) b[i] += x[i]; x = b; }
        else if (op[0] === "pool") { x = this.pool(x, c, h, w); h >>= 1; w >>= 1; }
      }
      const hw = h * w, mean = new Float32Array(c);
      for (let k = 0; k < c; k++) { let s = 0; for (let i = 0; i < hw; i++) s += x[k * hw + i]; mean[k] = s / hw; }
      const Wc = this.W[this.ctxL], Bc = this.biases[this.ctxL], gctx = new Float32Array(c);
      for (let o = 0; o < c; o++) { let s = Bc[o]; for (let i = 0; i < c; i++) s += Wc[o * c + i] * mean[i]; gctx[o] = Math.max(0, s); }
      const Wo = this.W[this.outL], bo = this.biases[this.outL][0];
      let gsum = bo; for (let k = 0; k < c; k++) gsum += Wo[c + k] * gctx[k];
      for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
        let s = gsum; for (let k = 0; k < c; k++) s += Wo[k] * x[k * hw + i * w + j];
        out[i * w + (flip ? w - 1 - j : j)] += 0.5 / (1 + Math.exp(-s));
      }
    }
    return out;   // 16×16, вероятность «здесь предмет»
  }
}
// самое крупное пятно «предмет» → рамка в долях кадра
function objectBox(m, thr) {
  const G = 16, seen = new Uint8Array(256); let best = null;
  for (let s0 = 0; s0 < 256; s0++) {
    if (m[s0] < thr || seen[s0]) continue;
    const st = [s0], cells = []; seen[s0] = 1; let mass = 0;
    while (st.length) {
      const a = st.pop(); cells.push(a); mass += m[a];
      const i = a >> 4, j = a & 15;
      for (const [u, v] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]])
        if (u >= 0 && u < G && v >= 0 && v < G && m[u * G + v] >= thr && !seen[u * G + v]) { seen[u * G + v] = 1; st.push(u * G + v); }
    }
    if (!best || mass > best.mass) best = { mass, cells };
  }
  if (!best) return null;
  const ys = best.cells.map(a => a >> 4), xs = best.cells.map(a => a & 15);
  return { x0: Math.min(...xs) / G, y0: Math.min(...ys) / G, x1: (Math.max(...xs) + 1) / G, y1: (Math.max(...ys) + 1) / G, cells: best.cells };
}
// где на кадре: «в центре», «слева вверху»…
function wherePhrase(b, lang) {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, area = (b.x1 - b.x0) * (b.y1 - b.y0);
  const h = cx < 0.38 ? 0 : cx > 0.62 ? 2 : 1, v = cy < 0.38 ? 0 : cy > 0.62 ? 2 : 1;
  const P = {
    ru: [["в левом верхнем углу", "вверху", "в правом верхнем углу"], ["слева", "в центре", "справа"], ["в левом нижнем углу", "внизу", "в правом нижнем углу"]],
    kk: [["сол жақ жоғарғы бұрышында", "жоғарғы жағында", "оң жақ жоғарғы бұрышында"], ["сол жағында", "ортасында", "оң жағында"],
         ["сол жақ төменгі бұрышында", "төменгі жағында", "оң жақ төменгі бұрышында"]],
    en: [["in the top left", "at the top", "in the top right"], ["on the left", "in the centre", "on the right"], ["in the bottom left", "at the bottom", "in the bottom right"]],
  }[lang] || [];
  const part = Math.max(1, Math.round(area * 100));
  if (lang === "kk") return ` Ол кадрдың ${P[v][h]}, кадрдың шамамен ${part}%-ын алады, қалғаны — фон.`;
  if (lang === "en") return ` It's ${P[v][h]} of the frame and takes up about ${part}% of it; the rest is background.`;
  return ` Находится ${P[v][h]} и занимает примерно ${part}% кадра, остальное — фон.`;
}

// картинка → несколько вырезов S×S (весь кадр, центр, отражения): ответ по ним усредняем
function visionCrops(img, S = 32, plan = [[1, 1.5], [0.8, 1], [0.6, 0.7]]) {
  const m = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height, N = S * S;
  const out = [];
  for (const [frac, wgt] of plan) {
    const s = m * frac, sx = (W0 - s) / 2, sy = (H0 - s) / 2;
    // уменьшаем ступенями по 2 раза: так мелкие детали не превращаются в шум
    let src = img, sw = s, sxx = sx, syy = sy, size = s;
    while (size / 2 > S) {
      const cv = document.createElement("canvas"); size = Math.round(size / 2); cv.width = cv.height = size;
      const g = cv.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, sxx, syy, sw, sw, 0, 0, size, size);
      src = cv; sxx = syy = 0; sw = size;
    }
    const cv = document.createElement("canvas"); cv.width = cv.height = S;
    const g = cv.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, sxx, syy, sw, sw, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data;
    for (const flip of [false, true]) {
      const x = new Float32Array(3 * N);
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
        const p = (i * S + (flip ? S - 1 - j : j)) * 4;
        for (let c = 0; c < 3; c++) x[c * N + i * S + j] = d[p + c];
      }
      out.push({ x, w: wgt });
    }
  }
  return out;
}

// ---------- цвета (без обучения: просто считаем пиксели) ----------
const COLORS = {
  black: ["чёрный", "қара", "black"], white: ["белый", "ақ", "white"], grey: ["серый", "сұр", "grey"], red: ["красный", "қызыл", "red"],
  orange: ["оранжевый", "қызғылт сары", "orange"], yellow: ["жёлтый", "сары", "yellow"], green: ["зелёный", "жасыл", "green"],
  lightblue: ["голубой", "көгілдір", "light blue"], blue: ["синий", "көк", "blue"], purple: ["фиолетовый", "күлгін", "purple"],
  pink: ["розовый", "қызғылт", "pink"], brown: ["коричневый", "қоңыр", "brown"],
};
function colorName(r, g, b) {
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, v = mx, s = mx ? (mx - mn) / mx : 0;
  if (v < 0.18) return "black";
  if (s < 0.16) return v > 0.82 ? "white" : v < 0.3 ? "black" : "grey";
  let hdeg;
  const d = (mx - mn) * 255;
  if (mx * 255 === r) hdeg = 60 * (((g - b) / d) % 6); else if (mx * 255 === g) hdeg = 60 * ((b - r) / d + 2); else hdeg = 60 * ((r - g) / d + 4);
  if (hdeg < 0) hdeg += 360;
  if (hdeg >= 12 && hdeg < 45 && v < 0.62) return "brown";
  if (hdeg < 12 || hdeg >= 345) return s < 0.45 && v > 0.7 ? "pink" : "red";
  if (hdeg < 42) return "orange";
  if (hdeg < 68) return v < 0.5 ? "brown" : "yellow";
  if (hdeg < 165) return "green";
  if (hdeg < 200) return "lightblue";
  if (hdeg < 255) return "blue";
  if (hdeg < 295) return "purple";
  return "pink";
}
function mainColors(img) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 48;
  const g = cv.getContext("2d"); g.drawImage(img, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data, cnt = {};
  for (let p = 0; p < d.length; p += 4) { const k = colorName(d[p], d[p + 1], d[p + 2]); cnt[k] = (cnt[k] || 0) + 1; }
  const tot = d.length / 4;
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).filter(([, n], i) => i === 0 || n / tot > 0.14).slice(0, 3).map(([k]) => k);
}

async function lookAt(vision, img) {
  const crops = visionCrops(img, vision.size, vision.plan || undefined), acc = new Float32Array(SEEN.length); let wsum = 0;
  for (const { x, w } of crops) {
    const lg = vision.forward(x), m = Math.max(...lg); let z = 0;
    const p = lg.map(v => Math.exp(v - m)); for (const v of p) z += v;
    for (let i = 0; i < p.length; i++) acc[i] += w * p[i] / z;
    wsum += w; await new Promise(r => setTimeout(r, 0));   // не замораживаем страницу
  }
  const probs = [...acc].map((p, i) => [i, p / wsum]).sort((a, b) => b[1] - a[1]);
  return { top: probs.slice(0, 3), colors: mainColors(img) };
}

function listJoin(xs, lang) {
  const and = { ru: " и ", kk: " және ", en: " and " }[lang], or = { ru: " или ", kk: " немесе ", en: " or " }[lang];
  return { and: xs.length > 1 ? xs.slice(0, -1).join(", ") + and + xs[xs.length - 1] : xs[0], or: xs.length > 1 ? xs.slice(0, -1).join(", ") + or + xs[xs.length - 1] : xs[0] };
}
// ответ про картинку на нужном языке
function describeSeen(res, lang) {
  const k = VLI[lang] ?? 0, name = i => SEEN[i][k];
  const [[i0, p0], ...rest] = res.top, pct = Math.round(p0 * 100);
  const others = rest.filter(([, p]) => p > 0.06).map(([i]) => name(i));
  const cols = listJoin(res.colors.map(c => COLORS[c][k]), lang).and;
  if (lang === "kk") {
    let t = p0 < 0.25 ? `Нақты айта алмаймын, бірақ бұл ${listJoin([name(i0), ...others], "kk").or} болуы мүмкін.`
                      : `Суретте ${name(i0)} сияқты (сенімділік ${pct}%).` + (others.length ? ` Сондай-ақ ${listJoin(others, "kk").or} болуы мүмкін.` : "");
    return t + ` Негізгі түстері: ${cols}.`;
  }
  if (lang === "en") {
    const cap = s => s[0].toUpperCase() + s.slice(1);
    let t = p0 < 0.25 ? `I'm not sure, but this might be ${listJoin([name(i0), ...others], "en").or}.`
                      : `This looks like ${name(i0)} (${pct}% sure).` + (others.length ? ` It could also be ${listJoin(others, "en").or}.` : "");
    return t + ` Main colours: ${cols}.`;
  }
  let t = p0 < 0.25 ? `Точно не скажу, но, может быть, это ${listJoin([name(i0), ...others], "ru").or}.`
                    : `Похоже, на картинке ${name(i0)} (уверенность ${pct}%).` + (others.length ? ` Ещё может быть ${listJoin(others, "ru").or}.` : "");
  return t + ` Основные цвета: ${cols}.`;
}

// подпись к картинке называет предмет? сверяем с тем, что увидел Аид
// разговорные синонимы: «кот» — тоже кошка
const ALIAS = { 103: ["кот", "котик", "котенок", "kitten", "kitty", "мысығ"], 105: ["пес", "щенок", "собачк", "puppy", "doggy", "күшік"],
  101: ["автомобиль", "авто", "тачк", "машинк"], 100: ["самолет"], 102: ["птичк", "воробей", "голубь"], 107: ["конь", "лошадк"], 155: ["шиншил", "chinchilla"] };
function captionNames(caption, limit = SEEN.length) {
  const t = " " + caption.toLowerCase().replace(/ё/g, "е") + " ";
  let best = -1, len = 0;
  for (const [i, ws] of Object.entries(ALIAS)) for (const w of ws)   // синоним — целое слово (плюс короткое окончание)
    if (new RegExp(`[^a-zа-яәғқңөұүһі]${w}[a-zа-яәғқңөұүһі]{0,3}[^a-zа-яәғқңөұүһі]`).test(t) && w.length > len) { best = +i; len = w.length; }
  SEEN.slice(0, limit).forEach((names, i) => names.forEach((n, k) => {
    n = n.toLowerCase().replace(/ё/g, "е").replace(/^(a|an|the) /, "");
    const stem = k < 2 && n.length > 4 && !n.includes(" ") ? n.slice(0, -1) : n;   // кошка → кошк: ловит «кошку», «кошки»
    const re = new RegExp(`[^a-zа-яәғқңөұүһі]${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    if (re.test(t) && stem.length > len) { best = i; len = stem.length; }
  }));
  return best;
}
function captionCheck(res, caption, lang, limit) {
  const m = captionNames(caption, limit); if (m < 0) return "";
  const k = VLI[lang] ?? 0, named = SEEN[m][k];
  const rank = res.top.findIndex(([i, p]) => i === m && (p > 0.06 || i === res.top[0][0]));
  const T = {
    ru: [" Совпадает с подписью.", " Подпись похожа на правду: это один из моих вариантов.", ` С подписью не совпадает: там написано «${named}».`],
    kk: [" Жазуыңызбен сәйкес келеді.", " Жазуыңыз шындыққа ұқсайды: бұл менің нұсқаларымның бірі.", ` Жазуыңызбен сәйкес келмейді: онда «${named}» деп жазылған.`],
    en: [" That matches your caption.", " Your caption could be right: it's one of my guesses.", ` That doesn't match your caption («${named.replace(/^(a|an|the) /, "")}»).`],
  }[lang] || [];
  return T[rank === 0 ? 0 : rank > 0 ? 1 : 2];
}

if (typeof module !== "undefined") module.exports = { Vision, ObjMap, objectBox, wherePhrase, SEEN, describeSeen, colorName, captionNames, captionCheck };
