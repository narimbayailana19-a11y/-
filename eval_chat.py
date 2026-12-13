"""Живой разговор на казахском и английском: вопросы своими словами (их НЕТ в обучении).
Засчитано, если ответ на том же языке и в нём есть слово по теме."""
import torch
import persona
from lang import lang_of
TESTS = [
    ("Бүгін күнің жақсы өтті ме?", ["күн", "жақсы", "өтті", "сен"]),
    ("Сенбі күні не істесем екен?", ["серуен", "дос", "фильм", "демал", "табиғат", "кітап"]),
    ("Қандай ән тыңдаған дұрыс?", ["ән", "музыка", "домбыра", "тыңда"]),
    ("Кешке қандай кино көрсем болады?", ["фильм", "мультфильм", "комедия", "жанр", "көр"]),
    ("Маған бір кітап айтшы", ["кітап", "оқы", "абай", "ханзада"]),
    ("Саған қандай тағам ұнайды?", ["бешбармақ", "бауырсақ", "тағам", "тамақ"]),
    ("Бүгін көңілім түсіп тұр", ["өкінішті", "не болды", "тыңда", "серуен", "өтеді"]),
    ("Ертең менің туған күнім", ["туған күн", "құттықта", "тойла", "тіле"]),
    ("Әбден шаршадым ғой", ["демал", "ұйқ", "шай", "жат"]),
    ("Маған қызық бірдеңе айтып берші", ["сегізаяқ", "бал", "қазақстан", "жүрек"]),
    ("Мен Қарағандыданмын", ["қала", "ұнай", "керемет"]),
    ("Жазда қайда демалуға барайын?", ["бурабай", "шарын", "көлсай", "алакөл", "тау", "теңіз"]),
    ("How was your day today?", ["day", "chat", "talk", "you"]),
    ("Got any plans ideas for Saturday?", ["walk", "friend", "film", "movie", "rest", "outside"]),
    ("Which songs do you like?", ["music", "song", "lyric", "listen"]),
    ("I feel really down today", ["sorry", "happen", "listen", "walk", "pass"]),
    ("Any book you'd recommend?", ["book", "read", "prince", "island"]),
    ("I'm really worn out", ["rest", "sleep", "tea", "break", "bed"]),
    ("Tell me a cool fact", ["octopus", "honey", "kazakhstan", "heart"]),
    ("Where should I go on holiday?", ["kazakhstan", "burabay", "charyn", "mountain", "sea", "lake"]),
    ("I can't think of anything to do", ["walk", "read", "friend", "game", "new", "chat"]),
    ("Good news, I passed my driving test!", ["congrat", "well done", "wonderful", "happy"]),
]
seen = {q.lower() for lg in persona.INTENTS for qs, _ in persona.INTENTS[lg] for q in qs}
assert not [q for q, _ in TESTS if q.lower() in seen], "вопрос попал в обучение"
import chat
torch.manual_seed(int(__import__("os").environ.get("SEED", 0))); ok = 0
for q, keys in TESTS:
    r = chat.reply([q]); same = lang_of(r) in (lang_of(q), None)
    hit = same and any(k in r.lower() for k in keys); ok += hit
    print(("✓" if hit else "✗"), q, "→", r)
print(f"ВСЕГО: {ok} / {len(TESTS)}")
