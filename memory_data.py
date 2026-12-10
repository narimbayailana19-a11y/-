import os
"""
Память разговора: диалоги, где собеседник что-то рассказывает о себе (город, возраст, любимый цвет,
питомец, увлечение, имя), потом идёт посторонний разговор, а потом он спрашивает об этом.
Ответ можно найти только в начале разговора, поэтому модель учится искать в контексте нужное,
а не придумывать. Если факт не называли, правильный ответ — «ты мне этого не говорил».
Плюс вопросы «о ком мы говорили?» после разговора о человеке или предмете из базы знаний.

python memory_data.py  -> печатает примеры
"""
import random
import re

from knowledge import KB, ask, desc
from persona import NAMES, one

ACK = {"ru": ["Здорово!", "Понятно.", "Хорошо, запомню.", "Интересно!", "Круто!", "Ясно."],
       "kk": ["Керемет!", "Түсінікті.", "Жақсы, есімде болады.", "Қызық екен!", "Тамаша!"],
       "en": ["Cool!", "Got it.", "Okay, I'll remember that.", "Interesting!", "Nice!"]}
NOT_TOLD = {"ru": ["Ты мне этого не говорил.", "Ты мне ещё не рассказывал."],
            "kk": ["Сен маған бұны айтқан жоқсың.", "Сен маған әлі айтпадың."],
            "en": ["You haven't told me that.", "You haven't told me yet."]}

CITIES = [  # ru (в ...), kk (...да), en
    ("Алматы", "Алматыда", "Almaty"), ("Астане", "Астанада", "Astana"), ("Шымкенте", "Шымкентте", "Shymkent"),
    ("Караганде", "Қарағандыда", "Karaganda"), ("Актобе", "Ақтөбеде", "Aktobe"), ("Таразе", "Таразда", "Taraz"),
    ("Москве", "Мәскеуде", "Moscow"), ("Лондоне", "Лондонда", "London"), ("Павлодаре", "Павлодарда", "Pavlodar"),
    ("Атырау", "Атырауда", "Atyrau"), ("Костанае", "Қостанайда", "Kostanay"), ("Семее", "Семейде", "Semey")]
COLORS = [("синий", "көк", "blue"), ("красный", "қызыл", "red"), ("зелёный", "жасыл", "green"),
          ("жёлтый", "сары", "yellow"), ("белый", "ақ", "white"), ("чёрный", "қара", "black"),
          ("фиолетовый", "күлгін", "purple")]
FOODS = [("плов", "палау", "pilaf"), ("бешбармак", "бешбармақ", "beshbarmak"), ("пицца", "пицца", "pizza"),
         ("манты", "мәнті", "manti"), ("баурсаки", "бауырсақ", "baursaks"), ("мороженое", "балмұздақ", "ice cream"),
         ("суп", "сорпа", "soup"), ("шоколад", "шоколад", "chocolate")]
HOBBIES = [  # ru (люблю ...), kk (...ды жақсы көремін), en (I like ...)
    ("читать", "кітап оқуды", "reading"), ("рисовать", "сурет салуды", "drawing"),
    ("играть в футбол", "футбол ойнауды", "playing football"), ("плавать", "жүзуді", "swimming"),
    ("петь", "ән айтуды", "singing"), ("играть на домбре", "домбыра тартуды", "playing the dombra"),
    ("играть в шахматы", "шахмат ойнауды", "playing chess"), ("готовить", "тамақ пісіруді", "cooking")]
PETS = {"ru": ["Барсик", "Шарик", "Мурка", "Тайсон", "Бобик", "Рекс", "Снежок", "Пушок"],
        "kk": ["Ақтабан", "Ақбас", "Барсик", "Мырза", "Тайсон", "Сары", "Қаракөз", "Мұрка"],
        "en": ["Max", "Luna", "Bella", "Charlie", "Rocky", "Daisy", "Buddy", "Milo"]}
AGES = [12, 13, 14, 15, 16, 17, 18, 19, 20, 25, 30, 35, 40]

