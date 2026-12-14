"""
Маленькие игры с интерфейсом: HTML + CSS + JavaScript в одном блоке кода. На сайте кнопка ▶ запускает такой код
в отдельном безопасном окне (iframe с sandbox), так что в игре есть настоящие кнопки, поле и счёт.

Десять игр, у каждой свои параметры (цвета, диапазоны, время), тексты на трёх языках:
кликер, угадай число, реакция, крестики-нолики, кубик, камень-ножницы-бумага, поймай квадрат, монетка, секундомер, примеры.

game_pair(rnd, lang) -> (контекст, ответ). Ответ: фраза, код между ``` и подсказка про ▶.
"""
import os
import random
import re

FENCE = "```"
COLORS = ["#4a90d9", "#e05a47", "#2bb673", "#9b59b6", "#f39c12", "#16a085", "#d35400", "#2c3e50"]
CSS = "<style>body{{font:20px sans-serif;text-align:center;background:{bg}}}button{{font-size:20px;padding:8px;background:{c};color:#fff}}</style>\n"

T = {
    "ru": dict(click="Нажми!", clicks="Нажатий: ", guess="Проверить", more="Больше!", less="Меньше!", win="Угадал! Попыток: ",
               think="Я загадал число от 1 до {n}", wait="Жди зелёный…", now="Жми!", early="Рано! Ещё раз", ms=" мс", start="Старт",
               turn="Ходит: ", wins=" победил!", draw="Ничья!", again="Заново", roll="Бросить", rolled="Выпало: ",
               rps='["Камень","Ножницы","Бумага"]', me="Я: ", youwin="Ты выиграл!", iwin="Я выиграл!", score="Очки: ", time="Время: ",
               over="Конец! Очки: ", flip="Подбросить", heads="Орёл", tails="Решка", stop="Стоп", reset="Сброс", check="Ответ",
               right="Верно!", wrong="Неверно, было "),
    "kk": dict(click="Бас!", clicks="Басылды: ", guess="Тексеру", more="Көбірек!", less="Азырақ!", win="Таптың! Әрекет: ",
               think="Мен 1 мен {n} арасында сан ойладым", wait="Жасылды күт…", now="Бас!", early="Ерте! Қайта", ms=" мс", start="Бастау",
               turn="Жүріс: ", wins=" жеңді!", draw="Тең!", again="Қайта", roll="Лақтыру", rolled="Түсті: ",
               rps='["Тас","Қайшы","Қағаз"]', me="Мен: ", youwin="Сен ұттың!", iwin="Мен ұттым!", score="Ұпай: ", time="Уақыт: ",
               over="Бітті! Ұпай: ", flip="Лақтыру", heads="Елтаңба", tails="Сан", stop="Тоқта", reset="Тазалау", check="Жауап",
               right="Дұрыс!", wrong="Қате, жауабы "),
    "en": dict(click="Click!", clicks="Clicks: ", guess="Check", more="Higher!", less="Lower!", win="You got it! Tries: ",
               think="I picked a number from 1 to {n}", wait="Wait for green…", now="Click!", early="Too early! Again", ms=" ms", start="Start",
               turn="Turn: ", wins=" wins!", draw="Draw!", again="Restart", roll="Roll", rolled="You rolled: ",
               rps='["Rock","Scissors","Paper"]', me="Me: ", youwin="You win!", iwin="I win!", score="Score: ", time="Time: ",
               over="Game over! Score: ", flip="Flip", heads="Heads", tails="Tails", stop="Stop", reset="Reset", check="Answer",
               right="Right!", wrong="Wrong, it was "),
}


def css(rnd, c):
    return CSS.format(bg=rnd.choice(["#fff", "#f4f6fb", "#fffaf0", "#f0fff4"]), c=c)


def clicker(rnd, s, c):
    return css(rnd, c) + "\n".join([
        f'<h2 id="t">{s["clicks"]}0</h2>',
        f'<button id="b">{s["click"]}</button>',
        "<script>",
        "let n = 0;",
        f'b.onclick = () => {{ n++; t.textContent = "{s["clicks"]}" + n; }};',
        "</script>"])


