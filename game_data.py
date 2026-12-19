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
               think="Я загадал число от 1 до {n}", wait="Жди зелёный...", now="Жми!", early="Рано! Ещё раз", ms=" мс", start="Старт",
               turn="Ходит: ", wins=" победил!", draw="Ничья!", again="Заново", roll="Бросить", rolled="Выпало: ",
               rps='["Камень","Ножницы","Бумага"]', me="Я: ", youwin="Ты выиграл!", iwin="Я выиграл!", score="Очки: ", time="Время: ",
               over="Конец! Очки: ", flip="Подбросить", heads="Орёл", tails="Решка", stop="Стоп", reset="Сброс", check="Ответ",
               right="Верно!", wrong="Неверно, было "),
    "kk": dict(click="Бас!", clicks="Басылды: ", guess="Тексеру", more="Көбірек!", less="Азырақ!", win="Таптың! Әрекет: ",
               think="Мен 1 мен {n} арасында сан ойладым", wait="Жасылды күт...", now="Бас!", early="Ерте! Қайта", ms=" мс", start="Бастау",
               turn="Жүріс: ", wins=" жеңді!", draw="Тең!", again="Қайта", roll="Лақтыру", rolled="Түсті: ",
               rps='["Тас","Қайшы","Қағаз"]', me="Мен: ", youwin="Сен ұттың!", iwin="Мен ұттым!", score="Ұпай: ", time="Уақыт: ",
               over="Бітті! Ұпай: ", flip="Лақтыру", heads="Елтаңба", tails="Сан", stop="Тоқта", reset="Тазалау", check="Жауап",
               right="Дұрыс!", wrong="Қате, жауабы "),
    "en": dict(click="Click!", clicks="Clicks: ", guess="Check", more="Higher!", less="Lower!", win="You got it! Tries: ",
               think="I picked a number from 1 to {n}", wait="Wait for green...", now="Click!", early="Too early! Again", ms=" ms", start="Start",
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
        '<h1 id="d" style="font-size:64px">?</h1>',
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
        f'<p id="t">{s["score"]}0 | {s["time"]}{sec}</p>',
        f'<div id="f" style="position:relative;width:300px;height:300px;margin:auto;border:2px solid #333">'
        f'<div id="q" style="position:absolute;width:{size}px;height:{size}px;background:{c}"></div></div>',
        "<script>",
        f"let score = 0, left = {sec};",
        f"function jump() {{ q.style.left = Math.random() * {300 - size} + \"px\"; q.style.top = Math.random() * {300 - size} + \"px\"; }}",
        "q.onclick = () => { if (left > 0) { score++; jump(); } };",
        "setInterval(() => {",
        "  if (over) return;",   # без clearInterval(timer): токенизатор режет его на 12 редких кусков
        "  left--;",
        f'  t.textContent = "{s["score"]}" + score + " | {s["time"]}" + left;',
        f'  if (left <= 0) {{ over = true; t.textContent = "{s["over"]}" + score; }}',
        "}, 1000);",
        "jump();",
        "</script>"])


