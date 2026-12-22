"""
Шаг 6. Дообучение: учим модель отвечать именно на сказанное.

1) Из корпуса берём пары «реплика -> ответ».
2) Базовая модель оценивает связность каждой пары:
     PMI = log P(ответ | реплика) - log P(ответ)
   Если реплика сильно повышает вероятность ответа, они связаны.
   Если ответ одинаково вероятен и без реплики, это «случайная фраза из фильма».
3) Оставляем самые связные пары и добавляем диалоги про личность Аида (persona.py).
4) Дообучаем, считая ошибку только на ответе, а не на чужих репликах.

  python finetune.py score     — оценить пары (около 15 минут)
  python finetune.py train     — дообучить (около 40 минут)
"""
import math
import os
import random
import sys
import time

import numpy as np
import torch
import torch.nn.functional as F

from model import GPT, Config
from persona import persona_pairs
from knowledge import kb_pairs
from math_data import math_pair
from memory_data import memory_pair
from knowledge_long import long_pairs
from crossling import cross_pair
from translate_data import load_all as load_tr, sample as sample_tr
from tokenizer import BPETokenizer, SEP, EOD, PAD

torch.set_num_threads(int(os.environ.get("THREADS", 4)))
torch.manual_seed(0)
random.seed(0)
tok = BPETokenizer.load(os.environ.get("TOK", "data/tokenizer.json"))
MAXLEN = 256   # длина одного примера в токенах (= окно модели)
TRUNC_FIT = os.environ.get("TRUNC_FIT") == "1"
CTX_LIMIT = 200  # контекст обрезается так же, как в чате: ctx - MAX_NEW


def load(path):
    ck = torch.load(path, map_location="cpu")
    m = GPT(Config(**ck["cfg"]))
    m.load_state_dict(ck["model"])
    return m, ck


def enc(t):
    return tok.encode(" " + t)


PACK = False


def make_example(ctx, reply, start, whole=False):
    """ctx — список реплик; start=True, если ctx начинается с начала диалога.
    Возвращает (токены, маска «считать ошибку»)."""
    r = enc(reply) + [SEP]
    c = []
    for t in ctx:
        c += [SEP] + enc(t)
    c.append(SEP)
    if start:
        c = [EOD] + c
    # Обрезаем контекст ровно как в чате. Раньше длинные примеры всегда заканчивались
    # на одной и той же позиции, и модель выучила «на этой позиции реплика кончается».
    if whole and len(c) > CTX_LIMIT:   # пример на память: начало разговора обрезать нельзя
        return None
    c = c[-CTX_LIMIT:]
    if len(c) + len(r) > MAXLEN and TRUNC_FIT and not whole and MAXLEN - len(r) >= 24:
        c = c[-(MAXLEN - len(r)):]   # длинный ответ (игра): от контекста остаётся хвост, как в чате (окно минус место под ответ)
    if len(c) + len(r) > MAXLEN:
        return None
    ids = c + r
    if PACK:   # компактно: токены int16 и номер первого токена ответа (2 байта на токен вместо ~36 у списка Python)
        return np.array(ids, dtype=np.int16), len(c)
    mask = [0] * len(c) + [1] * len(r)
    return ids, mask


def read_pairs(limit_dialogs, path="data/corpus.txt"):
    """Пары (контекст до 2 реплик, ответ, с начала ли диалога) из корпуса (без последних 2% — валидации)."""
    text = open(path, encoding="utf-8").read()
    dialogs = [d.split("\n") for d in text.split("\n\n") if d.strip()]
    dialogs = dialogs[: int(len(dialogs) * 0.98)]
    random.shuffle(dialogs)
    out = []
    for d in dialogs[:limit_dialogs]:
        d = [t for t in d if t]
        for i in range(1, len(d)):
            lo = max(0, i - 2)
            out.append((d[lo:i], d[i], lo == 0))
    return out


@torch.no_grad()
def reply_logprob(model, batch):
    """Сумма log P токенов ответа и их число, для пачки примеров."""
    L = max(len(ids) for ids, _ in batch)
    x = torch.full((len(batch), L), PAD)
    m = torch.zeros((len(batch), L))
    for i, (ids, mask) in enumerate(batch):
        x[i, :len(ids)] = torch.tensor(ids)
        m[i, :len(ids)] = torch.tensor(mask, dtype=torch.float)
    with torch.autocast("cpu", dtype=torch.bfloat16):
        logits, _ = model(x)
    lp = torch.log_softmax(logits.float()[:, :-1], -1).gather(-1, x[:, 1:, None])[..., 0]
    mm = m[:, 1:]
    return (lp * mm).sum(1), mm.sum(1)


