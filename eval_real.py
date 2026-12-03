"""Зрение на настоящих фотографиях (не из обучения): цветы и Imagenette. Те же вырезы, что в браузере."""
import os, sys, numpy as np, torch
from PIL import Image
from vision import Net, norm
torch.set_num_threads(int(os.environ.get("THREADS", 1)))
net = Net(); net.load_state_dict(torch.load(sys.argv[1] if len(sys.argv) > 1 else "data/vision/net.pt")); net.eval()
R = "data/vision/real"
SETS = {"розы": (f"{R}/flower_photos/roses", {70}), "подсолнухи": (f"{R}/flower_photos/sunflowers", {82}),
        "тюльпаны": (f"{R}/flower_photos/tulips", {92}), "собаки": (f"{R}/imagenette2-160/val/n02102040", {105}),
        "грузовики": (f"{R}/imagenette2-160/val/n03417042", {58, 109}), "рыбы": (f"{R}/imagenette2-160/val/n01440764", {1, 32, 91})}
def crops(im):
    W, H = im.size; S = min(W, H); out = []
    for frac, w in ((1, 1.5), (0.8, 1), (0.6, 0.7)):
        s = S * frac; box = ((W - s) / 2, (H - s) / 2, (W + s) / 2, (H + s) / 2)
        a = np.asarray(im.resize((32, 32), Image.LANCZOS, box=box))
        out += [(a, w), (a[:, ::-1], w)]
    return out
T1 = T3 = N = 0
for name, (d, ok) in SETS.items():
    fs = sorted(os.listdir(d))[:60]; c1 = c3 = 0
    for f in fs:
        cs = crops(Image.open(f"{d}/{f}").convert("RGB"))
        x = torch.tensor(np.stack([a for a, _ in cs]).copy()).permute(0, 3, 1, 2); w = torch.tensor([w for _, w in cs])
        with torch.no_grad(): p = (net(norm(x)).softmax(1) * w[:, None]).sum(0)
        t = p.topk(3).indices.tolist(); c1 += t[0] in ok; c3 += bool(set(t) & ok)
    print(f"{name}: top1 {c1}/{len(fs)}, top3 {c3}/{len(fs)}"); T1 += c1; T3 += c3; N += len(fs)
print(f"ИТОГО настоящие фото: top1 {T1}/{N} ({T1/N:.0%}), top3 {T3}/{N} ({T3/N:.0%})")
