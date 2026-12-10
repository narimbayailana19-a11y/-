"""Зрение v2: та же свёрточная сеть с нуля, но вход 64×64 (было 32×32), сеть шире (48-96-192-384, 4,4 млн параметров)
и 238 категорий (было 156). Учится на CIFAR (растянутом до 64), настоящих фото Caltech/Imagenette/цветов, шиншиллах
и ~150 тысячах вырезов из Open Images (data/vision/prep_oi.py). Считается в bfloat16 (на этом процессоре есть AMX — в 3-4 раза быстрее).
  VWIDTH=48,96,192,384 VCLASSES=238 python vision2.py <эпох> [выход.pt]"""
import os, sys, time, numpy as np, torch, torch.nn.functional as F
os.environ.setdefault("VWIDTH", "48,96,192,384"); os.environ.setdefault("VCLASSES", "238")
from vision import Net, norm

S, PAD = 64, 4


def up(x):   # CIFAR 32×32 → 64×64 → с полями до 72×72, uint8 NHWC → NCHW
    t = torch.tensor(x).permute(0, 3, 1, 2).float()
    out = []
    for k in range(0, len(t), 5000):
        u = F.interpolate(t[k:k + 5000], size=(S, S), mode="bilinear", align_corners=False)
        out.append(F.pad(u, (PAD,) * 4, mode="reflect").round().clamp(0, 255).to(torch.uint8))
    return torch.cat(out)


def nchw(x): return torch.tensor(x).permute(0, 3, 1, 2).contiguous()


def load_all():
    """Всё в один заранее выделенный массив uint8: без лишних копий (иначе на пике памяти вдвое больше)."""
    srcs = [("real72_train", None, 300), ("chin/chin72_train", None, 300), ("oi_train", None, 0)]
    plan = []
    for f, _, rep_to in srcs:
        if f == "cifar":
            d = np.load("data/vision/train110.npz"); y = torch.tensor(d["y"]).long(); idx = torch.arange(len(y))
        else:
            d = np.load(f"data/vision/{f}.npz"); y = torch.tensor(d["y"]).long(); idx = torch.arange(len(y))
            if rep_to:   # редкие категории повторяем, чтобы за эпоху было хотя бы rep_to снимков
                idx = torch.cat([(y == c).nonzero().view(-1).repeat(max(1, int(np.ceil(rep_to / int((y == c).sum()))))) for c in y.unique()])
        plan.append((f, idx, y[idx])); del d
    n = sum(len(i) for _, i, _ in plan)
    X = torch.empty((n, 3, S + 2 * PAD, S + 2 * PAD), dtype=torch.uint8); Y = torch.cat([y for _, _, y in plan]); o = 0
    for f, idx, _ in plan:
        if f == "cifar":
            x = np.load("data/vision/train110.npz")["x"]
            for k in range(0, len(idx), 5000):
                ch = idx[k:k + 5000].numpy(); X[o + k:o + k + len(ch)] = up(x[ch])
        else:
            x = np.load(f"data/vision/{f}.npz")["x"]
            for k in range(0, len(idx), 5000):
                ch = idx[k:k + 5000].numpy(); X[o + k:o + k + len(ch)] = torch.from_numpy(x[ch]).permute(0, 3, 1, 2)
        o += len(idx); del x
    d = np.load("data/vision/train110.npz"); XC = torch.tensor(d["x"]).permute(0, 3, 1, 2).contiguous(); YC = torch.tensor(d["y"]).long()
    print("картинок:", [("cifar", len(YC))] + [(f, len(i)) for f, i, _ in plan], flush=True)
    return X, Y, XC, YC


def tests():
    out = {}
    d = np.load("data/vision/test110.npz"); out["cifar"] = (up(d["x"])[:, :, PAD:PAD + S, PAD:PAD + S], torch.tensor(d["y"]).long())
    for name, f in (("фото", "real72_test"), ("шиншилла", "chin/chin72_test"), ("open images", "oi_test")):
        d = np.load(f"data/vision/{f}.npz"); x = nchw(d["x"])[:, :, PAD:PAD + S, PAD:PAD + S].contiguous()
        out[name] = (x, torch.tensor(d["y"]).long())
    return out


