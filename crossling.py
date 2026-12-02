"""Ответ на выбранном языке: человек пишет на одном языке, а в чате выбран другой язык ответа.
К последней реплике (только во входе модели, человек этого не видит) дописывается метка языка ответа:
«Кто такой Абай? (in English)» -> «Abai Kunanbayev was a great Kazakh poet...».
Пары берутся из данных, где один и тот же смысл есть на трёх языках: база знаний,
объяснения «почему / как» и разговорные реплики про Аида."""
import random

from knowledge import KB, ask, desc
from knowledge_long import EXPLAIN
from persona import INTENTS, low

LANGS = ("ru", "kk", "en")
TAG = {"ru": "(по-русски)", "kk": "(қазақша)", "en": "(in English)"}
ALIGNED = 27   # первые 27 тем в persona.INTENTS совпадают по смыслу во всех трёх языках


def tagged(text, lang):
    """Дописываем метку языка ответа к реплике человека."""
    return text.rstrip() + " " + TAG[lang]


def cross_pair(rnd):
    """(контекст, ответ): вопрос на одном языке, ответ на другом (иногда на том же)."""
    src = rnd.choice(LANGS)
    tgt = rnd.choice([x for x in LANGS if x != src]) if rnd.random() < 0.85 else src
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
