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
import torch.nn.functional as F

from model import GPT, Config

torch.manual_seed(int(os.environ.get("SEED", 0)))
np.random.seed(int(os.environ.get("SEED", 0)))
torch.set_num_threads(int(os.environ.get("THREADS", 4)))
DEV = "cuda" if torch.cuda.is_available() else "cpu"
# видеокарта: float16 со скейлером (T4 и P100 не умеют bfloat16); процессор: bfloat16
AMP = torch.float16 if DEV == "cuda" else torch.bfloat16
ON_SAVE = os.environ.get("ON_SAVE")   # команда после каждого сохранения (Kaggle: отправить модель на GitHub)
SAVE_MIN = float(os.environ.get("SAVE_MIN", 0))   # сохраняться каждые столько минут (0 — каждые 50 шагов)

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
model.load_state_dict({k: v.float() for k, v in ck["model"].items()})
model.to(DEV)
# две видеокарты (Kaggle T4 x2): пачка делится пополам между ними
fwd = torch.nn.DataParallel(model) if DEV == "cuda" and torch.cuda.device_count() > 1 else model
if fwd is not model:
    print(f"видеокарт: {torch.cuda.device_count()}", flush=True)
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
    return torch.from_numpy(np.stack(xs)).to(DEV), torch.from_numpy(np.stack(ys)).to(DEV)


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
            w = torch.from_numpy(np.asarray(d[i:i + CTX + 1], dtype=np.int64))[None].to(DEV)
            with torch.autocast(DEV, dtype=AMP):
                _, l = model(w[:, :-1], w[:, 1:])
            ls.append(l.item())
        res[k] = sum(ls) / len(ls)
    model.train()
    return res


def lr_at(step):
    """Разгон WARMUP шагов, дальше косинус до 10% — по прошедшему времени (обучение обрывается по часам)."""
    if step < WARMUP:
        return LR * (step + 1) / WARMUP
    q = min((time.time() - t0) / 60 / TIME_MIN, 1.0)
    return LR * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * q)))


def save():
    half = os.environ.get("SAVE_HALF") == "1"   # Kaggle: веса в float16 — вдвое меньше файл
    sd = {k: (v.half() if half and v.is_floating_point() else v).cpu() for k, v in model.state_dict().items()}
    torch.save({"cfg": cfg.__dict__, "model": sd}, OUT + ".tmp")
    os.replace(OUT + ".tmp", OUT)
    if ON_SAVE:
        os.system(ON_SAVE)


decay = [q for q in model.parameters() if q.dim() >= 2]
no_decay = [q for q in model.parameters() if q.dim() < 2]
opt = torch.optim.AdamW([{"params": decay, "weight_decay": 0.1}, {"params": no_decay, "weight_decay": 0.0}],
                        lr=LR, betas=(0.9, 0.95))

# учитель (необязательно): на всём, кроме источников NO_KD, ответы держим близко к нему — чтобы не разучиваться
TEACHER, KD_W, NO_KD = None, float(os.environ.get("KD_W", 1.0)), os.environ.get("NO_KD", "sci").split(",")
KD_CTX = int(os.environ.get("KD_CTX", 384))   # учитель обучен на коротких текстах: сверяемся с ним только в начале окна
if os.environ.get("TEACHER"):
    tk = torch.load(os.environ["TEACHER"], map_location="cpu")
    TEACHER = GPT(Config(**tk["cfg"]))
    TEACHER.load_state_dict({k: v.float() for k, v in tk["model"].items()})
    TEACHER.to(DEV).eval().requires_grad_(False)
    print(f"учитель: {os.environ['TEACHER']}, вес KL {KD_W}, без него: {NO_KD}", flush=True)


def train_step():
    tot = 0.0
    for _ in range(ACCUM):
        src = np.random.choice(names, MICRO, p=p)
        x, y = batch(train, src)
        with torch.autocast(DEV, dtype=AMP):
            logits, loss = fwd(x, y)
            loss = loss.mean()
            keep = [i for i, k in enumerate(src) if k not in NO_KD]
            if TEACHER is not None and keep:
                with torch.no_grad():
                    tl, _ = TEACHER(x[keep][:, :KD_CTX])
                kl = F.kl_div(F.log_softmax(logits[keep][:, :KD_CTX].float(), -1), F.log_softmax(tl.float(), -1),
                              log_target=True, reduction="none").sum(-1)
                loss = loss + KD_W * kl.mean() * len(keep) / len(src)
        scaler.scale(loss / ACCUM).backward()
        tot += loss.item() / ACCUM
    scaler.unscale_(opt)
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    scaler.step(opt)
    scaler.update()
    return tot


scaler = torch.amp.GradScaler("cuda", enabled=DEV == "cuda")
t0 = time.time()
before = evaluate()
print("до: " + ", ".join(f"{k} {v:.3f}" for k, v in before.items()), flush=True)
model.train()
t0, step, names, last_save = time.time(), 0, list(MIX), time.time()
while (time.time() - t0) / 60 < TIME_MIN:
    for g in opt.param_groups:
        g["lr"] = lr_at(step)
    opt.zero_grad(set_to_none=True)
    tot = 0.0
    try:
        tot = train_step()
    except torch.cuda.OutOfMemoryError:   # не влезло в видеопамять: пачка вдвое меньше, накоплений вдвое больше
        opt.zero_grad(set_to_none=True)
        torch.cuda.empty_cache()
        MICRO, ACCUM = max(MICRO // 2, 1), ACCUM * 2
        print(f"мало видеопамяти: пачка {MICRO}×{ACCUM}", flush=True)
        continue
    step += 1
    if step % 10 == 0:
        el = (time.time() - t0) / 60
        print(f"шаг {step} loss {tot:.3f} lr {lr_at(step):.1e} | {el:.1f} мин, {step * MICRO * ACCUM * CTX / el / 1e3:.0f} тыс. токенов/мин",
              flush=True)
    if (SAVE_MIN and time.time() - last_save > SAVE_MIN * 60) or (not SAVE_MIN and step % 50 == 0):
        save()
        last_save = time.time()
save()
after = evaluate()
print("после: " + ", ".join(f"{k} {v:.3f} ({after[k] - before[k]:+.3f})" for k, v in after.items()), flush=True)
print(f"готово: {step} шагов, {step * MICRO * ACCUM * CTX / 1e6:.1f} млн токенов")
