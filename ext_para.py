"""Перефразы и переводы из открытого набора cointegrated/ru-paraphrase-NMT-Leipzig (CC BY 4.0, части val и test).

В каждой строке: русское предложение (original), его английский перевод (en)
и русский пересказ того же смысла другими словами (ru).
Из них делаем три вида примеров:
  «Скажи по-другому: …» → пересказ (учит понимать, что смысл тот же при других словах),
  «Переведи на английский: …» → перевод,
  «Translate into Russian: …» → русское предложение.
"""
import csv
import os

FILES = ["data/ext/ruparaph_val.csv", "data/ext/ruparaph_test.csv"]

ASK_PARA = ["Скажи по-другому: {x}", "Перефразируй: {x}", "Скажи это другими словами: {x}",
            "Как сказать иначе? {x}", "Перескажи своими словами: {x}"]
ASK_EN = ["Переведи на английский: {x}", "Как по-английски: {x}", "Переведи: {x}"]
ASK_RU = ["Translate into Russian: {x}", "How do you say this in Russian: {x}", "Translate to Russian: {x}"]

_rows = None


def rows():
    """Строки, где пересказ и перевод хорошие: короткие и с высокой оценкой сходства из самого набора."""
    global _rows
    if _rows is None:
        _rows = []
        for path in FILES:
            if not os.path.exists(path):
                continue
            with open(path, encoding="utf-8") as f:
                for r in csv.DictReader(f):
                    o, en, ru = r["original"].strip(), r["en"].strip(), r["ru"].strip()
                    if not (15 <= len(o) <= 140 and 10 <= len(en) <= 160 and 10 <= len(ru) <= 160):
                        continue
                    try:
                        good, sim = float(r["p_good"]), float(r["labse_sim"])
                    except ValueError:
                        continue
                    _rows.append((o, en, ru, good, sim))
    return _rows


def para_pair(rnd):
    """Один пример: (контекст, ответ). None — если набора нет."""
    rs = rows()
    if not rs:
        return None
    for _ in range(20):
        o, en, ru, good, sim = rnd.choice(rs)
        k = rnd.random()
        if k < 0.5 and good >= 0.5 and ru != o:
            return [rnd.choice(ASK_PARA).format(x=o)], ru
        if k >= 0.5 and sim >= 0.85:
            if rnd.random() < 0.5:
                return [rnd.choice(ASK_EN).format(x=o)], en
            return [rnd.choice(ASK_RU).format(x=en)], o
    return None


if __name__ == "__main__":
    import random
    rnd = random.Random(0)
    print(len(rows()), "строк;", sum(r[3] >= 0.5 for r in rows()), "с хорошим пересказом")
    for _ in range(8):
        print(para_pair(rnd))
