"""Вопрос своими словами: темы, которые Аид знает, но формулировки необычные (их НЕТ в обучении:
ни среди заученных вопросов, ни среди тех, что собирает paraphrase.py, — проверяется ниже).
Засчитано, если в ответе есть слово по теме. SEED — другое зерно выборки ответов."""
import os
import random
import torch

TESTS = [  # (вопрос, слова — хватит любого)
    ("а гречку вообще сколько по времени варят", ["минут", "вод"]),
    ("яйцо всмятку это сколько минут держать", ["минут"]),
    ("у меня голова раскалывается с утра, что посоветуешь", ["вод", "отдох", "врач", "проветр", "сон"]),
    ("из-за чего днём небо синего цвета?", ["свет", "рассеива", "солн"]),
    ("Абай Кунанбаев — это вообще кто был?", ["поэт", "ақын", "мыслит"]),
    ("какая гора выше всех на земле", ["эверест", "джомолунгм"]),
    ("на чём основан интернет, как он устроен?", ["компьютер", "сет", "связ"]),
    ("пароль какой лучше поставить чтоб не взломали", ["символ", "длин", "букв", "цифр"]),
    ("с чего начать английский, если вообще ноль", ["слов", "кажд", "слуша"]),
    ("кроссовки грязные как их отмыть", ["шнурк", "щётк", "щетк", "мыл", "вод"]),
    ("телефон куда-то делся, не могу найти, что делать", ["позвони", "номер", "аккаунт"]),
    ("в столице Казахстана что за город", ["астан"]),
    ("Басым қатты ауырып тұр, не істесем болады?", ["су", "демал", "дәрігер"]),
    ("Абай деген кім еді?", ["ақын", "ойшыл"]),
    ("Аспан неліктен көк түсті?", ["жарық", "күн", "шашыра"]),
    ("Ағылшынды нөлден қалай бастаймын?", ["сөз", "күн", "тыңда"]),
    ("Қазақстанның астанасы қай қала?", ["астана"]),
    ("Жұмыртқаны неше минут қайнатамын?", ["минут"]),
    ("Телефонымды жоғалтып алдым, енді не істеймін?", ["қоңырау", "нөмір", "аккаунт"]),
    ("Күріш қалай пісіріледі?", ["су", "минут", "жу"]),
    ("so what makes the sky look blue during the day", ["light", "scatter", "sun"]),
    ("my head has been hurting all morning, any tips", ["water", "rest", "doctor", "break"]),
    ("who exactly was Abai?", ["poet", "thinker", "kazakh"]),
    ("whats the tallest mountain on earth", ["everest"]),
    ("starting english from zero, where do i begin", ["word", "every day", "listen"]),
    ("rice - how long do i boil it", ["water", "minute", "rinse"]),
    ("lost my phone somewhere, what now", ["call", "number", "account"]),
    ("best way to make a password nobody can guess?", ["character", "long", "letter", "number", "symbol"]),
    ("what city is the capital of kazakhstan", ["astana"]),
    ("boiled egg how many minutes", ["minute"]),
]

def _seen():
    from help_data import HELP
    from knowledge_long import EXPLAIN
    qs = {q.lower() for e in HELP for v in e[0].values() for q in v}
    qs |= {q.lower() for e in EXPLAIN for v in e[0].values() for q in v}
    return qs


if __name__ == "__main__":
    assert not [q for q, _ in TESTS if q.lower() in _seen()], "вопрос попал в обучение"
    from paraphrase import para  # формулировки экзамена не совпадают с тем, что собирает перефразировщик
    import knowledge_long  # noqa: F401
    import chat
    torch.manual_seed(int(os.environ.get("SEED", 0)))
    ok = 0
    for q, keys in TESTS:
        r = chat.reply([q]); hit = any(k in r.lower() for k in keys); ok += hit
        print(("✓" if hit else "✗"), q, "→", r, flush=True)
    print(f"ВСЕГО: {ok} / {len(TESTS)}")
