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
    from playwright.sync_api import sync_playwright
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.set_content(html); pg.wait_for_timeout(300)
        n = pg.locator("button, canvas, [onclick]").count()
        try:
            (pg.locator("button, canvas, [onclick]").first.click(timeout=1500) if n else pg.mouse.click(100, 100))
        except Exception as e:
            errs.append("click: " + str(e)[:80])
        pg.wait_for_timeout(300); b.close()
    return n > 0 and not errs, errs


torch.manual_seed(int(os.environ.get("SEED", 0))); ok = 0
for q in TESTS:
    r = chat.reply([q])
    m = re.search(re.escape(FENCE) + r"\w*\n(.*?)(?:\n" + re.escape(FENCE) + "|$)", r, re.S)
    good, errs = run(m.group(1)) if m and "<" in m.group(1) else (False, ["нет кода"])
    ok += good
    print("✓" if good else "✗", q, "→", len(r), "симв.", errs[:2])
print(f"ВСЕГО: {ok} / {len(TESTS)}")
