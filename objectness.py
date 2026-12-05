"""«Где предмет, а где фон»: маленькая сеть с нуля. Вход — весь кадр 64×64, выход — карта 16×16:
в каждой клетке вероятность, что там предмет (а не фон). Учится на фото Open Images с рамками, которые обвели люди.
python objectness.py prep | train ЭПОХ | eval"""
import os, sys, time, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from vision import cbr, Res, MEAN, STD
D = "data/vision/boxes"

class ObjNet(nn.Module):
    def __init__(s):
        super().__init__()
        s.f = nn.Sequential(cbr(3, 32), nn.MaxPool2d(2), cbr(32, 64), Res(64), nn.MaxPool2d(2), cbr(64, 128), cbr(128, 128))
        s.ctx = nn.Linear(128, 128)          # «что вообще на кадре» — подсказка каждой клетке
        s.out = nn.Conv2d(256, 1, 1)
    def forward(s, x):
        f = s.f(x); g = F.relu(s.ctx(f.mean((2, 3))))[:, :, None, None].expand_as(f)
        return s.out(torch.cat([f, g], 1))[:, 0]   # логиты 16×16

def norm(x): return (x.float() / 255 - MEAN) / STD

def masks(boxes, x0, y0, s, flip, G=16):
    """Доля клетки сетки G×G внутри рамок (вырез [x0,x0+s]×[y0,y0+s] в долях кадра)."""
    m = np.zeros((G, G), np.float32); c = (np.arange(G) + 0.5) / G
    for b in boxes:
        bx0, by0, bx1, by1 = [(v - o) / s for v, o in zip(b, (x0, y0, x0, y0))]
        if flip: bx0, bx1 = 1 - bx1, 1 - bx0
        # мягкая граница: доля перекрытия клетки
        ox = np.clip(np.minimum(bx1, (np.arange(G) + 1) / G) - np.maximum(bx0, np.arange(G) / G), 0, None) * G
        oy = np.clip(np.minimum(by1, (np.arange(G) + 1) / G) - np.maximum(by0, np.arange(G) / G), 0, None) * G
        m = np.maximum(m, oy[:, None] * ox[None, :])
    return m

def load_sq(path, size):
    from PIL import Image
    return np.asarray(Image.open(path).convert("RGB").resize((size, size), Image.BILINEAR))

if __name__ == "__main__":
    torch.set_num_threads(int(os.environ.get("THREADS", 4)))
    cmd = sys.argv[1]
    if cmd == "prep":   # весь кадр, сжатый в квадрат 72×72 (немного запаса для случайных вырезов)
        X, B = [], []
        for line in open(f"{D}/train_sel.tsv"):
            iid, bs = line.rstrip("\n").split("\t")
            try: X.append(load_sq(f"{D}/timg/{iid}.jpg", 72))
            except Exception: continue
            B.append(bs)
        np.savez(f"{D}/obj_train.npz", x=np.stack(X), b=np.array(B)); print("фото:", len(X))
    elif cmd == "train":
        epochs = int(sys.argv[2]); d = np.load(f"{D}/obj_train.npz")
        X = torch.tensor(d["x"]).permute(0, 3, 1, 2).contiguous(); BX = [[tuple(map(float, b.split(","))) for b in s.split(";")] for s in d["b"]]
        net = ObjNet(); print("параметров:", sum(p.numel() for p in net.parameters()))
        Bt = 64; steps = epochs * (len(X) // Bt)
        opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-4)
        sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=steps, pct_start=0.2)
        t0 = time.time(); rnd = np.random.default_rng(0)
        for ep in range(epochs):
            perm = torch.randperm(len(X)); tot = 0
            for k in range(0, len(X) - Bt + 1, Bt):
                idx = perm[k:k + Bt]; xs, ms = [], []
                for i in idx.tolist():
                    s = rnd.uniform(0.75, 1.0); x0, y0 = rnd.uniform(0, 1 - s, 2); flip = rnd.random() < 0.5
                    a, b, w = int(x0 * 72), int(y0 * 72), max(8, int(s * 72))
                    im = X[i:i + 1, :, b:b + w, a:a + w].float()
                    im = F.interpolate(im, size=(64, 64), mode="bilinear", align_corners=False)[0]
                    if flip: im = im.flip(2)
                    im = im * rnd.uniform(0.75, 1.25) + rnd.uniform(-20, 20)   # яркость
                    xs.append(im.clamp(0, 255)); ms.append(masks(BX[i], a / 72, b / 72, w / 72, flip))
                x = norm(torch.stack(xs)); m = torch.tensor(np.stack(ms))
                lg = net(x); p = lg.sigmoid()
                loss = F.binary_cross_entropy_with_logits(lg, m) + (1 - (2 * (p * m).sum((1, 2)) + 1) / (p.sum((1, 2)) + m.sum((1, 2)) + 1)).mean()
                opt.zero_grad(); loss.backward(); opt.step(); sched.step(); tot += loss.item()
            print(f"эпоха {ep + 1}/{epochs} loss {tot / (len(X) // Bt):.3f} | {(time.time() - t0) / 60:.0f} мин", flush=True)
            torch.save(net.state_dict(), f"{D}/objnet.pt")

