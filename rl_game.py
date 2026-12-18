"""Обучение с подкреплением на играх (GRPO без отдельной модели-критика).

Модель сама пишет K вариантов игры на одну просьбу, программа их проверяет и ставит награду:
  0     если это не та игра, которую просили (ближе к образцу другой игры) — иначе модель учится
        на всё отвечать одной надёжной игрой (так и вышло в первом запуске: всегда кликер);
  +0.4  та игра; +0.3 HTML открывается в Chromium с кнопками и без ошибок (run_game.js);
  +0.3  после нажатия текст на странице меняется (игра реагирует).
Преимущество варианта = (награда - средняя по группе) / разброс; варианты лучше среднего становятся
вероятнее, хуже — менее вероятными. Штраф KL к исходной модели не даёт ей «уехать» и забыть остальное.

Генерация с кэшем ключей/значений и сразу K вариантов в одном батче — в разы быстрее model.generate.
python3 rl_game.py IN OUT   (ITERS, P, K, LR, BETA, TIME_MIN, THREADS — через переменные окружения)
"""
import copy, json, math, os, random, re, subprocess, sys, tempfile, time
import torch
import torch.nn.functional as F
from model import GPT, Config
from tokenizer import BPETokenizer, PAD, UNK, SEP, EOD, TXT
import game_data as G

E = os.environ.get
torch.set_num_threads(int(E("THREADS", 4)))
HERE = os.path.dirname(os.path.abspath(__file__))
ITERS, P, K = int(E("ITERS", 1000)), int(E("P", 4)), int(E("K", 4))
LR, BETA, TEMP = float(E("LR", 5e-6)), float(E("BETA", 0.3)), float(E("RL_TEMP", 0.8))
TIME_MIN, MAX_NEW = float(E("TIME_MIN", 110)), int(E("GAME_MAX", 850))
EVAL_Q = {"Сделай мне кликер на HTML", "Хочу простую игру крестики-нолики в браузере", "Напиши игру угадай число с кнопками",
          "Сделай подбрасывание монетки с кнопкой", "Нужен секундомер на страничке", "Сделай игру камень ножницы бумага",
          "Кликер ойынын жасап берші", "Тас, қайшы, қағаз ойынын жаз", "Make me a simple dice roller game",
          "Write a reaction time game in HTML", "Can you make a tic-tac-toe game?", "Build a small quiz game for the browser"}
# свои формулировки (не из обучения и не из проверки eval_game.py): учимся понимать просьбу, а не шаблон
EXTRA = {"clicker": ["Хочу игру, где я жму на кнопку и растёт счёт", "Сделай счётчик нажатий для браузера", "I want a button that counts my clicks"],
         "guess": ["Давай игру: компьютер загадал число, а я угадываю", "Number guessing game please, with an input field"],
         "reaction": ["Проверь мою реакцию: сделай такую игру на страничке", "Test my reflexes with a small web game"],
         "ttt": ["Сыграть вдвоём в крестики и нолики, сделай страничку", "I need noughts and crosses in the browser"],
         "dice": ["Брось мне кубик, сделай кнопку для этого", "Roll a die for me, make a page with a button"],
         "rps": ["Хочу поиграть с компьютером в цу-е-фа, сделай страничку", "Rock, paper, scissors against the computer, please build it"],
         "catch": ["Сделай игру, где квадрат прыгает, а я по нему кликаю", "Build an aim trainer with a jumping square"],
         "coin": ["Подкинь монету: сделай для этого кнопку на страничке", "Flip a coin for me, make a little page"],
         "stopwatch": ["Сделай мне таймер со стартом и стопом на HTML", "I need a stopwatch page with start and stop"],
         "quiz": ["Сделай тренажёр устного счёта с кнопкой проверки", "Make a page that asks me arithmetic questions"],
         "snake": ["Сделай змейку, которая ест яблоки", "Make a snake game with arrow buttons"]}


