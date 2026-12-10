"""Сравнение зрения: старая сеть (32×32, 156 категорий) и новая (64×64, 238 категорий) на одних и тех же снимках.
  python eval_vision2.py [старая.pt] [новая.pt]
1) настоящие фото не из обучения (eval_real: цветы и Imagenette, 360 шт.) — вырезы как в браузере;
2) отложенные фото Caltech и цветов; 3) CIFAR; 4) «загромождённые» кадры Open Images (450, весь кадр);
5) отложенные вырезы Open Images (по старым категориям — для сравнения, по всем — для новой); 6) шиншиллы."""
import os, sys, numpy as np, torch, torch.nn.functional as F, importlib
from PIL import Image
torch.set_num_threads(int(os.environ.get("THREADS", 2)))
import vision


def make(path, width, classes):
    os.environ["VWIDTH"], os.environ["VCLASSES"] = width, str(classes)
    importlib.reload(vision); n = vision.Net(); n.load_state_dict(torch.load(path)); n.eval(); return n


OLD = make(sys.argv[1] if len(sys.argv) > 1 else "data/vision/net.pt", "32,64,128,256", 156)
NEW = make(sys.argv[2] if len(sys.argv) > 2 else "data/vision/net2.pt", os.environ.get("NEW_WIDTH", "48,96,192,384"), 238)
CROPS = [(1, 1.5), (0.8, 1), (0.6, 0.7)]


def probs(net, x, S):
    x = vision.norm(x)
    with torch.no_grad():
        return net(x).softmax(1)


def crops(im, S, plan=CROPS):
    W, H = im.size; m = min(W, H); out = []
    for frac, w in plan:
        s = m * frac; box = ((W - s) / 2, (H - s) / 2, (W + s) / 2, (H + s) / 2)
        a = np.asarray(im.resize((S, S), Image.LANCZOS, box=box)); out += [(a, w), (a[:, ::-1], w)]
    return out


def look(net, im, S, n_cls):
    cs = crops(im, S)
    x = torch.tensor(np.stack([a for a, _ in cs]).copy()).permute(0, 3, 1, 2); w = torch.tensor([w for _, w in cs])
    p = (probs(net, x, S) * w[:, None]).sum(0)[:n_cls]
    return p.topk(3).indices.tolist()


def score(ok, t): return t[0] in ok, bool(set(t) & ok)


res = {}
# 1) eval_real
R = "data/vision/real"
SETS = {"розы": (f"{R}/flower_photos/roses", {70}), "подсолнухи": (f"{R}/flower_photos/sunflowers", {82}),
        "тюльпаны": (f"{R}/flower_photos/tulips", {92}), "собаки": (f"{R}/imagenette2-160/val/n02102040", {105}),
        "грузовики": (f"{R}/imagenette2-160/val/n03417042", {58, 109}), "рыбы": (f"{R}/imagenette2-160/val/n01440764", {1, 32, 91})}
a = np.zeros((2, 2)); n = 0
for name, (d, ok) in SETS.items():
    for f in sorted(os.listdir(d))[:60]:
        im = Image.open(f"{d}/{f}").convert("RGB"); n += 1
        a[0] += score(ok, look(OLD, im, 32, 156)); a[1] += score(ok, look(NEW, im, 64, 238))
res["настоящие фото (360)"] = (a, n)
# 4) Open Images, весь кадр
a = np.zeros((2, 2)); n = 0
for line in open("data/vision/boxes/eval.tsv"):
    iid, nm, c, alt, box = line.rstrip("\n").split("\t"); ok = set(map(int, alt.split(",")))
    im = Image.open(f"data/vision/boxes/img/{iid}.jpg").convert("RGB"); n += 1
    a[0] += score(ok, look(OLD, im, 32, 156)); a[1] += score(ok, look(NEW, im, 64, 238))
res["Open Images, весь кадр (450)"] = (a, n)


def arr(name, S, crop):   # npz → центр S×S
    d = np.load(f"data/vision/{name}.npz"); x = torch.tensor(d["x"]).permute(0, 3, 1, 2)
    o = (x.shape[-1] - S) // 2
    return x[:, :, o:o + S, o:o + S].contiguous(), torch.tensor(d["y"]).long()


def acc(net, x, y, n_cls):
    c1 = c3 = 0
    for k in range(0, len(x), 250):
        xx = vision.norm(x[k:k + 250])
        with torch.no_grad(): l = (net(xx) + net(xx.flip(3)))[:, :n_cls]
        t = l.topk(3, 1).indices; yy = y[k:k + 250]
        c1 += (t[:, 0] == yy).sum().item(); c3 += (t == yy[:, None]).any(1).sum().item()
    return np.array([c1, c3])


def up(x, S):
    return F.interpolate(x.float(), size=(S, S), mode="bilinear", align_corners=False).round().clamp(0, 255).to(torch.uint8)


# 2) Caltech и цветы
xo, yo = arr("real_test", 32, True); xn, yn = arr("real72_test", 64, True)
res["отложенные Caltech и цветы"] = (np.stack([acc(OLD, xo, yo, 156), acc(NEW, xn, yn, 238)]), len(yo))
# 3) CIFAR
d = np.load("data/vision/test110.npz"); x = torch.tensor(d["x"]).permute(0, 3, 1, 2).contiguous(); y = torch.tensor(d["y"]).long()
res["CIFAR (10 000)"] = (np.stack([acc(OLD, x, y, 156), acc(NEW, up(x, 64), y, 238)]), len(y))
# 5) вырезы Open Images: старые категории
x, y = arr("oi_test", 64, True); keep = y < 156
xs = up(x[keep], 32)
res["вырезы Open Images, старые категории"] = (np.stack([acc(OLD, xs, y[keep], 156), acc(NEW, x[keep], y[keep], 238)]), int(keep.sum()))
res["вырезы Open Images, новые категории (только новая)"] = (np.stack([np.zeros(2), acc(NEW, x[~keep], y[~keep], 238)]), int((~keep).sum()))
# 6) шиншилла
xo, yo = arr("chin/chin_test", 32, True); xn, yn = arr("chin/chin72_test", 64, True)
res["шиншиллы"] = (np.stack([acc(OLD, xo, yo, 156), acc(NEW, xn, yn, 238)]), len(yo))

print(f"{'проверка':45s} {'старая top1/top3':>20s} {'новая top1/top3':>20s}")
for k, (a, n) in res.items():
    f = lambda r: f"{r[0] / n:.1%} / {r[1] / n:.1%}"
    print(f"{k:45s} {f(a[0]):>20s} {f(a[1]):>20s}   (n={n})")
