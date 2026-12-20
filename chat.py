"""
Шаг 5. Приложение для общения с нейросетью.

  python chat.py          — веб-чат на http://localhost:8000 (сначала python export.py)
  python chat.py --cli    — чат прямо в терминале
"""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch

from crossling import tagged
from game_kind import asked_kind, game_kind

from model import GPT, Config
from tokenizer import BPETokenizer, SEP, EOD, PAD, UNK, TXT

HERE = Path(__file__).parent
torch.set_num_threads(int(__import__("os").environ.get("THREADS", 4)))

import os
import re

ck = torch.load(HERE / "data" / os.environ.get("MODEL", "aid.pt"), map_location="cpu")
model = GPT(Config(**ck["cfg"]))
model.load_state_dict(ck["model"])
model.eval()
tok = BPETokenizer.load(os.environ.get("TOK", HERE / "data" / "tokenizer.json"))
from lang import lang_of, target_lang, ban_lists, fresh_context
import json as _json
_ex = _json.load(open(HERE / "web" / "meta.json", encoding="utf-8")).get("lang_exclusive")
BANS = ban_lists(tok, _ex)
MAX_NEW = int(os.environ.get("MAX_NEW", 56))        # обычный ответ: 1-2 предложения
MAX_NEW_LONG = int(os.environ.get("MAX_NEW_LONG", 160))  # «расскажи подробно», «почему?»: до 4-5 предложений
LONG_Q = re.compile(r"подробн|побольше|расскажи (про|о |об |мне|ещё|еще)|объясни|почему|зачем|как работает|как появляется|как летает|tell me (about|more)|explain|\bwhy\b|how does|how do|in detail|go on|толығырақ|кеңірек|түсіндір|туралы айт|неге|қалай жұмыс|тағы айт|^ещё|^еще|посоветуй|дай совет|помоги|help me|advice|кеңес бер|көмектес", re.I)


FOLLOW_WORDS = set("подробнее подробно побольше расскажи объясни мне ещё еще про него нём ней неё них этом этого это об о пожалуйста tell me more about explain in detail go on it him her this that them please толығырақ кеңірек айтып бер түсіндір туралы айт тағы оны ол сол бұл почему зачем why неге а and ну так да".split())


def new_topic(t):
    """«Расскажи подробно про Казахстан» — новая тема: прошлые реплики только путают модель.
    «Расскажи подробнее» или «Tell me more about him» — продолжение, тут нужен весь разговор."""
    return any(w.lower() not in FOLLOW_WORDS for w in re.findall(r"\w+", t))


KNOW_Q = re.compile(r"^\s*(а\s+)?(кто так|кто был|кто написал|что такое|что значит|какая столица|где находится|who (is|was|wrote)\b|what (is|are|was)\b|where is\b|[\w-]+ (кім|деген не|дегеніміз не)\b)", re.I)
ME_W = re.compile(r"(^|[^\w])(я|мой|моя|моё|мое|мои|меня|мне|ты|тебя|тебе|твой|твоя|i|my|me|you|your|мен|менің|маған|мені|сен|сенің|саған)([^\w]|$)", re.I)


def knowledge_q(t):
    """«Кто такой Гагарин?», «Что такое солнце?» — вопрос о мире, а не о собеседнике.
    Отвечаем на него без старого разговора: длинная переписка только сбивает модель."""
    return bool(KNOW_Q.search(t)) and not ME_W.search(t)


def wants_long(t):
    """Просят рассказать подробно или объяснить — ответ может быть длинным."""
    return bool(LONG_Q.search(t))
N_CAND = 6      # сколько вариантов ответа придумывать
MMI = 0.5       # насколько сильно штрафовать «универсальные» ответы, не связанные с репликой
MAX_GAP = 0.6   # насколько вариант может быть менее вероятным (на токен), чем самый вероятный


QUESTION = re.compile(r"(?i)^[0-9]+ ?(\+ ?|плюс |минус |умножить на |разделить на |plus |minus |times |divided by |қосу |алу |көбейту |бөлу )[0-9]+|^(кто|что|где|как|когда|почему|зачем|сколько|какой|какая|какое|какие|куда|откуда|чей|what|who|where|when|why|how|do|does|did|are|is|can|will|would|could|should|have|has)(?![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])|(?<![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])(кім|не|неге|неше|қай|қанша|ма|ме|ба|бе|па|пе)(?![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])|(?<![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])(қалай|қайда|қашан|қандай|қанша|нешін|кімсің|кімнің)|(?<![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])ли(?![А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z])")


