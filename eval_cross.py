"""Ответ на выбранном языке: вопрос на одном языке, в чате выбран другой.
Засчитываем, если ответ на нужном языке и в нём есть главное слово правильного ответа
(для базы знаний — имя из ответа на нужном языке, для памяти — сказанный факт).
python eval_cross.py [модель.pt] [сколько примеров на пару языков]"""
import os
import random
import re
import sys

os.environ.setdefault("MODEL", sys.argv[1] if len(sys.argv) > 1 else "model.pt")
import chat  # noqa: E402
from crossling import cross_memory, LANGS  # noqa: E402
from knowledge import KB, ask, desc  # noqa: E402
from lang import lang_of  # noqa: E402

N = int(sys.argv[2]) if len(sys.argv) > 2 else 5
SEED = int(os.environ.get("SEED", 0)); rnd = random.Random(777 + SEED); chat.torch.manual_seed(SEED) if SEED else None


def key(text, memory):
    """Главное слово эталона: для памяти — последнее (сам факт), для знаний — самое длинное (имя, название)."""
    words = re.findall(r"\w+", text)
    return (words[-1] if memory else max(words, key=len)).lower()[:5]


tot = ok_all = 0
for src in LANGS:
    for tgt in LANGS:
        if src == tgt:
            continue
        ok = 0
        for i in range(N):
            if i % 2 == 0:
                e = rnd.choice(KB)
                hist, ref = [ask(rnd, src, e)], desc(e, tgt).split(".")[0]
            else:
                ctx, ref = cross_memory(rnd, src, tgt)
                hist = ctx[:-1] + [ctx[-1].rsplit(" (", 1)[0]]   # метку допишет сам chat.reply
            r = chat.reply(hist, lang=tgt)
            good = lang_of(r) in (tgt, None) and key(ref, i % 2 == 1) in r.lower()
            ok += good
            if not good:
                print(f"   ✗ [{src}->{tgt}] {hist[-1]} | ждём: {ref} | Аид: {r}", flush=True)
        print(f"{src}->{tgt}: {ok}/{N}", flush=True)
        tot += N; ok_all += ok
print("ВСЕГО:", ok_all, "/", tot)