def guess(rnd, s, c, n):
    return css(rnd, c) + "\n".join([
        f'<p>{s["think"].format(n=n)}</p>',
        f'<input id="i" type="number" min="1" max="{n}"> <button id="b">{s["guess"]}</button>',
        '<h2 id="t"></h2>',
        "<script>",
        f"const secret = Math.floor(Math.random() * {n}) + 1;",
        "let tries = 0;",
        "b.onclick = () => {",
        "  const g = Number(i.value); tries++;",
        f'  t.textContent = g < secret ? "{s["more"]}" : g > secret ? "{s["less"]}" : "{s["win"]}" + tries;',
        "};",
        "</script>"])


def reaction(rnd, s, c):
    return css(rnd, c) + "\n".join([
        '<div id="z" style="width:260px;height:160px;margin:20px auto;border-radius:12px;background:#c0392b;color:#fff;font-size:22px;line-height:160px">'
        + s["start"] + "</div>",
        "<script>",
        "let t0 = 0, timer = null;",
        "z.onclick = () => {",
        f'  if (t0) {{ z.textContent = (Date.now() - t0) + "{s["ms"]}"; t0 = 0; return; }}',
        f'  if (timer) {{ clearTimeout(timer); timer = null; z.textContent = "{s["early"]}"; return; }}',
        f'  z.style.background = "#c0392b"; z.textContent = "{s["wait"]}";',
        f'  timer = setTimeout(() => {{ timer = null; t0 = Date.now(); z.style.background = "#27ae60"; z.textContent = "{s["now"]}"; }}, 1000 + Math.random() * 3000);',
        "};",
        "</script>"])


def tictactoe(rnd, s, c):
    return css(rnd, c).replace("</style>", "#g{display:grid;grid-template-columns:repeat(3,70px);gap:6px;justify-content:center}#g button{width:70px;height:70px;font-size:32px;margin:0}</style>") + "\n".join([
        f'<h2 id="t">{s["turn"]}X</h2><div id="g"></div><button id="r">{s["again"]}</button>',
        "<script>",
        "const L = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];",
        "let cells, p, done;",
        "function start() {",
        '  g.innerHTML = ""; cells = []; p = "X"; done = false;',
        f'  t.textContent = "{s["turn"]}X";',
        "  for (let k = 0; k < 9; k++) {",
        '    const b = document.createElement("button"); b.onclick = () => move(k); g.append(b); cells.push(b);',
        "  }",
        "}",
        "function move(k) {",
        "  if (done || cells[k].textContent) return;",
        "  cells[k].textContent = p;",
        "  if (L.some(l => l.every(j => cells[j].textContent === p))) {",
        f'    t.textContent = p + "{s["wins"]}"; done = true; return;',
        "  }",
        f'  if (cells.every(b => b.textContent)) {{ t.textContent = "{s["draw"]}"; done = true; return; }}',
        f'  p = p === "X" ? "O" : "X"; t.textContent = "{s["turn"]}" + p;',
        "}",
        "r.onclick = start; start();",
        "</script>"])


def dice(rnd, s, c, k):
    return css(rnd, c) + "\n".join([
        '<h1 id="d" style="font-size:64px">🎲</h1>',
        f'<button id="b">{s["roll"]}</button><p id="t"></p>',
        "<script>",
        "b.onclick = () => {",
        f"  const r = Math.floor(Math.random() * {k}) + 1;",
        f'  d.textContent = r; t.textContent = "{s["rolled"]}" + r;',
        "};",
        "</script>"])


def rps(rnd, s, c):
    return css(rnd, c) + "\n".join([
        '<div id="bs"></div><h2 id="t"></h2>',
        "<script>",
        f"const items = {s['rps']};",
        "items.forEach((name, k) => {",
        '  const b = document.createElement("button"); b.textContent = name;',
        "  b.onclick = () => {",
        "    const m = Math.floor(Math.random() * 3);",
        f'    const res = m === k ? "{s["draw"]}" : (k + 1) % 3 === m ? "{s["youwin"]}" : "{s["iwin"]}";',
        f'    t.textContent = "{s["me"]}" + items[m] + ". " + res;',
        "  };",
        "  bs.append(b);",
        "});",
        "</script>"])