def augment(x):
    n = len(x)
    i, j = np.random.randint(0, 2 * PAD + 1, 2)
    x = x[:, :, i:i + S, j:j + S].float()
    flip = torch.rand(n) < 0.5; x[flip] = x[flip].flip(3)
    # немного другой свет и цвет: как на разных камерах
    x = x * (0.75 + 0.5 * torch.rand(n, 1, 1, 1)) + (torch.rand(n, 3, 1, 1) - 0.5) * 30
    x = x.clamp(0, 255)
    for k in range(n):   # вырез 24×24: учит узнавать по части предмета
        a, b = np.random.randint(-12, S - 12, 2); x[k, :, max(a, 0):a + 24, max(b, 0):b + 24] = 0
    return x


@torch.no_grad()
def evaluate(net, X, Y, classes=None):
    net.eval(); c1 = c3 = 0
    for k in range(0, len(X), 250):
        x = norm(X[k:k + 250]).contiguous(memory_format=torch.channels_last)
        with torch.autocast("cpu", dtype=torch.bfloat16):
            l = (net(x) + net(x.flip(3))).float()
        if classes is not None: l[:, classes:] = -1e9
        t = l.topk(3, 1).indices; y = Y[k:k + 250]
        c1 += (t[:, 0] == y).sum().item(); c3 += (t == y[:, None]).any(1).sum().item()
    net.train(); return c1 / len(X), c3 / len(X)


if __name__ == "__main__":
    torch.set_num_threads(int(os.environ.get("THREADS", 2)))
    epochs = int(sys.argv[1]) if len(sys.argv) > 1 else 20; out = sys.argv[2] if len(sys.argv) > 2 else "data/vision/net2.pt"
    X, Y, XC, YC = load_all(); T = tests(); NB = len(X) + len(XC)
    per_epoch = int(os.environ.get("PER_EPOCH", 120_000))   # эпоха — случайная выборка, иначе слишком долго
    net = Net().to(memory_format=torch.channels_last); print("параметров:", sum(p.numel() for p in net.parameters()), flush=True)
    B = 128; steps = epochs * (per_epoch // B)
    opt = torch.optim.SGD(net.parameters(), lr=0.1, momentum=0.9, nesterov=True, weight_decay=5e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, float(os.environ.get("VLR", 0.2)), total_steps=steps, pct_start=0.2)
    start = 0
    if os.path.exists(out + ".ck"):   # контейнер может перезапуститься: продолжаем с последней эпохи
        ck = torch.load(out + ".ck"); net.load_state_dict(ck["net"]); opt.load_state_dict(ck["opt"]); sched.load_state_dict(ck["sched"]); start = ck["epoch"]
        print("продолжаю с эпохи", start, flush=True)
    t0 = time.time()
    for ep in range(start, epochs):
        perm = torch.randint(0, NB, (per_epoch,))
        for k in range(0, per_epoch - B + 1, B):
            idx = perm[k:k + B]; a, c = idx[idx < len(X)], idx[idx >= len(X)] - len(X)
            xb = torch.cat([X[a], up(XC[c].permute(0, 2, 3, 1).numpy())]) if len(c) else X[a]
            x = norm(augment(xb)).contiguous(memory_format=torch.channels_last); y = torch.cat([Y[a], YC[c]])
            with torch.autocast("cpu", dtype=torch.bfloat16):
                loss = F.cross_entropy(net(x).float(), y, label_smoothing=0.1)
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        res = " | ".join(f"{n} {a:.3f}/{b:.3f}" for n, (a, b) in ((n, evaluate(net, *T[n])) for n in T))
        print(f"эпоха {ep + 1}/{epochs} loss {loss.item():.3f} | {res} | {(time.time() - t0) / 60:.0f} мин", flush=True)
        torch.save(net.state_dict(), out)
        torch.save({"net": net.state_dict(), "opt": opt.state_dict(), "sched": sched.state_dict(), "epoch": ep + 1}, out + ".ck")
