"""Зрение v2: настоящие фото из Open Images (train) — вырезы вокруг предметов, 72×72.
Знакомые категории (как в prep_boxes.py) и 76 новых бытовых: книга, банан, чайник, жираф…
Фото качаются по одному, режутся и сразу выбрасываются: на диске остаются только маленькие вырезы.
5% снимков каждой категории (по фото, не по рамкам) откладываются для честной проверки."""
import csv, io, os, random, re, subprocess, sys, collections, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

D = "data/vision/boxes"; OUT = "data/vision"
SZ = 72
CAP = int(os.environ.get("CAP", 800))

# имена категорий, как в web/vision.js (156 штук)
js = open("web/vision.js", encoding="utf-8").read()
SEEN = re.findall(r'\["([^"]+)", "([^"]+)", "([^"]+)"\]', js[js.index("const SEEN"):js.index("const VLI")])
assert len(SEEN) == 156, len(SEEN)
idx = {r[0]: i for i, r in enumerate(SEEN)}

sys.path.insert(0, OUT)
OLD = {"Tortoise": "черепаха", "Sea turtle": "черепаха", "Turtle": "черепаха", "Football": "футбольный мяч", "Apple": "яблоко", "Bird": "птица",
       "Parrot": "птица", "Duck": "птица", "Eagle": "птица", "Owl": "птица", "Sparrow": "птица", "Goose": "птица", "Swan": "птица", "Penguin": "птица",
       "Bicycle": "велосипед", "Headphones": "наушники", "Bus": "автобус", "Laptop": "ноутбук", "Bear": "медведь", "Bee": "пчела",
       "Starfish": "морская звезда", "Scissors": "ножницы", "Chair": "стул", "Clock": "часы", "Cattle": "корова", "Bull": "корова", "Camel": "верблюд",
       "Cat": "кошка", "Couch": "диван", "Dolphin": "дельфин", "Mug": "чашка", "Coffee cup": "чашка", "Fox": "лиса", "Guitar": "гитара",
       "Panda": "панда", "Rhinoceros": "носорог", "Horse": "лошадь", "Hamster": "хомяк", "Bed": "кровать", "Table": "стол",
       "Kitchen & dining room table": "стол", "Kangaroo": "кенгуру", "Bottle": "бутылка", "Bowl": "миска", "Mouse": "мышь", "Motorcycle": "мотоцикл",
       "Plate": "тарелка", "Mobile phone": "телефон", "Telephone": "телефон", "Mushroom": "гриб", "Piano": "пианино", "Pear": "груша", "Pizza": "пицца",
       "Rose": "роза", "Rabbit": "кролик", "Squirrel": "белка", "Snake": "змея", "Skyscraper": "небоскрёб", "Television": "телевизор", "Tank": "танк",
       "Tiger": "тигр", "Strawberry": "клубника", "Train": "поезд", "Truck": "грузовик", "Whale": "кит", "Lion": "лев", "Helicopter": "вертолёт",
       "Spider": "паук", "Deer": "олень", "Frog": "лягушка", "Rocket": "ракета", "Dog": "собака", "Elephant": "слон", "Shark": "акула",
       "Leopard": "леопард", "Palm tree": "пальма", "Maple": "клён", "Lobster": "омар", "Hedgehog": "ёж", "Airplane": "самолёт", "Butterfly": "бабочка",
       "Orange": "апельсин", "Castle": "замок", "Lamp": "лампа", "Camera": "фотоаппарат", "Snail": "улитка", "Dragonfly": "стрекоза",
       "Watch": "наручные часы", "Umbrella": "зонт", "Bell pepper": "сладкий перец", "Ant": "муравей", "Car": "машина", "Willow": "ива",
       "Crab": "краб", "Man": "мужчина", "Woman": "женщина", "Boy": "мальчик", "Girl": "девочка", "Human face": "лицо человека",
       "Boat": "корабль", "House": "дом", "Van": "пикап", "Taxi": "машина", "Goldfish": "аквариумная рыбка", "Lizard": "ящерица",
       "Raccoon": "енот", "Otter": "выдра", "Harbor seal": "тюлень", "Sea lion": "тюлень", "Computer keyboard": "клавиатура", "Lily": None,
       "Saxophone": "саксофон", "Chandelier": "люстра", "Ceiling fan": "вентилятор", "Wheelchair": "инвалидная коляска", "Stop sign": "знак «Стоп»",
       "Parachute": "парашют", "Golf ball": "мяч для гольфа", "French horn": "валторна", "Church": "церковь", "Jellyfish": None,
       "Tomato": None}