MATH_W = {"ru": {"+": "плюс", "-": "минус", "*": "умножить на", "/": "разделить на"},
          "kk": {"+": "қосу", "-": "алу", "*": "көбейту", "/": "бөлу"},
          "en": {"+": "plus", "-": "minus", "*": "times", "/": "divided by"}}
MATH_OP = {"+": "+", "-": "-", "−": "-", "–": "-", "*": "*", "×": "*", "x": "*", "х": "*", "·": "*", "/": "/", ":": "/", "÷": "/"}


def math_words(t, hint=None):
    """Знаков «+», «=» и т.п. нет в словаре: «23+45=» -> «23 плюс 45?» (на языке фразы или разговора)."""
    if not re.search(r"[0-9] ?[-+−–*×xх·/:÷] ?[0-9]", t):
        return t
    lang = "kk" if re.search("[ӘәҒғҚқҢңӨөҰұҮүҺһІі]", t) else "en" if re.search("[A-Za-wyz]", t) else \
        "ru" if re.search("[А-Яа-яЁё]", t.replace("х", "")) else (hint or "ru")
    prev = None
    while prev != t:
        prev = t
        t = re.sub(r"([0-9]) ?([-+−–*×xх·/:÷]) ?([0-9])", lambda m: f"{m[1]} {MATH_W[lang][MATH_OP[m[2]]]} {m[3]}", t)
    return re.sub(r" ?= ?\??", "?", t).strip()


OP_WORD = {"плюс": "+", "қосу": "+", "plus": "+", "минус": "-", "алу": "-", "minus": "-",
           "умножить на": "*", "көбейту": "*", "times": "*", "разделить на": "/", "бөлу": "/", "divided by": "/"}
ASK = {"ru": "Сколько будет {a} {op} {b}?", "kk": "{a} {op} {b} неше болады?", "en": "What is {a} {op} {b}?"}


def retarget_math(t, lang):
    """Язык ответа выбран вручную, а пример задан на другом: «Сколько будет 9 минус 7?» при казахском
    превращаем в «9 алу 7 неше болады?» — так модель отвечает на нужном языке, а не переводит на ходу."""
    m = re.search(r"([0-9]+) (" + "|".join(OP_WORD) + r") ([0-9]+)", math_words(t, lang), re.I)
    if not m or lang_of(t) == lang:
        return t
    return ASK[lang].format(a=m[1], op=MATH_W[lang][OP_WORD[m[2].lower()]], b=m[3])

# ---- просьбы о переводе слова: любую формулировку приводим к той, на которой модель переводит лучше всего ----
# (замер на 30 словах словаря: «Как будет кошка по-казахски?» модель путает, «Как по-казахски кошка?» — 27-28 из 30)
TR_TGT = [("en", r"по-английски|на английск\w*|ағылшынша\w*|ағылшын тілі\w*|(?:in|to|into) english"),
          ("kk", r"по-казахски|на казахск\w*|қазақша\w*|қазақ тілі\w*|(?:in|to|into) kazakh"),
          ("ru", r"по-русски|на русск\w*|орысша\w*|орыс тілі\w*|(?:in|to|into) russian")]
TR_ASK = re.compile(r"(?i)переве|перевод|как будет|как сказать|как по-|как на |translat|how (?:do you|to|do i) say|what(?: is|'s)|аудар|қалай болады|қалай айтылады|қалай деймін|деген сөз")
TR_FILL = re.compile(r"(?i)(?<!\w)(переведи(?:те)?|перевести|перевод|перевод слова|как|будет|сказать|слово|слова|язык|языке|пожалуйста|мне|а|это|"
                     r"translate|translation|of|how|do|you|i|to|say|what|is|what's|the|word|please|in|into|"
                     r"аудар|аударшы|аударып|бер|берші|қалай|болады|айтылады|деймін|деген|сөз\w*|тіліне|тілінде|"
                     r"что|значит|означает|переводится|does|mean|meaning|не|дегеніміз|мағынасы)(?!\w)")
