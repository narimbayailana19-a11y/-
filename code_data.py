"""
Маленький код: Аид пишет короткие программы на JavaScript, которые можно запустить прямо в чате (кнопка ▶).
В программе доступны две функции окна запуска: print(...) — вывести строку, await input("вопрос") — спросить у человека.

Главная программа — «угадай число» (с любым диапазоном из просьбы), плюс ещё девять маленьких:
приветствие, таблица умножения, обратный отсчёт, чётное или нечётное, сумма двух чисел, кубик,
камень-ножницы-бумага, факториал, счёт до N.

code_pair(rnd, lang) -> (контекст, ответ). Ответ: одна фраза, код между ``` и подсказка про ▶.
"""
import random
import re

FENCE = "```"

# ---------------- тексты внутри программ ----------------
S = {
    "ru": dict(guess="Твоё число: ", more="Больше!", less="Меньше!", win="Угадал! Попыток: {t}", think="Я загадал число от 1 до {n}.",
               lose="Попытки кончились. Это было ", left="Осталось попыток: ",
               name="Как тебя зовут? ", hello="Привет, ", num="Введи число: ", a="Первое число: ", b="Второе число: ", sum="Сумма: ",
               even=" чётное", odd=" нечётное", dice="Выпало: ", go="Поехали!", fact="Факториал: ",
               rps="Камень, ножницы или бумага? ", rps_items='["камень", "ножницы", "бумага"]', me="Я выбрал: ",
               draw="Ничья!", youwin="Ты выиграл!", iwin="Я выиграл!"),
    "kk": dict(guess="Сенің саның: ", more="Көбірек!", less="Азырақ!", win="Таптың! Әрекет саны: {t}", think="Мен 1 мен {n} арасында сан ойладым.",
               lose="Әрекет бітті. Бұл сан ", left="Қалған әрекет: ",
               name="Атың кім? ", hello="Сәлем, ", num="Сан енгіз: ", a="Бірінші сан: ", b="Екінші сан: ", sum="Қосындысы: ",
               even=" жұп", odd=" тақ", dice="Түсті: ", go="Бастадық!", fact="Факториал: ",
               rps="Тас, қайшы әлде қағаз? ", rps_items='["тас", "қайшы", "қағаз"]', me="Мен таңдадым: ",
               draw="Тең!", youwin="Сен ұттың!", iwin="Мен ұттым!"),
    "en": dict(guess="Your guess: ", more="Higher!", less="Lower!", win="You got it! Tries: {t}", think="I picked a number from 1 to {n}.",
               lose="No tries left. It was ", left="Tries left: ",
               name="What is your name? ", hello="Hello, ", num="Enter a number: ", a="First number: ", b="Second number: ", sum="Sum: ",
               even=" is even", odd=" is odd", dice="You rolled: ", go="Go!", fact="Factorial: ",
               rps="Rock, paper or scissors? ", rps_items='["rock", "scissors", "paper"]', me="I chose: ",
               draw="Draw!", youwin="You win!", iwin="I win!"),
}


def win_expr(s):
    pre, post = s["win"].split("{t}")
    return f'"{pre}" + tries' + (f' + "{post}"' if post else "")


def guess_code(lang, n):
    s = S[lang]
    return "\n".join([
        f"let secret = Math.floor(Math.random() * {n}) + 1;",
        "let tries = 0;",
        f'print("{s["think"].format(n=n)}");',
        "while (true) {",
        f'  let guess = Number(await input("{s["guess"]}"));',
        "  tries++;",
        f'  if (guess < secret) print("{s["more"]}");',
        f'  else if (guess > secret) print("{s["less"]}");',
        "  else {",
        f"    print({win_expr(s)});",
        "    break;",
        "  }",
        "}"])


def guess_limited_code(lang, n, k):
    s = S[lang]
    return "\n".join([
        f"let secret = Math.floor(Math.random() * {n}) + 1;",
        f'print("{s["think"].format(n=n)}");',
        f"for (let tries = 1; tries <= {k}; tries++) {{",
        f'  let guess = Number(await input("{s["guess"]}"));',
        "  if (guess === secret) {",
        f"    print({win_expr(s)});",
        "    return;",
        "  }",
        f'  print(guess < secret ? "{s["more"]}" : "{s["less"]}");',
        f'  print("{s["left"]}" + ({k} - tries));',
        "}",
        f'print("{s["lose"]}" + secret);'])


