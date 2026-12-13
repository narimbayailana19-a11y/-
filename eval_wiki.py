"""Новые знания (факты из Википедии): выученные факты, но вопрос сформулирован иначе, чем в обучении.
Засчитано, если в ответе есть длинное слово из правильного ответа (не из вопроса)."""
import os, random, re
import torch
import wiki_data
ASK = {"ru": "Объясни, пожалуйста, что такое {x}", "kk": "{x} дегенді түсіндірші", "en": "Can you explain what {x} is?"}

facts = wiki_data.load()
rnd = random.Random(42)
tests = []
for lg, n in (("ru", 10), ("kk", 10), ("en", 10)):
    pool = [f for f in facts if lg in f["a"]]
    for f in rnd.sample(pool, n):
        x, a = f["x"][lg], f["a"][lg]
        qw = set(w.lower() for w in re.findall(r"\w+", x))
        keys = sorted({w.lower() for w in re.findall(r"\w{6,}", a)} - qw, key=len, reverse=True)[:3]
        tests.append((ASK[lg].format(x=x), keys))
import chat
torch.manual_seed(int(os.environ.get("SEED", 0))); ok = 0
for q, keys in tests:
    r = chat.reply([q]); hit = any(k[:6] in r.lower() for k in keys); ok += hit
    print(("✓" if hit else "✗"), q, "→", r[:160])
print(f"ВСЕГО: {ok} / {len(tests)}")
