"""Где на фото предмет, а где фон: просмотр частями + карта внимания (CAM) обученной сети зрения.
Ничего не дообучаем: сеть уже знает, какие места картинки голосуют за категорию.
python localize.py [сеть.pt]  — проверка на фото Open Images с рамками (data/vision/boxes)."""
import os, sys, numpy as np, torch, torch.nn.functional as F
from PIL import Image
from vision import Net, norm

def windows(W, H):
    """Куски кадра (x0, y0, сторона): весь кадр по короткой стороне и куски по 60% со сдвигом в половину куска."""
    S = min(W, H); out = []
    for frac in (1.0, 0.6):
        s = S * frac; step = s / 2
        xs = np.arange(0, W - s + 1e-6, step); ys = np.arange(0, H - s + 1e-6, step)
        if len(xs) == 0 or xs[-1] < W - s - 1: xs = np.append(xs, W - s)
        if len(ys) == 0 or ys[-1] < H - s - 1: ys = np.append(ys, H - s)
        out += [(x, y, s) for y in ys for x in xs]
    return out

def look(net, im, base_w=0.5):
    """→ (вероятности категорий, рамка [x0,y0,x1,y1] в долях кадра, тепловая карта 32×32 по кадру)."""
    W, H = im.size; ws = windows(W, H)
    x = torch.tensor(np.stack([np.asarray(im.resize((32, 32), Image.LANCZOS, box=(a, b, a + s, b + s))) for a, b, s in ws])).permute(0, 3, 1, 2)
    with torch.no_grad():
        f = net.f[:-2](norm(x))                                   # признаки 4×4 для каждого куска
        lg = net.head(f.amax((2, 3))) * 0.2; p = lg.softmax(1)
    big = [i for i, (_, _, s) in enumerate(ws) if s >= min(W, H) - 1]
    score = base_w * p[big].mean(0) + (1 - base_w) * p.max(0).values   # весь кадр + лучший кусок
    c = int(score.argmax())
    # карта внимания: признаки × веса головы для категории c, сложенные по кускам с весом p_c
    Wc = net.head.weight[c] * 0.2
    G = 64; heat = torch.zeros(round(G * H / max(W, H)) or 1, round(G * W / max(W, H)) or 1); gh, gw = heat.shape
    with torch.no_grad():
        cam = F.relu(torch.einsum("k,nkhw->nhw", Wc, f))
        for i, (a, b, s) in enumerate(ws):
            m = cam[i]; m = m / (m.max() + 1e-6) * p[i, c]
            x0, y0 = round(a / W * gw), round(b / H * gh); sw, sh = max(1, round(s / W * gw)), max(1, round(s / H * gh))
            heat[y0:y0 + sh, x0:x0 + sw] = torch.maximum(heat[y0:y0 + sh, x0:x0 + sw],
                F.interpolate(m[None, None], size=(sh, sw), mode="bilinear", align_corners=False)[0, 0][:heat.shape[0] - y0, :heat.shape[1] - x0])
    heat = heat / (heat.max() + 1e-6)
    ys, xs = torch.nonzero(heat >= 0.5, as_tuple=True)
    box = [xs.min().item() / gw, ys.min().item() / gh, (xs.max().item() + 1) / gw, (ys.max().item() + 1) / gh]
    return score, box, heat

def iou(a, b):
    ix = max(0, min(a[2], b[2]) - max(a[0], b[0])); iy = max(0, min(a[3], b[3]) - max(a[1], b[1])); i = ix * iy
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i)

def center_only(net, im):
    """Как раньше: только квадрат из центра (3 выреза + отражения)."""
    W, H = im.size; S = min(W, H); xs, ws = [], []
    for frac, w in ((1, 1.5), (0.8, 1), (0.6, 0.7)):
        s = S * frac; a = np.asarray(im.resize((32, 32), Image.LANCZOS, box=((W - s) / 2, (H - s) / 2, (W + s) / 2, (H + s) / 2)))
        xs += [a, a[:, ::-1]]; ws += [w, w]
    x = torch.tensor(np.stack(xs).copy()).permute(0, 3, 1, 2)
    with torch.no_grad(): return (net(norm(x)).softmax(1) * torch.tensor(ws)[:, None]).sum(0)

if __name__ == "__main__":
    torch.set_num_threads(int(os.environ.get("THREADS", 4)))
    net = Net(); net.load_state_dict(torch.load(sys.argv[1] if len(sys.argv) > 1 else "data/vision/net.pt")); net.eval()
    rows = [l.split("\t") for l in open("data/vision/boxes/eval.tsv").read().splitlines()]
    a1 = b1 = hit = hit_full = n = 0; ious = []
    for iid, name, c, ok, box in rows:
        ok = {int(v) for v in ok.split(",")}; gt = [float(v) for v in box.split(",")]
        try: im = Image.open(f"data/vision/boxes/img/{iid}.jpg").convert("RGB")
        except Exception: continue
        im.thumbnail((512, 512)); n += 1
        a1 += int(center_only(net, im).argmax()) in ok
        score, pb, _ = look(net, im); b1 += int(score.argmax()) in ok
        v = iou(pb, gt); ious.append(v); hit += v >= 0.5
        hit_full += iou([0, 0, 1, 1], gt) >= 0.5
    print(f"фото: {n}")
    print(f"узнал предмет: только центр кадра {a1}/{n} ({a1/n:.0%}) → с поиском по частям {b1}/{n} ({b1/n:.0%})")
    print(f"нашёл место (рамка совпала с человеческой, IoU≥0.5): {hit}/{n} ({hit/n:.0%}); средний IoU {np.mean(ious):.2f}; "
          f"если считать предметом весь кадр: {hit_full}/{n}")