def hello_code(lang):
    s = S[lang]
    return "\n".join([f'let name = await input("{s["name"]}");', f'print("{s["hello"]}" + name + "!");'])


def table_code(lang, n):
    return "\n".join([f"for (let i = 1; i <= 10; i++) {{", f'  print({n} + " x " + i + " = " + {n} * i);', "}"])


def countdown_code(lang, n):
    s = S[lang]
    return "\n".join([f"for (let i = {n}; i > 0; i--) {{", "  print(i);", "}", f'print("{s["go"]}");'])


def count_code(lang, n):
    return "\n".join([f"for (let i = 1; i <= {n}; i++) {{", "  print(i);", "}"])


def even_code(lang):
    s = S[lang]
    return "\n".join([f'let n = Number(await input("{s["num"]}"));',
                      f'if (n % 2 === 0) print(n + "{s["even"]}");', f'else print(n + "{s["odd"]}");'])


def sum_code(lang):
    s = S[lang]
    return "\n".join([f'let a = Number(await input("{s["a"]}"));', f'let b = Number(await input("{s["b"]}"));',
                      f'print("{s["sum"]}" + (a + b));'])


def dice_code(lang):
    s = S[lang]
    return "\n".join(["let dice = Math.floor(Math.random() * 6) + 1;", f'print("{s["dice"]}" + dice);'])


def fact_code(lang):
    s = S[lang]
    return "\n".join([f'let n = Number(await input("{s["num"]}"));', "let f = 1;",
                      "for (let i = 2; i <= n; i++) f *= i;", f'print("{s["fact"]}" + f);'])


def rps_code(lang):
    s = S[lang]
    return "\n".join([f"let items = {s['rps_items']};",
                      "let me = items[Math.floor(Math.random() * 3)];",
                      f'let you = (await input("{s["rps"]}")).toLowerCase().trim();',
                      f'print("{s["me"]}" + me);',
                      f'if (you === me) print("{s["draw"]}");',
                      "else if (items.indexOf(you) === (items.indexOf(me) + 1) % 3) print(\"" + s["iwin"] + "\");",
                      f'else print("{s["youwin"]}");'])


# ---------------- просьбы ----------------
GUESS_Q = {
    "ru": ["Напиши код игры угадай число", "Напиши программу угадай число", "Сделай игру угадай число", "Напиши игру угадай число на JavaScript",
           "Можешь написать код угадай число?", "Напиши маленький код угадай число", "Код игры угадай число", "Программа угадай число",
           "Напиши мне игру, где надо угадать число", "Сделай программу, которая загадывает число, а я угадываю",
           "Аид, напиши код угадай число", "Напиши простую игру угадай число", "Хочу игру угадай число, напиши код",
           "Напиши код: компьютер загадывает число, а я отгадываю"],
    "kk": ["Санды тап ойынының кодын жаз", "Сан табу ойынын жаз", "Санды тап бағдарламасын жаз", "Санды тап ойынын жасап бер",
           "Сан ойла да мен табайын, кодын жаз", "Санды тап деген ойынның кодын жазып бер", "Аид, санды тап ойынын жаз",
           "JavaScript-те санды тап ойынын жаз"],
    "en": ["Write a guess the number game", "Write code for a number guessing game", "Make a guess the number program",
           "Can you write a number guessing game?", "Write a small guess the number game in JavaScript", "Code a guess the number game",
           "Write a game where the computer picks a number and I guess it", "Aid, write a guess the number game",
           "Write me a simple number guessing game"],
}
RANGE_Q = {"ru": [" от 1 до {n}", " с числами от 1 до {n}", " до {n}"], "kk": [" 1 мен {n} арасында", " {n}-ге дейін"],
           "en": [" from 1 to {n}", " with numbers 1 to {n}", " up to {n}"]}
