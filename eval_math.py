"""Проверка математики: случайные примеры на трёх языках, доля правильных ответов.
python eval_math.py [модель.pt] [сколько примеров на тип]"""
import os
import random
import re
import sys

os.environ.setdefault("MODEL", sys.argv[1] if len(sys.argv) > 1 else "model.pt")
import chat  # noqa: E402

N = int(sys.argv[2]) if len(sys.argv) > 2 else 20
Q = {"ru": {"add": "{a}+{b}", "sub": "{a}-{b}", "mul": "{a}*{b}", "div": "{a}/{b}"},
     "kk": {"add": "{a} қосу {b} неше болады?", "sub": "{a} алу {b} неше болады?", "mul": "{a} көбейту {b} неше болады?", "div": "{a} бөлу {b} неше болады?"},
     "en": {"add": "What is {a} plus {b}?", "sub": "What is {a} minus {b}?", "mul": "What is {a} times {b}?", "div": "What is {a} divided by {b}?"}}
rnd = random.Random(123)
tot = {}
for op in ("add", "sub", "mul", "div"):
    for lg in ("ru", "kk", "en"):
        ok = 0
        for _ in range(N):
            if op == "add":
                a, b = rnd.randint(0, 100), rnd.randint(0, 100); c = a + b
            elif op == "sub":
                a = rnd.randint(0, 100); b = rnd.randint(0, a); c = a - b
            elif op == "mul":
                a, b = rnd.randint(0, 10), rnd.randint(0, 10); c = a * b
            else:
                b, c = rnd.randint(1, 10), rnd.randint(0, 10); a = b * c
            r = chat.reply([Q[lg][op].format(a=a, b=b)], temperature=0.3)
            nums = re.findall(r"\d+", r)
            ok += bool(nums) and int(nums[-1]) == c
        tot[(op, lg)] = ok
        print(f"{op} {lg}: {ok}/{N}", flush=True)
print("ВСЕГО:", sum(tot.values()), "/", N * len(tot))
