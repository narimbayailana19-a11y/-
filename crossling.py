"""Ответ на выбранном языке: человек пишет на одном языке, а в чате выбран другой язык ответа.
К последней реплике (только во входе модели, человек этого не видит) дописывается метка языка ответа:
«Кто такой Абай? (in English)» -> «Abai Kunanbayev was a great Kazakh poet...».
Пары берутся из данных, где один и тот же смысл есть на трёх языках: база знаний,
объяснения «почему / как» и разговорные реплики про Аида."""
import random

from knowledge import KB, ask, desc
from knowledge_long import EXPLAIN
from persona import INTENTS, low
from memory_data import SLOTS, ACK, NOT_TOLD, CITIES, COLORS, FOODS, HOBBIES, PETS, AGES, LI
from memory_data import NAMES as M_NAMES

LANGS = ("ru", "kk", "en")
TAG = {"ru": "(по-русски)", "kk": "(қазақша)", "en": "(in English)"}
ALIGNED = 27   # первые 27 тем в persona.INTENTS совпадают по смыслу во всех трёх языках


def tagged(text, lang):
    """Дописываем метку языка ответа к реплике человека."""
    return text.rstrip() + " " + TAG[lang]


def _value(rnd, slot, src):
    """Значение факта сразу на трёх языках (город склоняется по-разному, кличка и имя — как сказал человек)."""
    if slot == "city":
        return dict(zip(LANGS, rnd.choice(CITIES)))
    if slot == "age":
        v = str(rnd.choice(AGES))
        return {lg: v for lg in LANGS}
    if slot in ("color", "food", "hobby"):
        return dict(zip(LANGS, rnd.choice({"color": COLORS, "food": FOODS, "hobby": HOBBIES}[slot])))
    v = rnd.choice(PETS[src] if slot in ("dog", "cat") else M_NAMES[src])
    return {lg: v for lg in LANGS}


def _chat(rnd, src, tgt):
    """Посторонняя реплика человека на его языке и ответ Аида на выбранном."""
    i = rnd.randrange(ALIGNED)
    return [low(rnd.choice(INTENTS[src][i][0]), rnd), rnd.choice(INTENTS[tgt][i][1])]


def cross_memory(rnd, src, tgt):
    """Человек рассказывает о себе на своём языке, Аид отвечает на выбранном и помнит сказанное."""
    slots = rnd.sample(list(SLOTS), rnd.randint(1, 2))
    vals = {s: _value(rnd, s, src) for s in slots}
    ctx = []
    for s in slots:
        ctx += [low(rnd.choice(SLOTS[s][src][0]).format(v=vals[s][src]), rnd), rnd.choice(ACK[tgt])]
    for _ in range(rnd.randint(0, 4)):
        ctx += _chat(rnd, src, tgt)
    if rnd.random() < 0.15:
        rest = [s for s in SLOTS if s not in slots and s != "name"]
        q, a = rnd.choice(SLOTS[rnd.choice(rest)][src][1]), rnd.choice(NOT_TOLD[tgt])
    else:
        s = rnd.choice(slots)
        q, a = rnd.choice(SLOTS[s][src][1]), SLOTS[s][tgt][2].format(v=vals[s][tgt])
    return ctx + [tagged(low(q, rnd), tgt)], a


def cross_pair(rnd):
    """(контекст, ответ): вопрос на одном языке, ответ на другом (иногда на том же)."""
    src = rnd.choice(LANGS)
    tgt = rnd.choice([x for x in LANGS if x != src]) if rnd.random() < 0.85 else src
    if rnd.random() < 0.2:
        return cross_memory(rnd, src, tgt)
    r = rnd.random()
    if r < 0.4:
        e = rnd.choice(KB)
        q, a = ask(rnd, src, e), desc(e, tgt)
    elif r < 0.6:
        qs, short, _ = rnd.choice(EXPLAIN)
        q, a = rnd.choice(qs[src]), short[tgt]
    else:
        i = rnd.randrange(ALIGNED)
        q, a = low(rnd.choice(INTENTS[src][i][0]), rnd), rnd.choice(INTENTS[tgt][i][1])
    ctx = [tagged(q, tgt)]
    if rnd.random() < 0.3:   # до этого уже был обмен репликами: ответ тоже на выбранном языке
        i = rnd.randrange(ALIGNED)
        ctx = [rnd.choice(INTENTS[src][i][0]), rnd.choice(INTENTS[tgt][i][1])] + ctx
    return ctx, a


if __name__ == "__main__":
    rnd = random.Random(0)
    for _ in range(8):
        print(cross_pair(rnd))