LIMIT_Q = {"ru": [" с {k} попытками", ", но только {k} попыток"], "kk": [" {k} әрекетпен"], "en": [" with {k} tries", " but only {k} attempts"]}
OTHER_Q = {
    "hello": {"ru": ["Напиши программу, которая спрашивает имя и здоровается", "Напиши код приветствия", "Программа привет по имени"],
              "kk": ["Атын сұрап, сәлемдесетін бағдарлама жаз", "Сәлемдесу кодын жаз"],
              "en": ["Write a program that asks my name and says hello", "Write a hello program", "Code that greets me by name"]},
    "table": {"ru": ["Напиши код таблицы умножения на {n}", "Программа таблица умножения на {n}", "Выведи таблицу умножения на {n} кодом"],
              "kk": ["{n}-ге көбейту кестесінің кодын жаз", "{n} санына көбейту кестесін шығаратын бағдарлама жаз"],
              "en": ["Write code for the {n} times table", "Print the multiplication table for {n} in code"]},
    "countdown": {"ru": ["Напиши обратный отсчёт от {n}", "Код обратного отсчёта с {n}"], "kk": ["{n}-ден кері санау кодын жаз"],
                  "en": ["Write a countdown from {n}", "Code a countdown from {n}"]},
    "count": {"ru": ["Напиши код, который считает до {n}", "Выведи числа от 1 до {n} кодом"], "kk": ["{n}-ге дейін санайтын код жаз"],
              "en": ["Write code that counts to {n}", "Print numbers from 1 to {n} in code"]},
    "even": {"ru": ["Напиши программу чётное или нечётное", "Код проверки числа на чётность"], "kk": ["Жұп па тақ па тексеретін код жаз"],
             "en": ["Write a program that checks if a number is even or odd", "Code an even or odd checker"]},
    "sum": {"ru": ["Напиши программу, которая складывает два числа", "Код суммы двух чисел"], "kk": ["Екі санды қосатын бағдарлама жаз"],
            "en": ["Write a program that adds two numbers", "Code to sum two numbers"]},
    "dice": {"ru": ["Напиши код, который бросает кубик", "Программа бросить кубик"], "kk": ["Сүйек лақтыратын код жаз"],
             "en": ["Write code that rolls a dice", "Make a dice roll program"]},
    "fact": {"ru": ["Напиши код факториала", "Программа для факториала числа"], "kk": ["Факториал есептейтін код жаз"],
             "en": ["Write code for factorial", "Make a factorial program"]},
    "rps": {"ru": ["Напиши игру камень ножницы бумага", "Код игры камень ножницы бумага"], "kk": ["Тас қайшы қағаз ойынын жаз"],
            "en": ["Write a rock paper scissors game", "Code rock paper scissors"]},
}
INTRO = {
    "guess": {"ru": "Вот игра «угадай число». Компьютер загадывает число от 1 до {n}, а ты угадываешь, он подсказывает больше или меньше.",
              "kk": "Міне, «санды тап» ойыны. Компьютер 1 мен {n} арасында сан ойлайды, ал сен табасың, ол көбірек не азырақ деп айтады.",
              "en": "Here is a guess the number game. The computer picks a number from 1 to {n}, you guess, and it says higher or lower."},
    "guess_lim": {"ru": "Вот игра «угадай число» на {k} попыток: число от 1 до {n}, после каждой попытки подсказка.",
                  "kk": "Міне, {k} әрекеттік «санды тап» ойыны: 1 мен {n} арасындағы сан, әр әрекеттен кейін көмек бар.",
                  "en": "Here is a guess the number game with {k} tries: a number from 1 to {n}, with a hint after each try."},
    "hello": {"ru": "Вот программа, которая спрашивает имя и здоровается.", "kk": "Міне, атыңды сұрап, сәлемдесетін бағдарлама.",
              "en": "Here is a program that asks your name and says hello."},
    "table": {"ru": "Вот таблица умножения на {n}.", "kk": "Міне, {n}-ге көбейту кестесі.", "en": "Here is the {n} times table."},
    "countdown": {"ru": "Вот обратный отсчёт от {n}.", "kk": "Міне, {n}-ден кері санау.", "en": "Here is a countdown from {n}."},
    "count": {"ru": "Вот код, который считает до {n}.", "kk": "Міне, {n}-ге дейін санайтын код.", "en": "Here is code that counts to {n}."},
    "even": {"ru": "Вот проверка числа на чётность: остаток от деления на 2.", "kk": "Міне, санның жұп не тақ екенін тексеру: 2-ге бөлгендегі қалдық.",
             "en": "Here is an even or odd check: the remainder after dividing by 2."},
    "sum": {"ru": "Вот программа, которая складывает два числа.", "kk": "Міне, екі санды қосатын бағдарлама.", "en": "Here is a program that adds two numbers."},
    "dice": {"ru": "Вот бросок кубика: случайное число от 1 до 6.", "kk": "Міне, сүйек лақтыру: 1 мен 6 арасындағы кездейсоқ сан.",
             "en": "Here is a dice roll: a random number from 1 to 6."},
    "fact": {"ru": "Вот факториал: произведение всех чисел от 1 до n.", "kk": "Міне, факториал: 1-ден n-ге дейінгі сандардың көбейтіндісі.",
             "en": "Here is factorial: the product of all numbers from 1 to n."},
    "rps": {"ru": "Вот игра камень, ножницы, бумага против компьютера.", "kk": "Міне, компьютерге қарсы тас, қайшы, қағаз ойыны.",
            "en": "Here is rock, paper, scissors against the computer."},
}
OUTRO = {"ru": "Нажми ▶, чтобы запустить.", "kk": "Іске қосу үшін ▶ бас.", "en": "Press ▶ to run it."}
RANGES = [10, 20, 50, 100, 100, 100, 30, 1000]
GEN_P = float(__import__("os").environ.get("CODE_GEN_P", 0.6))   # доля просьб, собранных из частей