from translate_dict import WORDS as _W1
from translate_dict2 import WORDS2 as _W2
KK_DICT = {w[1].lower() for w in _W1 + _W2} - {w[0].lower() for w in _W1 + _W2}
# «Что значит window?», «Как переводится слово teacher?», «Алма деген не?» — язык перевода не назван: переводим на язык вопроса
TR_MEAN = re.compile(r"(?i)что (?:значит|означает)|как переводится|перевод слова|what does .+ mean|meaning of|деген (?:не|сөз не)|дегеніміз не|мағынасы")
TR_CANON = {("ru", "en"): "Как по-английски {w}?", ("ru", "kk"): "Как по-казахски {w}?", ("en", "ru"): "What is {w} in Russian?",
            ("en", "kk"): "Как по-казахски {w}?", ("kk", "ru"): "Переведи на русский: {w}", ("kk", "en"): "Как по-английски {w}?"}


def translate_canon(t):
    """«Переведи на английский слово собака» -> «Как по-английски собака?»; None, если это не просьба перевести 1-3 слова."""
    for tgt, pat in TR_TGT:
        m = re.search(pat, t, re.I)
        if m:
            break
    else:
        if not TR_MEAN.search(t):
            return None
        tgt, m = None, re.match(r"", t)
    rest = t[:m.start()] + " " + t[m.end():]
    if not TR_ASK.search(t) and not TR_MEAN.search(t) and len(rest.split()) > 2:
        return None
    w = TR_FILL.sub(" ", re.sub(r"[«»\"'“”„?!.,:;—()-]", " ", rest))
    w = re.sub(r"\s+", " ", w).strip()
    if not w or len(w.split()) > 3 or re.search(r"\d", w):
        return None
    # язык слова: латиница — английский; казахское слово или вся просьба по-казахски — казахский
    src = "en" if re.search(r"[A-Za-z]", w) else "kk" if "kk" in (lang_of(w), lang_of(rest)) or w.lower() in KK_DICT else "ru"
    if tgt is None:   # язык вопроса без самого слова
        q = "kk" if re.search(r"(?i)деген|дегеніміз|мағынасы", t) else lang_of(re.sub(re.escape(w), " ", t, flags=re.I)) or "ru"
        if q == src:   # «Что значит любовь?» — это вопрос о смысле, а не перевод
            return None
        tgt = q
    if src == tgt:
        return None
    return TR_CANON[(src, tgt)].format(w=w.lower())


def normalize(t, hint=None):
    """Пользователь пишет «привет», «қалайсың», «how are you». В обучающих диалогах реплики выглядят
    как «Привет.», «Қалайсың?», «How are you?». Приводим к такому виду."""
    t = re.sub(r"\s+", " ", t.strip())
    if not t:
        return t
    c = translate_canon(t)
    if c:
        return c
    t = math_words(t, hint)
    t = t[0].upper() + t[1:]
    t = re.sub(r"\bi\b", "I", t)
    if t[-1] not in ".!?":
        t += "?" if QUESTION.search(t) else "."
    return t


def shorten(t):
    """Длинный прошлый ответ в контексте оставляем первым предложением:
    модель училась помнить разговор из коротких реплик, длинные её сбивают."""
    if len(t) <= 120:
        return t
    m = re.match(r".+?[.!?](?=\s|$)", t)
    return m.group(0) if m else t


def context_ids(history, max_new=MAX_NEW):
    ids = []
    for i, t in enumerate(history):
        if i < len(history) - 2:
            t = shorten(t)
        ids += [SEP] + tok.encode(" " + t)
    ids.append(SEP)
    limit = model.c.ctx - max_new
    return [EOD] + ids if len(ids) < limit else ids[-limit:]  # EOD = «начало разговора»


@torch.no_grad()
def logprob(prefix, reply_ids):
    """Средний log P(ответ | prefix) на токен (вместе с завершающим <sep>)."""
    seq = (prefix + reply_ids + [SEP])[-model.c.ctx:]
    n = len(reply_ids) + 1
    logits, _ = model(torch.tensor([seq]))
    lp = torch.log_softmax(logits[0, -n - 1:-1].float(), -1)
    return lp.gather(1, torch.tensor(seq[-n:])[:, None]).mean().item()


MATH = re.compile(r"[0-9]+\D{1,40}?[0-9]+|(после|after|кейін)\D{0,20}[0-9]+|[0-9]+\D{0,20}(кейін|после|after)", re.I)


