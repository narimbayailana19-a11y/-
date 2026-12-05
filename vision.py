"""Зрение Аида: свёрточная сеть с нуля на CIFAR-100 + CIFAR-10 (110 категорий)."""
import os, sys, time, math, numpy as np, torch, torch.nn as nn, torch.nn.functional as F

def cbr(i, o): return nn.Sequential(nn.Conv2d(i, o, 3, padding=1, bias=False), nn.BatchNorm2d(o), nn.ReLU())

class Res(nn.Module):
    def __init__(s, c): super().__init__(); s.a, s.b = cbr(c, c), cbr(c, c)
    def forward(s, x): return x + s.b(s.a(x))

class Net(nn.Module):
    def __init__(s, w=(32, 64, 128, 256), n=110):
        w = tuple(int(x) for x in os.environ.get("VWIDTH", ",".join(map(str, w))).split(",")); n = int(os.environ.get("VCLASSES", n))
        super().__init__()
        s.f = nn.Sequential(cbr(3, w[0]), nn.MaxPool2d(2), cbr(w[0], w[1]), Res(w[1]), nn.MaxPool2d(2),
                            cbr(w[1], w[2]), Res(w[2]), nn.MaxPool2d(2),
                            cbr(w[2], w[3]), Res(w[3]), nn.AdaptiveMaxPool2d(1), nn.Flatten())
        s.head = nn.Linear(w[3], n)
    def forward(s, x): return s.head(s.f(x)) * 0.2

MEAN = torch.tensor([0.507, 0.487, 0.441]).view(1, 3, 1, 1); STD = torch.tensor([0.267, 0.256, 0.276]).view(1, 3, 1, 1)
def norm(x): return (x.float() / 255 - MEAN) / STD

def augment(x):
    n = len(x)
    if x.shape[-1] == 32: x = F.pad(x, (4, 4, 4, 4), mode="reflect")   # CIFAR 32 → 40, настоящие фото уже 40
    i, j = np.random.randint(0, 9, 2)
    x = x[:, :, i:i + 32, j:j + 32]
    flip = torch.rand(n) < 0.5; x[flip] = x[flip].flip(3)
    # cutout 12x12
    for k in range(n):
        a, b = np.random.randint(-6, 26, 2); x[k, :, max(a, 0):a + 12, max(b, 0):b + 12] = 0
    return x

def evaluate(net, X, Y):
    net.eval(); c1 = c3 = 0
    with torch.no_grad():
        for k in range(0, len(X), 500):
            x = norm(X[k:k + 500]); l = net(x) + net(x.flip(3))
            t = l.topk(3, 1).indices; y = Y[k:k + 500]
            c1 += (t[:, 0] == y).sum().item(); c3 += (t == y[:, None]).any(1).sum().item()
    net.train(); return c1 / len(X), c3 / len(X)

if __name__ == "__main__":
    torch.set_num_threads(int(os.environ.get("THREADS", 1)))
    epochs = int(sys.argv[1]) if len(sys.argv) > 1 else 30
    d = np.load("data/vision/train110.npz"); X = torch.tensor(d["x"]).permute(0, 3, 1, 2).contiguous(); Y = torch.tensor(d["y"]).long()
    X = F.pad(X.float(), (4, 4, 4, 4), mode="reflect").to(torch.uint8)
    REAL = os.environ.get("REAL")
    if REAL:   # настоящие фото 40×40; редкие категории повторяем, чтобы в эпохе было хотя бы 300 снимков
        d = np.load("data/vision/real_train.npz"); RX = torch.tensor(d["x"]).permute(0, 3, 1, 2).contiguous(); RY = torch.tensor(d["y"]).long()
        for extra in filter(None, os.environ.get("EXTRA", "").split(",")):   # дополнительные категории, например шиншилла
            d = np.load(f"data/vision/{extra}_train.npz")
            RX = torch.cat([RX, torch.tensor(d["x"]).permute(0, 3, 1, 2)]); RY = torch.cat([RY, torch.tensor(d["y"]).long()])
        idx = []
        for c in RY.unique():
            k = (RY == c).nonzero().view(-1); want = int(os.environ.get("EXTRA_N", 300)) if c >= 155 else 300
            rep = max(1, int(np.ceil(want / len(k)))); idx.append(k.repeat(rep))
        idx = torch.cat(idx); X = torch.cat([X, RX[idx]]); Y = torch.cat([Y, RY[idx]])
        d = np.load("data/vision/real_test.npz"); RTX = torch.tensor(d["x"][:, 4:36, 4:36]).permute(0, 3, 1, 2).contiguous(); RTY = torch.tensor(d["y"]).long()
    print("картинок в эпохе:", len(X))
    d = np.load("data/vision/test110.npz"); TX = torch.tensor(d["x"]).permute(0, 3, 1, 2).contiguous(); TY = torch.tensor(d["y"]).long()
    net = Net(); print("параметров:", sum(p.numel() for p in net.parameters()))
    if os.environ.get("VINIT"):   # свёртки берём из обученной сети, новую голову учим с нуля
        sd = torch.load(os.environ["VINIT"]); own = net.state_dict()
        for k, v in sd.items():
            if own[k].shape == v.shape: own[k] = v
            elif k.startswith("head."):   # голова стала шире: старые категории сохраняем, новые учим с нуля
                own[k][:len(v)] = v
        net.load_state_dict(own)
    B = 128; steps = epochs * (len(X) // B); lim = int(os.environ.get("LIMIT", 0))
    VLR = float(os.environ.get("VLR", 0.2))
    opt = torch.optim.SGD(net.parameters(), lr=0.1, momentum=0.9, nesterov=True, weight_decay=5e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, VLR, total_steps=steps, pct_start=0.25)
    t0 = time.time(); s = 0
    for ep in range(epochs):
        perm = torch.randperm(len(X))
        for k in range(0, len(X) - B + 1, B):
            idx = perm[k:k + B]; x = norm(augment(X[idx].clone())); y = Y[idx]
            loss = F.cross_entropy(net(x), y, label_smoothing=0.1)
            opt.zero_grad(); loss.backward(); opt.step(); sched.step(); s += 1
            if lim and s == lim: print(f"{lim} шагов: {time.time()-t0:.1f} с, эпоха ≈ {(time.time()-t0)/lim*len(X)/B/60:.1f} мин"); sys.exit()
        a1, a3 = evaluate(net, TX, TY)
        extra = " | фото top1 {:.3f} top3 {:.3f}".format(*evaluate(net, RTX, RTY)) if REAL else ""
        for e in filter(None, os.environ.get("EXTRA", "").split(",")):
            d = np.load(f"data/vision/{e}_test.npz"); ex = torch.tensor(d["x"][:, 4:36, 4:36]).permute(0, 3, 1, 2).contiguous()
            extra += " | {} top1 {:.3f} top3 {:.3f}".format(e, *evaluate(net, ex, torch.tensor(d["y"]).long()))
        print(f"эпоха {ep+1}/{epochs} loss {loss.item():.3f} top1 {a1:.3f} top3 {a3:.3f}{extra} | {(time.time()-t0)/60:.0f} мин", flush=True)
        torch.save(net.state_dict(), os.environ.get("VOUT", "data/vision/net.pt"))