def catcher(rnd, s, c, sec, size):
    return css(rnd, c) + "\n".join([
        f'<p id="t">{s["score"]}0 · {s["time"]}{sec}</p>',
        f'<div id="f" style="position:relative;width:300px;height:300px;margin:auto;border:2px solid #333">'
        f'<div id="q" style="position:absolute;width:{size}px;height:{size}px;background:{c}"></div></div>',
        "<script>",
        f"let score = 0, left = {sec};",
        f"function jump() {{ q.style.left = Math.random() * {300 - size} + \"px\"; q.style.top = Math.random() * {300 - size} + \"px\"; }}",
        "q.onclick = () => { if (left > 0) { score++; jump(); } };",
        "const timer = setInterval(() => {",
        "  left--;",
        f'  t.textContent = "{s["score"]}" + score + " · {s["time"]}" + left;',
        f'  if (left <= 0) {{ clearInterval(timer); t.textContent = "{s["over"]}" + score; }}',
        "}, 1000);",
        "jump();",
        "</script>"])


def coin(rnd, s, c):
    return css(rnd, c) + "\n".join([
        '<h1 id="t">🪙</h1>',
        f'<button id="b">{s["flip"]}</button>',
        "<script>",
        f'b.onclick = () => {{ t.textContent = Math.random() < 0.5 ? "{s["heads"]}" : "{s["tails"]}"; }};',
        "</script>"])


def stopwatch(rnd, s, c):
    return css(rnd, c) + "\n".join([
        '<h1 id="t">0.0</h1>',
        f'<button id="a">{s["start"]}</button><button id="b">{s["stop"]}</button><button id="r">{s["reset"]}</button>',
        "<script>",
        "let sec = 0, timer = null;",
        "a.onclick = () => { if (!timer) timer = setInterval(() => { sec += 0.1; t.textContent = sec.toFixed(1); }, 100); };",
        "b.onclick = () => { clearInterval(timer); timer = null; };",
        'r.onclick = () => { sec = 0; t.textContent = "0.0"; };',
        "</script>"])


def quiz(rnd, s, c, n, op):
    return css(rnd, c) + "\n".join([
        f'<h2 id="q"></h2><input id="i" type="number"> <button id="b">{s["check"]}</button>',
        f'<p id="t"></p><p id="sc">{s["score"]}0</p>',
        "<script>",
        "let a, x, score = 0;",
        f'function next() {{ a = Math.floor(Math.random() * {n}) + 1; x = Math.floor(Math.random() * {n}) + 1; q.textContent = a + " {op} " + x + " = ?"; i.value = ""; }}',
        "b.onclick = () => {",
        f"  const r = a {op} x;",
        f'  if (Number(i.value) === r) {{ score++; t.textContent = "{s["right"]}"; }} else t.textContent = "{s["wrong"]}" + r;',
        f'  sc.textContent = "{s["score"]}" + score; next();',
        "};",
        "next();",
        "</script>"])