def prompts(rnd):
    out = []
    while len(out) < P:
        kind, lang = rnd.choice(G.KINDS), rnd.choice(["ru", "ru", "kk", "en"])
        if rnd.random() < 0.35:
            q = rnd.choice(EXTRA[kind])
            lang = "en" if re.search(r"[a-z]", q[:3], re.I) else "ru"
        else:
            q = G.ask(rnd, kind, lang, rnd.choice(list(G.OPS)))
        if q not in EVAL_Q:
            out.append((q, kind, lang))
    return out


# --- какая это игра: сходство слов HTML с образцами каждой игры ---
WORD = re.compile(r"[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі_]{3,}")
REF = {}
for kind in G.KINDS:
    REF[kind] = []
    for lang in ("ru", "kk", "en"):
        for s in range(4):
            code, _ = G.build(random.Random(G.KINDS.index(kind) if s == 0 else 1000 + s), kind, lang)
            REF[kind].append(set(WORD.findall(code)))


def kind_of(html):
    w = set(WORD.findall(html))
    if not w:
        return None
    sim = {k: max(len(w & r) / len(w | r) for r in refs) for k, refs in REF.items()}
    return max(sim, key=sim.get)


def run(html):
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(html)
    try:
        r = subprocess.run(["node", os.path.join(HERE, "run_game.js"), f.name], capture_output=True, text=True, timeout=60)
        j = json.loads(r.stdout.strip().splitlines()[-1])
    except Exception:
        j = {"ok": False, "changed": False}
    os.unlink(f.name)
    return j


def reward(text, kind):
    m = re.search(re.escape(G.FENCE) + r"\w*\n(.*?)(?:\n" + re.escape(G.FENCE) + "|$)", text, re.S)
    if not m or "<" not in m.group(1):
        return 0.0, "нет кода"
    html = m.group(1)
    j = run(html)
    k = kind_of(html)
    if k != kind:   # не та игра — ноль, иначе выгодно на всё отвечать одним кликером
        return 0.0, f"ok={int(bool(j.get('ok')))} не та: {k}"
    r = 0.4 + 0.3 * bool(j.get("ok")) + 0.3 * bool(j.get("ok") and j.get("changed"))
    return r, f"ok={int(bool(j.get('ok')))} ch={int(bool(j.get('changed')))} {k}"


# --- быстрая генерация: кэш ключей/значений, K вариантов в одном батче ---
@torch.no_grad()
def fwd_cached(m, idx, pos0, cache):
    B, T = idx.shape
    x = m.tok_emb(idx) + m.pos_emb(torch.arange(pos0, pos0 + T))
    for li, b in enumerate(m.blocks):
        a = b.att
        q, k, v = a.qkv(b.n1(x)).split(m.c.d, dim=2)
        q, k, v = (t.view(B, T, a.h, a.hd).transpose(1, 2) for t in (q, k, v))
        if cache[li] is not None:
            k, v = torch.cat([cache[li][0], k], 2), torch.cat([cache[li][1], v], 2)
        cache[li] = (k, v)
        y = F.scaled_dot_product_attention(q, k, v, is_causal=T > 1)
        x = x + a.proj(y.transpose(1, 2).contiguous().view(B, T, m.c.d))
        x = x + b.mlp(b.n2(x))
    return m.norm(x[:, -1]) @ m.tok_emb.weight.T


@torch.no_grad()
def sample(m, ids, k, max_new, temp=TEMP, top_k=40, top_p=0.9):
    m.eval()
    max_new = min(max_new, m.c.ctx - len(ids))
    cache = [None] * len(m.blocks)
    logits = fwd_cached(m, torch.tensor([ids]), 0, cache).repeat(k, 1)
    cache = [(a.repeat(k, 1, 1, 1), b.repeat(k, 1, 1, 1)) for a, b in cache]
    outs, done = [[] for _ in range(k)], [False] * k
    for t in range(max_new):
        l = logits.float() / temp
        l[:, [PAD, EOD, TXT]] = -float("inf")
        v, ix = torch.topk(l, top_k)
        p = torch.softmax(v, -1)
        cum = p.cumsum(-1)
        p[(cum - p) > top_p] = 0
        nxt = ix.gather(1, torch.multinomial(p / p.sum(-1, keepdim=True), 1))
        for i in range(k):
            if not done[i]:
                outs[i].append(int(nxt[i]))
                done[i] = int(nxt[i]) == SEP
        if all(done):
            break
        logits = fwd_cached(m, nxt, len(ids) + t, cache)
    return outs   # с завершающим SEP, если вариант закончился сам