def largest_box(p, thr):
    """Рамка самого крупного связного пятна «предмет» на карте (в долях кадра)."""
    G = p.shape[0]; on = p >= thr; seen = np.zeros_like(on); best = None
    for i in range(G):
        for j in range(G):
            if on[i, j] and not seen[i, j]:
                st = [(i, j)]; seen[i, j] = True; cells = []
                while st:
                    a, b = st.pop(); cells.append((a, b))
                    for da, db in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        u, v = a + da, b + db
                        if 0 <= u < G and 0 <= v < G and on[u, v] and not seen[u, v]: seen[u, v] = True; st.append((u, v))
                mass = sum(p[a, b] for a, b in cells)
                if best is None or mass > best[0]: best = (mass, cells)
    if best is None: return [0.2, 0.2, 0.8, 0.8]
    ys = [a for a, _ in best[1]]; xs = [b for _, b in best[1]]
    return [min(xs) / G, min(ys) / G, (max(xs) + 1) / G, (max(ys) + 1) / G]

def objmap(net, im):
    x = norm(torch.tensor(np.asarray(im.convert("RGB").resize((64, 64), 2)))[None].permute(0, 3, 1, 2))
    with torch.no_grad(): return ((net(x).sigmoid() + net(x.flip(3)).sigmoid().flip(2)) / 2)[0].numpy()

if __name__ == "__main__" and sys.argv[1] == "eval":
    from PIL import Image
    import localize as L
    from vision import Net
    net = ObjNet(); net.load_state_dict(torch.load(f"{D}/objnet.pt")); net.eval()
    cls = Net(); cls.load_state_dict(torch.load("data/vision/net.pt")); cls.eval()
    rows = [l.split("\t") for l in open(f"{D}/eval.tsv").read().splitlines()]
    res = {t: 0 for t in (0.5, 0.6, 0.7, 0.8)}; ious = []; a_full = a_crop = a_mix = n = 0
    for iid, name, c, ok, box in rows:
        ok = {int(v) for v in ok.split(",")}; gt = [float(v) for v in box.split(",")]
        try: im = Image.open(f"{D}/img/{iid}.jpg").convert("RGB")
        except Exception: continue
        im.thumbnail((512, 512)); n += 1; p = objmap(net, im)
        for t in res: res[t] += L.iou(largest_box(p, t), gt) >= 0.5
        pb = largest_box(p, 0.5); ious.append(L.iou(pb, gt))
        # узнаём предмет: вырез вокруг найденного места (квадрат с запасом) + весь кадр
        W, H = im.size; cx, cy = (pb[0] + pb[2]) / 2 * W, (pb[1] + pb[3]) / 2 * H
        s = min(max((pb[2] - pb[0]) * W, (pb[3] - pb[1]) * H) * 1.25, max(W, H)); s = max(s, 0.25 * min(W, H))
        crop = im.crop((int(cx - s / 2), int(cy - s / 2), int(cx + s / 2), int(cy + s / 2)))
        pf = L.center_only(cls, im); pc = L.center_only(cls, crop)
        a_full += int(pf.argmax()) in ok; a_crop += int(pc.argmax()) in ok; a_mix += int((pf + pc).argmax()) in ok
    print(f"фото {n}; рамка совпала (IoU≥0.5) при пороге:", {t: f"{v} ({v/n:.0%})" for t, v in res.items()}, f"средний IoU {np.mean(ious):.2f}")
    print(f"узнал предмет: весь кадр {a_full} ({a_full/n:.0%}), вырез вокруг предмета {a_crop} ({a_crop/n:.0%}), вместе {a_mix} ({a_mix/n:.0%})")

if __name__ == "__main__" and sys.argv[1] == "export":
    import base64, json
    net = ObjNet(); net.load_state_dict(torch.load(f"{D}/objnet.pt")); net.eval()
    ops, blob, scales, biases = [], [], [], []
    def fold(seq):
        c, bn = seq[0], seq[1]; k = bn.weight / torch.sqrt(bn.running_var + bn.eps)
        return (c.weight * k[:, None, None, None]).detach().numpy(), (bn.bias - bn.running_mean * k).detach().numpy()
    def add(w, b):
        s = np.abs(w.reshape(len(w), -1)).max(1) / 127 + 1e-12
        blob.append(np.round(w / s.reshape(-1, *[1] * (w.ndim - 1))).astype(np.int8).tobytes()); scales.append(s.tolist()); biases.append(b.tolist())
        return len(scales) - 1
    for m in net.f:
        if isinstance(m, nn.Sequential): w, b = fold(m); ops.append(["conv", add(w, b), w.shape[1], w.shape[0]])
        elif isinstance(m, Res): a, c = fold(m.a), fold(m.b); ops.append(["res", add(*a), add(*c), a[0].shape[0]])
        elif isinstance(m, nn.MaxPool2d): ops.append(["pool"])
    ctx = add(net.ctx.weight.detach().numpy(), net.ctx.bias.detach().numpy())
    out = add(net.out.weight.detach().numpy()[:, :, 0, 0], net.out.bias.detach().numpy())
    json.dump({"mean": MEAN.view(-1).tolist(), "std": STD.view(-1).tolist(), "ops": ops, "ctx": ctx, "out": out, "size": 64,
               "scales": scales, "biases": [[round(x, 6) for x in b] for b in biases], "w": base64.b64encode(b"".join(blob)).decode()},
              open("web/objmap.json", "w"))
    print("весов:", sum(len(b) for b in blob), "байт")