# ---------------- просьбы ----------------
NAMES = {  # игра -> (ru, kk, en) варианты названия
    "clicker": (["кликер", "игру-кликер", "игру, где надо нажимать на кнопку и считаются нажатия", "счётчик кликов"],
                ["кликер ойынын", "батырманы басу ойынын", "басуларды санайтын ойынды"],
                ["a clicker game", "a click counter game", "a game where I click a button and it counts"]),
    "guess": (["игру угадай число с кнопкой", "угадай число с полем ввода", "игру угадай число с интерфейсом", "угадайку чисел с кнопкой"],
              ["батырмасы бар санды тап ойынын", "терезесі бар сан табу ойынын"],
              ["a guess the number game with a button", "a number guessing game with an input box", "a guess the number game with a UI"]),
    "reaction": (["игру на реакцию", "тест на скорость реакции", "игру, где надо нажать, когда станет зелёным"],
                 ["реакция ойынын", "реакция жылдамдығын тексеретін ойынды"],
                 ["a reaction time game", "a reaction test", "a game where I click when it turns green"]),
    "ttt": (["крестики-нолики", "игру крестики нолики", "крестики-нолики на двоих", "игру в крестики-нолики с кнопками"],
            ["айқыш-ноль ойынын", "екі адамға айқыш-ноль ойынын"],
            ["tic tac toe", "a tic-tac-toe game", "noughts and crosses for two players"]),
    "dice": (["кубик с кнопкой", "игру бросить кубик", "бросатель кубика с кнопкой"],
             ["сүйек лақтыратын ойынды", "батырмасы бар ойын сүйегін"],
             ["a dice roller with a button", "a dice game", "a button that rolls a dice"]),
    "rps": (["камень ножницы бумага с кнопками", "игру камень, ножницы, бумага с интерфейсом"],
            ["батырмалары бар тас қайшы қағаз ойынын"],
            ["rock paper scissors with buttons", "a rock paper scissors game with a UI"]),
    "catch": (["игру поймай квадрат", "игру, где надо ловить прыгающий квадрат", "игру на меткость: кликай по квадрату"],
              ["шаршыны ұста ойынын", "секіретін шаршыны басу ойынын"],
              ["a catch the square game", "a game where I click a jumping square", "an aim game with a moving square"]),
    "coin": (["подбрасывание монетки", "игру орёл или решка", "монетку с кнопкой"],
             ["тиын лақтыру ойынын", "елтаңба әлде сан ойынын"],
             ["a coin flip game", "heads or tails with a button", "a coin toss app"]),
    "stopwatch": (["секундомер с кнопками", "секундомер", "секундомер со стартом и стопом"],
                  ["секундомер", "батырмалары бар секундомер"],
                  ["a stopwatch", "a stopwatch with start and stop buttons"]),
    "quiz": (["тренажёр примеров", "игру на счёт в уме", "викторину с примерами на {op_ru}"],
             ["есеп шығару ойынын", "{op_kk} есептері бар ойынды"],
             ["a math quiz game", "a mental math game with {op_en} problems", "a quiz with arithmetic problems"]),
}
OPS = {"+": ("сложение", "қосу", "addition"), "-": ("вычитание", "азайту", "subtraction"), "*": ("умножение", "көбейту", "multiplication")}
RU_V = ["Напиши", "Сделай", "Создай", "Сделай мне", "Напиши мне", "Запрограммируй"]
RU_PRE = ["", "", "Аид, ", "Пожалуйста, ", "Слушай, ", "А можешь "]
RU_TAIL = ["", "", " на HTML", " с интерфейсом", " с кнопками", " для браузера", " на JavaScript с кнопками"]
KK_V = ["жаз", "жасап бер", "жазып бер", "жасашы"]
EN_V = ["Write", "Make", "Create", "Build", "Can you make", "Make me", "Code"]
EN_TAIL = ["", "", " in HTML", " with a UI", " with buttons", " for the browser"]
INTRO = {"ru": ["Вот игра «{name}». Нажми ▶, и она откроется прямо здесь.", "Готово! Это «{name}» с кнопками.", "Держи «{name}»: HTML, стили и скрипт в одном блоке."],
         "kk": ["Міне, «{name}» ойыны. ▶ бассаң, осында ашылады.", "Дайын! Бұл батырмалары бар «{name}»."],
         "en": ["Here is {name}. Press ▶ and it opens right here.", "Done! This is {name} with buttons.", "Here you go: {name}, HTML, styles and script in one block."]}
