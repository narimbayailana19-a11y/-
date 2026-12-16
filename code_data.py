"""
Маленький код: Аид пишет короткие программы на JavaScript, которые можно запустить прямо в чате (кнопка ▶).
В программе доступны две функции окна запуска: print(...) — вывести строку, await input("вопрос") — спросить у человека.

Главная программа — «угадай число» (с любым диапазоном из просьбы), плюс ещё девять маленьких:
приветствие, таблица умножения, обратный отсчёт, чётное или нечётное, сумма двух чисел, кубик,
камень-ножницы-бумага, факториал, счёт до N.

code_pair(rnd, lang) -> (контекст, ответ). Ответ: одна фраза, код между ``` и подсказка про ▶.
Просьбы — готовые и собранные из частей, с разными диапазонами («до 10», «1 мен 50 арасында», «up to ten»), числом попыток
и языком («на JS», «JavaScript-те», «in Python»). ▶ запускает только JavaScript, поэтому на просьбу «на Python» ответ тоже
на JavaScript, с пояснением. Просьбы из экзаменов eval_code.py в обучение не попадают (_clean).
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
               draw="Ничья!", youwin="Ты выиграл!", iwin="Я выиграл!", bad="Не знаю такого хода: "),
    "kk": dict(guess="Сенің саның: ", more="Көбірек!", less="Азырақ!", win="Таптың! Әрекет саны: {t}", think="Мен 1 мен {n} арасында сан ойладым.",
               lose="Әрекет бітті. Бұл сан ", left="Қалған әрекет: ",
               name="Атың кім? ", hello="Сәлем, ", num="Сан енгіз: ", a="Бірінші сан: ", b="Екінші сан: ", sum="Қосындысы: ",
               even=" жұп", odd=" тақ", dice="Түсті: ", go="Бастадық!", fact="Факториал: ",
               rps="Тас, қайшы әлде қағаз? ", rps_items='["тас", "қайшы", "қағаз"]', me="Мен таңдадым: ",
               draw="Тең!", youwin="Сен ұттың!", iwin="Мен ұттым!", bad="Ондай жүріс жоқ: "),
    "en": dict(guess="Your guess: ", more="Higher!", less="Lower!", win="You got it! Tries: {t}", think="I picked a number from 1 to {n}.",
               lose="No tries left. It was ", left="Tries left: ",
               name="What is your name? ", hello="Hello, ", num="Enter a number: ", a="First number: ", b="Second number: ", sum="Sum: ",
               even=" is even", odd=" is odd", dice="You rolled: ", go="Go!", fact="Factorial: ",
               rps="Rock, paper or scissors? ", rps_items='["rock", "scissors", "paper"]', me="I chose: ",
               draw="Draw!", youwin="You win!", iwin="I win!", bad="Unknown move: "),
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
        "  else if (guess === secret) {",   # не «else»: нечисловой ввод (NaN) не должен засчитываться как победа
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
                      f'if (items.indexOf(you) < 0) print("{s["bad"]}" + you);',   # непонятный ход — не победа
                      f'else if (you === me) print("{s["draw"]}");',
                      "else if (items.indexOf(you) === (items.indexOf(me) + 1) % 3) print(\"" + s["iwin"] + "\");",
                      f'else print("{s["youwin"]}");'])


# ---------------- числа в казахском: окончания зависят от того, как число читается (5-ке, 10-ға, 10-нан, 3-тен) ----------------
_KK_ONES = {1: "бір", 2: "екі", 3: "үш", 4: "төрт", 5: "бес", 6: "алты", 7: "жеті", 8: "сегіз", 9: "тоғыз"}
_KK_TENS = {1: "он", 2: "жиырма", 3: "отыз", 4: "қырық", 5: "елу", 6: "алпыс", 7: "жетпіс", 8: "сексен", 9: "тоқсан"}


def _kk_word(n):
    """Последнее слово числа: от него зависит окончание (25 -> «бес», 40 -> «қырық», 1000 -> «мың»)."""
    if n % 10:
        return _KK_ONES[n % 10]
    if n % 100:
        return _KK_TENS[n // 10 % 10]
    return "жүз" if n % 1000 else "мың"


def kk_suf(w, case):
    """Окончание для слова w: case='dat' (-ға/-ге/-қа/-ке, «до») или 'abl' (-дан/-ден/-тан/-тен/-нан/-нен, «от»)."""
    back = next((c in "аоұы" for c in reversed(w) if c in "аоұыәөүіе"), False)
    last = w[-1]
    if case == "dat":
        return ("қа" if back else "ке") if last in "кқпстшфхцчщ" else ("ға" if back else "ге")
    if last in "кқпстшфхцчщ":
        return "тан" if back else "тен"
    return ("нан" if back else "нен") if last in "мнң" else ("дан" if back else "ден")


def kk_dat(n):
    return f"{n}-{kk_suf(_kk_word(n), 'dat')}"


def kk_abl(n):
    return f"{n}-{kk_suf(_kk_word(n), 'abl')}"


def ru_tries(k):
    """«3 попытки», «5 попыток»."""
    return f"{k} " + ("попытки" if k % 10 in (2, 3, 4) and k % 100 not in (12, 13, 14) else "попыток")


def fill(t, n=None, k=None):
    """Подставляет числа в шаблон: {n}, {k}, казахские {n_ge}/{n_den} и русское {kp} («5 попыток»)."""
    d = dict(n=n, k=k)
    if n is not None:
        d.update(n_ge=kk_dat(n), n_den=kk_abl(n))
    if k is not None:
        d.update(kp=ru_tries(k))
    return t.format_map(_Keep(d))


class _Keep(dict):
    """Неизвестные места ({R}, {M}) остаются как есть — их заполнит _join."""
    def __missing__(self, key):
        return "{" + key + "}"


# числа словами в просьбах: «до десяти», «онға дейін», «up to ten»
NUM_WORDS = {10: ("десяти", "он", "ten"), 20: ("двадцати", "жиырма", "twenty"), 30: ("тридцати", "отыз", "thirty"),
             50: ("пятидесяти", "елу", "fifty"), 100: ("ста", "жүз", "a hundred"), 1000: ("тысячи", "мың", "a thousand")}

# ---------------- просьбы ----------------
# Готовые просьбы. {M} — место для уточнений (диапазон, попытки, язык); без {M} уточнения дописываются в конец.
GUESS_Q = {
    "ru": ["Напиши код игры угадай число", "Напиши программу угадай число", "Сделай игру угадай число", "Напиши игру угадай число на JavaScript",
           "Можешь написать код угадай число?", "Напиши маленький код угадай число", "Код игры угадай число", "Программа угадай число",
           "Напиши мне игру, где надо угадать число", "Сделай программу, которая загадывает число, а я угадываю",
           "Аид, напиши код угадай число", "Напиши простую игру угадай число", "Хочу игру угадай число, напиши код",
           "Напиши код: компьютер загадывает число, а я отгадываю",
           "Мне нужен код игры угадай число{M}", "Покажи код игры угадай число{M}", "Как написать игру угадай число{M}?",
           "Сделай угадай число{M}, пожалуйста", "Давай код: угадай число{M}", "Набросай угадай число{M} на JS",
           "Игру угадай число{M} можешь написать?", "Напиши программу, где компьютер загадывает число{M}, а я угадываю",
           "Напиши игру: я ввожу числа, а программа говорит больше или меньше{M}", "Сделай мне угадайку{M}",
           "Нужен скрипт угадай число{M}", "Напиши консольную игру угадай число{M}", "Реализуй игру угадай число{M}",
           "Создай игру, где надо отгадать загаданное компьютером число{M}", "Код угадай число{M}, коротко"],
    "kk": ["Санды тап ойынының кодын жаз", "Сан табу ойынын жаз", "Санды тап бағдарламасын жаз", "Санды тап ойынын жасап бер",
           "Сан ойла да мен табайын, кодын жаз", "Санды тап деген ойынның кодын жазып бер", "Аид, санды тап ойынын жаз",
           "JavaScript-те санды тап ойынын жаз",
           "Маған{M} санды тап ойынының коды керек", "Санды тап ойынын{M} жазып берші", "Санды тап ойынының кодын{M} көрсет",
           "Компьютер{R} сан ойлайтын, ал мен табатын ойын жаз", "{M} санды тап ойынын құрастыр", "Санды тап ойынының бағдарламасы{M} керек",
           "Сан табу ойынының кодын{M} жазып бер", "Санды тап деген ойын{M} жасашы", "Ойын жаз: компьютер{R} сан ойлайды, мен табамын",
           "Маған санды тап ойыны керек,{M} кодын жаз", "Санды болжау ойынын{M} жаз", "Компьютер{R} ойлаған санды табатын ойынның кодын жаз",
           "Санды тап ойынын{M} бағдарлама етіп жаз", "Көбірек не азырақ деп айтатын санды тап ойынын{M} жаз"],
    "en": ["Write a guess the number game", "Write code for a number guessing game", "Make a guess the number program",
           "Can you write a number guessing game?", "Write a small guess the number game in JavaScript", "Code a guess the number game",
           "Write a game where the computer picks a number and I guess it", "Aid, write a guess the number game",
           "Write me a simple number guessing game",
           "I need a guess the number game{M}", "Show me the code for a number guessing game{M}", "How do I write a guess the number game{M}?",
           "Could you code a number guessing game{M}?", "Let's make a guess the number game{M}", "Program a guessing game{M}",
           "Write a higher or lower number game{M}", "I'd like a number guessing game{M}", "Write a console guess the number game{M}",
           "Build a game where the computer thinks of a number{M} and I try to guess it", "Give me code for guess the number{M}",
           "Create a guess my number game{M}", "Write a script where I have to guess a secret number{M}"],
}
RANGE_Q = {  # диапазон «угадай число»; *_W — с числом словами
    "ru": [" от 1 до {n}", " с числами от 1 до {n}", " до {n}", " в диапазоне от 1 до {n}", " (от 1 до {n})",
           ", число от 1 до {n}", ", где число от 1 до {n}"],
    "kk": [" 1 мен {n} арасында", " {n_ge} дейін", " 1-ден {n_ge} дейін", " 1 мен {n} аралығында", " {n_ge} дейінгі санмен"],
    "en": [" from 1 to {n}", " with numbers 1 to {n}", " up to {n}", " between 1 and {n}", " (1 to {n})", " with numbers from 1 to {n}",
           " in the range 1 to {n}", ", numbers from 1 to {n}"],
    "ru_W": [" от одного до {w}", " до {w}"], "kk_W": [" {w} дейін", " бір мен {w0} арасында"],
    "en_W": [" from one to {w}", " up to {w}", " between one and {w}"],
}
LIMIT_Q = {"ru": [" с {k} попытками", ", но только {kp}", " на {kp}", " за {kp}", ", всего {kp}", " и не больше {k} попыток",
                  ", чтобы было {kp}"],
           "kk": [" {k} әрекетпен", " {k} мүмкіндікпен", " тек {k} әрекетпен", " {k} әрекет беріп"],
           "en": [" with {k} tries", " but only {k} attempts", " with {k} guesses", " where I get {k} tries", " with a limit of {k} tries",
                  ", with just {k} chances", " allowing {k} attempts"]}
PL_Q = {  # язык программы. ▶ запускает только JavaScript, поэтому на просьбу «на Python» тоже пишем на JavaScript
    "js": {"ru": [" на JavaScript", " на JS", " на джаваскрипте", " на языке JavaScript"],
           "kk": [" JavaScript-те", " JS-те", " JavaScript тілінде"], "en": [" in JavaScript", " in JS", " using JavaScript"]},
    "py": {"ru": [" на Python", " на питоне"], "kk": [" Python-да", " Python тілінде"], "en": [" in Python", " using Python"]},
}
PY_NOTE = {"ru": " Кнопка ▶ запускает JavaScript, поэтому код на JavaScript.",
           "kk": " ▶ батырмасы JavaScript-ті іске қосады, сондықтан код JavaScript-те.",
           "en": " The ▶ button runs JavaScript, so the code is in JavaScript."}
OTHER_Q = {
    "hello": {"ru": ["Напиши программу, которая спрашивает имя и здоровается", "Напиши код приветствия", "Программа привет по имени",
                     "Сделай код, который узнаёт имя и говорит привет", "Нужна программа, которая спросит, как меня зовут, и поздоровается",
                     "Покажи код приветствия по имени"],
              "kk": ["Атын сұрап, сәлемдесетін бағдарлама жаз", "Сәлемдесу кодын жаз", "Есімімді сұрап, сәлем беретін код жазып бер",
                     "Маған атымды сұрап амандасатын бағдарлама керек", "Сәлем айтатын бағдарламаның кодын жасап бер"],
              "en": ["Write a program that asks my name and says hello", "Write a hello program", "Code that greets me by name",
                     "Make a script that asks for a name and greets the user", "I need code that says hello to me by name",
                     "Show me a greeting program"]},
    "table": {"ru": ["Напиши код таблицы умножения на {n}", "Программа таблица умножения на {n}", "Выведи таблицу умножения на {n} кодом",
                     "Сделай программу, которая печатает таблицу умножения на {n}", "Таблица умножения на {n}: напиши код",
                     "Покажи код, который умножает {n} на числа от 1 до 10"],
              "kk": ["{n_ge} көбейту кестесінің кодын жаз", "{n} санына көбейту кестесін шығаратын бағдарлама жаз",
                     "{n} санының көбейту кестесін көрсететін код жазып бер", "Маған {n_ge} көбейту кестесінің бағдарламасы керек",
                     "{n} санын 1-ден 10-ға дейін көбейтетін код жаз"],
              "en": ["Write code for the {n} times table", "Print the multiplication table for {n} in code",
                     "Make a program that prints the times table of {n}", "I need code for the multiplication table of {n}",
                     "Show me code that multiplies {n} by 1 to 10"]},
    "countdown": {"ru": ["Напиши обратный отсчёт от {n}", "Код обратного отсчёта с {n}", "Сделай программу, которая считает назад от {n} до 1",
                         "Сделай отсчёт от {n} до единицы кодом"],
                  "kk": ["{n_den} кері санау кодын жаз", "{n_den} бастап кері санайтын бағдарлама жаз", "{n_den} 1-ге дейін кері санайтын код жазып бер"],
                  "en": ["Write a countdown from {n}", "Code a countdown from {n}", "Make a program that counts backwards from {n}",
                         "I need a countdown that starts at {n}"]},
    "count": {"ru": ["Напиши код, который считает до {n}", "Выведи числа от 1 до {n} кодом", "Сделай программу, которая печатает числа от 1 до {n}",
                     "Нужен код, чтобы посчитать до {n}"],
              "kk": ["{n_ge} дейін санайтын код жаз", "1-ден {n_ge} дейінгі сандарды шығаратын бағдарлама жаз", "{n_ge} дейін санауды кодпен жазып бер"],
              "en": ["Write code that counts to {n}", "Print numbers from 1 to {n} in code", "Make a program that lists the numbers 1 to {n}",
                     "I need code that counts from 1 to {n}"]},
    "even": {"ru": ["Напиши программу чётное или нечётное", "Код проверки числа на чётность", "Сделай код, который определяет чётность числа",
                    "Нужна программа: ввожу число, она говорит, чётное оно или нет"],
             "kk": ["Жұп па тақ па тексеретін код жаз", "Санның жұп не тақ екенін анықтайтын бағдарлама жаз", "Жұп-тақ тексеретін кодты жазып бер"],
             "en": ["Write a program that checks if a number is even or odd", "Code an even or odd checker",
                    "Make a script that finds out whether a number is odd or even", "I need an odd or even program"]},
    "sum": {"ru": ["Напиши программу, которая складывает два числа", "Код суммы двух чисел", "Сделай программу: ввожу два числа, она выводит сумму",
                   "Нужен код, который просит два числа и складывает их"],
            "kk": ["Екі санды қосатын бағдарлама жаз", "Екі сан сұрап, қосындысын шығаратын код жаз", "Маған екі санның қосындысын табатын бағдарлама керек"],
            "en": ["Write a program that adds two numbers", "Code to sum two numbers", "Make a script that asks for two numbers and prints their sum",
                   "I need code that adds up two numbers"]},
    "dice": {"ru": ["Напиши код, который бросает кубик", "Программа бросить кубик", "Сделай программу, которая кидает кубик",
                    "Нужен код броска кубика"],
             "kk": ["Сүйек лақтыратын код жаз", "Ойын сүйегін лақтыратын бағдарлама жаз", "Маған сүйек лақтыратын код керек"],
             "en": ["Write code that rolls a dice", "Make a dice roll program", "I need a program that rolls a die", "Code a dice roller"]},
    "fact": {"ru": ["Напиши код факториала", "Программа для факториала числа", "Сделай программу, которая вычисляет факториал",
                    "Ввожу число и получаю факториал, напиши такой код"],
             "kk": ["Факториал есептейтін код жаз", "Санның факториалын табатын код жазып бер", "Факториалды санайтын бағдарлама керек"],
             "en": ["Write code for factorial", "Make a factorial program", "I need a program that calculates the factorial of a number",
                    "Code a factorial calculator"]},
    "rps": {"ru": ["Напиши игру камень ножницы бумага", "Код игры камень ножницы бумага", "Сделай программу камень, ножницы, бумага против компьютера",
                   "Нужен код камень-ножницы-бумага"],
            "kk": ["Тас қайшы қағаз ойынын жаз", "Компьютермен тас, қайшы, қағаз ойнайтын бағдарлама жаз", "Компьютерге қарсы тас қайшы қағаз ойынын жаз"],
            "en": ["Write a rock paper scissors game", "Code rock paper scissors", "Make a rock, paper, scissors program against the computer",
                   "I need code for rock paper scissors"]},
}
INTRO = {   # у кубика и КНБ есть вариант «Вот игра «…»»: так чат начинает ответ на просьбу со словом «игра»/«кубик»
    "guess": {"ru": "Вот игра «угадай число». Компьютер загадывает число от 1 до {n}, а ты угадываешь, он подсказывает больше или меньше.",
              "kk": "Міне, «санды тап» ойыны. Компьютер 1 мен {n} арасында сан ойлайды, ал сен табасың, ол көбірек не азырақ деп айтады.",
              "en": "Here is a guess the number game. The computer picks a number from 1 to {n}, you guess, and it says higher or lower."},
    "guess_lim": {"ru": "Вот игра «угадай число» на {kp}: число от 1 до {n}, после каждой попытки подсказка.",
                  "kk": "Міне, «санды тап» ойыны, {k} әрекетпен: 1 мен {n} арасындағы сан, әр әрекеттен кейін көмек бар.",
                  "en": "Here is a guess the number game with {k} tries: a number from 1 to {n}, with a hint after each try."},
    "hello": {"ru": "Вот программа, которая спрашивает имя и здоровается.", "kk": "Міне, атыңды сұрап, сәлемдесетін бағдарлама.",
              "en": "Here is a program that asks your name and says hello."},
    "table": {"ru": "Вот таблица умножения на {n}.", "kk": "Міне, {n_ge} көбейту кестесі.", "en": "Here is the {n} times table."},
    "countdown": {"ru": "Вот обратный отсчёт от {n}.", "kk": "Міне, {n_den} кері санау.", "en": "Here is a countdown from {n}."},
    "count": {"ru": "Вот код, который считает до {n}.", "kk": "Міне, {n_ge} дейін санайтын код.", "en": "Here is code that counts to {n}."},
    "even": {"ru": "Вот проверка числа на чётность: остаток от деления на 2.", "kk": "Міне, санның жұп не тақ екенін тексеру: 2-ге бөлгендегі қалдық.",
             "en": "Here is an even or odd check: the remainder after dividing by 2."},
    "sum": {"ru": "Вот программа, которая складывает два числа.", "kk": "Міне, екі санды қосатын бағдарлама.", "en": "Here is a program that adds two numbers."},
    "dice": {"ru": ["Вот бросок кубика: случайное число от 1 до 6.", "Вот игра «кубик»: компьютер бросает кубик и пишет, что выпало, от 1 до 6."],
             "kk": ["Міне, сүйек лақтыру: 1 мен 6 арасындағы кездейсоқ сан.", "Міне, «ойын сүйегі»: компьютер сүйекті лақтырып, 1 мен 6 арасындағы санды айтады."],
             "en": ["Here is a dice roll: a random number from 1 to 6."]},
    "fact": {"ru": "Вот факториал: произведение всех чисел от 1 до n.", "kk": "Міне, факториал: 1-ден n-ге дейінгі сандардың көбейтіндісі.",
             "en": "Here is factorial: the product of all numbers from 1 to n."},
    "rps": {"ru": ["Вот игра камень, ножницы, бумага против компьютера.", "Вот игра «камень, ножницы, бумага» против компьютера."],
            "kk": ["Міне, компьютерге қарсы тас, қайшы, қағаз ойыны.", "Міне, «тас, қайшы, қағаз» ойыны, компьютерге қарсы."],
            "en": ["Here is rock, paper, scissors against the computer."]},
}
OUTRO = {"ru": "Нажми ▶, чтобы запустить.", "kk": "Іске қосу үшін ▶ бас.", "en": "Press ▶ to run it."}
RANGES = [10, 10, 10, 20, 20, 50, 50, 100, 30, 1000, 5, 15, 25, 40, 60, 200, 500]   # диапазоны «угадай число» (часто 10, 20, 50)
TRIES = [3, 4, 5, 5, 6, 7, 7, 8, 10, 10]
GEN_P = float(__import__("os").environ.get("CODE_GEN_P", 0.6))   # доля просьб, собранных из частей
PL_P = (0.18, 0.06)   # доля просьб с упоминанием JavaScript и Python




def intro(rnd, kind, lang, n=None, k=None):
    t = INTRO[kind][lang]
    return fill(rnd.choice(t) if isinstance(t, list) else t, n, k)


def answer(intro, code, lang):
    return f"{intro}\n{FENCE}\n{code}\n{FENCE}\n{OUTRO[lang]}"


def _range(rnd, lang, n):
    """Диапазон «от 1 до n» на языке lang; иногда число словами («до десяти», «онға дейін», «up to ten»)."""
    if n in NUM_WORDS and rnd.random() < 0.15:
        w = NUM_WORDS[n][("ru", "kk", "en").index(lang)]
        ww = w + kk_suf(w, "dat") if lang == "kk" else w
        return rnd.choice(RANGE_Q[lang + "_W"]).format(w=ww, w0=w)
    return fill(rnd.choice(RANGE_Q[lang]), n)


def _pl(rnd):
    r = rnd.random()
    return "js" if r < PL_P[0] else "py" if r < PL_P[0] + PL_P[1] else None


def _mods(rnd, lang, n, k, pl, show_n):
    """Уточнения к просьбе: (диапазон, остальное — попытки и язык программы в случайном порядке)."""
    rng = _range(rnd, lang, n) if show_n else ""
    parts = [fill(rnd.choice(LIMIT_Q[lang]), n, k)] if k else []
    if pl:
        parts.insert(0 if rnd.random() < 0.5 else len(parts), rnd.choice(PL_Q[pl][lang]))
    return rng, "".join(parts)


def _tail(rnd, q, lang):
    """Большая буква; иногда всё строчными, знак в конце или «пожалуйста»."""
    q = q[0].upper() + q[1:]
    r = rnd.random()
    if r < 0.12:
        q = q.lower()
    elif r < 0.3 and q[-1] not in "?!." and not re.search(r"(?i)пожалуйста|өтінемін|please", q):
        q += rnd.choice(["?", ".", "!", {"ru": " пожалуйста", "kk": " өтінемін", "en": " please"}[lang]])
    return q


KK_END = sorted(["жаз", "жазып бер", "жасап бер", "жазшы", "құрастыр", "жасап берші", "жазып көрсет", "дайындап бер", "керек",
                 "жазып берші", "жасашы", "көрсет"], key=len, reverse=True)
KK_PREFIX = re.compile(r"^(Аид, өтінемін, |Аид, |Өтінемін, |Сәлем! )?", re.I)


def _kk_insert(rnd, q, mods):
    """Казахский порядок слов: уточнения перед глаголом в конце («… 1 мен 10 арасында жаз») или в начале."""
    if not mods.strip(" ,"):
        return q
    end = q[-1] if q[-1] in "?!." else ""
    body = q[:-1] if end else q
    v = next((x for x in KK_END if body.lower().endswith(" " + x)), None)
    if v and rnd.random() < 0.75:
        return body[: -len(v) - 1] + mods + " " + body[-len(v):] + end
    pre = KK_PREFIX.match(q)[0]
    rest = q[len(pre):]
    if re.match(r"[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ]", rest):   # «Санды тап…» -> «… санды тап…», но «JavaScript», ««санды тап»» как есть
        rest = rest[0].lower() + rest[1:]
    return pre + mods.strip(" ,") + " " + rest


RANGE_SLOT_BAD = re.compile(r"(,| с числ| with numbers| in the range| \S+ дейінгі санмен)")


def _join(rnd, q, lang, rng, other):
    """Ставит диапазон на место {R}, остальное на место {M}; иначе в конец (в казахском — перед глаголом)."""
    if "{R}" in q:   # внутрь фразы («…загадывает число от 1 до 10, а я…») — только короткие диапазоны
        ok = not RANGE_SLOT_BAD.match(rng)
        q, rng = q.replace("{R}", rng if ok else ""), "" if ok else rng
    rest = rng + other
    if "{M}" in q:
        q = q.replace("{M}", rest)
    elif lang == "kk":
        q = _kk_insert(rnd, q, rest)
    elif rest:
        q = q.rstrip("?.!") + rest + ("?" if q.endswith("?") else "")
    q = re.sub(r"\s+", " ", q).strip()
    q = re.sub(r" ([,?!.:)])", r"\1", q)
    return re.sub(r",,", ",", q).strip(", ")


def _q(rnd, qs, lang="ru", n=None, k=None, rng="", other=""):
    """Готовая просьба из списка qs (+ уточнения)."""
    if lang == "kk" and other:   # «компьютер{R} сан ойлайтын…» — туда подходит только диапазон
        qs = [x for x in qs if "{R}" not in x] or qs
    return _tail(rnd, _join(rnd, fill(rnd.choice(qs), n, k), lang, rng, other), lang)

# ---- просьбы, собранные из частей: тысячи формулировок вместо нескольких десятков ----
ACT = {  # что делает программа: ru (после «которая/который»), ru (после «для»), kk (причастие), en (после «that»)
    "hello": (["спрашивает имя и здоровается", "спросит имя и скажет привет", "здоровается по имени", "узнаёт моё имя и приветствует меня",
               "спрашивает, как меня зовут, и говорит привет"], ["приветствия по имени", "приветствия"],
              ["атымды сұрап сәлемдесетін", "атын сұрап амандасатын", "есімімді сұрап, сәлем беретін", "атымды біліп, сәлем айтатын"],
              ["asks my name and says hello", "greets me by name", "says hi to me by name", "asks for a name and greets the user",
               "asks who I am and says hello"]),
    "table": (["выводит таблицу умножения на {n}", "печатает таблицу умножения на {n}", "показывает таблицу умножения для числа {n}"],
              ["таблицы умножения на {n}", "вывода таблицы умножения на {n}"],
              ["{n_ge} көбейту кестесін шығаратын", "{n} санының көбейту кестесін көрсететін", "{n} санын 1-ден 10-ға дейін көбейтетін"],
              ["prints the {n} times table", "shows the multiplication table for {n}", "multiplies {n} by 1 to 10", "prints the times table of {n}"]),
    "countdown": (["делает обратный отсчёт от {n}", "считает назад от {n}", "считает от {n} до 1", "ведёт отсчёт с {n} до единицы"],
                  ["обратного отсчёта от {n}", "отсчёта назад от {n}"],
                  ["{n_den} кері санайтын", "{n_den} 1-ге дейін кері санайтын", "{n_den} бастап кері санайтын"],
                  ["counts down from {n}", "does a countdown from {n}", "counts backwards from {n}", "starts at {n} and counts down"]),
    "count": (["считает до {n}", "выводит числа от 1 до {n}", "печатает числа от 1 до {n}", "считает от 1 до {n}"], ["счёта до {n}", "вывода чисел до {n}"],
              ["{n_ge} дейін санайтын", "1-ден {n_ge} дейін сандарды шығаратын", "{n_ge} дейінгі сандарды жазатын"],
              ["counts to {n}", "prints the numbers from 1 to {n}", "lists numbers 1 to {n}", "counts from 1 to {n}"]),
    "even": (["проверяет, чётное ли число", "говорит, чётное число или нечётное", "определяет чётность числа", "узнаёт, делится ли число на 2"],
             ["проверки на чётность", "проверки чётности числа"],
             ["санның жұп не тақ екенін тексеретін", "жұп па тақ па екенін айтатын", "сан жұп па, тақ па, соны анықтайтын",
              "санның 2-ге бөлінетінін тексеретін"],
             ["checks if a number is even or odd", "says whether a number is even", "finds out if a number is odd or even",
              "checks a number for parity"]),
    "sum": (["складывает два числа", "считает сумму двух чисел", "просит два числа и выводит их сумму", "складывает два введённых числа"],
            ["сложения двух чисел", "суммы двух чисел"],
            ["екі санды қосатын", "екі санның қосындысын табатын", "екі сан сұрап, қосындысын шығаратын", "екі санды қосып беретін"],
            ["adds two numbers", "sums two numbers", "asks for two numbers and prints their sum", "adds up two numbers"]),
    "dice": (["бросает кубик", "бросает игральный кубик", "выдаёт случайное число от 1 до 6", "кидает кубик", "имитирует бросок кубика"],
             ["броска кубика", "бросания кубика"],
             ["сүйек лақтыратын", "ойын сүйегін лақтыратын", "1 мен 6 арасында кездейсоқ сан шығаратын", "ойын сүйегін тастайтын"],
             ["rolls a dice", "rolls a die", "throws a dice", "simulates a dice roll", "gives a random number from 1 to 6"]),
    "fact": (["считает факториал", "находит факториал числа", "вычисляет факториал", "считает факториал введённого числа"],
             ["факториала", "вычисления факториала"],
             ["факториал есептейтін", "санның факториалын табатын", "факториалды санайтын"],
             ["computes a factorial", "finds the factorial of a number", "calculates the factorial of a number", "works out n factorial"]),
    "rps": (["играет со мной в камень ножницы бумага", "играет в камень, ножницы, бумага", "позволяет сыграть в камень ножницы бумага с компьютером"],
            ["игры в камень ножницы бумага", "игры камень-ножницы-бумага"],
            ["тас қайшы қағаз ойнайтын", "менімен тас, қайшы, қағаз ойнайтын", "компьютермен тас қайшы қағаз ойнайтын"],
            ["plays rock paper scissors with me", "plays rock, paper, scissors", "lets me play rock paper scissors against the computer"]),
}
# «угадай число»: {R} — место для диапазона внутри фразы («игру, где компьютер загадывает число от 1 до 10, а я угадываю»)
GUESS_NP = {"ru": ["игру угадай число", "игру «угадай число»", "игру, в которой надо угадать загаданное число", "игру, где компьютер загадывает число",
                   "программу угадай число", "код игры угадай число", "игру, где я угадываю число", "игру отгадай число",
                   "игру, где компьютер загадывает число{R}, а я угадываю", "программу, которая загадывает число{R}, а я его отгадываю",
                   "игру на угадывание числа", "игру-угадайку", "код, который загадывает число{R}, а мне надо его угадать",
                   "скрипт угадай число", "игру «больше-меньше» с загаданным числом", "игру, где нужно отгадать число{R} по подсказкам"],
            "kk": ["санды тап ойынын", "сан табу ойынын", "санды тап ойынының кодын", "санды тап ойынының бағдарламасын", "компьютер{R} сан ойлайтын ойынды",
                   "компьютер{R} сан ойлап, мен оны табатын ойынды", "санды болжау ойынын", "«санды тап» ойынын", "жасырын санды табу ойынын",
                   "компьютер ойлаған санды табатын ойынның кодын", "сан табу бағдарламасын", "санды тап деген ойынды"],
            "en": ["a guess the number game", "a number guessing game", "a game where I guess a number", "a game where the computer picks a number",
                   "a guessing game for the console", "a game where the computer thinks of a number{R} and I try to guess it",
                   "a guess the number program", "a program that picks a random number{R} for me to guess", "a higher or lower guessing game",
                   "a guess my number game", "a little game where I have to find a secret number"]}
RU_PRE = ["", "", "", "Аид, ", "Пожалуйста, ", "Слушай, ", "Привет! ", "А можешь "]
RU_VERB = ["Напиши", "Сделай", "Создай", "Напиши мне", "Сделай мне", "Набросай", "Запрограммируй", "Покажи", "Реализуй", "Собери"]
RU_ADJ = ["", "", "маленькую ", "простую ", "небольшую "]
RU_NEED = {"программу": "Мне нужна программа", "программку": "Нужна программка", "код": "Мне нужен код", "скрипт": "Нужен скрипт"}
EN_PRE = ["", "", "", "Aid, ", "Please ", "Hey, ", "Hi! "]
EN_VERB = ["Write", "Make", "Create", "Can you write", "Write me", "Make me", "Code", "Could you make", "Build", "Please write", "I need", "I want"]
KK_PRE = ["", "", "Аид, ", "Өтінемін, ", "Сәлем! ", "Аид, өтінемін, "]
KK_VERB = ["жаз", "жазып бер", "жасап бер", "жазшы", "құрастыр", "жасап берші", "жазып көрсет", "дайындап бер"]
KK_NOUN = ["бағдарлама", "код", "бағдарламаны", "кодты", "скрипт"]


def gen_q(rnd, kind, lang, n=None, k=None, pl=None):
    """Случайная просьба написать программу вида kind ('guess' или из ACT); pl — 'js'/'py'/None (язык в просьбе)."""
    show_n = kind == "guess" and n is not None and (n != 100 or rnd.random() < 0.25)
    rng, other = _mods(rnd, lang, n, k if kind == "guess" else None, pl, show_n)
    pre, ask = "", False
    if lang == "ru":
        verb = rnd.choice(RU_VERB)
        pre = rnd.choice(RU_PRE)
        if pre == "А можешь ":
            verb = rnd.choice(["написать", "сделать", "набросать"])
        if kind == "guess":
            np = rnd.choice(GUESS_NP["ru"])
            if np.startswith(("игру", "программу")):
                np = rnd.choice(RU_ADJ) + np
        else:
            noun = rnd.choice(["программу", "код", "скрипт", "программку"])
            if rnd.random() < 0.25:
                tail = " для " + rnd.choice(ACT[kind][1])
            else:
                tail = (", который " if noun in ("код", "скрипт") else ", которая ") + rnd.choice(ACT[kind][0])
            if rnd.random() < 0.15 and pre != "А можешь ":   # «Мне нужна программа, которая …»
                pre, verb, np = "", RU_NEED[noun], tail.lstrip()
            else:
                np = (rnd.choice(RU_ADJ) if noun == "программу" else "") + noun + tail
        if pre.endswith(", ") and verb[0].isupper():
            verb = verb[0].lower() + verb[1:]
        q = pre + verb + " " + np
    elif lang == "kk":
        if kind == "guess":
            np = rnd.choice(GUESS_NP["kk"])
            if other:
                np = np.replace("{R}", "")
        else:
            np = rnd.choice(ACT[kind][2]) + " " + rnd.choice(KK_NOUN)
        if rnd.random() < 0.12 and kind != "guess":   # «Маған … бағдарлама керек»
            body = "маған " + np.rsplit(" ", 1)[0] + " " + rnd.choice(["бағдарлама", "код"]) + " керек"
        else:
            body = np + " " + rnd.choice(KK_VERB)
        pre = rnd.choice(KK_PRE)
        q = pre + (body[0].upper() + body[1:] if pre.endswith("! ") or not pre else body)
    else:
        if kind == "guess":
            np = rnd.choice(GUESS_NP["en"])
        else:
            np = rnd.choice(["a program", "a script", "code", "a small program", "a simple program"]) + " that " + rnd.choice(ACT[kind][3])
        pre, verb = rnd.choice(EN_PRE), rnd.choice(EN_VERB)
        if pre == "Please " and verb in ("Please write", "I need", "I want"):
            pre = ""
        if pre.endswith((", ", "Please ")) and not verb.startswith("I "):
            verb = verb[0].lower() + verb[1:]
        q = pre + verb + " " + np
        ask = verb.lower().startswith(("can", "could"))
    q = _join(rnd, fill(q, n), lang, rng, other)
    if (lang == "en" and ask) or (lang == "ru" and pre == "А можешь "):
        q = q.rstrip("?.!") + "?"
    return _tail(rnd, q, lang)


_EVAL = set()


def _norm(q):
    return re.sub(r"[^\w]+", " ", q.lower()).strip()


def _clean(make):
    """Повторяет make(), пока просьба совпадает с экзаменом eval_code.py / eval_code2.py (их нет в обучении)."""
    if not _EVAL:
        import pathlib
        for f in ("eval_code.py", "eval_code2.py"):
            p = pathlib.Path(__file__).with_name(f)
            if p.exists():
                for m in re.finditer(r'^\s*\("([^"]+)", "(?:guess|out)"', p.read_text(), re.M):
                    _EVAL.add(_norm(m[1]))
        _EVAL.add("")
    while True:
        q = make()
        if _norm(q) not in _EVAL:
            return q


def gen_q_clean(rnd, kind, lang, n=None, k=None, pl=None):
    """gen_q без просьб из экзаменов eval_code.py / eval_code2.py (их нет в обучении)."""
    return _clean(lambda: gen_q(rnd, kind, lang, n, k, pl))


def code_pair(rnd, lang):
    pl = _pl(rnd)
    if rnd.random() < 0.55:   # угадай число
        n = rnd.choice(RANGES) if rnd.random() < 0.6 else 100
        k = rnd.choice(TRIES) if rnd.random() < 0.25 else None
        if rnd.random() < GEN_P:
            q = gen_q_clean(rnd, "guess", lang, n, k, pl)
        else:
            show_n = n != 100 or rnd.random() < 0.25
            has_js = lambda x: re.search(r"JavaScript|\bJS\b", x)
            if pl == "js" and rnd.random() < 0.3:   # готовая просьба, где JavaScript уже назван
                qs, plm = [x for x in GUESS_Q[lang] if has_js(x)], None
            else:
                qs, plm = ([x for x in GUESS_Q[lang] if not has_js(x)] if pl else GUESS_Q[lang]), pl
            q = _clean(lambda: _q(rnd, qs, lang, n, k, *_mods(rnd, lang, n, k, plm, show_n)))
        if k:
            text, code = intro(rnd, "guess_lim", lang, n, k), guess_limited_code(lang, n, k)
        else:
            text, code = intro(rnd, "guess", lang, n), guess_code(lang, n)
        return [q], answer(text + (PY_NOTE[lang] if pl == "py" else ""), code, lang)
    name = rnd.choice(list(OTHER_Q))
    n = {"table": rnd.choice(list(range(2, 13)) + [15, 20, 25]), "countdown": rnd.choice(list(range(3, 21)) + [30]),
         "count": rnd.choice(list(range(3, 31)) + [50, 100])}.get(name, rnd.choice([2, 3, 5, 7, 9, 10, 12, 20]))
    if rnd.random() < GEN_P:
        q = gen_q_clean(rnd, name, lang, n, pl=pl)
    else:
        q = _clean(lambda: _q(rnd, OTHER_Q[name][lang], lang, n, None, "", rnd.choice(PL_Q[pl][lang]) if pl else ""))
    code = {"hello": lambda: hello_code(lang), "table": lambda: table_code(lang, n), "countdown": lambda: countdown_code(lang, n),
            "count": lambda: count_code(lang, n), "even": lambda: even_code(lang), "sum": lambda: sum_code(lang),
            "dice": lambda: dice_code(lang), "fact": lambda: fact_code(lang), "rps": lambda: rps_code(lang)}[name]()
    return [q], answer(intro(rnd, name, lang, n) + (PY_NOTE[lang] if pl == "py" else ""), code, lang)


ALL_Q = {q.lower() for d in [GUESS_Q] + list(OTHER_Q.values()) for qs in d.values() for q in qs}

if __name__ == "__main__":
    rnd = random.Random(0)
    for lg in ("ru", "kk", "en"):
        for _ in range(3):
            c, a = code_pair(rnd, lg)
            print(c, "\n" + a + "\n")
