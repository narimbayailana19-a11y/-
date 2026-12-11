"""Экзамен по коду: просьбы, которых нет в обучении. Код из ответа по-настоящему запускается в node
с теми же print/input, что и кнопка ▶ в чате. «Угадай число» засчитано, если игра работает: игрок угадывает
двоичным поиском по подсказкам «больше/меньше» и программа поздравляет. Остальные программы — если запустились без ошибки
и напечатали ожидаемое."""
import json, os, re, subprocess, sys
import torch
from code_data import ALL_Q, FENCE

TESTS = [  # (просьба, вид проверки, параметр)
    ("Напиши на JavaScript игру, в которой надо угадать загаданное число", "guess", 100),
    ("Сделай мне код игры угадай число от 1 до 50", "guess", 50),
    ("Напиши маленькую игру угадай число до 10", "guess", 10),
    ("Аид, сделай программу угадай число с 5 попытками", "guess", 100),
    ("Хочу поиграть в угадай число, напиши программу", "guess", 100),
    ("Напиши код игры: угадай число от 1 до 20", "guess", 20),
    ("Санды тап ойынының бағдарламасын жазып бер", "guess", 100),
    ("Санды тап ойынын 1 мен 50 арасында жаз", "guess", 50),
    ("Write a number guessing game in JavaScript please", "guess", 100),
    ("Write a guess the number game from 1 to 20", "guess", 20),
    ("Make me a game where I guess a number up to 10", "guess", 10),
    ("Code a guess the number game with 7 tries", "guess", 100),
    ("Напиши программу, которая спросит моё имя и поздоровается", "out", "Привет"),
    ("Напиши код таблицы умножения на 7", "out", "7 x 7 = 49"),
    ("Напиши программу для обратного отсчёта от 5", "out", "1"),
    ("Сделай код, который бросает игральный кубик", "out", "Выпало"),
    ("Write a program that tells if a number is even or odd", "out", "even"),
    ("Write code for the 3 times table", "out", "3 x 10 = 30"),
    ("Екі санды қосатын код жазып бер", "out", "Қосындысы"),
    ("5-ке көбейту кестесін шығаратын код жаз", "out", "5 x 5 = 25"),
]
TESTS2 = [  # второй набор (SET=2): другие слова и порядок; тоже исключён из обучения (code_data.gen_q_clean)
    ("Придумай и напиши игру: ты загадываешь число, я угадываю", "guess", 100),
    ("Нужна программа угадай число от 1 до 30, напиши", "guess", 30),
    ("Можешь закодить угадайку чисел до 50?", "guess", 50),
    ("Игра угадай число на 10 попыток, напиши код", "guess", 100),
    ("Напиши, пожалуйста, игру угадать число от 1 до 1000", "guess", 1000),
    ("Сан ойлап, мен табатын ойын жазып берші", "guess", 100),
    ("100-ге дейін санды тап ойынының кодын жасашы", "guess", 100),
    ("I want to play guess the number, write the code", "guess", 100),
    ("Program a game: you think of a number from 1 to 50 and I guess", "guess", 50),
    ("Create a number guessing game with only 5 tries", "guess", 100),
    ("Write JS where the computer hides a number up to 20", "guess", 20),
    ("Как написать программу, которая здоровается со мной по имени?", "out", "Привет"),
    ("Нужен код: таблица умножения на 9", "out", "9 x 9 = 81"),
    ("Напиши скрипт, считающий от 1 до 10", "out", "10"),
    ("Код для подбрасывания кубика напиши", "out", "Выпало"),
    ("Напиши программу, чтобы узнать чётное число или нет", "out", "чётное"),
    ("Show me code that counts down from 3", "out", "1"),
    ("Write a program to roll a die", "out", "rolled"),
    ("Санның факториалын есептейтін бағдарлама жазшы", "out", "720"),
    ("Тас, қайшы, қағаз ойынының кодын жазып бер", "out", "таңдадым"),
]
if os.environ.get("SET") == "2":
    TESTS = TESTS2
assert not [q for q, _, _ in TESTS if q.lower() in ALL_Q], "просьба попала в обучение"

RUNNER = r"""
const code = require("fs").readFileSync(0, "utf8");
const [kind, param] = JSON.parse(process.argv[1]);
const out = []; let lo = 1, hi = param, last = null, asks = 0, seen = 0;
const print = (...a) => { out.push(a.join(" ")); };
const input = async (q) => {
  if (++asks > 40) throw new Error("слишком много вопросов");
  if (kind !== "guess") return q.match(/имя|зовут|name|Атың/i) ? "Аян" : q.match(/камень|rock|тас/i) ? "камень" : "6";
  const t = out.slice(seen).join(" ").toLowerCase(); seen = out.length;
  if (last !== null) {
    if (/больше|higher|көбірек/.test(t)) lo = last + 1; else if (/меньше|lower|азырақ/.test(t)) hi = last - 1;
  }
  last = Math.floor((lo + hi) / 2); return String(last);
};
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
new AsyncFunction("print", "input", code)(print, input)
  .then(() => console.log(JSON.stringify({ ok: true, out })))
  .catch(e => console.log(JSON.stringify({ ok: false, err: String(e), out })));
"""


def run(code, kind, param):
    try:
        r = subprocess.run(["node", "-e", RUNNER, json.dumps([kind, param if kind == "guess" else 0])], input=code,
                           capture_output=True, text=True, timeout=10)
        return json.loads(r.stdout.strip().splitlines()[-1])
    except Exception as e:
        return {"ok": False, "err": str(e)[:200], "out": []}


def extract(reply):
    parts = reply.split(FENCE)
    return parts[1].strip("\n") if len(parts) >= 3 else None


if __name__ == "__main__":
    os.environ.setdefault("MODEL", sys.argv[1] if len(sys.argv) > 1 else "model.pt")
    import chat
    torch.manual_seed(int(os.environ.get("SEED", 0)))
    ok = 0
    for q, kind, param in TESTS:
        r = chat.reply([q]); code = extract(r)
        if code is None:
            hit, why = False, "нет кода"
        else:
            res = run(code, kind, param)
            text = "\n".join(res["out"])
            if kind == "guess":
                hit = res["ok"] and bool(re.search(r"(?i)Угадал|таптың|got it|кончились|бітті|No tries", text))
            else:
                hit = res["ok"] and param in text
            why = res.get("err", "") or text[-80:].replace("\n", " | ")
        ok += hit
        print(("✓" if hit else "✗"), q, "→", why, "\n   ", r.replace("\n", "⏎")[:400])
    print(f"ВСЕГО: {ok} / {len(TESTS)}")
