"""
Математика для Аида: примеры на трёх языках.
Сложение и вычитание в пределах 100, таблица умножения и деления, сравнение чисел,
следующее число и простые задачи со словами. Числа пишутся цифрами, а токенизатор
режет их по одной цифре, поэтому модель может научиться считать «столбиком».

python math_data.py  -> data/math_train.bin, data/math_val.bin (диалоги из примеров для предобучения)
"""
import random

OPS = {
    "add": {"ru": ["Сколько будет {a} плюс {b}?", "{a} плюс {b}?", "Сложи {a} и {b}.", "Сколько будет {a} плюс {b}"],
            "kk": ["{a} қосу {b} неше болады?", "{a} қосу {b}?", "{a} мен {b} қосындысы неше?", "{a} қосу {b} неше?"],
            "en": ["What is {a} plus {b}?", "{a} plus {b}?", "Add {a} and {b}.", "How much is {a} plus {b}?"],
            "ans": {"ru": "{a} плюс {b} будет {c}.", "kk": "{a} қосу {b} тең {c}.", "en": "{a} plus {b} is {c}."}},
    "sub": {"ru": ["Сколько будет {a} минус {b}?", "{a} минус {b}?", "Вычти {b} из {a}.", "Сколько будет {a} минус {b}"],
            "kk": ["{a} алу {b} неше болады?", "{a} алу {b}?", "{a} алу {b} неше?"],
            "en": ["What is {a} minus {b}?", "{a} minus {b}?", "Subtract {b} from {a}.", "How much is {a} minus {b}?"],
            "ans": {"ru": "{a} минус {b} будет {c}.", "kk": "{a} алу {b} тең {c}.", "en": "{a} minus {b} is {c}."}},
    "mul": {"ru": ["Сколько будет {a} умножить на {b}?", "{a} умножить на {b}?", "Умножь {a} на {b}."],
            "kk": ["{a} көбейту {b} неше болады?", "{a} көбейту {b}?", "{a} көбейту {b} неше?"],
            "en": ["What is {a} times {b}?", "{a} times {b}?", "Multiply {a} by {b}.", "What is {a} multiplied by {b}?"],
            "ans": {"ru": "{a} умножить на {b} будет {c}.", "kk": "{a} көбейту {b} тең {c}.", "en": "{a} times {b} is {c}."}},
    "div": {"ru": ["Сколько будет {a} разделить на {b}?", "{a} разделить на {b}?", "Раздели {a} на {b}."],
            "kk": ["{a} бөлу {b} неше болады?", "{a} бөлу {b}?", "{a} бөлу {b} неше?"],
            "en": ["What is {a} divided by {b}?", "{a} divided by {b}?", "Divide {a} by {b}."],
            "ans": {"ru": "{a} разделить на {b} будет {c}.", "kk": "{a} бөлу {b} тең {c}.", "en": "{a} divided by {b} is {c}."}},
    "cmp": {"ru": ["Что больше, {a} или {b}?", "Какое число больше: {a} или {b}?"],
            "kk": ["Қайсысы үлкен, {a} әлде {b}?", "Қай сан үлкен: {a} әлде {b}?"],
            "en": ["Which is bigger, {a} or {b}?", "Which number is larger: {a} or {b}?"],
            "ans": {"ru": "{c} больше.", "kk": "{c} үлкен.", "en": "{c} is bigger."}},
    "next": {"ru": ["Какое число идёт после {a}?", "Что идёт после {a}?"],
             "kk": ["{a} санынан кейін қай сан келеді?", "{a} дан кейін не келеді?"],
             "en": ["What number comes after {a}?", "What comes after {a}?"],
             "ans": {"ru": "После {a} идёт {c}.", "kk": "{a} санынан кейін {c} келеді.", "en": "After {a} comes {c}."}},
}
STORY = {  # задачи со словами: (вопрос, ответ, операция)
    "ru": [("У меня было {a} яблок, я съел {b}. Сколько яблок осталось?", "Осталось {c} яблок.", "sub"),
           ("У Айгерим {a} конфет, ей дали ещё {b}. Сколько конфет у неё стало?", "У неё стало {c} конфет.", "add"),
           ("В классе {a} мальчиков и {b} девочек. Сколько всего детей?", "Всего {c} детей.", "add"),
           ("В коробке {a} карандашей, {b} взяли. Сколько осталось?", "Осталось {c} карандашей.", "sub"),
           ("В каждой из {a} коробок по {b} мячей. Сколько всего мячей?", "Всего {c} мячей.", "mul"),
           ("{a} конфет разделили поровну на {b} детей. Сколько конфет у каждого?", "У каждого по {c} конфет.", "div")],
    "kk": [("Менде {a} алма болды, {b} алманы жедім. Қанша алма қалды?", "{c} алма қалды.", "sub"),
           ("Асанда {a} кітап бар, оған тағы {b} кітап берді. Барлығы қанша кітап?", "Барлығы {c} кітап.", "add"),
           ("Сыныпта {a} ұл және {b} қыз бар. Барлығы неше бала?", "Барлығы {c} бала.", "add"),
           ("Қорапта {a} қарындаш бар еді, {b} қарындашты алды. Қаншасы қалды?", "{c} қарындаш қалды.", "sub"),
           ("{a} қорапта {b} доптан бар. Барлығы неше доп?", "Барлығы {c} доп.", "mul"),
           ("{a} кәмпитті {b} балаға тең бөлді. Әр балаға неше кәмпит тиеді?", "Әр балаға {c} кәмпиттен тиеді.", "div")],
    "en": [("I had {a} apples and ate {b}. How many apples are left?", "{c} apples are left.", "sub"),
           ("Tom has {a} books and gets {b} more. How many books does he have now?", "He has {c} books now.", "add"),
           ("There are {a} boys and {b} girls in the class. How many children are there?", "There are {c} children.", "add"),
           ("A box had {a} pencils and {b} were taken. How many are left?", "{c} pencils are left.", "sub"),
           ("There are {a} boxes with {b} balls in each. How many balls are there?", "There are {c} balls.", "mul"),
           ("{a} candies are shared equally among {b} children. How many does each child get?", "Each child gets {c} candies.", "div")],
}