def seq_logp(m, ids, out):
    seq = torch.tensor([ids + out])
    logits, _ = m(seq)
    lp = torch.log_softmax(logits[0, len(ids) - 1:-1].float(), -1)
    return lp.gather(1, torch.tensor(out)[:, None])[:, 0]


def main():
    src, dst = sys.argv[1], sys.argv[2]
    ck = torch.load(src, map_location="cpu")
    model = GPT(Config(**ck["cfg"]))
    model.load_state_dict(ck["model"])
    ref = copy.deepcopy(model).eval()
    for p in ref.parameters():
        p.requires_grad_(False)
    tok = BPETokenizer.load(E("TOK", "data/tokenizer3.json"))
    opt = torch.optim.AdamW(model.parameters(), lr=LR, betas=(0.9, 0.95), weight_decay=0.0)
    rnd = random.Random(int(E("SEED", 0)))
    t0, hist = time.time(), []
    log = open(E("RL_LOG", "data/rl_game_log.txt"), "a")
    for it in range(1, ITERS + 1):
        batch = []
        for q, kind, lang in prompts(rnd):
            pre = {"ru": "Вот игра «", "kk": "Міне, «", "en": "Here is"}[lang]   # как в chat.py (GAME_PRE)
            ids = [EOD, SEP] + tok.encode(" " + q) + [SEP] + tok.encode(" " + pre)
            outs = sample(model, ids, K, MAX_NEW)
            rs = []
            for o in outs:
                text = pre + tok.decode([x for x in o if x != SEP])
                r, why = reward(text, kind)
                rs.append(r)
                print(f"  {r:.1f} {why} | {q}", file=log, flush=True)
            batch.append((ids, outs, rs))
        # преимущества внутри группы; группа без разброса ничему не учит
        model.train()
        opt.zero_grad()
        n, kls = 0, []
        allr = [r for _, _, rs in batch for r in rs]
        for ids, outs, rs in batch:
            mu, sd = sum(rs) / len(rs), (sum((r - sum(rs) / len(rs)) ** 2 for r in rs) / len(rs)) ** 0.5
            if sd < 1e-6:
                continue
            for o, r in zip(outs, rs):
                if not o:
                    continue
                a = (r - mu) / (sd + 0.1)
                lp = seq_logp(model, ids, o)
                with torch.no_grad():
                    rlp = seq_logp(ref, ids, o)
                d = rlp - lp
                kl = (torch.exp(d) - d - 1).mean()
                loss = -(a * lp.mean()) + BETA * kl
                (loss / (P * K)).backward()
                n += 1
                kls.append(kl.item())
        if n:
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
        hist.append(sum(allr) / len(allr))
        mins = (time.time() - t0) / 60
        msg = (f"итерация {it}: средняя награда {hist[-1]:.2f} (последние 5: {sum(hist[-5:]) / len(hist[-5:]):.2f}), "
               f"обучено на {n} вариантах, KL {sum(kls) / max(1, len(kls)):.4f} | {mins:.1f} мин")
        print(msg, flush=True)
        print(msg, file=log, flush=True)
        ck["model"] = model.state_dict()
        torch.save(ck, dst + ".tmp")
        os.replace(dst + ".tmp", dst)
        if kls and sum(kls) / len(kls) > float(E("KL_MAX", 0.15)):   # ушла слишком далеко от исходной — дальше не идём
            print("KL выше предела — остановка", flush=True)
            break
        if mins + mins / it > TIME_MIN:
            print("время вышло — сохранено", flush=True)
            break


if __name__ == "__main__":
    main()
