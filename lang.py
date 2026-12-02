"""
Язык ответа. Аид отвечает на том языке, на котором к нему обратились,
если его не попросили о другом («Расскажи по-английски», «Орысшаға аудар»).

1. Язык сообщения определяем по буквам: латиница -> английский; кириллица с буквами
   ә ғ қ ң ө ұ ү һ і (или частыми казахскими словами) -> казахский; остальная кириллица -> русский.
2. Пока Аид пишет ответ, кусочки слов чужого алфавита запрещены: латиница в русском
   и казахском ответе, кириллица в английском, казахские буквы в русском.
3. Русский и казахский пишутся одной кириллицей, поэтому из нескольких вариантов ответа
   выбирается тот, что на нужном языке.
"""
import re

KK_LET = set("әғқңөұүһіӘҒҚҢӨҰҮҺІ")
KK_WORDS = {"мен", "сен", "алу", "неше", "болады", "сенің", "менің", "салем", "салам", "рахмет", "жаксы", "калай", "калайсын",
            "кандай", "иа", "жок", "ма", "ме", "ба", "бе", "па", "пе", "атын", "кайда", "кайырлы", "сау"}
CYR = re.compile("[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]")
LAT = re.compile("[A-Za-z]")
WANT = [  # просьба ответить на другом языке
    ("kk", re.compile(r"(?i)по-казахски|на казахск|қазақша|қазақшаға|in kazakh|to kazakh|into kazakh")),
    ("en", re.compile(r"(?i)по-английски|на английск|ағылшынша|ағылшыншаға|in english|to english|into english")),
    ("ru", re.compile(r"(?i)по-русски|на русск|орысша|орысшаға|in russian|to russian|into russian")),
]
MEANING = re.compile(r"(?i)что значит|что означает|как перевести|деген не|нені білдіреді|what does|mean\b|переведи\b(?!.*на )")


def lang_of(text):
    c, l = len(CYR.findall(text)), len(LAT.findall(text))
    if not c and not l:
        return None
    if l > c:
        return "en"
    words = set(re.findall(r"[а-яёәғқңөұүһі]+", text.lower()))
    if any(ch in KK_LET for ch in text) or words & KK_WORDS:
        return "kk"
    return "ru"


def target_lang(history):
    """На каком языке отвечать: 'ru', 'kk', 'en' или None (не ограничиваем)."""
    last = history[-1] if history else ""
    asked = [lg for lg, r in WANT if r.search(last)]
    if asked:
        return None if MEANING.search(last) else asked[0]
    # сообщения человека: последнее, предпоследнее его и т.д.
    for t in history[::-1][::2]:
        lg = lang_of(t)
        if lg:
            return lg
    return None


def exclusive_tokens(tok, ratio=30):
    """Кусочки слов, которые в обучающих текстах встречаются почти только в русском
    (или почти только в казахском). Кроме тех, что есть в собственных ответах Аида на нужном языке
    (имена вроде «Пушкин» в казахском ответе должны остаться)."""
    import numpy as np
    import persona, knowledge
    V = len(tok.vocab)
    c = {k: np.bincount(np.fromfile(f"data/{k}_train.bin", dtype=np.uint16), minlength=V) for k in ("ru", "kk")}
    p = {k: (v + 1) / (v.sum() + V) for k, v in c.items()}
    own = {"ru": set(), "kk": set()}
    for lg in own:
        texts = [a for qs, ans in persona.INTENTS[lg] + persona.FACTS[lg] for a in ans + qs]
        texts += [e[4 + ("ru", "kk").index(lg)] for e in knowledge.KB]
        for t in texts:
            own[lg].update(tok.encode(" " + t))
    ru_only = [i for i in range(5, V) if CYR.search(tok.vocab[i]) and p["ru"][i] > ratio * p["kk"][i] and i not in own["kk"]]
    kk_only = [i for i in range(5, V) if CYR.search(tok.vocab[i]) and p["kk"][i] > ratio * p["ru"][i] and i not in own["ru"]]
    return ru_only, kk_only


def ban_lists(tok, exclusive=None):
    """Какие токены запрещены для каждого языка ответа."""
    out = {"ru": [], "kk": [], "en": []}
    if exclusive:
        out["kk"] += exclusive[0]
        out["ru"] += exclusive[1]
    for i, piece in enumerate(tok.vocab):
        if i < 5:   # служебные токены (<sep>, <eod>…) не трогаем
            continue
        if LAT.search(piece):
            out["ru"].append(i)
            out["kk"].append(i)
        if CYR.search(piece):
            out["en"].append(i)
        if any(ch in KK_LET for ch in piece):
            out["ru"].append(i)
    return {k: sorted(set(v)) for k, v in out.items()}


def switched(history):
    """Собеседник только что перешёл на другой язык: старый разговор лишь сбивает модель."""
    users = history[::-1][::2]
    if len(users) < 2 or any(r.search(users[0]) for _, r in WANT):   # «переведи на русский» — контекст нужен
        return False
    a, b = lang_of(users[0]), next((lang_of(t) for t in users[1:] if lang_of(t)), None)
    return bool(a and b and a != b)


FOLLOWUP = re.compile(r"(?i)\b(это|этот|that|it|this)\b|мұны|осыны|соны|^а ")


def fresh_context(history):
    """Отвечать только на последнее сообщение, без старого разговора:
    человек сменил язык или дал самостоятельное задание на перевод («Как по-казахски спасибо?»).
    «Переведи на русский» / «Скажи это по-английски» относятся к сказанному, там контекст нужен."""
    last = history[-1] if history else ""
    if any(r.search(last) for _, r in WANT):
        words = re.findall(r"\w+", last)
        return len(words) > 3 and not FOLLOWUP.search(last)
    return switched(history)
