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


def code_pair(rnd, lang):
    kind = rnd.random()
    if kind < 0.55:   # угадай число
        q = _q(rnd, GUESS_Q[lang])
        n = 100
        if rnd.random() < 0.5:
            n = rnd.choice(RANGES)
            q = q.rstrip("?.!") + rnd.choice(RANGE_Q[lang]).format(n=n)
        if rnd.random() < 0.25:
            k = rnd.choice([3, 5, 7, 10])
            q = q.rstrip("?.!") + rnd.choice(LIMIT_Q[lang]).format(k=k)
            return [q], answer(INTRO["guess_lim"][lang].format(n=n, k=k), guess_limited_code(lang, n, k), lang)
        return [q], answer(INTRO["guess"][lang].format(n=n), guess_code(lang, n), lang)
    name = rnd.choice(list(OTHER_Q))
    n = rnd.choice([2, 3, 5, 7, 9, 10, 12, 20])
    q = _q(rnd, OTHER_Q[name][lang]).format(n=n)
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