# слот -> язык -> (сказать о себе, спросить, ответ Аида); {v} — значение на этом языке
SLOTS = {
    "city": {"ru": (["Я живу в {v}.", "Я сейчас живу в {v}."],
                    ["Где я живу?", "В каком городе я живу?", "Ты помнишь, где я живу?"], "Ты живёшь в {v}."),
             "kk": (["Мен {v} тұрамын.", "Қазір {v} тұрамын."],
                    ["Мен қай жерде тұрамын?", "Мен қай қалада тұрамын?", "Менің қайда тұратынымды білесің бе?"],
                    "Сен {v} тұрасың."),
             "en": (["I live in {v}.", "I'm living in {v} now."],
                    ["Where do I live?", "Which city do I live in?", "Do you remember where I live?"], "You live in {v}.")},
    "age": {"ru": (["Мне {v} лет.", "Мне уже {v} лет."], ["Сколько мне лет?", "Ты помнишь, сколько мне лет?"],
                   "Тебе {v} лет."),
            "kk": (["Мен {v} жастамын."], ["Мен нешедемін?", "Менің жасым нешеде?"],
                   "Сен {v} жастасың."),
            "en": (["I am {v} years old.", "I'm {v}."], ["How old am I?", "Do you remember how old I am?"],
                   "You are {v} years old.")},
    "color": {"ru": (["Мой любимый цвет - {v}.", "Я люблю {v} цвет."], ["Какой мой любимый цвет?", "Какой цвет я люблю?"],
                     "Твой любимый цвет - {v}."),
              "kk": (["Менің сүйікті түсім - {v}.", "Мен {v} түсті жақсы көремін."],
                     ["Менің сүйікті түсім қандай?", "Мен қай түсті жақсы көремін?"], "Сенің сүйікті түсің - {v}."),
              "en": (["My favorite color is {v}.", "I love the color {v}."],
                     ["What is my favorite color?", "Which color do I like?"], "Your favorite color is {v}.")},
    "food": {"ru": (["Моя любимая еда - {v}.", "Больше всего я люблю {v}."], ["Какая моя любимая еда?", "Что я люблю есть?"],
                    "Твоя любимая еда - {v}."),
             "kk": (["Менің сүйікті тағамым - {v}."],
                    ["Менің сүйікті тағамым қандай?", "Мен не жегенді жақсы көремін?"], "Сенің сүйікті тағамың - {v}."),
             "en": (["My favorite food is {v}.", "I love {v}."], ["What is my favorite food?", "What do I like to eat?"],
                    "Your favorite food is {v}.")},
    "hobby": {"ru": (["Я люблю {v}.", "В свободное время я люблю {v}."], ["Что я люблю делать?", "Какое у меня хобби?"],
                     "Ты любишь {v}."),
              "kk": (["Мен {v} жақсы көремін.", "Бос уақытта {v} жақсы көремін."],
                     ["Мен не істегенді жақсы көремін?", "Менің хоббиім қандай?"], "Сен {v} жақсы көресің."),
              "en": (["I like {v}.", "In my free time I like {v}."], ["What do I like to do?", "What is my hobby?"],
                     "You like {v}.")},
    "dog": {"ru": (["У меня есть собака, её зовут {v}.", "Мою собаку зовут {v}."], ["Как зовут мою собаку?"],
                   "Твою собаку зовут {v}."),
            "kk": (["Менің итім бар, оның аты {v}.", "Менің итімнің аты {v}."], ["Менің итімнің аты кім?", "Итімнің аты қалай?"],
                   "Сенің итіңнің аты {v}."),
            "en": (["I have a dog named {v}.", "My dog's name is {v}."], ["What is my dog's name?", "What's my dog called?"],
                   "Your dog's name is {v}.")},
    "cat": {"ru": (["У меня есть кошка, её зовут {v}.", "Мою кошку зовут {v}."], ["Как зовут мою кошку?"],
                   "Твою кошку зовут {v}."),
            "kk": (["Менің мысығым бар, оның аты {v}.", "Менің мысығымның аты {v}."], ["Менің мысығымның аты кім?"],
                   "Сенің мысығыңның аты {v}."),
            "en": (["I have a cat named {v}.", "My cat's name is {v}."], ["What is my cat's name?", "What's my cat called?"],
                   "Your cat's name is {v}.")},
    "name": {"ru": (["Меня зовут {v}.", "Я {v}."], ["Как меня зовут?", "Ты помнишь, как меня зовут?"], "Тебя зовут {v}."),
             "kk": (["Менің атым {v}.", "Атым {v}."], ["Менің атым кім?", "Менің атымды білесің бе?"], "Сенің атың {v}."),
             "en": (["My name is {v}.", "I'm {v}."], ["What is my name?", "Do you remember my name?"], "Your name is {v}.")},
}
LI = {"ru": 0, "kk": 1, "en": 2}


