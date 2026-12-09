"""
Шаг 4. Обучение.

Модель читает куски диалогов и учится предсказывать следующий токен.
Ошибка (loss) = насколько модель «удивлена» правильным ответом.
Градиентный спуск (AdamW) понемногу подкручивает все 16 млн весов, чтобы ошибка падала.
"""
import math
import os
import sys
import time

import numpy as np
import torch

from model import GPT, Config
from tokenizer import BPETokenizer, SEP, EOD, PAD, UNK, TXT

torch.manual_seed(42)
torch.set_num_threads(int(os.environ.get("THREADS", 4)))

STEPS = int(sys.argv[1]) if len(sys.argv) > 1 else 11000
BATCH = int(os.environ.get("BATCH", 64))
LR = float(os.environ.get("LR", 1.5e-3))
WARMUP = int(os.environ.get("WARMUP", 400))
STEP0 = int(os.environ.get("STEP0", 0))  # для лога: сколько шагов уже было
INIT = os.environ.get("INIT")  # продолжить обучение с готовой модели (её размер берём из файла)
cfg = Config(**torch.load(INIT, map_location="cpu")["cfg"]) if INIT else Config(vocab_size=8192, ctx=128, d=384, n_layers=8, n_heads=6)

# три языка; доля каждого в обучающих пачках
LANGS = {"ru": 0.37, "en": 0.275, "kk": 0.275, "math": 0.08}   # math: примеры из math_data.py
train = {k: np.fromfile(f"data/{k}_train.bin", dtype=np.uint16) for k in LANGS}
val = {k: np.fromfile(f"data/{k}_val.bin", dtype=np.uint16) for k in LANGS}
tok = BPETokenizer.load("data/tokenizer.json")


def batch(split, lang=None):
    langs = [lang] * BATCH if lang else np.random.choice(list(LANGS), BATCH, p=list(LANGS.values()))
    xs, ys = [], []
    for lg in langs:
        data = split[lg]
        i = np.random.randint(0, len(data) - cfg.ctx - 1)
        xs.append(data[i:i + cfg.ctx])
        ys.append(data[i + 1:i + 1 + cfg.ctx])
    return torch.from_numpy(np.stack(xs).astype(np.int64)), torch.from_numpy(np.stack(ys).astype(np.int64))


model = GPT(cfg)
if INIT:
    model.load_state_dict(torch.load(INIT, map_location="cpu")["model"])
    print("продолжаем с", INIT)
print(f"параметров: {model.n_params() / 1e6:.1f} млн, токенов: " + ", ".join(f"{k} {len(v):,}" for k, v in train.items()))

decay = [p for p in model.parameters() if p.dim() >= 2]
no_decay = [p for p in model.parameters() if p.dim() < 2]
opt = torch.optim.AdamW([{"params": decay, "weight_decay": 0.1},
                         {"params": no_decay, "weight_decay": 0.0}], lr=LR, betas=(0.9, 0.95))


def lr_at(step):
    if step < WARMUP:
        return LR * step / WARMUP
    p = (step - WARMUP) / max(1, STEPS - WARMUP)
    return LR * (0.08 + 0.92 * 0.5 * (1 + math.cos(math.pi * p)))


@torch.no_grad()
def evaluate():
    model.eval()
    res = {}
    for lg in LANGS:
        losses = []
        for _ in range(8):
            x, y = batch(val, lg)
            with torch.autocast("cpu", dtype=torch.bfloat16):
                _, l = model(x, y)
            losses.append(l.item())
        res[lg] = sum(losses) / len(losses)
    model.train()
    return res


def sample(prompt):
    ids = [EOD, SEP] + tok.encode(" " + prompt) + [SEP]
    out = model.generate(ids, max_new=40, stop_ids=(SEP, EOD), ban_ids=(PAD, UNK, TXT))
    model.train()
    return tok.decode(out).strip()


def save(path="data/model.pt"):
    torch.save({"cfg": cfg.__dict__, "model": model.state_dict()}, path)


t0 = time.time()
log = open("data/train_log.txt", "a")
for step in range(1, STEPS + 1):
    for g in opt.param_groups:
        g["lr"] = lr_at(step)
    x, y = batch(train)
    with torch.autocast("cpu", dtype=torch.bfloat16):
        _, loss = model(x, y)
    opt.zero_grad(set_to_none=True)
    loss.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()

    if step % 50 == 0:
        el = time.time() - t0
        msg = (f"шаг {step}/{STEPS} loss {loss.item():.3f} lr {lr_at(step):.2e} "
               f"| {el / 60:.1f} мин, осталось ~{el / step * (STEPS - step) / 60:.0f} мин")
        print(msg, flush=True)
    if step % 100 == 0:   # контейнер может перезапуститься: сохраняемся почаще
        save()
    if step % 500 == 0 or step == STEPS:
        res = evaluate()
        vl = sum(res.values()) / len(res)
        msg = f"=== шаг {STEP0 + step}: val loss {vl:.3f} (" + ", ".join(f"{k} {v:.3f}" for k, v in res.items()) + ")"
        print(msg, flush=True)
        log.write(msg + "\n")
        for p in ["Сколько будет 23 плюс 45?", "17 қосу 8 неше болады?", "What is 7 times 8?", "Привет! Как дела?", "Что ты делаешь вечером?", "Сәлем! Қалың қалай?", "Бүгін не істейсің?", "Hi! How are you?", "What are you doing tonight?"]:
            s = f"   > {p}\n   < {sample(p)}"
            print(s, flush=True)
            log.write(s + "\n")
        log.flush()
        save()
print("готово")