OUTRO = {"ru": "Нажми ▶ Запустить, чтобы поиграть.", "kk": "Ойнау үшін ▶ батырмасын бас.", "en": "Press ▶ Run to play."}
TITLE = {"clicker": ("кликер", "кликер", "a clicker"), "guess": ("угадай число", "санды тап", "guess the number"),
         "reaction": ("реакция", "реакция", "a reaction test"), "ttt": ("крестики-нолики", "айқыш-ноль", "tic-tac-toe"),
         "dice": ("кубик", "ойын сүйегі", "a dice roller"), "rps": ("камень, ножницы, бумага", "тас, қайшы, қағаз", "rock paper scissors"),
         "catch": ("поймай квадрат", "шаршыны ұста", "catch the square"), "coin": ("орёл или решка", "елтаңба әлде сан", "a coin flip"),
         "stopwatch": ("секундомер", "секундомер", "a stopwatch"), "quiz": ("примеры", "есептер", "a math quiz")}
KINDS = list(NAMES)
LI = {"ru": 0, "kk": 1, "en": 2}


def ask(rnd, kind, lang, op):
    name = rnd.choice(NAMES[kind][LI[lang]]).format(op_ru=OPS[op][0], op_kk=OPS[op][1], op_en=OPS[op][2])
    if lang == "ru":
        pre, v = rnd.choice(RU_PRE), rnd.choice(RU_V)
        if pre == "А можешь ":
            v = rnd.choice(["написать", "сделать"])
        elif pre.endswith(", "):
            v = v[0].lower() + v[1:]
        q = pre + v + " " + rnd.choice(["", "", "маленькую ", "простую "] if not name.startswith(("кубик", "секундомер", "крестики", "кликер", "камень", "монетку", "подбрасывание", "тренажёр", "счётчик", "угадайку", "тест")) else [""]) + name + rnd.choice(RU_TAIL)
        if pre == "А можешь ":
            q += "?"
    elif lang == "kk":
        q = rnd.choice(["", "", "Аид, ", "Өтінемін, "]) + name + " " + rnd.choice(KK_V)
    else:
        v = rnd.choice(EN_V)
        q = v + " " + name + rnd.choice(EN_TAIL) + ("?" if v.startswith("Can") else "")
    q = q[0].upper() + q[1:]
    if rnd.random() < 0.12:
        q = q.lower()
    return q


def build(rnd, kind, lang):
    s, c = T[lang], rnd.choice(COLORS)
    op = rnd.choice(list(OPS))
    if kind == "clicker":
        code = clicker(rnd, s, c)
    elif kind == "guess":
        code = guess(rnd, s, c, rnd.choice([10, 20, 50, 100, 1000]))
    elif kind == "reaction":
        code = reaction(rnd, s, c)
    elif kind == "ttt":
        code = tictactoe(rnd, s, c)
    elif kind == "dice":
        code = dice(rnd, s, c, rnd.choice([6, 6, 6, 12, 20]))
    elif kind == "rps":
        code = rps(rnd, s, c)
    elif kind == "catch":
        code = catcher(rnd, s, c, rnd.choice([10, 15, 20, 30]), rnd.choice([30, 40, 50]))
    elif kind == "coin":
        code = coin(rnd, s, c)
    elif kind == "stopwatch":
        code = stopwatch(rnd, s, c)
    else:
        code = quiz(rnd, s, c, rnd.choice([10, 20, 50]), op)
    return code, op


def game_pair(rnd, lang, kind=None):
    kind = kind or rnd.choice(KINDS)
    canon = os.environ.get("GAME_CANON") == "1"   # одна и та же программа на каждую игру и язык: легче выучить точно
    code, op = build(random.Random(KINDS.index(kind)) if canon else rnd, kind, lang)
    q = ask(rnd, kind, lang, op)
    intro = (INTRO[lang][0] if canon else rnd.choice(INTRO[lang])).format(name=TITLE[kind][LI[lang]])
    return [q], f"{intro}\n{FENCE}\n{code}\n{FENCE}\n{OUTRO[lang]}"


if __name__ == "__main__":
    rnd = random.Random(0)
    for lg in ("ru", "kk", "en"):
        c, a = game_pair(rnd, lg)
        print(c, "\n" + a + "\n")