def answer(intro, code, lang):
    return f"{intro}\n{FENCE}\n{code}\n{FENCE}\n{OUTRO[lang]}"


def _q(rnd, qs):
    q = rnd.choice(qs)
    r = rnd.random()
    if r < 0.15:
        q = q.lower()
    elif r < 0.3:
        q += rnd.choice(["?", ".", "!", " пожалуйста" if not re.search("[A-Za-z]{3}", q[:3]) else " please"])
    return q

# ---- просьбы, собранные из частей: тысячи формулировок вместо нескольких десятков ----
ACT = {  # что делает программа: ru (после «которая/который»), ru (после «для»), kk (причастие), en (после «that»)
    "hello": (["спрашивает имя и здоровается", "спросит имя и скажет привет", "здоровается по имени"], ["приветствия по имени"],
              ["атымды сұрап сәлемдесетін", "атын сұрап амандасатын"], ["asks my name and says hello", "greets me by name", "says hi to me by name"]),
    "table": (["выводит таблицу умножения на {n}", "печатает таблицу умножения на {n}"], ["таблицы умножения на {n}"],
              ["{n}-ге көбейту кестесін шығаратын", "{n} санының көбейту кестесін көрсететін"], ["prints the {n} times table", "shows the multiplication table for {n}"]),
    "countdown": (["делает обратный отсчёт от {n}", "считает назад от {n}", "считает от {n} до 1"], ["обратного отсчёта от {n}"],
                  ["{n}-ден кері санайтын", "{n}-ден 1-ге дейін кері санайтын"], ["counts down from {n}", "does a countdown from {n}"]),
    "count": (["считает до {n}", "выводит числа от 1 до {n}"], ["счёта до {n}"],
              ["{n}-ге дейін санайтын", "1-ден {n}-ге дейін сандарды шығаратын"], ["counts to {n}", "prints the numbers from 1 to {n}"]),
    "even": (["проверяет, чётное ли число", "говорит, чётное число или нечётное"], ["проверки на чётность"],
             ["санның жұп не тақ екенін тексеретін", "жұп па тақ па екенін айтатын"], ["checks if a number is even or odd", "says whether a number is even"]),
    "sum": (["складывает два числа", "считает сумму двух чисел"], ["сложения двух чисел"],
            ["екі санды қосатын", "екі санның қосындысын табатын"], ["adds two numbers", "sums two numbers"]),
    "dice": (["бросает кубик", "бросает игральный кубик", "выдаёт случайное число от 1 до 6"], ["броска кубика"],
             ["сүйек лақтыратын", "ойын сүйегін лақтыратын"], ["rolls a dice", "rolls a die", "throws a dice"]),
    "fact": (["считает факториал", "находит факториал числа"], ["факториала"],
             ["факториал есептейтін", "санның факториалын табатын"], ["computes a factorial", "finds the factorial of a number"]),
    "rps": (["играет со мной в камень ножницы бумага"], ["игры в камень ножницы бумага"],
            ["тас қайшы қағаз ойнайтын"], ["plays rock paper scissors with me"]),
}
GUESS_NP = {"ru": ["игру угадай число", "игру «угадай число»", "игру, в которой надо угадать загаданное число", "игру, где компьютер загадывает число",
                   "программу угадай число", "код игры угадай число", "игру, где я угадываю число", "игру отгадай число"],
            "kk": ["санды тап ойынын", "сан табу ойынын", "санды тап ойынының кодын", "санды тап ойынының бағдарламасын", "компьютер сан ойлайтын ойынды"],
            "en": ["a guess the number game", "a number guessing game", "a game where I guess a number", "a game where the computer picks a number",
                   "a guessing game with numbers"]}
