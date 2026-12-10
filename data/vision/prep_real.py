"""Настоящие фото для зрения: Caltech-101, Imagenette, цветы. Квадрат из центра → 40×40.
Часть снимков откладываем для честной проверки (Caltech 20% на класс; цветы — первые 60 по имени, Imagenette — вся val)."""
import os, numpy as np
SZ = int(os.environ.get("SZ", 40)); SUF = "" if SZ == 40 else str(SZ)
from PIL import Image
R = "data/vision/real"; C = f"{R}/cal/101_ObjectCategories"
# в существующие 110 категорий
OLD = {"airplanes": 100, "Motorbikes": 48, "car_side": 101, "Leopards": 42, "chair": 20, "windsor_chair": 20, "crab": 26, "crayfish": 45,
       "crocodile": 27, "crocodile_head": 27, "cup": 28, "dalmatian": 105, "dolphin": 30, "elephant": 31, "kangaroo": 38, "lamp": 40,
       "lobster": 45, "sunflower": 82, "butterfly": 14, "beaver": 4, "cellphone": 86, "ferry": 108, "ketch": 108, "schooner": 108,
       "pigeon": 102, "ibis": 102, "emu": 102, "rooster": 102,
       "n01440764": 91, "n02102040": 105, "n03417042": 109, "roses": 70, "tulips": 92, "sunflowers": 82}
NEW = ["laptop", "electric_guitar", "grand_piano", "headphone", "camera", "watch", "pizza", "strawberry", "soccer_ball", "umbrella",
       "scissors", "panda", "llama", "octopus", "starfish", "helicopter", "pyramid", "stop_sign", "wheelchair", "saxophone", "lotus",
       "bonsai", "hedgehog", "rhino", "dragonfly", "ant", "scorpion", "ceiling_fan", "chandelier", "binocular", "wrench", "stapler",
       "anchor", "Faces", "dollar_bill", "flamingo",
       "n03028079", "n03888257", "n03445777", "n03425413", "n03000684", "n02979186", "n03394916", "daisy", "dandelion"]
ALIAS = {"water_lilly": "lotus", "Faces_easy": "Faces", "flamingo_head": "flamingo"}
cls = lambda name: OLD[name] if name in OLD else 110 + NEW.index(ALIAS.get(name, name))
def load(path):
    im = Image.open(path).convert("RGB"); W, H = im.size; S = min(W, H)
    return np.asarray(im.resize((SZ, SZ), Image.LANCZOS, box=((W - S) / 2, (H - S) / 2, (W + S) / 2, (H + S) / 2)))
tr, te = ([], []), ([], [])
rnd = np.random.default_rng(0)
for name in sorted(os.listdir(C)):
    if name not in OLD and name not in NEW and name not in ALIAS: continue
    fs = sorted(x for x in os.listdir(f"{C}/{name}") if not x.startswith(".")); rnd.shuffle(fs); k = max(1, len(fs) // 5)
    for i, f in enumerate(fs):
        dst = te if i < k else tr; dst[0].append(load(f"{C}/{name}/{f}")); dst[1].append(cls(name))
for d in sorted(x for x in os.listdir(f"{R}/imagenette2-160/train") if x.startswith("n")):
    for f in sorted(x for x in os.listdir(f"{R}/imagenette2-160/train/{d}") if not x.startswith(".")):
        tr[0].append(load(f"{R}/imagenette2-160/train/{d}/{f}")); tr[1].append(cls(d))
for d in ("daisy", "dandelion", "roses", "sunflowers", "tulips"):
    fs = sorted(f for f in os.listdir(f"{R}/flower_photos/{d}") if f.endswith(".jpg"))
    for i, f in enumerate(fs):
        dst = te if i < 60 else tr; dst[0].append(load(f"{R}/flower_photos/{d}/{f}")); dst[1].append(cls(d))
for name, (x, y) in (("real" + SUF + "_train", tr), ("real" + SUF + "_test", te)):
    np.savez(f"data/vision/{name}.npz", x=np.stack(x), y=np.array(y, dtype=np.int16)); print(name, len(y), "классов:", len(set(y)))
print("всего категорий:", 110 + len(NEW))
