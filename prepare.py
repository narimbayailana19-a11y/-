"""
Шаг 1. Подготовка данных.

Берём сырые русские диалоги (из книг и фильмов), чистим их и сохраняем
в один файл corpus.txt. Каждая реплика — отдельная строка, диалоги
разделены пустой строкой.
"""
import random
import re
import sys
from pathlib import Path

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "raw")
OUT = Path(sys.argv[3]) if len(sys.argv) > 3 else Path(__file__).parent / "data" / "corpus.txt"
MAX_CHARS = int(float(sys.argv[2])) if len(sys.argv) > 2 else 120_000_000

FILES = [
    "extract_flibusta_dialogues.1.txt",
    "extract_flibusta_dialogues.2.txt",
    "dialogues.txt",
    "ru.conversations.txt",
]

# грубый фильтр мата и мусора
BAD = re.compile(
    r"(ху[йяеёи]|п[иеё]зд|бля|[её]б[аеуы]|еб[ал]|сук[аи]|муда|гандон|пид[оа]р|http|www|\.com)",
    re.I,
)
ALLOWED = re.compile(r"^[А-Яа-яЁё0-9 ,.!?:;\-–—()\"«»'…]+$")


def clean_turn(t: str) -> str | None:
    t = t.strip()
    if t.startswith("-") or t.startswith("—") or t.startswith("–"):
        t = t[1:].strip()
    t = t.replace("«", '"').replace("»", '"').replace("—", "-").replace("–", "-")
    t = t.replace("…", "...")
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"\s+([,.!?:;])", r"\1", t)
    t = re.sub(r"(\w) - (нибудь|то|либо|ка|таки)\b", r"\1-\2", t)
    t = t.rstrip(",")
    if len(t) < 2 or len(t) > 200:
        return None
    if not ALLOWED.match(t):
        return None
    if not re.search(r"[А-Яа-яЁё]", t):
        return None
    if BAD.search(t):
        return None
    if ";" in t or re.match(r"^[0-9(]", t) or sum(c.isdigit() for c in t) > 6:
        return None
    t = t[0].upper() + t[1:]
    if t[-1] not in ".!?\"":
        t += "."
    return t


def read_dialogs(path: Path):
    turns = []
    with open(path, encoding="utf-8", errors="ignore") as f:
        for line in f:
            line = line.rstrip("\n")
            if not line.strip():
                if turns:
                    yield turns
                turns = []
            else:
                turns.append(line)
    if turns:
        yield turns


def main():
    seen = set()
    dialogs = []
    total = 0
    for name in FILES:
        p = SRC / name
        if not p.exists():
            print("нет файла", p)
            continue
        n0 = len(dialogs)
        for raw in read_dialogs(p):
            turns = [clean_turn(t) for t in raw]
            if any(t is None for t in turns) or len(turns) < 2:
                continue
            turns = turns[:8]
            key = "\n".join(turns).lower()
            # в dialogues.txt много «нарастающих» дублей: A,B / A,B,C — оставляем самый длинный
            key2 = turns[0].lower() + "|" + turns[1].lower()
            if key in seen or key2 in seen:
                continue
            seen.add(key)
            seen.add(key2)
            dialogs.append(turns)
            total += sum(len(t) + 1 for t in turns) + 1
        print(f"{name}: +{len(dialogs) - n0} диалогов")

    random.seed(0)
    random.shuffle(dialogs)
    OUT.parent.mkdir(exist_ok=True)
    written = 0
    with open(OUT, "w", encoding="utf-8") as f:
        for d in dialogs:
            s = "\n".join(d) + "\n\n"
            f.write(s)
            written += len(s)
            if written > MAX_CHARS:
                break
    print(f"всего диалогов: {len(dialogs)}, записано символов: {written:,} -> {OUT}")


if __name__ == "__main__":
    main()