RU_PRE = ["", "", "", "Аид, ", "Пожалуйста, ", "Слушай, ", "Привет! ", "А можешь "]
RU_VERB = ["Напиши", "Сделай", "Создай", "Напиши мне", "Сделай мне", "Набросай", "Запрограммируй"]
RU_ADJ = ["", "", "маленькую ", "простую ", "небольшую "]
EN_PRE = ["", "", "", "Aid, ", "Please ", "Hey, ", "Hi! "]
EN_VERB = ["Write", "Make", "Create", "Can you write", "Write me", "Make me", "Code", "Could you make"]
KK_PRE = ["", "", "Аид, ", "Өтінемін, ", "Сәлем! "]
KK_VERB = ["жаз", "жазып бер", "жасап бер", "жазшы", "құрастыр"]


def gen_q(rnd, kind, lang, n=None, k=None):
    """Случайная просьба написать программу вида kind ('guess' или из ACT)."""
    js = rnd.random() < 0.2
    pre, ask = "", False
    if lang == "ru":
        verb = rnd.choice(RU_VERB)
        pre = rnd.choice(RU_PRE)
        if pre == "А можешь ":
            verb = rnd.choice(["написать", "сделать"])
        if kind == "guess":
            np = rnd.choice(GUESS_NP["ru"])
            if np.startswith(("игру", "программу")):
                np = rnd.choice(RU_ADJ) + np
        else:
            noun = rnd.choice(["программу", "код", "скрипт"])
            if rnd.random() < 0.25:
                np = noun + " для " + rnd.choice(ACT[kind][1])
            else:
                np = noun + (", которая " if noun == "программу" else ", который ") + rnd.choice(ACT[kind][0])
            if noun == "программу":
                np = rnd.choice(RU_ADJ) + np
        if pre.endswith(", ") and verb[0].isupper():
            verb = verb[0].lower() + verb[1:]
        q = pre + verb + " " + (rnd.choice(["на JavaScript ", "на JS "]) if js else "") + np
    elif lang == "kk":
        if kind == "guess":
            np = rnd.choice(GUESS_NP["kk"])
        else:
            np = rnd.choice(ACT[kind][2]) + " " + rnd.choice(["бағдарлама", "код", "бағдарламаны", "кодты"])
        body = ("JavaScript-те " if js else "") + np + " " + rnd.choice(KK_VERB)
        pre = rnd.choice(KK_PRE)
        q = pre + (body[0].upper() + body[1:] if pre.endswith("! ") else body)
    else:
        if kind == "guess":
            np = rnd.choice(GUESS_NP["en"])
        else:
            np = rnd.choice(["a program", "a script", "code", "a small program", "a simple program"]) + " that " + rnd.choice(ACT[kind][3])
        pre, verb = rnd.choice(EN_PRE), rnd.choice(EN_VERB)
        if pre.endswith(", "):
            verb = verb[0].lower() + verb[1:]
        q = pre + verb + " " + np + (" in JavaScript" if js else "")
        ask = verb.lower().startswith(("can", "could"))
    q = q.format(n=n)
    if kind == "guess" and n is not None and n != 100 or (kind == "guess" and n == 100 and rnd.random() < 0.2):
        q = q.rstrip("?.!") + rnd.choice(RANGE_Q[lang]).format(n=n)
    if kind == "guess" and k:
        q = q.rstrip("?.!") + rnd.choice(LIMIT_Q[lang]).format(k=k)
    if (lang == "en" and ask) or (lang == "ru" and pre == "А можешь "):
        q = q.rstrip("?.!") + "?"
    q = q[0].upper() + q[1:]
    r = rnd.random()
    if r < 0.12:
        q = q.lower()
    elif r < 0.3 and q[-1] not in "?!.":
        q += rnd.choice(["?", ".", "!", " пожалуйста" if lang != "en" else " please"])
    return q


