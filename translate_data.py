"""
Пары для перевода из Tatoeba (короткие предложения с переводами):
русский-английский (~540 тыс.), казахский-русский (~2,4 тыс.), казахский-английский (~440).
Задание пишется на языке собеседника: «Переведи на английский: ...», «Орысшаға аудар: ...».
"""
import random

import os

from translate_dict import WORDS
if os.environ.get("TR_BIG"):
    from translate_dict2 import WORDS2
    WORDS = WORDS + WORDS2

ASK = {  # (откуда, куда) -> шаблоны на разных языках
    ("ru", "en"): ["Переведи на английский: {s}", "Как сказать по-английски: {s}", "Translate to English: {s}", "Ағылшыншаға аудар: {s}"],
    ("en", "ru"): ["Переведи на русский: {s}", "Translate to Russian: {s}", "Translate into Russian: {s}", "Орысшаға аудар: {s}"],
    ("kk", "ru"): ["Переведи на русский: {s}", "Орысшаға аудар: {s}", "Орысша қалай болады: {s}", "Translate to Russian: {s}"],
    ("ru", "kk"): ["Переведи на казахский: {s}", "Қазақшаға аудар: {s}", "Как сказать по-казахски: {s}", "Translate to Kazakh: {s}"],
    ("kk", "en"): ["Translate to English: {s}", "Ағылшыншаға аудар: {s}", "Переведи на английский: {s}"],
    ("en", "kk"): ["Translate to Kazakh: {s}", "Қазақшаға аудар: {s}", "Переведи на казахский: {s}"],
}


def _load(path, a, b, max_chars=70):
    out = []
    for line in open(path, encoding="utf-8"):
        p = line.rstrip("\n").split("\t")
        if len(p) != 2:
            continue
        x, y = p[0].strip(), p[1].strip()
        if 1 < len(x) <= max_chars and 1 < len(y) <= max_chars and not any(c in x + y for c in "«»()[]"):
            out.append({a: x, b: y})
    return out


def load_all(n_ru_en=60_000, seed=3):
    rnd = random.Random(seed)
    ru_en = _load("data/tatoeba/eng-rus.tsv", "en", "ru")
    rnd.shuffle(ru_en)
    kk_ru = _load("data/tatoeba/kaz-rus.tsv", "kk", "ru")
    kk_en = _load("data/tatoeba/eng-kaz.tsv", "en", "kk")
    # словарь Аида тоже: слово -> перевод на все три языка
    words = [{"ru": r, "kk": k, "en": e} for r, k, e in WORDS]
    if os.environ.get("TR_BIG"):   # короткие казахские пары из OPUS (TED2020, QED): казахских примеров в Tatoeba мало
        for name, a, b, dst in (("TED2020", "kk", "ru", kk_ru), ("QED", "kk", "ru", kk_ru), ("TED2020", "en", "kk", kk_en), ("QED", "en", "kk", kk_en)):
            pair = "-".join(sorted((a, b)))
            d = f"data/opus/OPUS-{name}_{'v1' if name == 'TED2020' else 'v2.0a'}_moses_{pair}.txt/{name}.{pair}"
            if os.path.exists(f"{d}.{a}"):
                for x, y in zip(open(f"{d}.{a}", encoding="utf-8"), open(f"{d}.{b}", encoding="utf-8")):
                    x, y = x.strip(), y.strip()
                    if 1 < len(x) <= 70 and 1 < len(y) <= 70 and not any(c in x + y for c in "«»()[]"):
                        dst.append({a: x, b: y})
    return {"ru_en": ru_en[:n_ru_en], "kk_ru": kk_ru, "kk_en": kk_en, "words": words}


def sample(rnd, groups):
    """Одно задание на перевод: (контекст, ответ)."""
    g = rnd.choices(["ru_en", "kk_ru", "kk_en", "words"], [0.45, 0.3, 0.1, 0.15])[0]
    item = rnd.choice(groups[g])
    src, dst = rnd.sample(list(item), 2)
    q = rnd.choice(ASK[(src, dst)]).format(s=item[src])
    a = item[dst]
    a = a[0].upper() + a[1:]
    if g == "words" and a[-1] not in ".!?":
        a += "."
    return [q], a


if __name__ == "__main__":
    gr = load_all()
    print({k: len(v) for k, v in gr.items()})
    rnd = random.Random(0)
    for _ in range(10):
        print(*sample(rnd, gr), sep="  ->  ")
