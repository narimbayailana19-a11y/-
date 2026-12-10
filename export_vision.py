"""Зрение → браузер: BatchNorm вливаем в свёртки, нормировку входа делает JS, веса в int8 (своя шкала на каждый выходной канал)."""
import base64, json, sys, numpy as np, torch, torch.nn as nn
from vision import Net, Res, MEAN, STD

net = Net(); net.load_state_dict(torch.load(sys.argv[1] if len(sys.argv) > 1 else "data/vision/net.pt")); net.eval()
ops, blob, scales, biases = [], [], [], []

def conv(seq):
    c, bn = seq[0], seq[1]
    k = bn.weight / torch.sqrt(bn.running_var + bn.eps)
    w = (c.weight * k[:, None, None, None]).detach().numpy(); b = (bn.bias - bn.running_mean * k).detach().numpy()
    return w, b

def add(w, b):
    s = np.abs(w.reshape(len(w), -1)).max(1) / 127 + 1e-12
    q = np.round(w / s.reshape(-1, *[1] * (w.ndim - 1))).astype(np.int8)
    blob.append(q.tobytes()); scales.append(s.tolist()); biases.append(b.tolist())
    return len(scales) - 1

first = True
for m in net.f:
    if isinstance(m, nn.Sequential):
        w, b = conv(m)
        ops.append(["conv", add(w, b), w.shape[1], w.shape[0]])
    elif isinstance(m, Res):
        a, c = conv(m.a), conv(m.b); ops.append(["res", add(*a), add(*c), a[0].shape[0]])
    elif isinstance(m, nn.MaxPool2d): ops.append(["pool"])
    elif isinstance(m, nn.AdaptiveMaxPool2d): ops.append(["gmax"])
w = net.head.weight.detach().numpy() * 0.2; b = net.head.bias.detach().numpy() * 0.2
ops.append(["fc", add(w, b), w.shape[1], w.shape[0]])
raw = b"".join(blob)
import os
extra = {"size": int(os.environ["VSIZE"])} if os.environ.get("VSIZE") else {}
if os.environ.get("VPLAN"):   # вырезы для браузера: «доля кадра:вес,…»
    extra["plan"] = [[float(a), float(b)] for a, b in (p.split(":") for p in os.environ["VPLAN"].split(","))]
json.dump({**extra, "mean": MEAN.view(-1).tolist(), "std": STD.view(-1).tolist(), "ops": ops, "scales": scales, "biases": [[round(x, 6) for x in b] for b in biases],
           "w": base64.b64encode(raw).decode()}, open(sys.argv[2] if len(sys.argv) > 2 else "web/vision.json", "w"))
print("операций:", len(ops), "весов:", len(raw), "байт")
