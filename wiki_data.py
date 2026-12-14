"""
Факты из Википедии: определения вида «Мельбурн — культурная и спортивная столица Австралии.»
Источник — предложения Википедии из корпусов OPUS (wikimedia, WikiMatrix; ru/kk/en).
Берём только предложения-определения «X — …» (ru, kk) и «X is a …» (en), без местоимений вместо X.
Если у английского определения есть русский перевод (выровненная пара), факт получает оба языка.

wiki_pair(rnd) -> (контекст, ответ). Экзамен eval_wiki.py спрашивает выученные факты другими словами (тех формулировок вопроса здесь нет).
"""
import glob
import json
import os
import random
import re

CACHE = "data/wiki_facts.json"
P = {"ru": re.compile(r"^([А-ЯЁ][а-яёА-ЯЁ\-]+(?: [А-ЯЁа-яё\-]+){0,3}) [—–] ([^()\[\]«»\"]{20,180}\.)$"),
     "kk": re.compile(r"^([А-ЯЁӘҒҚҢӨҰҮҺІ][^\s—–(]+(?: [^\s—–(]+){0,3}) [—–] ([^()\[\]«»\"]{20,180}\.)$"),
     "en": re.compile(r"^((?:The )?[A-Z][a-zA-Z\-]+(?: [A-Za-z\-]+){0,3}) (?:is|was) (?:a|an|the) ([^()\[\]\"]{15,170}\.)$")}
BAD = {"Он", "Она", "Оно", "Они", "Это", "Его", "Её", "Их", "Сэйю", "Протяжённость", "Длина", "Площадь", "Население", "Высота",
       "Ол", "Олар", "Бұл", "He", "She", "It", "They", "This", "That", "There", "His", "Her", "The film", "The book", "The song",
       "The album", "The building", "The station", "The game", "The company", "The town", "The city", "The village", "The river"}
Q = {"ru": ["Что такое {x}?", "Расскажи про {x}.", "{x} — что это?", "Что ты знаешь про {x}?", "Слышал про {x}? Что это?"],
     "kk": ["{x} деген не?", "{x} туралы айтшы.", "{x} дегеніміз не?", "{x} туралы не білесің?"],
     "en": ["What is {x}?", "Tell me about {x}.", "Who or what is {x}?", "What do you know about {x}?", "Have you heard of {x}?"]}


def _pairs(pat_a, pat_b):
    for d in glob.glob(pat_a):
        fa = glob.glob(d + "/*." + pat_b[0])
        fb = glob.glob(d + "/*." + pat_b[1])
        if fa and fb:
            for x, y in zip(open(fa[0], encoding="utf-8"), open(fb[0], encoding="utf-8")):
                yield x.strip(), y.strip()


def build():
    facts, seen = [], set()

    def add(lg, s, extra=None):
        m = P[lg].match(s)
        if not m or m[1] in BAD or m[1] in seen or re.search(r"\d{3,}", m[1]) or re.match(r"(?:My|Our|Your|A|An|This|These|That|One|Its|The (?:first|second|last|main|other|same|new)|Мой|Моя|Наш|Этот|Эта) ", m[1]):
            return
        seen.add(m[1])
        f = {"x": {lg: m[1]}, "a": {lg: s}}
        for l2, s2 in (extra or {}).items():   # перевод: своё подлежащее, иначе не берём
            m2 = re.match(r"^([А-ЯЁ][а-яёА-ЯЁ\-]+(?: [А-ЯЁа-яё\-]+){0,3}) [—–-] ", s2)
            if m2 and m2[1] not in BAD:
                f["x"][l2], f["a"][l2] = m2[1], s2
        facts.append(f)

    for en, ru in _pairs("data/opus/OPUS-wikimedia*en-ru*", ("en", "ru")):
        add("en", en, {"ru": ru} if 20 < len(ru) < 220 else None)
    for d, (a, b) in (("data/opus/OPUS-*kk-ru*", ("kk", "ru")), ("data/opus/OPUS-*en-kk*", ("en", "kk"))):
        for x, y in _pairs(d, (a, b)):
            add(a, x)
            add(b, y)
    random.Random(5).shuffle(facts)
    json.dump(facts, open(CACHE, "w"), ensure_ascii=False)
    return facts


def load():
    fs = json.load(open(CACHE)) if os.path.exists(CACHE) else build()
    k = int(os.environ.get("WIKI_K", 0))   # учим не всё сразу, а K фактов (одни и те же), чтобы они запомнились
    if k:
        random.Random(7).shuffle(fs)
        fs = fs[:k]
    return fs


_F = None


def wiki_pair(rnd):
    global _F
    if _F is None:
        _F = load()
    f = rnd.choice(_F)
    lg = rnd.choice(list(f["a"]))
    x = f["x"][lg]
    q = rnd.choice(Q[lg]).format(x=x)
    return [q], f["a"][lg]


if __name__ == "__main__":
    fs = build()
    from collections import Counter
    print(len(fs), Counter(l for f in fs for l in f["a"]))
    rnd = random.Random(0)
    for _ in range(8):
        print(*wiki_pair(rnd), sep="  ->  ")