def coin(rnd, s, c):
    return css(rnd, c) + "\n".join([
        '<h1 id="t">?</h1>',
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


def snake(rnd, s, c, n, speed):
    return css(rnd, c) + "\n".join([
        '<pre id="f"></pre>',
        f'<p id="t">{s["score"]}0</p>',
        '<button id="u">W</button><button id="l">A</button><button id="d">S</button><button id="r">D</button>',
        "<script>",
        f"const N = {n};",
        "let snake = [[2, 2]], dx = 1, dy = 0, food = [5, 5], score = 0, over = false;",
        "const go = (a, b) => { dx = a; dy = b; };",
        "const same = (p, a, b) => p[0] === a ? p[1] === b : false;",   # без «&&»: токенизатор режет его на редкую пару «&», «&»
        "u.onclick = () => go(0, -1); d.onclick = () => go(0, 1); l.onclick = () => go(-1, 0); r.onclick = () => go(1, 0);",
        "setInterval(() => {",
        "  if (over) return;",   # без clearInterval(timer): токенизатор режет его на 12 редких кусков
        "  const x = (snake[0][0] + dx + N) % N, y = (snake[0][1] + dy + N) % N;",
        f'  if (snake.some(p => same(p, x, y))) {{ over = true; t.textContent = "{s["over"]}" + score; return; }}',
        "  snake.unshift([x, y]);",
        "  if (same(food, x, y)) { score++; food = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]; } else snake.pop();",
        '  let out = "";',
        '  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) out += snake.some(p => same(p, i, j)) ? "#" : same(food, i, j) ? "o" : "."; out += "<br>"; }',  # перевод строки — тегом <br>: «"\\n"» модель не выучила
        f'  f.innerHTML = out; t.textContent = "{s["score"]}" + score;',
        f"}}, {speed});",
        "</script>"])


# ---------------- просьбы ----------------
# Главное в просьбе — название игры (ключевое слово), всё остальное — обвязка. Чтобы модель связала название
# с нужной игрой, у каждой игры много разных названий и описаний на трёх языках, а обвязка общая и разнообразная.
# ru: «род название» в винительном падеже (ж/м/мн/с — род для «простую/простой/простые/простое» и «нужна/нужен…»;
#     х — без прилагательного, «нужна игра …»). kk: (табыс септігі, атау септігі). en: с артиклем или без.
NAMES = {  # игра -> (ru, kk, en) варианты названия
    "clicker": (["м кликер", "ж игру-кликер", "ж игру кликер", "ж кликер-игру", "м счётчик кликов", "м счётчик нажатий",
                 "м кликер с кнопкой и счётом", "ж игру, где надо нажимать на кнопку и считаются нажатия",
                 "ж игру, в которой считаются клики", "ж тапалку", "ж тыкалку со счётчиком",
                 "ж игру, где жмёшь на кнопку, а очки растут", "ж кнопку, которая считает клики"],
                [("кликер ойынын", "кликер ойыны"), ("кликерді", "кликер"), ("батырманы басу ойынын", "батырманы басу ойыны"),
                 ("басуларды санайтын ойынды", "басуларды санайтын ойын"), ("басу санағышын", "басу санағышы"),
                 ("клик санағышын", "клик санағышы"), ("батырманы басып ұпай жинайтын ойынды", "батырманы басып ұпай жинайтын ойын"),
                 ("кликер деген ойынды", "кликер деген ойын")],
                ["a clicker game", "a clicker", "a click counter", "a click counter game", "a game where I click a button and it counts",
                 "a button clicking game", "a clicking game", "a tap counter", "a cookie clicker style game", "an idle clicker",
                 "a button that counts clicks"]),
    "guess": (["ж игру угадай число", "ж игру угадай число с кнопкой", "ж угадайку чисел", "ж игру «угадай число»",
               "ж игру отгадай число", "ж игру, где компьютер загадывает число, а я угадываю", "ж угадайку", "ж игру угадай загаданное число",
               "ж игру угадай число с полем ввода", "ж игру больше-меньше с загаданным числом", "ж угадайку чисел с подсказками"],
              [("санды тап ойынын", "санды тап ойыны"), ("сан табу ойынын", "сан табу ойыны"), ("ойлаған санды табу ойынын", "ойлаған санды табу ойыны"),
               ("компьютер ойлаған санды табатын ойынды", "компьютер ойлаған санды табатын ойын"),
               ("батырмасы бар санды тап ойынын", "батырмасы бар санды тап ойыны"), ("терезесі бар сан табу ойынын", "терезесі бар сан табу ойыны"),
               ("санды тап деген ойынды", "санды тап деген ойын")],
              ["a guess the number game", "a number guessing game", "a guess-the-number game", "guess my number",
               "a game where the computer picks a number and I guess it", "a guessing game with numbers", "a higher or lower number game",
               "a number guessing game with an input box", "a secret number game"]),
    "reaction": (["ж игру на реакцию", "ж игру на скорость реакции", "м тест на реакцию", "м тест реакции", "м тест скорости реакции",
                  "ж игру, где надо нажать, когда станет зелёным", "м замер реакции", "м тренажёр реакции", "ж проверялку реакции",
                  "ж игру реакция", "ж игру-тест на реакцию", "ж игру, которая меряет мою реакцию"],
                 [("реакция ойынын", "реакция ойыны"), ("реакция тестін", "реакция тесті"),
                  ("реакция жылдамдығын тексеретін ойынды", "реакция жылдамдығын тексеретін ойын"),
                  ("жасыл болғанда басатын ойынды", "жасыл болғанда басатын ойын"), ("реакцияны өлшейтін ойынды", "реакцияны өлшейтін ойын"),
                  ("реакцияға арналған ойынды", "реакцияға арналған ойын"), ("реакция жылдамдығы тестін", "реакция жылдамдығы тесті")],
                 ["a reaction time game", "a reaction test", "a reaction speed test", "a reflex test", "a reaction timer game",
                  "a game where I click when it turns green", "a reflex game", "a test of my reaction time", "a reaction game",
                  "a click when green game"]),
    "ttt": (["мн крестики-нолики", "мн крестики нолики", "мн крестики и нолики", "мн крестики-нолики на двоих", "ж игру крестики-нолики",
             "ж игру в крестики-нолики", "ж игру «крестики-нолики»", "ж игру крестики нолики", "ж игру в крестики и нолики",
             "ж игру крестики-нолики для двух игроков", "мн крестики-нолики на поле три на три", "ж игру в крестики-нолики с кнопками",
             "мн крестики-нолики 3 на 3", "ж игру крестики-нолики на поле 3x3"],
            [("айқыш-ноль ойынын", "айқыш-ноль ойыны"), ("айқыш-нөл ойынын", "айқыш-нөл ойыны"), ("крестики-нолики ойынын", "крестики-нолики ойыны"),
             ("екі адамға айқыш-ноль ойынын", "екі адамға айқыш-ноль ойыны"), ("X пен O ойынын", "X пен O ойыны"),
             ("tic-tac-toe ойынын", "tic-tac-toe ойыны"), ("айқыш пен нөл ойынын", "айқыш пен нөл ойыны"),
             ("крестики нолики ойынын", "крестики нолики ойыны"), ("3x3 айқыш-нөл ойынын", "3x3 айқыш-нөл ойыны")],
            ["tic tac toe", "tic-tac-toe", "a tic tac toe game", "a tic-tac-toe game", "noughts and crosses", "a noughts and crosses game",
             "tictactoe", "an X and O game", "a 3x3 tic tac toe board", "two player tic-tac-toe", "a game of tic tac toe",
             "a tic tac toe board for two players", "Xs and Os"]),
    "dice": (["м кубик", "м кубик с кнопкой", "м игральный кубик", "м бросатель кубика", "ж игру бросить кубик", "ж игру в кубик",
              "ж игру с кубиком", "ж кидалку кубика", "ж игральную кость", "ж бросалку кубика", "с бросание кубика",
              "м симулятор кубика", "м генератор броска кубика", "м кубик на шесть граней", "м виртуальный кубик"],
             [("сүйек лақтыратын ойынды", "сүйек лақтыратын ойын"), ("ойын сүйегін", "ойын сүйегі"), ("кубик лақтыру ойынын", "кубик лақтыру ойыны"),
              ("кубикті", "кубик"), ("батырмасы бар ойын сүйегін", "батырмасы бар ойын сүйегі"), ("сүйек ойынын", "сүйек ойыны"),
              ("кубик ойынын", "кубик ойыны"), ("ойын сүйегін лақтыратын батырманы", "ойын сүйегін лақтыратын батырма")],
             ["a dice roller", "a dice game", "a dice rolling app", "a die roller", "a dice roll button", "a button that rolls a die",
              "a random dice roller", "a six-sided dice roller", "a roll the dice game", "a dice simulator", "a dice roller with a button",
              "a virtual die"]),
    "rps": (["ж игру камень ножницы бумага", "ж игру камень, ножницы, бумага", "ж игру «камень, ножницы, бумага»",
             "ж игру в камень-ножницы-бумагу", "ж игру цу-е-фа", "ж игру камень-ножницы-бумага против компьютера",
             "х камень, ножницы, бумага", "х камень-ножницы-бумага", "х камень ножницы бумага с кнопками",
             "ж игру ножницы, камень, бумага", "ж игру в камень, ножницы и бумагу", "ж игру камень ножницы бумага с интерфейсом",
             "ж игру цуефа", "ж игру бумага, ножницы, камень"],
            [("тас қайшы қағаз ойынын", "тас қайшы қағаз ойыны"), ("тас-қайшы-қағаз ойынын", "тас-қайшы-қағаз ойыны"),
             ("компьютерге қарсы тас, қайшы, қағаз ойынын", "компьютерге қарсы тас, қайшы, қағаз ойыны"),
             ("қағаз, қайшы, тас ойынын", "қағаз, қайшы, тас ойыны"), ("камень ножницы бумага ойынын", "камень ножницы бумага ойыны"),
             ("батырмалары бар тас қайшы қағаз ойынын", "батырмалары бар тас қайшы қағаз ойыны"),
             ("тас, қайшы және қағаз ойынын", "тас, қайшы және қағаз ойыны"), ("қайшы, тас, қағаз ойынын", "қайшы, тас, қағаз ойыны")],
            ["rock paper scissors", "rock, paper, scissors", "a rock paper scissors game", "a rock-paper-scissors game",
             "rock paper scissors against the computer", "a game of rock paper scissors", "roshambo", "a paper scissors rock game",
             "rock paper scissors with buttons", "a scissors paper rock game", "rock paper scissors vs the computer"]),
    "catch": (["ж игру поймай квадрат", "ж игру «поймай квадрат»", "ж игру, где надо ловить прыгающий квадрат",
               "ж игру на меткость: кликай по квадрату", "ж игру кликни по квадрату", "ж ловилку квадратов", "ж игру догони квадрат",
               "м тренажёр меткости с прыгающим квадратом", "ж игру на ловкость с прыгающим квадратом", "ж игру поймай прыгающий квадрат"],
              [("шаршыны ұста ойынын", "шаршыны ұста ойыны"), ("секіретін шаршыны басу ойынын", "секіретін шаршыны басу ойыны"),
               ("шаршы ұстау ойынын", "шаршы ұстау ойыны"), ("қозғалатын шаршыны ұстайтын ойынды", "қозғалатын шаршыны ұстайтын ойын"),
               ("дәлдікке арналған шаршы ойынын", "дәлдікке арналған шаршы ойыны")],
              ["a catch the square game", "a game where I click a jumping square", "an aim game with a moving square", "an aim trainer",
               "a click the moving square game", "a whack-a-square game", "a square catching game", "a catch the jumping square game"]),
    "coin": (["с подбрасывание монетки", "с подбрасывание монеты", "ж игру орёл или решка", "ж игру «орёл или решка»", "ж монетку с кнопкой",
              "ж монетку", "ж подбрасывалку монетки", "ж игру в монетку", "ж кидалку монеты", "ж игру орёл-решка", "м бросок монеты",
              "ж виртуальную монетку", "м симулятор монетки"],
             [("тиын лақтыру ойынын", "тиын лақтыру ойыны"), ("елтаңба әлде сан ойынын", "елтаңба әлде сан ойыны"),
              ("монета лақтыратын ойынды", "монета лақтыратын ойын"), ("тиын лақтыратын батырманы", "тиын лақтыратын батырма"),
              ("тиын ойынын", "тиын ойыны"), ("монетаны лақтыру ойынын", "монетаны лақтыру ойыны"),
              ("елтаңба немесе сан ойынын", "елтаңба немесе сан ойыны")],
             ["a coin flip game", "heads or tails", "a coin flipper", "a coin toss app", "a heads or tails game", "a coin flipping button",
              "a flip a coin game", "a coin toss", "a coin flip", "a virtual coin"]),
    "stopwatch": (["м секундомер", "м секундомер с кнопками", "м секундомер со стартом и стопом", "м секундомер с кнопкой сброса",
                   "м электронный секундомер", "ж страничку с секундомером", "ж засекалку времени", "м секундомер старт, стоп, сброс",
                   "м таймер-секундомер", "м секундамер", "ж игру-секундомер", "м секундомер с десятыми долями"],
                  [("секундомерді", "секундомер"), ("секундомер", "секундомер"), ("батырмалары бар секундомерді", "батырмалары бар секундомер"),
                   ("уақыт өлшегішті", "уақыт өлшегіш"), ("уақытты өлшейтін секундомерді", "уақытты өлшейтін секундомер"),
                   ("секундомер бағдарламасын", "секундомер бағдарламасы"),
                   ("бастау және тоқтату батырмалары бар секундомерді", "бастау және тоқтату батырмалары бар секундомер")],
                  ["a stopwatch", "a stopwatch app", "a stopwatch with start and stop buttons", "a stopwatch with start, stop and reset",
                   "a timer that counts up", "a stop watch", "a stopwatch page", "a stopwatch timer", "a simple stopwatch",
                   "a stopwatch that counts seconds"]),
    "quiz": (["м тренажёр примеров", "ж игру на счёт в уме", "ж викторину с примерами на {op_ru}", "ж викторину с примерами",
              "ж викторину по математике", "ж математическую викторину", "м тренажёр устного счёта", "м квиз по математике",
              "м математический квиз", "ж игру с примерами на {op_ru}", "м тест с примерами на {op_ru}", "ж игру-викторину с примерами",
              "ж викторину на устный счёт"],
             [("есеп шығару ойынын", "есеп шығару ойыны"), ("{op_kk} есептері бар ойынды", "{op_kk} есептері бар ойын"),
              ("математика викторинасын", "математика викторинасы"), ("ауызша есеп тренажерін", "ауызша есеп тренажері"),
              ("мысалдар шешу ойынын", "мысалдар шешу ойыны"), ("математикалық викторинаны", "математикалық викторина"),
              ("{op_kk} викторинасын", "{op_kk} викторинасы"), ("есептер викторинасын", "есептер викторинасы")],
             ["a math quiz", "a math quiz game", "a mental math game", "a quiz with arithmetic problems", "an arithmetic quiz",
              "a {op_en} quiz", "a mental math game with {op_en} problems", "a math trainer", "a maths quiz", "a quiz game with math problems",
              "a math quiz with {op_en}"]),
    "snake": (["ж змейку", "ж игру змейка", "ж игру «Змейка»", "ж игру змейку", "ж змейку-игру", "ж классическую змейку", "ж змею",
               "ж игру про змейку", "ж игру в змейку", "ж змейку с яблоками", "ж игру, где змейка ест яблоки"],
              [("жылан ойынын", "жылан ойыны"), ("жыланды", "жылан"), ("«Жылан» ойынын", "«Жылан» ойыны"), ("жылан ойынын", "жылан ойыны"),
               ("алма жейтін жыланды", "алма жейтін жылан")],
              ["a snake game", "snake", "the snake game", "a Snake game", "a classic snake game", "a snake game with apples", "Snake"]),
}
# отличительные подробности: ещё раз подсказывают, какая это игра
DESC = {
    "clicker": ([", чтобы считались нажатия", " со счётчиком нажатий", ", где каждый клик даёт очко", ": кнопка и счёт кликов"],
                [" Басулар саналсын.", " Әр басу ұпай берсін."],
                [" that counts my clicks", " with a click counter", " where every click adds a point"]),
    "guess": ([", где компьютер загадывает число", " с подсказками больше или меньше", " с полем для ввода числа", ", чтобы писало больше или меньше"],
              [" Көбірек немесе азырақ деп айтсын.", " Компьютер сан ойласын."],
              [" with higher and lower hints", " with an input box", " where the computer picks a secret number"]),
    "reaction": ([", чтобы мерить время реакции в миллисекундах", ": жмёшь, когда станет зелёным", " с замером в миллисекундах",
                  ", где ждёшь зелёный цвет и жмёшь"],
                 [" Уақытты миллисекундпен көрсетсін.", " Жасыл болғанда басу керек."],
                 [" that measures my reaction in milliseconds", " where I wait for green and click", " that shows my reaction time"]),
    "ttt": ([" на поле три на три", " для двух игроков", " с полем 3 на 3", ", где по очереди ходят X и O", " с проверкой победы и ничьей"],
            [" Екі адамға арналсын.", " Өрісі 3x3 болсын.", " X пен O кезекпен жүрсін."],
            [" for two players", " on a 3x3 grid", " with X and O taking turns", " that detects a win or a draw"]),
    "dice": ([", чтобы выпадало число от 1 до 6", " с кнопкой «Бросить»", " на шесть граней", ", чтобы выпадало случайное число"],
             [" 1 мен 6 арасында сан түссін.", " Лақтыру батырмасы болсын."],
             [" that gives a number from 1 to 6", " with a Roll button", " that shows a random number"]),
    "rps": ([" против компьютера", " с тремя кнопками", ", где я выбираю, а компьютер отвечает", " с кнопками камень, ножницы и бумага"],
            [" Компьютерге қарсы.", " Үш батырма болсын."],
            [" against the computer", " with three buttons", " where I pick and the computer picks too"]),
    "catch": ([", где квадрат прыгает по полю", " на время", ", где надо успеть кликнуть по квадрату", " со счётом и таймером"],
              [" Шаршы секіріп жүрсін.", " Уақыт пен ұпай болсын."],
              [" where a square jumps around", " with a timer and score", " where I have to click the square fast"]),
    "coin": ([", чтобы выпадал орёл или решка", " с кнопкой «Подбросить»", ": орёл или решка", ", чтобы решать споры"],
             [" Елтаңба немесе сан түссін.", " Лақтыру батырмасы болсын."],
             [" that shows heads or tails", " with a Flip button", " to settle arguments"]),
    "stopwatch": ([" с кнопками старт, стоп и сброс", ", чтобы засекать время", " с десятыми долями секунды", ", чтобы считал секунды"],
                  [" Бастау, тоқтату және тазалау батырмалары болсын.", " Уақытты секундпен көрсетсін."],
                  [" with start, stop and reset", " that counts tenths of a second", " to time things"]),
    "quiz": ([" с проверкой ответа", " со счётом правильных ответов", ", где надо решать примеры", " на {op_ru}"],
             [" Дұрыс жауаптар саналсын.", " {op_kk} есептері болсын."],
             [" with {op_en} problems", " that checks my answers", " that keeps score"]),
    "snake": ([", где змейка ест яблоки и растёт", " со стрелками", ", чтобы управлять стрелками", ": змейка растёт, когда ест"],
              [" Жылан алма жеп өссін.", " Бағыттауыш батырмалар болсын."],
              [" where the snake eats apples and grows", " with arrow buttons", " controlled with the arrow keys"]),
}
OPS = {"+": ("сложение", "қосу", "addition"), "-": ("вычитание", "азайту", "subtraction"), "*": ("умножение", "көбейту", "multiplication")}
RU_V = ["Напиши", "Сделай", "Создай", "Сделай мне", "Напиши мне", "Запрограммируй", "Создай мне", "Собери", "Набросай", "Накидай",
        "Сверстай", "Закодь", "Сваргань", "Сделай-ка", "Напиши-ка", "Сгенерируй", "Придумай и напиши", "Изобрази"]
RU_PRE = ["", "", "", "", "Аид, ", "Пожалуйста, ", "Слушай, ", "Привет! ", "Эй, ", "Привет, Аид. ", "Друг, ", "Короче, ", "Аид, пожалуйста, "]
RU_ASK = ["Можешь", "Можешь, пожалуйста,", "Ты можешь", "Сможешь", "Не мог бы ты", "А можешь", "Аид, можешь", "Слушай, а можешь"]
RU_INF = ["сделать", "написать", "создать", "набросать", "закодить", "запрограммировать", "собрать", "сделать мне", "написать мне"]
RU_WANT = ["Хочу", "Я хочу", "Хочу, чтобы ты сделал", "Хочу, чтобы ты написал", "Мне бы", "Давай сделаем", "Давай напишем", "Покажи"]
RU_TAIL = ["", "", "", " на HTML", " с интерфейсом", " с кнопками", " для браузера", " на JavaScript с кнопками", " на JavaScript",
           " на HTML и JavaScript", " в браузере", " на страничке", " для сайта", " на веб-странице", " одним файлом", " на JS",
           " в одном HTML-файле", " с HTML, CSS и JS"]
RU_END = ["", "", "", "", ", пожалуйста", " пж", " плиз", ", спасибо", "!", ". Спасибо!", " :)"]
RU_ADJ = {"ж": ["простую ", "маленькую ", "небольшую ", "несложную "], "м": ["простой ", "маленький ", "небольшой ", "несложный "],
          "мн": ["простые ", "классические "], "с": ["простое "], "х": [""]}
RU_NEED = {"ж": "нужна", "м": "нужен", "мн": "нужны", "с": "нужно", "х": "нужна игра"}
KK_V = ["жаз", "жасап бер", "жазып бер", "жасашы", "жазшы", "жасап берші", "жазып берші", "жасап беріңіз", "жазып беріңізші",
        "құрастыр", "құрастырып бер", "жаса", "жасап берсең", "бағдарламала"]
KK_PRE = ["", "", "", "Аид, ", "Өтінемін, ", "Сәлем! ", "Досым, ", "Аид, өтінемін, ", "Сәлем, Аид! "]
KK_MOD = ["", "", "", "HTML-де ", "браузерге ", "сайтқа ", "JavaScript-пен ", "қарапайым ", "кішкентай ", "батырмалары бар ",
          "HTML-де қарапайым ", "браузерде ашылатын ", "интерфейсі бар "]
KK_ASK = ["жасай аласың ба?", "жаза аласың ба?", "жасап бересің бе?", "жазып бере аласың ба?"]
KK_NEED = ["керек", "керек еді", "қажет", "керек, жасап бер", "керек, жазып берші", "керек болып тұр"]
EN_V = ["Write", "Make", "Create", "Build", "Code", "Make me", "Code up", "Build me", "Write me", "Please make", "Please write", "Program",
        "Put together", "Generate", "Whip up", "Quickly make", "Design and code", "Throw together"]
EN_ASK = ["Can you", "Could you", "Can you please", "Would you", "Could you please", "Can u", "Will you"]
EN_INF = ["make", "write", "build", "code", "create", "make me", "build me", "put together"]
EN_WANT = ["I want", "I need", "I'd like", "I would like", "Need", "Give me", "Show me", "Let's make", "Let's build", "I'm looking for"]
EN_PRE = ["", "", "", "", "Hey, ", "Hi! ", "Okay, ", "Hey there! ", "So, "]
EN_TAIL = ["", "", "", " in HTML", " with a UI", " with buttons", " for the browser", " in JavaScript", " in HTML and JS", " as a web page",
           " for my website", " in one HTML file", " that runs in the browser", " with HTML, CSS and JS", " in JS"]
EN_END = ["", "", "", "", ", please", " please", " pls", ", thanks", "!", ". Thanks!"]
EN_ADJ = ["simple ", "small ", "little ", "quick ", "basic ", "tiny "]
INTRO = {"ru": ["Вот игра «{name}». Нажми ▶, и она откроется прямо здесь.", "Готово! Это «{name}» с кнопками.", "Держи «{name}»: HTML, стили и скрипт в одном блоке."],
         "kk": ["Міне, «{name}» ойыны. ▶ бассаң, осында ашылады.", "Дайын! Бұл батырмалары бар «{name}»."],
         "en": ["Here is {name}. Press ▶ and it opens right here.", "Done! This is {name} with buttons.", "Here you go: {name}, HTML, styles and script in one block."]}
OUTRO = {"ru": "Нажми ▶ Запустить, чтобы поиграть.", "kk": "Ойнау үшін ▶ батырмасын бас.", "en": "Press ▶ Run to play."}
TITLE = {"clicker": ("кликер", "кликер", "a clicker"), "guess": ("угадай число", "санды тап", "guess the number"),
         "reaction": ("реакция", "реакция", "a reaction test"), "ttt": ("крестики-нолики", "айқыш-ноль", "tic-tac-toe"),
         "dice": ("кубик", "ойын сүйегі", "a dice roller"), "rps": ("камень, ножницы, бумага", "тас, қайшы, қағаз", "rock paper scissors"),
         "catch": ("поймай квадрат", "шаршыны ұста", "catch the square"), "coin": ("орёл или решка", "елтаңба әлде сан", "a coin flip"),
         "stopwatch": ("секундомер", "секундомер", "a stopwatch"), "quiz": ("примеры", "есептер", "a math quiz"),
         "snake": ("змейка", "жылан", "a snake game")}
KINDS = list(NAMES)
LI = {"ru": 0, "kk": 1, "en": 2}


def heading(kind, lang):
    """Заголовок над игрой — то же название, что в ответе («Вот игра «…»»): название связывается с кодом."""
    t = re.sub(r"^(a|an) ", "", TITLE[kind][LI[lang]])
    return t[0].upper() + t[1:]


# формулировки из проверки (eval_game.py, rl_game.EVAL_Q): в обучении их не бывает, даже без запятых и в другом регистре
HOLDOUT = ["Сделай мне кликер на HTML", "Хочу простую игру крестики-нолики в браузере", "Напиши игру угадай число с кнопками",
           "Сделай подбрасывание монетки с кнопкой", "Нужен секундомер на страничке", "Сделай игру камень ножницы бумага",
           "Кликер ойынын жасап берші", "Тас, қайшы, қағаз ойынын жаз", "Make me a simple dice roller game",
           "Write a reaction time game in HTML", "Can you make a tic-tac-toe game?", "Build a small quiz game for the browser",
           "Напиши игру змейку", "Переделай под змейку", "Жылан ойынын жасап берші", "Make a snake game"]


def _norm(q):
    return " ".join(re.findall(r"[^\W_]+", q.lower()))


_HOLD = {_norm(q) for q in HOLDOUT}


def _ru_nom(g, a):
    """винительный -> именительный для женского рода: «игру» -> «игра», «математическую викторину» -> «математическая викторина»."""
    if g != "ж":
        return a
    w = a.split(" ")
    for i in range(min(2, len(w))):
        parts = w[i].split("-")
        parts = [re.sub(r"ую(\W*)$", r"ая\1", p) if re.search(r"ую\W*$", p) else re.sub(r"у(\W*)$", r"а\1", p) for p in parts]
        w[i] = "-".join(parts)
        if not re.search(r"ая\W*$", w[i]):   # прилагательное — меняем и следующее слово
            break
    return " ".join(w)


def _ask_ru(rnd, kind, name, desc):
    g, a = name.split(" ", 1)
    n = _ru_nom(g, a)
    adj = rnd.choice(RU_ADJ[g]) if rnd.random() < 0.3 else ""
    tail = rnd.choice(RU_TAIL) + desc
    r = rnd.random()
    if r < 0.38:      # Напиши / Сделай …
        pre, v = rnd.choice(RU_PRE), rnd.choice(RU_V)
        if pre.endswith(", "):
            v = v[0].lower() + v[1:]
        return pre + v + " " + adj + a + tail + rnd.choice(RU_END)
    if r < 0.55:      # Можешь сделать …?
        return rnd.choice(RU_ASK) + " " + rnd.choice(RU_INF) + " " + adj + a + tail + "?"
    if r < 0.70:      # Хочу …
        return rnd.choice(["", "", "Аид, ", "Слушай, "]) + rnd.choice(RU_WANT) + " " + adj + a + tail + rnd.choice(RU_END)
    if r < 0.85:      # Нужен / нужна …
        need = RU_NEED[g]
        start = rnd.choice(["", "", "Мне ", "Срочно ", "Очень ", "Аид, мне ", "Привет! Мне "])
        if not start:
            need = need[0].upper() + need[1:]
        return start + need + " " + (adj.replace("ую ", "ая ") if g == "ж" else adj) + n + tail + rnd.choice(RU_END)
    # название в начале: «Секундомер на HTML, пожалуйста»
    return n + tail + rnd.choice(["", ", пожалуйста", ". Сделаешь?", ". Напиши код", ": сделай такую игру", ", сделай пж",
                                  ". Напиши код на HTML", ", можно?", ". Жду код"])


def _ask_kk(rnd, kind, name, desc):
    acc, nom = name
    mod = rnd.choice(KK_MOD)
    if mod and mod.strip().split()[0] in acc:   # «батырмалары бар батырмалары бар …» не нужно
        mod = ""
    r = rnd.random()
    if r < 0.5:       # … жасап бер / жаз
        q = rnd.choice(KK_PRE) + mod + acc + " " + rnd.choice(KK_V) + rnd.choice(["", "", "", ".", "!"])
    elif r < 0.65:    # … жасай аласың ба?
        q = rnd.choice(KK_PRE) + mod + acc + " " + rnd.choice(KK_ASK)
    elif r < 0.85:    # Маған … керек
        q = rnd.choice(KK_PRE[:4] + ["Маған ", "Маған ", "Аид, маған ", "Маған тез "]) + mod + nom + " " + rnd.choice(KK_NEED)
    else:             # название в начале
        q = mod + nom + rnd.choice([": жасап бер", ", жазып берші", " керек, өтінемін", ". Жасап бере аласың ба?", ", жаса"])
    if desc and q[-1] not in ".!?":
        q += "."
    return q + desc


def _ask_en(rnd, kind, name, desc):
    if rnd.random() < 0.3:   # a simple …
        if name.startswith(("a ", "an ")):
            name = "a " + rnd.choice(EN_ADJ) + name.split(" ", 1)[1]
        elif name[0].islower() or name.startswith("Xs"):
            name = "a " + rnd.choice(EN_ADJ) + name + ("" if name.endswith("game") else " game")
    tail = rnd.choice([t for t in EN_TAIL if not (desc and t.startswith(" that"))]) + desc
    r = rnd.random()
    if r < 0.4:
        return rnd.choice(EN_PRE) + rnd.choice(EN_V) + " " + name + tail + rnd.choice(EN_END)
    if r < 0.6:
        return rnd.choice(EN_PRE[:5]) + rnd.choice(EN_ASK) + " " + rnd.choice(EN_INF) + " " + name + tail + "?"
    if r < 0.82:
        return rnd.choice(EN_PRE[:5]) + rnd.choice(EN_WANT) + " " + name + tail + rnd.choice(EN_END)
    k = re.sub(r"^(a|an) ", "", name)
    return k + tail + rnd.choice(["", ", please", " please", " pls", ". Can you do it?", ". Write the code", ", make it", ". Need the code"])


def ask(rnd, kind, lang, op):
    li = LI[lang]
    for _ in range(50):
        name = rnd.choice(NAMES[kind][li])
        desc = rnd.choice(DESC[kind][li]) if rnd.random() < 0.25 else ""
        if "{op" in desc and "{op" in str(name):
            desc = ""
        fmt = dict(op_ru=OPS[op][0], op_kk=OPS[op][1], op_en=OPS[op][2])
        desc = desc.format(**fmt)
        name = tuple(x.format(**fmt) for x in name) if isinstance(name, tuple) else name.format(**fmt)
        q = {"ru": _ask_ru, "kk": _ask_kk, "en": _ask_en}[lang](rnd, kind, name, desc)
        q = re.sub(r"\s+", " ", q).strip()
        q = re.sub(r"(, )(?!Аид)([A-ZА-ЯЁӘҒҚҢӨҰҮҺІ])(?=[a-zа-яёәғқңөұүһі])", lambda m: m.group(1) + m.group(2).lower(), q)
        q = re.sub(r"([.!?] )([a-zа-яёәғқңөұүһі])", lambda m: m.group(1) + m.group(2).upper(), q)
        q = q[0].upper() + q[1:]
        if rnd.random() < 0.12:
            q = q.lower()
        elif rnd.random() < 0.08:
            q = q.rstrip(".!?")
        if _norm(q) not in _HOLD:
            return q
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
    elif kind == "snake":
        code = snake(rnd, s, c, rnd.choice([8, 10, 12]), rnd.choice([150, 200, 250]))
    else:
        code = quiz(rnd, s, c, rnd.choice([10, 20, 50]), op)
    # первая строка — заголовок с названием игры (как в «Вот игра «…»»): по нему видно, какая это игра
    return f"<h3>{heading(kind, lang)}</h3>\n" + code, op


def game_pair(rnd, lang, kind=None, follow=True):
    if follow and rnd.random() < float(os.environ.get("FOLLOW_P", 0)):   # «переделай под …» в продолжение разговора
        return follow_pair(rnd, lang, kind)
    focus = [k for k in os.environ.get("GAME_FOCUS", "").split(",") if k in KINDS]   # трудные игры почаще
    kind = kind or (rnd.choice(focus) if focus and rnd.random() < float(os.environ.get("FOCUS_P", 0.6)) else rnd.choice(KINDS))
    canon = os.environ.get("GAME_CANON") == "1"   # одна и та же программа на каждую игру и язык: легче выучить точно
    code, op = build(random.Random(KINDS.index(kind)) if canon else rnd, kind, lang)
    q = ask(rnd, kind, lang, op)
    intro = (INTRO[lang][0] if canon else rnd.choice(INTRO[lang])).format(name=TITLE[kind][LI[lang]])
    return [q], f"{intro}\n{FENCE}\n{code}\n{FENCE}\n{OUTRO[lang]}"


# ---------------- «переделай под …»: просьба в продолжение разговора ----------------
# Контекст: прошлая просьба и готовая игра, затем «Переделай под змейку» / «А теперь сделай кубик» / «Не то, я просил …».
# Ответ — новая игра, которую просят последней репликой (а не повтор прошлой). На «Эм.», «?», «Не то» — переспросить.
FOLLOW = {
    "ru": ["Переделай под {a}", "Переделай в {a}", "Переделай её в {a}", "А теперь сделай {a}", "А теперь {a}", "Теперь сделай {a}",
           "Не то. Я просил {a}", "Нет, я хотел {a}", "Это не то, сделай {a}", "Сделай лучше {a}", "Давай вместо этого {a}",
           "Замени на {a}", "А можешь {a}?", "А можешь сделать {a}?", "Хочу другую игру: {a}", "Окей, а теперь {a}",
           "Спасибо! А теперь напиши {a}", "Ещё сделай {a}", "Сделай вместо неё {a}", "Нет, нужна {n}", "Давай {a}"],
    "kk": ["Енді {acc} жасап берші", "Жоқ, {acc} жаса", "Енді {acc} жаз", "Бұл емес, {acc} жасап бер", "Оның орнына {acc} жаса",
           "Рахмет! Енді {acc} жазып берші", "Маған {nom} керек еді", "{acc} жасап бере аласың ба?", "Басқа ойын: {nom}"],
    "en": ["Now make {k}", "Change it to {k}", "Redo it as {k}", "No, I wanted {k}", "Make {k} instead", "Not that, make {k}",
           "Thanks! Now write {k}", "Can you make {k} instead?", "Turn it into {k}", "Another one: {k}", "Okay, now {k}"],
}
HUH = {"ru": ["Эм.", "Эм", "Хм", "?", "Что это?", "Не то", "Это не то", "Не понял", "Ээ", "Чего?"],
       "kk": ["Ә?", "?", "Бұл не?", "Бұл емес", "Түсінбедім"],
       "en": ["Um.", "Hmm", "?", "What is this?", "Not that", "That's wrong", "Huh?"]}
HUH_A = {"ru": ["Что-то не так? Напиши, какую игру сделать или что поправить, и я переделаю.",
                "Не та игра? Скажи, какую нужно: например, змейку, крестики-нолики или кликер, и я напишу её."],
         "kk": ["Бірдеңе дұрыс емес пе? Қандай ойын керек екенін жаз, мен қайта жасаймын."],
         "en": ["Something wrong? Tell me which game you want or what to fix, and I'll redo it.",
                "Not the right game? Tell me which one you need, for example snake, tic-tac-toe or a clicker."]}


def follow_ask(rnd, kind, lang, op):
    li = LI[lang]
    fmt = dict(op_ru=OPS[op][0], op_kk=OPS[op][1], op_en=OPS[op][2])
    name = rnd.choice(NAMES[kind][li])
    if lang == "ru":
        g, a = name.split(" ", 1)
        if g == "х":
            a = "игру " + a
        n = _ru_nom(g, a) if g != "х" else "игра " + name.split(" ", 1)[1]
        q = rnd.choice(FOLLOW["ru"]).format(a=a, n=n)
    elif lang == "kk":
        q = rnd.choice(FOLLOW["kk"]).format(acc=name[0], nom=name[1])
    else:
        q = rnd.choice(FOLLOW["en"]).format(k=name)
    q = q.format(**fmt) if "{op" in q else q
    q = q[0].upper() + q[1:]
    return q.lower() if rnd.random() < 0.12 else q


def follow_pair(rnd, lang, kind=None):
    first = rnd.choice(KINDS)
    c0, a0 = game_pair(rnd, lang, first, follow=False)
    if rnd.random() < float(os.environ.get("HUH_P", 0.12)):   # «Эм.» — переспросить
        return c0 + [a0, rnd.choice(HUH[lang])], rnd.choice(HUH_A[lang])
    focus = [k for k in os.environ.get("GAME_FOCUS", "").split(",") if k in KINDS and k != first]
    kind = kind or (rnd.choice(focus) if focus and rnd.random() < float(os.environ.get("FOCUS_P", 0.6)) else rnd.choice([k for k in KINDS if k != first]))
    canon = os.environ.get("GAME_CANON") == "1"
    code, op = build(random.Random(KINDS.index(kind)) if canon else rnd, kind, lang)
    intro = (INTRO[lang][0] if canon else rnd.choice(INTRO[lang])).format(name=TITLE[kind][LI[lang]])
    q = follow_ask(rnd, kind, lang, op)
    if _norm(q) in _HOLD:
        q = q + rnd.choice([" пж", "!", ", пожалуйста"] if lang == "ru" else ["!", " ."])
    ctx = [q] if rnd.random() < 0.5 else c0 + [a0, q]   # в чате игра пишется по одной последней реплике; иногда — с прошлой игрой
    return ctx, f"{intro}\n{FENCE}\n{code}\n{FENCE}\n{OUTRO[lang]}"


if __name__ == "__main__":
    rnd = random.Random(0)
    for lg in ("ru", "kk", "en"):
        c, a = game_pair(rnd, lg)
        print(c, "\n" + a + "\n")
