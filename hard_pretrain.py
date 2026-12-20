"""AID 1 Hard: дообучение готовой модели (Normal) на больших текстах — Википедия на трёх языках, учебные статьи
FineWeb-Edu (наука, космос, физика, история), казахский веб FineWeb-2 — вперемешку со старыми диалогами,
чтобы модель набиралась знаний и не разучилась разговаривать.

Окна текста длиной CTX токенов, ошибка на каждом токене (как при обучении с нуля).
env: INIT, OUT, MIX="имя:доля,...", CTX, MICRO, ACCUM, LR, WARMUP, TIME_MIN, THREADS
имя — файл data/<имя>_train.bin (hard_wiki_ru, ru, kk, en, math…)."""
import math
import os
import time

import numpy as np
import torch

from model import GPT, Config

torch.manual_seed(int(os.environ.get("SEED", 0)))
np.random.seed(int(os.environ.get("SEED", 0)))
torch.set_num_threads(int(os.environ.get("THREADS", 4)))

INIT, OUT = os.environ["INIT"], os.environ["OUT"]
CTX = int(os.environ.get("CTX", 512))
MICRO, ACCUM = int(os.environ.get("MICRO", 4)), int(os.environ.get("ACCUM", 4))
LR, WARMUP = float(os.environ.get("LR", 1e-4)), int(os.environ.get("WARMUP", 20))
TIME_MIN = float(os.environ.get("TIME_MIN", 100))
MIX = {k: float(v) for k, v in (x.split(":") for x in os.environ["MIX"].split(","))}
STEPS_GUESS = int(os.environ.get("STEPS", 400))   # для расписания скорости обучения; обрываемся по времени

ck = torch.load(INIT, map_location="cpu")
cfg = Config(**ck["cfg"])
model = GPT(cfg)
model.load_state_dict(ck["model"])
train = {k: np.memmap(f"data/{k}_train.bin", dtype=np.uint16, mode="r") for k in MIX}
val = {k: np.memmap(f"data/{k}_val.bin", dtype=np.uint16, mode="r") for k in MIX}
p = np.array(list(MIX.values()))
p /= p.sum()
print(f"параметров {model.n_params() / 1e6:.1f} млн; окно {CTX}, пачка {MICRO}×{ACCUM}; токенов в источниках: "
      + ", ".join(f"{k} {len(v) / 1e6:.1f} млн ({MIX[k]:.2f})" for k, v in train.items()), flush=True)


def batch(split, names):
    xs, ys = [], []
    for k in names:
        d = split[k]
        i = np.random.randint(0, len(d) - CTX - 1)
        w = np.asarray(d[i:i + CTX + 1], dtype=np.int64)
        xs.append(w[:-1])
        ys.append(w[1:])
    return torch.from_numpy(np.stack(xs)), torch.from_numpy(np.stack(ys))


@torch.no_grad()
def evaluate(n=6):
    model.eval()
    res = {}
    rs = np.random.RandomState(123)   # одни и те же окна при каждой проверке
    for k in MIX:
        ls = []
        for _ in range(n):
            d = val[k]
            i = rs.randint(0, len(d) - CTX - 1)
            w = torch.from_numpy(np.asarray(d[i:i + CTX + 1], dtype=np.int64))[None]
            with torch.autocast("cpu", dtype=torch.bfloat16):
                _, l = model(w[:, :-1], w[:, 1:])
            ls.append(l.item())
        res[k] = sum(ls) / len(ls)
    model.train()
    return res


def lr_at(step):
    if step < WARMUP:
        return LR * (step + 1) / WARMUP
    q = min((step - WARMUP) / max(1, STEPS_GUESS - WARMUP), 1.0)
    return LR * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * q)))


def save():
    torch.save({"cfg": cfg.__dict__, "model": model.state_dict()}, OUT + ".tmp")
    os.replace(OUT + ".tmp", OUT)


decay = [q for q in model.parameters() if q.dim() >= 2]
no_decay = [q for q in model.parameters() if q.dim() < 2]
opt = torch.optim.AdamW([{"params": decay, "weight_decay": 0.1}, {"params": no_decay, "weight_decay": 0.0}],
                        lr=LR, betas=(0.9, 0.95))
before = evaluate()
print("до: " + ", ".join(f"{k} {v:.3f}" for k, v in before.items()), flush=True)
model.train()
t0, step, names = time.time(), 0, list(MIX)
while (time.time() - t0) / 60 < TIME_MIN:
    for g in opt.param_groups:
        g["lr"] = lr_at(step)
    opt.zero_grad(set_to_none=True)
    tot = 0.0
    for _ in range(ACCUM):
        x, y = batch(train, np.random.choice(names, MICRO, p=p))
        with torch.autocast("cpu", dtype=torch.bfloat16):
            _, loss = model(x, y)
        (loss / ACCUM).backward()
        tot += loss.item() / ACCUM
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()
    step += 1
    if step % 10 == 0:
        el = (time.time() - t0) / 60
        print(f"шаг {step} loss {tot:.3f} lr {lr_at(step):.1e} | {el:.1f} мин, {step * MICRO * ACCUM * CTX / el / 1e3:.0f} тыс. токенов/мин",
              flush=True)
    if step % 50 == 0:
        save()
save()
after = evaluate()
print("после: " + ", ".join(f"{k} {v:.3f} ({after[k] - before[k]:+.3f})" for k, v in after.items()), flush=True)
print(f"готово: {step} шагов, {step * MICRO * ACCUM * CTX / 1e6:.1f} млн токенов")