MATH_VOTES = 9
CODE_MAX = 300   # код: до ~250 токенов (code_data.py)
FENCE = "```"
CODE_Q = re.compile(r"(?i)(код|программ|скрипт|javascript|\bjs\b|\bcode\b|program|script|бағдарлама|кодын|кодты|\bкод\b)"
                    r"|(угада|отгад|загадыва|guess|санды тап|сан таб|сан ойла|камень.{0,3}ножниц|rock.{0,3}paper|тас.{0,3}қайшы)")


def is_code(t):
    """Просьба написать программу: отвечаем кодом, без истории разговора и без штрафа за повторы."""
    return bool(CODE_Q.search(t)) and bool(re.search(r"(?i)напиш|сдела|написа|придума|созда|код|write|make|create|code|жаз|жаса|хочу|программ|program|бағдарлама", t))


GAME_Q = re.compile(r"(?i)(игр|game|ойын|змейк|змею|змея|snake|жылан|кликер|clicker|крестики|tic.?tac|noughts|секундомер|stopwatch|кубик|dice|сүйек|монетк|coin|тиын|"
                    r"реакци|reaction|викторин|quiz|\bhtml\b|интерфейс|браузер|browser|кнопк|button|"
                    r"камень|ножниц|цу-?е-?фа|rock.?paper|scissors|roshambo|қайшы|айқыш|секундамер|засекалк|тапалк|тыкалк|клик|отгада|батырма)")
GAME_PRE = {"ru": "Вот игра «", "kk": "Міне, «", "en": "Here is"}
from game_data import INTRO as _INTRO
NAMED_KINDS = {"snake"}   # другим играм полная подсказка мешает: «угадай число» просят и как консольную программу
GAME_NAMED = {l: _INTRO[l][0] + "\n```\n" for l in ("ru", "kk", "en")}   # вся первая строка как в INTRO + начало блока кода: дальше только код
from game_data import TITLE as GAME_TITLE
GAME_LI = {"ru": 0, "kk": 1, "en": 2}
GAME_MAX = int(__import__("os").environ.get("GAME_MAX", 850))   # игра на HTML: до ~800 токенов (game_data.py)


def is_game(t):
    """Просьба сделать игру/страничку с интерфейсом: длинный HTML-ответ."""
    return bool(GAME_Q.search(t)) and bool(re.search(r"(?i)переделай|переделать|замени|теперь|вместо|redo|change|turn it|instead|енді|орнына|напиш|сдела|написа|придума|созда|запрограммир|нужен|нужна|нужны|хочу|собер|сверста|закод|наброс|наки|сварган|покаж|изобраз|сгенерир|сооруд|мне бы|можешь|мог бы|давай|жду код|write|make|create|build|code|give me|i need|i want|can you|could you|whip|жаз|жаса|керек|қажет|құрастыр|бағдарлама|\bhtml\b|javascript|\bjs\b|браузер|веб|сайт|страничк|browser|web|файл|интерфейс|батырма", t)) \
        and not re.search(r"(?i)поигра|сыгра|\bplay\b|ойнайық|ойнайық|ойнаймыз", t)


def is_math(t):
    """Вопрос с числами (пример, сравнение, задача) — на него отвечаем по одному вопросу и без фантазий."""
    return bool(MATH.search(t))


CONS_W = 1.5   # вес согласия варианта с остальными при выборе ответа
from chat_filter import RUDE, HUH_RE

GAME_TRIES = int(os.environ.get("GAME_TRIES", 6))   # игра: до стольких попыток, пока не выйдет рабочая


def code_ok(t, game=False):
    """В ответе непустая программа без синтаксических ошибок (проверка как в браузере: тело async-функции, node --check)."""
    m = t.split(FENCE)
    if len(m) < 3 or not m[1].strip():
        return False
    html = m[1].lstrip().split("\n", 1)[-1].lstrip().startswith("<") or m[1].lstrip().startswith("<")
    if game and not html:   # просили игру с кнопками, а вышла консольная программа
        return False
    if html:   # HTML-игра: целиком, с закрытыми тегами, есть кнопка, и скрипт без синтаксических ошибок
        if not ("</script>" in m[1] or "</html>" in m[1] or "</body>" in m[1]):
            return False
        if not re.search(r"<button|onclick|addEventListener", m[1], re.I):
            return False
        body = "\n;\n".join(re.findall(r"<script[^>]*>(.*?)</script>", m[1], re.S | re.I))
    import shutil, subprocess, tempfile
    node = shutil.which("node")
    if not node:
        return True
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as f:
        f.write(("function page() {\n" + body + "\n}\n") if html else ("async function main(print, input) {\n" + m[1] + "\n}\n"))
    r = subprocess.run([node, "--check", f.name], capture_output=True)
    __import__("os").unlink(f.name)
    return r.returncode == 0