def value(rnd, slot, lang):
    if slot == "city":
        return rnd.choice(CITIES)[LI[lang]]
    if slot == "age":
        return str(rnd.choice(AGES))
    if slot in ("color", "food", "hobby"):
        return rnd.choice({"color": COLORS, "food": FOODS, "hobby": HOBBIES}[slot])[LI[lang]]
    if slot in ("dog", "cat"):
        return rnd.choice(PETS[lang])
    return rnd.choice(NAMES[lang])


PERSONAL = r"меня|мне|мой|моя|моё|мое|менің|мені|маған|\bmy\b|\bme\b|не говорил|айтқан жоқ|айтпадың|haven't told"


def filler(rnd, lang):
    """Посторонняя реплика и ответ (без знакомств, чтобы в разговоре не было чужих имён)."""
    while True:
        q, a = one(rnd, lang)
        if any(n in q or n in a for n in NAMES[lang]) or re.search(PERSONAL, q + " " + a, re.I):
            continue   # вопросы о самом собеседнике («как меня зовут?») здесь только запутают
        return [q, a]


def low(t, rnd):
    return t.lower().rstrip(".?!") if rnd.random() < 0.3 else t


# доли «о чём говорили» и «спросили то, чего не говорили»; экзамен берёт значения по умолчанию
_TOPIC_P = float(os.environ.get("MEM_TOPIC_P", 0.2))
_NOT_P = float(os.environ.get("MEM_NOT_P", 0.15))


def memory_pair(rnd, lang):
    """(контекст, ответ): факт(ы) о собеседнике -> посторонний разговор -> вопрос об одном из них."""
    if rnd.random() < _TOPIC_P:
        return topic_pair(rnd, lang)
    slots = rnd.sample(list(SLOTS), rnd.randint(1, 3))
    vals = {s: value(rnd, s, lang) for s in slots}
    ctx = []
    for s in slots:
        ctx += [low(rnd.choice(SLOTS[s][lang][0]).format(v=vals[s]), rnd), rnd.choice(ACK[lang])]
        for _ in range(rnd.choice([0, 0, 1, 2])):   # между фактами тоже бывает болтовня
            ctx += filler(rnd, lang)
    for _ in range(rnd.randint(0, 8)):              # посторонний разговор перед вопросом (бывает длинный)
        if rnd.random() < 0.2:
            e = rnd.choice(KB)
            ctx += [ask(rnd, lang, e), desc(e, lang)]
        else:
            ctx += filler(rnd, lang)
    if rnd.random() < _NOT_P:                       # спросили о том, чего не говорили
        rest = [s for s in SLOTS if s not in slots and s != "name"]
        q = rnd.choice(SLOTS[rnd.choice(rest)][lang][1])
        return ctx + [low(q, rnd)], rnd.choice(NOT_TOLD[lang])
    s = rnd.choice(slots)
    return ctx + [low(rnd.choice(SLOTS[s][lang][1]), rnd)], SLOTS[s][lang][2].format(v=vals[s])


TOPIC_Q = {"ru": ["О ком мы говорили?", "О чём мы сейчас говорили?", "Про кого я спрашивал?", "Напомни, о чём мы говорили?"],
           "kk": ["Біз кім туралы сөйлестік?", "Біз не туралы сөйлестік?", "Мен кім туралы сұрадым?"],
           "en": ["Who were we talking about?", "What were we talking about?", "What did I ask about?"]}
TOPIC_A = {"ru": "Мы говорили про {n}.", "kk": "Біз {n} туралы сөйлестік.", "en": "We talked about {n}."}


def topic_pair(rnd, lang):
    e = rnd.choice(KB)
    n = {"ru": e[1][1], "kk": e[2], "en": e[3]}[lang]
    ctx = [ask(rnd, lang, e), desc(e, lang)]
    for _ in range(rnd.randint(0, 2)):
        ctx += filler(rnd, lang)
    return ctx + [low(rnd.choice(TOPIC_Q[lang]), rnd)], TOPIC_A[lang].format(n=n)


if __name__ == "__main__":
    rnd = random.Random(0)
    for lg in ("ru", "kk", "en"):
        for _ in range(3):
            c, a = memory_pair(rnd, lg)
            print(" | ".join(c), "\n   =>", a)