OLD = {k: v for k, v in OLD.items() if v}
# новые категории: имя в Open Images -> (русский, қазақша, English)
NEW = {
    "Book": ("книга", "кітап", "a book"), "Footwear": ("обувь", "аяқ киім", "shoes"), "Banana": ("банан", "банан", "a banana"),
    "Cake": ("торт", "торт", "a cake"), "Bread": ("хлеб", "нан", "bread"), "Carrot": ("морковь", "сәбіз", "a carrot"),
    "Tomato": ("помидор", "қызанақ", "a tomato"), "Egg (Food)": ("яйцо", "жұмыртқа", "an egg"), "Hat": ("шляпа", "қалпақ", "a hat"),
    "Sunglasses": ("солнечные очки", "күн көзілдірігі", "sunglasses"), "Glasses": ("очки", "көзілдірік", "glasses"),
    "Backpack": ("рюкзак", "рюкзак", "a backpack"), "Handbag": ("сумка", "сөмке", "a handbag"), "Bench": ("скамейка", "орындық", "a bench"),
    "Traffic light": ("светофор", "бағдаршам", "a traffic light"), "Door": ("дверь", "есік", "a door"), "Window": ("окно", "терезе", "a window"),
    "Teddy bear": ("плюшевый мишка", "ойыншық аю", "a teddy bear"), "Balloon": ("воздушный шарик", "әуе шары", "a balloon"),
    "Candle": ("свеча", "балауыз шам", "a candle"), "Pen": ("ручка", "қалам", "a pen"), "Spoon": ("ложка", "қасық", "a spoon"),
    "Fork": ("вилка", "шанышқы", "a fork"), "Knife": ("нож", "пышақ", "a knife"), "Kettle": ("чайник", "шәйнек", "a kettle"),
    "Teapot": ("чайник", "шәйнек", "a kettle"), "Refrigerator": ("холодильник", "тоңазытқыш", "a fridge"), "Sink": ("раковина", "раковина", "a sink"),
    "Toilet": ("унитаз", "унитаз", "a toilet"), "Bathtub": ("ванна", "ванна", "a bathtub"),
    "Microwave oven": ("микроволновка", "микротолқынды пеш", "a microwave"), "Washing machine": ("стиральная машина", "кір жуғыш машина", "a washing machine"),
    "Goat": ("коза", "ешкі", "a goat"), "Sheep": ("овца", "қой", "a sheep"), "Pig": ("свинья", "шошқа", "a pig"), "Chicken": ("курица", "тауық", "a chicken"),
    "Giraffe": ("жираф", "керік", "a giraffe"), "Zebra": ("зебра", "зебра", "a zebra"), "Monkey": ("обезьяна", "маймыл", "a monkey"),
    "Broccoli": ("брокколи", "брокколи", "broccoli"), "Lemon": ("лимон", "лимон", "a lemon"), "Grape": ("виноград", "жүзім", "grapes"),
    "Watermelon": ("арбуз", "қарбыз", "a watermelon"), "Pineapple": ("ананас", "ананас", "a pineapple"), "Potato": ("картошка", "картоп", "a potato"),
    "Cucumber": ("огурец", "қияр", "a cucumber"), "Ice cream": ("мороженое", "балмұздақ", "ice cream"), "Doughnut": ("пончик", "пончик", "a doughnut"),
    "Hamburger": ("гамбургер", "гамбургер", "a hamburger"), "Sandwich": ("бутерброд", "бутерброд", "a sandwich"), "Cookie": ("печенье", "печенье", "a cookie"),
    "Muffin": ("кекс", "кекс", "a muffin"), "Pancake": ("блины", "құймақ", "pancakes"), "Pasta": ("макароны", "макарон", "pasta"),
    "Computer monitor": ("монитор", "монитор", "a monitor"), "Computer mouse": ("компьютерная мышь", "компьютер тінтуірі", "a computer mouse"),
    "Tablet computer": ("планшет", "планшет", "a tablet"), "Toothbrush": ("зубная щётка", "тіс щеткасы", "a toothbrush"),
    "Christmas tree": ("новогодняя ёлка", "шырша", "a New Year tree"), "Snowman": ("снеговик", "аққала", "a snowman"), "Ball": ("мяч", "доп", "a ball"),
    "Kite": ("воздушный змей", "батпырауық", "a kite"), "Skateboard": ("скейтборд", "скейтборд", "a skateboard"),
    "Tennis racket": ("теннисная ракетка", "теннис ракеткасы", "a tennis racket"), "Fire hydrant": ("пожарный гидрант", "өрт гидранты", "a fire hydrant"),
    "Lighthouse": ("маяк", "маяк", "a lighthouse"), "Tent": ("палатка", "шатыр", "a tent"), "Vase": ("ваза", "ваза", "a vase"),
    "Pillow": ("подушка", "жастық", "a pillow"), "Picture frame": ("рамка для фото", "сурет жақтауы", "a picture frame"),
    "Houseplant": ("комнатное растение", "бөлме өсімдігі", "a houseplant"), "Coin": ("монета", "тиын", "a coin"), "Tie": ("галстук", "галстук", "a tie"),
    "Dress": ("платье", "көйлек", "a dress"), "Jeans": ("джинсы", "джинсы", "jeans"), "Stairs": ("лестница", "баспалдақ", "stairs"),
    "Wheel": ("колесо", "дөңгелек", "a wheel"), "Drum": ("барабан", "барабан", "a drum"), "Violin": ("скрипка", "скрипка", "a violin"),
    "Trumpet": ("труба", "керней", "a trumpet"), "Cello": ("виолончель", "виолончель", "a cello"), "Wine glass": ("бокал", "бокал", "a glass"),
    "Jug": ("кувшин", "құмыра", "a jug"),
}
new_names = []
for v in NEW.values():
    if v not in new_names: new_names.append(v)
