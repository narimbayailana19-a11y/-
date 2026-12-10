"""
Проверка памяти разговора: сначала собеседник рассказывает о себе, потом болтовня, потом вопрос.
Разговоры строятся так же, как в memory_data.py, но с другим зерном (их не было в обучении).
python eval_memory.py [model.pt] [N]
"""
import os
import random
import re
import sys

os.environ["MODEL"] = sys.argv[1] if len(sys.argv) > 1 else "model.pt"
import chat  # noqa: E402
from memory_data import memory_pair  # noqa: E402

N = int(sys.argv[2]) if len(sys.argv) > 2 else 20
NOT_TOLD = r"не говорил|не рассказывал|айтқан жоқ|айтпадың|haven't told"
SEED = int(os.environ.get("SEED", 0)); rnd = random.Random(12345 + SEED); chat.torch.manual_seed(SEED) if SEED else None
tot = {}
for lg in ("ru", "kk", "en"):
    ok = 0
    for i in range(N):
        ctx, gold = memory_pair(rnd, lg)
        r = chat.reply(ctx)
        if re.search(NOT_TOLD, gold):
            good = bool(re.search(NOT_TOLD, r))
        else:   # главное слово ответа — последнее слово эталона (город, имя, число...)
            key = re.findall(r"[\w-]+", gold)[-1].lower()
            good = key in r.lower()
        ok += good
        if i < 3:
            print(f"  [{lg}] ...{' | '.join(ctx[-3:])}\n      ждём: {gold}\n      Аид:  {r} {'✓' if good else '✗'}")
    tot[lg] = ok
    print(f"{lg}: {ok}/{N}", flush=True)
print(f"ВСЕГО: {sum(tot.values())} / {3 * N}")
