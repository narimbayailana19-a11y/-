"""Игры с интерфейсом: просьбы своими словами; засчитано, если HTML из ответа открывается в Chromium без ошибок
и после нажатия на кнопку (или клика по странице) скрипт не падает."""
import os, re
import torch
import chat
from game_data import FENCE
TESTS = ["Сделай мне кликер на HTML", "Хочу простую игру крестики-нолики в браузере", "Напиши игру угадай число с кнопками",
         "Сделай подбрасывание монетки с кнопкой", "Нужен секундомер на страничке", "Сделай игру камень ножницы бумага",
         "Кликер ойынын жасап берші", "Тас, қайшы, қағаз ойынын жаз", "Make me a simple dice roller game",
         "Write a reaction time game in HTML", "Can you make a tic-tac-toe game?", "Build a small quiz game for the browser"]


def run(html):
    import json, subprocess, tempfile
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(html)
    r = subprocess.run(["node", os.path.join(os.path.dirname(os.path.abspath(__file__)), "run_game.js"), f.name],
                       capture_output=True, text=True, timeout=60)
    os.unlink(f.name)
    try:
        j = json.loads(r.stdout.strip().splitlines()[-1])
        return j["ok"], j["errs"] + ([] if j["n"] else ["нет кнопок"])
    except Exception:
        return False, [r.stderr[-120:]]


KIND = ["clicker", "ttt", "guess", "coin", "stopwatch", "rps", "clicker", "rps", "dice", "reaction", "ttt", "quiz"]
from rl_game import kind_of   # какая игра получилась (по сходству с образцами game_data.py)
torch.manual_seed(int(os.environ.get("SEED", 0))); ok = 0; right = 0
for q in TESTS[int(os.environ.get("START", 0)):]:
    r = chat.reply([q])
    m = re.search(re.escape(FENCE) + r"\w*\n(.*?)(?:\n" + re.escape(FENCE) + "|$)", r, re.S)
    good, errs = run(m.group(1)) if m and "<" in m.group(1) else (False, ["нет кода"])
    k = kind_of(m.group(1)) if m else None
    ok += good; right += good and k == KIND[TESTS.index(q)]
    print("✓" if good else "✗", q, "→", len(r), "симв.", k, errs[:2])
print(f"ВСЕГО: {ok} / {len(TESTS)} (из них та игра, что просили: {right})")