CLS = {k: idx[v] for k, v in OLD.items()}
CLS.update({k: 156 + new_names.index(v) for k, v in NEW.items()})
N_CLASSES = 156 + len(new_names)

if __name__ == "__main__":
    import json
    json.dump({"names": [list(r) for r in SEEN] + [list(v) for v in new_names]}, open(f"{OUT}/names2.json", "w"), ensure_ascii=False)
    print("категорий:", N_CLASSES, "новых:", len(new_names))
    lab = {r[0]: r[1] for r in csv.reader(open(f"{D}/class-descriptions-boxable.csv", encoding="utf-8-sig"))}
    want = {m: CLS[n] for m, n in lab.items() if n in CLS}
    # 1) поток разметки: для каждой категории случайная выборка рамок (не группа, не рисунок, не крошечная)
    rnd = random.Random(0); res = collections.defaultdict(list); seen_n = collections.Counter()
    p = subprocess.Popen(["curl", "-s", "-m", "3600", "https://storage.googleapis.com/openimages/v6/oidv6-train-annotations-bbox.csv"], stdout=subprocess.PIPE, text=True)
    for i, line in enumerate(p.stdout):
        r = line.rstrip("\n").split(",")
        if len(r) < 13 or r[2] not in want or r[10] == "1" or r[11] == "1": continue
        x0, x1, y0, y1 = map(float, r[4:8])
        if x1 - x0 < 0.12 or y1 - y0 < 0.12: continue
        c = want[r[2]]; seen_n[c] += 1; item = (r[0], c, (x0, y0, x1, y1), r[9] == "1")
        lst = res[c]
        if len(lst) < 4 * CAP: lst.append(item)
        else:
            j = rnd.randrange(seen_n[c])
            if j < 4 * CAP: lst[j] = item
        if i % 2_000_000 == 0: print("строк разметки:", i, flush=True)
    # 2) по CAP фото на категорию: сначала нетронутые краем кадра, одно фото — одна рамка этой категории
    jobs = collections.defaultdict(list); count = collections.Counter()
    for c, lst in res.items():
        rnd.shuffle(lst); lst.sort(key=lambda t: t[3]); used = set()
        for iid, c_, box, trunc in lst:
            if iid in used or count[c] >= CAP: continue
            used.add(iid); count[c] += 1; jobs[iid].append((c, box))
    test_ids = set()
    for c in range(N_CLASSES):
        ids = sorted(i for i, js_ in jobs.items() if any(cc == c for cc, _ in js_))
        rnd.shuffle(ids); test_ids.update(ids[:max(30, len(ids) // 20)])
    print("фото к закачке:", len(jobs), "мало фото:", {c: count[c] for c in range(N_CLASSES) if count[c] < 200}, flush=True)

    def crop(im, box):
        W, H = im.size; x0, y0, x1, y1 = box[0] * W, box[1] * H, box[2] * W, box[3] * H
        s = max(x1 - x0, y1 - y0) * 1.15; s = min(s, W, H)
        cx = min(max((x0 + x1) / 2, s / 2), W - s / 2); cy = min(max((y0 + y1) / 2, s / 2), H - s / 2)
        return np.asarray(im.resize((SZ, SZ), Image.BILINEAR, box=(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2), reducing_gap=2.0))

    def work(item):
        iid, boxes = item
        try:
            data = subprocess.run(["curl", "-s", "-m", "60", f"https://open-images-dataset.s3.amazonaws.com/train/{iid}.jpg"], capture_output=True).stdout
            im = Image.open(io.BytesIO(data)); im.draft("RGB", (512, 512)); im = im.convert("RGB")
            out = [(crop(im, box), c) for c, box in boxes]
            for c, box in boxes:   # большой предмет: ещё и весь кадр (центр), как в чате
                if (box[2] - box[0]) * (box[3] - box[1]) > 0.3:
                    W, H = im.size; S = min(W, H)
                    out.append((np.asarray(im.resize((SZ, SZ), Image.BILINEAR, box=((W - S) / 2, (H - S) / 2, (W + S) / 2, (H + S) / 2))), c))
            return iid, out
        except Exception:
            return iid, []
    tr, te = ([], []), ([], []); done = 0
    with ThreadPoolExecutor(int(os.environ.get("THREADS", 48))) as ex:
        for iid, out in ex.map(work, jobs.items()):
            dst = te if iid in test_ids else tr
            for a, c in out: dst[0].append(a); dst[1].append(c)
            done += 1
            if done % 5000 == 0: print("скачано:", done, "/", len(jobs), flush=True)
    for name, (x, y) in (("oi_train", tr), ("oi_test", te)):
        np.savez(f"{OUT}/{name}.npz", x=np.stack(x), y=np.array(y, dtype=np.int16)); print(name, len(y), "категорий:", len(set(y)))