def score():
    model, _ = load("data/model_base.pt")
    model.eval()
    pairs = [p + ("ru",) for p in read_pairs(90_000)] + [p + ("en",) for p in read_pairs(35_000, "data/dlg_en.txt")]
    print(f"пар для оценки: {len(pairs):,}")
    rows = []
    t0 = time.time()
    B = 128
    for s in range(0, len(pairs), B):
        chunk = pairs[s:s + B]
        cond, unc, keep = [], [], []
        for ctx, rep, start, lang in chunk:
            a = make_example(ctx[-1:], rep, start and len(ctx) == 1)
            b = make_example([], rep, True)
            if a and b:
                b = ([EOD, SEP] + b[0][2:], b[1])  # ответ без всякой реплики перед ним
                cond.append(a)
                unc.append((b[0][1:], b[1][1:]))
                keep.append((ctx, rep, start, lang))
        lc, n = reply_logprob(model, cond)
        lu, _ = reply_logprob(model, unc)
        for (ctx, rep, start, lang), c, u, k in zip(keep, lc.tolist(), lu.tolist(), n.tolist()):
            rows.append((ctx, rep, start, c / k, (c - u) / k, lang))
        if (s // B) % 200 == 0:
            el = time.time() - t0
            print(f"  {s:,}/{len(pairs):,}  {el / 60:.1f} мин, осталось ~{el / (s + B) * (len(pairs) - s) / 60:.0f} мин", flush=True)
    torch.save(rows, "data/scored_pairs.pt")
    print("сохранено", len(rows))


def overlap(a, b):
    wa = set(w.lower().strip(" ,.!?") for w in a.split())
    wb = set(w.lower().strip(" ,.!?") for w in b.split())
    return len(wa & wb) / max(1, len(wb))


def select(rows, frac=0.35):
    """Самые связные пары (отдельно для каждого языка): высокий PMI, ответ не бессмысленный и не повторяет реплику."""
    out = []
    for lang in sorted(set(r[5] for r in rows)):
        rl = [r for r in rows if r[5] == lang]
        th_pmi = np.quantile([r[4] for r in rl], 1 - frac)
        th_lp = np.quantile([r[3] for r in rl], 0.15)
        out += [r for r in rl if r[4] >= th_pmi and r[3] >= th_lp and overlap(r[0][-1], r[1]) < 0.6]
    return out


def kk_review_pairs(n=40_000):
    """Казахские мини-диалоги «вопрос -> отзыв»: живые ответы на казахском."""
    rnd = random.Random(1)
    blocks = [b.split("\n") for b in open("data/dlg_kk.txt", encoding="utf-8").read().split("\n\n") if b.strip()]
    blocks = blocks[: int(len(blocks) * 0.98)]
    rnd.shuffle(blocks)
    return [([b[0]], b[1], True) for b in blocks[:n] if len(b) >= 2]


ACCUM = int(os.environ.get("ACCUM", 1))


def train(steps=3000, batch=64, lr=3e-4, init="data/model_base.pt"):
    global MAXLEN, CTX_LIMIT, PACK
    PACK = True
    model, ck = load(init)
    MAXLEN, CTX_LIMIT = model.c.ctx, model.c.ctx - 56   # по окну модели (56 — место для ответа, как в чате)
    rows = select(torch.load("data/scored_pairs.pt"))
    # грубые ответы из субтитров («Заткнись.», «Сволочи.», «дурак»…) не учим: Аид так не отвечает
    from chat_filter import RUDE
    rows = [r for r in rows if not RUDE.search(r[1])]
    if int(os.environ.get("HUH_N", 0)):   # в субтитрах на «Что?», «?», «Эм.» отвечают по-киношному — такие пары убираем, учим переспросу
        from chat_filter import HUH_RE
        rows = [r for r in rows if not (r[0] and HUH_RE.match(r[0][-1].strip()))]
    random.shuffle(rows)
    data = [make_example(r[0], r[1], r[2]) for r in rows]
    # чистые бытовые английские диалоги (DailyDialog), DD_REP повторов
    data += [make_example(c, r, st) for c, r, st in read_pairs(10_000, "data/dlg_en_dd.txt")] * int(os.environ.get("DD_REP", 0))
    # вопрос своими словами: последняя реплика человека с вероятностью PARA_P перефразируется (paraphrase.py)
    from paraphrase import para
    from lang import lang_of
    prnd, PARA_P = random.Random(11), float(os.environ.get("PARA_P", 0))
    def pq(c, lg=None):
        if PARA_P and prnd.random() < PARA_P and c:
            c = list(c[:-1]) + [para(prnd, c[-1], lg or lang_of(c[-1]) or "ru")]
        return c
    persona = [make_example(pq(c), a, True) for c, a, _ in persona_pairs()]
    kk = [make_example(c, a, s) for c, a, s in kk_review_pairs()]
    data = [d for d in data if d]
    persona = [d for d in persona if d]
    kk = [d for d in kk if d]
    # общие знания и перевод: одно знание на всех трёх языках
    rnd = random.Random(7)
    multi = [make_example(pq(c, lg), a, True) for lg in ("ru", "kk", "en") for c, a in kb_pairs(rnd, lg, 15_000)]
    groups = load_tr()
    multi += [make_example(*sample_tr(rnd, groups), True) for _ in range(int(os.environ.get("TR_N", 90_000)))]
    # математика: отдельный вопрос или посреди разговора
    for _ in range(int(os.environ.get("MATH_N", 80_000))):
        lg = rnd.choice(["ru", "kk", "en"])
        q, a = math_pair(rnd, lg)
        if rnd.random() < 0.3:
            q0, a0 = math_pair(rnd, lg)
            multi.append(make_example([q0, a0, q], a, True))
        else:
            multi.append(make_example([q], a, True))
    # память: факты о собеседнике в начале разговора и вопрос о них в конце
    for _ in range(int(os.environ.get("MEMORY_N", 0))):
        multi.append(make_example(*memory_pair(rnd, rnd.choice(["ru", "kk", "en"])), True, whole=True))
    # длинные ответы: «расскажи подробно», «почему?», «расскажи подробнее»
    for lg in ("ru", "kk", "en"):
        multi += [make_example(pq(c, lg), a, True) for c, a in long_pairs(rnd, lg, int(os.environ.get("LONG_N", 0)) // 3)]
    # вопрос на одном языке, ответ на выбранном в чате (метка языка в конце реплики)
    multi += [make_example(*cross_pair(rnd), True) for _ in range(int(os.environ.get("CROSS_N", 0)))]
    # маленький код: «напиши игру угадай число» и ещё 9 программ (code_data.py)
    from code_data import code_pair
    multi += [make_example(*code_pair(rnd, rnd.choice(["ru", "kk", "en"])), True) for _ in range(int(os.environ.get("CODE_N", 0)))]
    # игры с интерфейсом (game_data.py): HTML + CSS + JS, на сайте запускаются в окне-песочнице
    from game_data import game_pair
    # словарь: перевод отдельных слов и фраз (persona.translate_q по WORDS), DICT_N примеров
    from persona import translate_q, WORDS as _TW
    multi += [make_example([q], a, True) for q, a in (translate_q(rnd, rnd.choice(["ru", "kk", "en"]), rnd.choice(_TW))
                                                       for _ in range(int(os.environ.get("DICT_N", 0))))]
    # новые знания: факты-определения из Википедии (wiki_data.py)
    from wiki_data import wiki_pair
    multi += [make_example(*wiki_pair(rnd), True) for _ in range(int(os.environ.get("WIKI_N", 0)))]
    # перефразы и переводы из открытого набора ru-paraphrase-NMT-Leipzig (ext_para.py), EXT_PARA_N примеров
    from ext_para import para_pair
    multi += [make_example(*p, True) for p in (para_pair(rnd) for _ in range(int(os.environ.get("EXT_PARA_N", 0)))) if p]
    multi += [make_example(*game_pair(rnd, rnd.choice(["ru", "kk", "en"])), True) for _ in range(int(os.environ.get("GAME_N", 0)))]
    # переспрос: после обычного ответа человек пишет «Эм.», «?», «Не понял» — Аид уточняет, что непонятно (huh_data.py)
    huh = []
    if int(os.environ.get("HUH_N", 0)):
        from huh_data import huh_pair
        base = {lg: kb_pairs(rnd, lg, 3000) + long_pairs(rnd, lg, 600) for lg in ("ru", "kk", "en")}
        for _ in range(int(os.environ["HUH_N"])):
            lg = rnd.choice(["ru", "kk", "en"])
            huh.append(make_example(*huh_pair(rnd, rnd.choice(base[lg]), lg), True))
        huh = [d for d in huh if d]
        multi += huh
    multi = [d for d in multi if d]
    langs = {}
    for r in rows:
        langs[r[5]] = langs.get(r[5], 0) + 1
    print(f"связных пар: {len(data):,} {langs}, казахских «вопрос-отзыв»: {len(kk):,}, пар личности Аида: {len(persona):,}, знаний и переводов: {len(multi):,}")
    val = data[:2000]
    data = data[2000:]
    if huh:   # переспрос — и в основную часть пачки (там диалоги из субтитров), иначе за раунд его почти не видно
        data += huh[:int(os.environ.get("HUH_DATA_N", len(huh) // 4))]
        print(f"переспросов: {len(huh):,} среди знаний, {min(len(huh), int(os.environ.get('HUH_DATA_N', len(huh) // 4))):,} среди диалогов")

    if os.environ.get("DUMP"):   # выгрузить пул диалогов в .bin для обычного обучения (hard_pretrain.py MIX=chat:...)
        pool = [e for e in data + val + multi + persona + kk if e]
        random.shuffle(pool)
        nv = max(len(pool) // 100, 200)
        for part, ex in (("val", pool[:nv]), ("train", pool[nv:])):
            arr = np.concatenate([e[0].astype(np.uint16) for e in ex])
            arr.tofile(f"data/{os.environ['DUMP']}_{part}.bin")
            print(f"{part}: {len(ex):,} примеров, {len(arr):,} токенов", flush=True)
        raise SystemExit
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.05, betas=(0.9, 0.95))

    def mk(examples):
        L = max(len(e[0]) for e in examples)
        x = torch.full((len(examples), L), PAD)
        y = torch.full((len(examples), L), -1)
        for i, (ids, k) in enumerate(examples):
            ids_t = torch.from_numpy(ids.astype(np.int64))
            x[i, :len(ids)] = ids_t
            tgt = ids_t[1:].clone()
            tgt[:max(k - 1, 0)] = -1   # ошибка считается только на ответе
            y[i, :len(ids) - 1] = tgt
        return x, y

    @torch.no_grad()
    def evaluate():
        model.eval()
        tot = 0
        for s in range(0, len(val), 50):
            x, y = mk(val[s:s + 50])
            with torch.autocast("cpu", dtype=torch.bfloat16):
                _, l = model(x, y)
            tot += l.item()
        model.train()
        return tot / (len(val) / 50)

    teacher, KD_W = None, float(os.environ.get("KD_W", 1.0))
    KD_GATE = os.environ.get("KD_GATE") == "1"
    if os.environ.get("TEACHER"):
        teacher, _ = load(os.environ["TEACHER"])
        teacher.eval()
        for p_ in teacher.parameters():
            p_.requires_grad_(False)
        print(f"учитель: {os.environ['TEACHER']}, вес KL {KD_W}")
    print(f"ошибка на ответах до дообучения: {evaluate():.3f}")
    model.train()
    t0 = time.time()
    n_persona = batch // int(os.environ.get("PERSONA_DIV", 5))  # по умолчанию каждый пятый — про Аида и живой разговор
    n_kk = batch // int(os.environ.get("KK_DIV", 8))       # каждый восьмой — казахский «вопрос -> отзыв»
    n_multi = batch // int(os.environ.get("MULTI_DIV", 4))    # по умолчанию каждый четвёртый — знания, перевод и математика
    sci, n_sci = [], 0
    if os.environ.get("SCI_DIV"):   # факты о космосе, физике и природе (science_data.py) — своя доля пачки
        from science_data import pairs, vary
        sci = [e for e in (make_example([vary(rnd, q)], a, True) for _ in range(20) for q, a in pairs()) if e]
        n_sci = batch // int(os.environ["SCI_DIV"])
        print(f"фактов о природе: {len(sci):,}, в пачке {n_sci}")
    TOK_BUDGET = int(os.environ.get("TOK_BUDGET", 0))
    for step in range(1, steps + 1):
        cur = lr * min(1, step / int(os.environ.get("WARMUP", 100))) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / steps)))
        for g in opt.param_groups:
            g["lr"] = cur
        ex = (random.sample(data, batch - n_persona - n_kk - n_multi - n_sci) + random.sample(sci, n_sci) + random.sample(persona, n_persona)
              + random.sample(kk, n_kk) + random.sample(multi, n_multi))
        # порция делится на части (ACCUM), чтобы длинные примеры с окном 512 помещались в память
        opt.zero_grad(set_to_none=True)
        ex.sort(key=lambda e: len(e[0]))
        if TOK_BUDGET:   # части по числу токенов: длинные примеры идут малыми частями, короткие — большими
            parts, cur_p = [], []
            for e in ex:
                if cur_p and (len(cur_p) + 1) * len(e[0]) > TOK_BUDGET:
                    parts.append(cur_p); cur_p = []
                cur_p.append(e)
            parts.append(cur_p)
        else:
            k = -(-len(ex) // ACCUM)
            parts = [ex[i:i + k] for i in range(0, len(ex), k)]   # похожие по длине вместе: меньше пустых токенов
        for part in parts:
            x, y = mk(part)
            with torch.autocast("cpu", dtype=torch.bfloat16):
                logits, loss = model(x, y)
                if teacher is not None:   # не забывать старое: держим ответы близко к учителю (KL на токенах ответа)
                    tc = min(x.size(1), teacher.c.ctx)   # окно учителя может быть короче (512 при 1024 у ученика)
                    with torch.no_grad():
                        tl, _ = teacher(x[:, :tc])
                    yt = y[:, :tc]
                    # держим только то, что учитель и так знает (его догадка = правильный ответ): новое учить не мешаем
                    m = ((yt != -1) & (tl.argmax(-1) == yt)).float() if KD_GATE else (yt != -1).float()
                    kl = F.kl_div(F.log_softmax(logits[:, :tc].float(), -1), F.log_softmax(tl.float(), -1),
                                  log_target=True, reduction="none").sum(-1)
                    loss = loss + KD_W * (kl * m).sum() / m.sum().clamp(min=1)
            (loss * (len(part) / len(ex) if TOK_BUDGET else 1 / ACCUM)).backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        if step % 100 == 0 or step in (10, 30):
            el = time.time() - t0
            print(f"шаг {step}/{steps} loss {loss.item():.3f} | {el / 60:.1f} мин, "
                  f"осталось ~{el / step * (steps - step) / 60:.0f} мин", flush=True)
        if step % int(os.environ.get("SAVE_EVERY", 25)) == 0:   # контейнер может перезапуститься: сохраняемся почаще
            torch.save({"cfg": ck["cfg"], "model": model.state_dict()}, "data/model_ft.pt")
        if step % 500 == 0 or step == steps:
            vl = evaluate()
            print(f"=== шаг {step}: ошибка на ответах {vl:.3f}", flush=True)
            with open("data/train_log.txt", "a") as f:
                f.write(f"=== дообучение, шаг {step}: ошибка на ответах {vl:.3f}\n")
            torch.save({"cfg": ck["cfg"], "model": model.state_dict()}, "data/model_ft.pt")
    print("готово")


if __name__ == "__main__":
    if sys.argv[1] == "score":
        score()
    elif sys.argv[1] == "show":
        rows = torch.load("data/scored_pairs.pt")
        rows.sort(key=lambda r: r[4])
        n = len(rows)
        for name, part in [("НАИМЕНЕЕ связные", rows[:8]), ("СЕРЕДИНА", rows[n // 2:n // 2 + 8]),
                           ("ПОРОГ 35%", rows[int(n * 0.65):int(n * 0.65) + 8]), ("САМЫЕ связные", rows[-8:])]:
            print("---", name)
            for r in part:
                print(f"  {r[5]} {r[4]:+.2f} {r[3]:.2f} | {r[0][-1]}  ->  {r[1]}")
        print("отобрано:", len(select(rows)))
    else:
        train(int(sys.argv[2]) if len(sys.argv) > 2 else 3000,
              lr=float(sys.argv[4]) if len(sys.argv) > 4 else 3e-4, batch=int(os.environ.get("BATCH", 64)),
              init=sys.argv[3] if len(sys.argv) > 3 else "data/model_base.pt")