_EVAL = set()


def _norm(q):
    return re.sub(r"[^\w]+", " ", q.lower()).strip()


def gen_q_clean(rnd, kind, lang, n=None, k=None):
    """gen_q без просьб из экзаменов eval_code.py / eval_code2.py (их нет в обучении)."""
    if not _EVAL:
        import pathlib
        for f in ("eval_code.py", "eval_code2.py"):
            p = pathlib.Path(__file__).with_name(f)
            if p.exists():
                for m in re.finditer(r'^\s*\("([^"]+)", "(?:guess|out)"', p.read_text(), re.M):
                    _EVAL.add(_norm(m[1]))
        _EVAL.add("")
    while True:
        q = gen_q(rnd, kind, lang, n, k)
        if _norm(q) not in _EVAL:
            return q


def code_pair(rnd, lang):
    kind = rnd.random()
    if kind < 0.55:   # угадай число
        q = _q(rnd, GUESS_Q[lang])
        n = 100
        gen = rnd.random() < GEN_P
        if rnd.random() < 0.5:
            n = rnd.choice(RANGES)
            q = q.rstrip("?.!") + rnd.choice(RANGE_Q[lang]).format(n=n)
        k = rnd.choice([3, 5, 7, 10]) if rnd.random() < 0.25 else None
        if gen:
            q = gen_q_clean(rnd, "guess", lang, n, k)
        elif k:
            q = q.rstrip("?.!") + rnd.choice(LIMIT_Q[lang]).format(k=k)
        if k:
            return [q], answer(INTRO["guess_lim"][lang].format(n=n, k=k), guess_limited_code(lang, n, k), lang)
        return [q], answer(INTRO["guess"][lang].format(n=n), guess_code(lang, n), lang)
    name = rnd.choice(list(OTHER_Q))
    n = rnd.choice([2, 3, 5, 7, 9, 10, 12, 20])
    q = gen_q_clean(rnd, name, lang, n) if rnd.random() < GEN_P else _q(rnd, OTHER_Q[name][lang]).format(n=n)
    code = {"hello": lambda: hello_code(lang), "table": lambda: table_code(lang, n), "countdown": lambda: countdown_code(lang, n),
            "count": lambda: count_code(lang, n), "even": lambda: even_code(lang), "sum": lambda: sum_code(lang),
            "dice": lambda: dice_code(lang), "fact": lambda: fact_code(lang), "rps": lambda: rps_code(lang)}[name]()
    return [q], answer(INTRO[name][lang].format(n=n), code, lang)


ALL_Q = {q.lower() for d in [GUESS_Q] + list(OTHER_Q.values()) for qs in d.values() for q in qs}

if __name__ == "__main__":
    rnd = random.Random(0)
    for lg in ("ru", "kk", "en"):
        for _ in range(3):
            c, a = code_pair(rnd, lg)
            print(c, "\n" + a + "\n")
