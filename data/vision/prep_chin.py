"""Шиншилла (категория 155): фото из iNaturalist (питомцы) и Open Images, отобраны вручную.
Тест — целые наблюдения (одно животное не попадает и в обучение, и в проверку)."""
import os, numpy as np
SZ = int(os.environ.get("SZ", 40)); SUF = "" if SZ == 40 else str(SZ)
from PIL import Image
D = "data/vision/chin"
inat = sorted(os.listdir(f"{D}/inat"))
BAD_INAT = {0, 1, 2, 9, 10, 31, 32, 33, 34, 35, 36, 38, 49, 58, 62, 63, 67, 86}   # размыто, табличка, мёртвый зверёк, пустая клетка
GOOD_OI = {11, 15, 20, 21, 22, 25, 26, 27, 30, 34, 40, 42, 45, 46, 48, 50}           # из Open Images: остальное — хомяки, кролики, крысы
oi = sorted(os.listdir(f"{D}/img"))
obs = {}
for line in open(f"{D}/inat_photos.tsv").read().splitlines()[1:]:
    p = line.split("\t"); obs[f"{p[1]}.{p[4]}"] = p[2]
rnd = np.random.default_rng(7)
groups = sorted({obs[f] for i, f in enumerate(inat) if i not in BAD_INAT}); rnd.shuffle(groups)
test_obs = set(groups[:len(groups) // 5])
def load(path):
    im = Image.open(path).convert("RGB"); W, H = im.size; S = min(W, H)
    return np.asarray(im.resize((SZ, SZ), Image.LANCZOS, box=((W - S) / 2, (H - S) / 2, (W + S) / 2, (H + S) / 2)))
tr, te = [], []
for i, f in enumerate(inat):
    if i in BAD_INAT: continue
    (te if obs[f] in test_obs else tr).append(load(f"{D}/inat/{f}"))
oi_good = [f for i, f in enumerate(oi) if i in GOOD_OI]; rnd.shuffle(oi_good)
for k, f in enumerate(oi_good): (te if k < 4 else tr).append(load(f"{D}/img/{f}"))
np.savez(f"{D}/chin{SUF}_train.npz", x=np.stack(tr), y=np.full(len(tr), 155, dtype=np.int16))
np.savez(f"{D}/chin{SUF}_test.npz", x=np.stack(te), y=np.full(len(te), 155, dtype=np.int16))
print("обучение:", len(tr), "проверка:", len(te))