def numbers(rnd, op):
    if op == "add":
        a, b = rnd.randint(0, 100), rnd.randint(0, 100)
        if rnd.random() < 0.3:
            a, b = rnd.randint(0, 20), rnd.randint(0, 20)
        if rnd.random() < CARRY:   # трудные случаи: перенос через десяток или одно число однозначное
            if rnd.random() < 0.4:
                a, b = rnd.randint(0, 9), rnd.randint(10, 99)
                if rnd.random() < 0.5:
                    a, b = b, a
            else:
                a = rnd.choice([x for x in range(1, 100) if x % 10])   # круглое число перенос не даёт
                b = rnd.randint(max(0, 10 - a % 10), 9) + 10 * rnd.randint(0, (100 - a) // 10)
        return a, b, a + b
    if op == "sub":
        a = rnd.randint(0, 100) if rnd.random() > 0.3 else rnd.randint(0, 20)
        b = rnd.randint(0, a)
        if rnd.random() < 0.15:   # вычитаем однозначное или круглые десятки
            a = rnd.randint(10, 100)
            b = rnd.randint(0, 9) if rnd.random() < 0.5 else 10 * rnd.randint(0, a // 10)
        if rnd.random() < BORROW:   # с заёмом через десяток: единицы вычитаемого больше единиц уменьшаемого
            a = rnd.randint(10, 100)
            b = rnd.randint(0, a)
            for _ in range(20):
                if b % 10 > a % 10:
                    break
                b = rnd.randint(0, a)
        return a, b, a - b
    if op == "mul":
        a, b = rnd.randint(0, 10), rnd.randint(0, 10)
        return a, b, a * b
    if op == "div":
        b, q = rnd.randint(1, 10), rnd.randint(0, 10)
        return b * q, b, q
    if op == "cmp":
        a, b = rnd.sample(range(0, 101), 2)
        return a, b, max(a, b)
    if op == "next":
        a = rnd.randint(0, 999)
        return a, None, a + 1


import os
BORROW = float(os.environ.get("MATH_BORROW", 0))       # доля вычитаний с заёмом (0 — как получится)
CARRY = float(os.environ.get("MATH_CARRY", 0))         # доля трудных сложений: перенос через десяток, однозначное + двузначное
OP_W = [float(x) for x in os.environ.get("MATH_OPS", "0.33,0.28,0.17,0.1,0.06,0.06").split(",")]


def math_pair(rnd, lang):
    """(вопрос, ответ) на языке lang."""
    if rnd.random() < 0.15:
        q, a, op = rnd.choice(STORY[lang])
        x, y, c = numbers(rnd, op)
        if op in ("add", "sub") and rnd.random() < 0.6:   # в задачах числа чаще небольшие
            x, y = rnd.randint(1, 20), rnd.randint(1, 20)
            if op == "sub" and y > x:
                x, y = y, x
            c = x + y if op == "add" else x - y
        return q.format(a=x, b=y), a.format(a=x, b=y, c=c)
    op = rnd.choices(list(OPS), OP_W)[0]
    a, b, c = numbers(rnd, op)
    q = rnd.choice(OPS[op][lang]).format(a=a, b=b)
    if rnd.random() < 0.3:
        q = q.lower().rstrip("?.")
    return q, OPS[op]["ans"][lang].format(a=a, b=b, c=c)


if __name__ == "__main__":
    import numpy as np
    from tokenizer import BPETokenizer, SEP, EOD
    tok = BPETokenizer.load("data/tokenizer.json")
    for split, n_tok, seed in (("train", 8_000_000, 1), ("val", 100_000, 2)):
        rnd = random.Random(seed)
        out = []
        while len(out) < n_tok:
            lang = rnd.choice(["ru", "kk", "en"])
            seq = [EOD]
            for _ in range(rnd.randint(3, 10)):
                q, a = math_pair(rnd, lang)
                seq += [SEP] + tok.encode(" " + q) + [SEP] + tok.encode(" " + a)
            out += seq
        np.array(out[:n_tok], dtype=np.uint16).tofile(f"data/math_{split}.bin")
        print(split, len(out))
    rnd = random.Random(0)
    for lg in ("ru", "kk", "en"):
        for _ in range(5):
            print(lg, *math_pair(rnd, lg), sep="  |  ")