def reply(history, temperature=0.75, top_k=40, top_p=0.9, rep_penalty=1.15, n_cand=N_CAND, mmi=MMI,
          return_all=False, lang=None):
    """history — список реплик по очереди (последняя — от человека).
    Придумываем несколько ответов и выбираем самый связный:
      оценка = log P(ответ | разговор) - mmi * log P(ответ без разговора).
    lang — 'ru', 'kk' или 'en': отвечать только на этом языке (None — на языке собеседника)."""
    norm = []
    for i, t in enumerate(history):   # «2+2» без слов — на языке, на котором шёл разговор
        hint = next((lang_of(norm[j]) for j in range(i - 2, -1, -2) if lang_of(norm[j])), None)
        norm.append(normalize(t, lang or hint))
    history = norm
    if lang:   # язык ответа выбран вручную: всегда отвечаем на нём
        history[-1] = retarget_math(history[-1], lang)
    want = lang or target_lang(history)
    game = is_game(history[-1])
    code = game or is_code(history[-1])
    math = not code and is_math(history[-1])
    huh = len(history) >= 3 and HUH_RE.match(history[-1].strip())
    if huh:   # «Эм.», «?», «Не понял»: признаём, что ответ был непонятным, и объясняем проще; штраф за общие фразы не нужен
        mmi = 0.0
        want = want or next((lang_of(history[j]) for j in (-2, -3) if lang_of(history[j])), None) or "ru"
    if code:
        temperature, rep_penalty, mmi, n_cand = 0.3, 1.0, 0.0, 2
    if math:   # пример: считаем аккуратно — без штрафа за повтор цифр, без MMI, только по самому вопросу
        temperature, rep_penalty, mmi, n_cand = 0.6, 1.0, 0.0, MATH_VOTES
    max_new = GAME_MAX if game else CODE_MAX if code else MAX_NEW_LONG if wants_long(history[-1]) and not math else MAX_NEW
    fresh = code or math or fresh_context(history) or knowledge_q(history[-1]) or (max_new == MAX_NEW_LONG and new_topic(history[-1]))
    # «Расскажи подробнее» — продолжение последнего ответа: хватает последнего вопроса и ответа
    more = max_new == MAX_NEW_LONG and not fresh
    ctx = history[-1:] if fresh else history[-3:] if more else history
    if lang and not math and lang_of(history[-1]) not in (lang, None):
        # человек пишет на другом языке: метка «(in English)» подсказывает модели язык ответа (см. crossling.py)
        ctx = ctx[:-1] + [tagged(ctx[-1], lang)]
    if huh:   # переспрос: нужен прошлый вопрос и ответ
        ctx = history[-3:]
    ids = context_ids(ctx, max_new)
    pre = ""
    if huh:   # переспрос: модель выбирает самую вероятную для неё фразу-уточнение (сама писать её надёжно пока не умеет)
        from huh_data import ASK
        sc = sorted(((logprob(ids, tok.encode(" " + a)), a) for a in ASK[want] if a != history[-2]), reverse=True)
        return [(x, a, x, 0.0) for x, a in sc] if return_all else sc[0][1]
    kind = asked_kind(history[-1]) if game else None   # какую игру просили (крестики-нолики, кубик…)
    if game:   # игра: начало ответа подсказываем («Вот игра «…»), дальше модель пишет сама
        gl = want or lang_of(history[-1]) or "ru"
        pre = GAME_PRE.get(gl, GAME_PRE["ru"])
        if kind in NAMED_KINDS:   # змейка: подсказываем всю первую строку и начало кода (иначе модель сбивается на другую игру)
            pre = GAME_NAMED[gl if gl in GAME_NAMED else "ru"].format(name=GAME_TITLE[kind][GAME_LI.get(gl, 0)])
        ids = ids + tok.encode(" " + pre)
    ban = [PAD, EOD, TXT] + ([] if code else [UNK]) + (BANS[want] if want and not code else [])   # код пишется латиницей при любом языке
    fits = lambda t: kind is None or game_kind(t) == kind
    good = lambda t: code_ok(t, game) and fits(t)   # игра: рабочая и именно та, что просили
    cands = {}
    tries = 0
    while tries < n_cand or (want and not code and tries < 2 * n_cand and not any(lang_of(tok.decode(c)) == want for c in cands)) \
            or (code and tries < (GAME_TRIES if game else 4) and not any(good(tok.decode(c)) for c in cands)):
        tries += 1
        # игра не та или не работает: следующие попытки смелее (иначе при 0.3 выходит одно и то же)
        # первая попытка — без случайности (самый вероятный токен): длинную программу так легче написать без опечаток
        t_now = (0.01 if tries == 1 else min(temperature + 0.1 * (tries - 2), 0.8)) if game else temperature
        out = model.generate(ids, max_new=max_new, temperature=t_now, top_k=top_k, top_p=top_p,
                             rep_penalty=rep_penalty, stop_ids=(SEP, EOD), ban_ids=ban)
        if out:
            cands[tuple(out)] = cands.get(tuple(out), 0) + 1
    if not cands:
        return "..."
    scored = []
    for c in cands:
        cond = logprob(ids, list(c))
        unc = logprob([EOD, SEP], list(c))
        scored.append((cond - mmi * unc, (pre + tok.decode(c)).strip(), cond, unc))
    # 1) оборванные ответы (без точки, «!» или «?» в конце) идут в конец списка;
    # 2) варианты, которые сама модель считает гораздо менее вероятными, чем лучший, тоже
    #    (иначе штраф за общие фразы поощряет странные обрывки вроде «Сә.»)
    best_cond = max(x[2] for x in scored)
    # 3) грубые ответы — в конец; 4) согласие с другими вариантами: из похожих по смыслу берём ближайший к большинству,
    #    одиночный странный ответ («Сволочи.» среди рецептов супа) не выигрывает за счёт «необычности»
    words = [set(re.findall(r"\w{3,}", x[1].lower())) for x in scored]
    def cons(i):
        if len(scored) < 3:
            return 0.0
        sims = [len(words[i] & w) / max(len(words[i] | w), 1) for j, w in enumerate(words) if j != i]
        return sum(sims) / len(sims)
    scored = [(x[0] + CONS_W * cons(i),) + x[1:] for i, x in enumerate(scored)]
    polite = lambda t: not RUDE.search(t)
    scored.sort(key=lambda x: (want is None or lang_of(x[1]) in (want, None), polite(x[1]),
                               x[1][-1:] in '.!?"' and x[2] >= best_cond - MAX_GAP, x[0]), reverse=True)
    long = max_new == MAX_NEW_LONG
    if long:   # просили подробно: из законченных вариантов берём тот, где больше предложений
        sents = lambda t: min(len(re.findall(r"[.!?]", t)), 4)
        scored.sort(key=lambda x: (want is None or lang_of(x[1]) in (want, None), polite(x[1]),
                                   x[1][-1:] in '.!?"' and x[2] >= best_cond - MAX_GAP, sents(x[1]), x[0]), reverse=True)
    if code:   # рабочий код — первым
        scored.sort(key=lambda x: (code_ok(x[1], game), fits(x[1])), reverse=True)
    if math:   # голосование: несколько попыток решить пример, берём ответ, который получался чаще всего
        votes = {}
        for c, n in cands.items():
            num = re.findall(r"[0-9]+", tok.decode(c))
            if num:
                votes[num[-1]] = votes.get(num[-1], 0) + n
        if votes:
            top = max(votes, key=votes.get)
            scored.sort(key=lambda x: (re.findall(r"[0-9]+", x[1])[-1:] == [top]), reverse=True)
    return scored if return_all else scored[0][1]


class Handler(SimpleHTTPRequestHandler):
    """Отдаёт папку web/: страница сама запускает нейросеть в браузере (JavaScript)."""

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(HERE / "web"), **kw)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    if "--cli" in sys.argv:
        print("Чат с Аидом. Пустая строка — новый разговор, Ctrl+C — выход.")
        hist = []
        while True:
            q = input("\nВы: ").strip()
            if not q:
                hist = []
                print("(новый разговор)")
                continue
            hist.append(q)
            a = reply(hist)
            hist.append(a)
            print("Аид:", a)
    else:
        print("Откройте http://localhost:8000")
        ThreadingHTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
