"""
Шаг 1 (три языка). Подготовка английских диалогов и казахских текстов.
Русские диалоги уже лежат в data/corpus.txt (см. prepare.py).

Результат:
  data/dlg_en.txt  — английские диалоги (реплика в строке, диалоги через пустую строку)
  data/dlg_kk.txt  — казахские мини-диалоги «вопрос -> отзыв» из отзывов KazSAnDRA
  data/txt_kk.txt  — казахский текст (Википедия + отзывы), один фрагмент в строке
"""
import csv
import glob
import gzip
import json
import random
import re
import sys
from pathlib import Path

SRC = Path(sys.argv[1])  # папка со скачанными репозиториями
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parent / "data"
random.seed(0)
csv.field_size_limit(10**8)

KK_SPECIFIC = re.compile(r"[ӘәҒғҚқҢңӨөҰұҮүҺһІі]")
KK_ALLOWED = re.compile(r"^[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі0-9 ,.!?:;\-()\"'%]+$")
EN_ALLOWED = re.compile(r"^[A-Za-z0-9 ,.!?:;\-()\"'%$&]+$")
EN_BAD = re.compile(r"\b(fuck|shit|bitch|cunt|dick|pussy|nigg|fag|whore|slut)", re.I)


def tidy(t):
    t = t.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"').replace("«", '"').replace("»", '"')
    t = t.replace("—", "-").replace("–", "-").replace("…", "...")
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"\s+([,.!?:;])", r"\1", t)
    return t


def clean_en(t):
    t = tidy(t)
    if len(t) < 2 or len(t) > 250 or not EN_ALLOWED.match(t) or EN_BAD.search(t):
        return None
    if not re.search(r"[A-Za-z]", t):
        return None
    t = t[0].upper() + t[1:]
    if t[-1] not in ".!?\"":
        t += "."
    return t


def chunks(turns, size=8):
    for i in range(0, len(turns), size):
        c = turns[i:i + size]
        if len(c) >= 2:
            yield c


def english():
    dialogs = []
    # Сериал «Друзья»
    for f in sorted(glob.glob(str(SRC / "emorynlp_character-mining/json/friends_season_*.json"))):
        for ep in json.load(open(f))["episodes"]:
            for sc in ep["scenes"]:
                turns = []
                for u in sc["utterances"]:
                    t = clean_en(u.get("transcript") or "")
                    if t is None:
                        if len(turns) >= 2:
                            dialogs.extend(chunks(turns))
                        turns = []
                    else:
                        turns.append(t)
                dialogs.extend(chunks(turns))
    n1 = len(dialogs)
    # Topical-Chat: беседы двух людей на разные темы
    for f in glob.glob(str(SRC / "alexa_Topical-Chat/conversations/*.json")):
        for conv in json.load(open(f)).values():
            turns = []
            for m in conv["content"]:
                t = clean_en(m["message"])
                if t is None:
                    break
                turns.append(t)
            dialogs.extend(chunks(turns))
    n2 = len(dialogs)
    # Taskmaster: разговоры с ассистентом (заказ еды, билеты и т.п.)
    files = glob.glob(str(SRC / "google-research-datasets_Taskmaster/TM-1-2019/*-dialogs.json")) + \
        glob.glob(str(SRC / "google-research-datasets_Taskmaster/TM-2-2020/data/*.json"))
    for f in files:
        for d in json.load(open(f)):
            turns, last = [], None
            for u in d["utterances"]:
                t = clean_en(u["text"])
                if t is None:
                    break
                if u["speaker"] == last and turns:
                    turns[-1] = turns[-1] + " " + t
                else:
                    turns.append(t)
                last = u["speaker"]
            dialogs.extend(chunks(turns))
    print(f"английские диалоги: Друзья {n1:,}, Topical-Chat {n2 - n1:,}, Taskmaster {len(dialogs) - n2:,}")
    random.shuffle(dialogs)
    with open(OUT / "dlg_en.txt", "w") as f:
        for d in dialogs:
            f.write("\n".join(d) + "\n\n")
    print("  символов:", sum(len(x) + 1 for d in dialogs for x in d))


def kazakh(max_wiki_chars=45_000_000):
    # отзывы
    seen, reviews = set(), []
    for f in glob.glob(str(SRC / "sandra/*.csv")):
        for row in csv.DictReader(open(f, encoding="utf-8")):
            t = tidy(row["text"])
            t = re.sub(r"[^\w\s,.!?:;\-()\"'%]", "", t).strip()
            t = re.sub(r"\s+", " ", t)
            key = t.lower()
            if key in seen or len(t) < 8 or len(t) > 300 or not KK_SPECIFIC.search(t) or not KK_ALLOWED.match(t):
                continue
            seen.add(key)
            t = t[0].upper() + t[1:]
            if t[-1] not in ".!?":
                t += "."
            reviews.append((t, row["label"]))
    print(f"казахские отзывы: {len(reviews):,}")

    # мини-диалоги: вопрос -> отзыв (живые ответы на казахском)
    qs = ["Қалай, ұнады ма?", "Пікіріңіз қандай?", "Қалай екен?", "Сізге ұнады ма?", "Не ойлайсыз?",
          "Қалай болды?", "Ұнады ма?", "Қандай әсер қалдырды?", "Қалай, жақсы ма?", "Пікіріңізді айтыңызшы."]
    with open(OUT / "dlg_kk.txt", "w") as f:
        for t, _ in reviews:
            if len(t.split()) >= 3:
                f.write(random.choice(qs) + "\n" + t + "\n\n")

    # Википедия
    wiki = []
    total = 0
    files = sorted(glob.glob(str(SRC / "IS2AI_kazqad/data/information-retrieval/corpus/*.jsonl.gz")))
    for fn in files:
        for line in gzip.open(fn, "rt", encoding="utf-8"):
            doc = json.loads(line)
            for para in doc["text"].split("\n"):
                para = tidy(para)
                if len(para) < 60 or not KK_SPECIFIC.search(para):
                    continue
                if re.search(r"[|{}=<>\[\]*#_/\\]", para):
                    continue
                if sum(c.isdigit() for c in para) > len(para) * 0.1:
                    continue
                # режем на кусочки до ~400 символов по предложениям
                buf = ""
                for s in re.split(r"(?<=[.!?])\s+", para):
                    if not KK_ALLOWED.match(s):
                        buf = ""
                        continue
                    if len(buf) + len(s) > 400 and buf:
                        wiki.append(buf)
                        total += len(buf)
                        buf = ""
                    buf = (buf + " " + s).strip()
                if len(buf) > 40:
                    wiki.append(buf)
                    total += len(buf)
            if total > max_wiki_chars:
                break
        if total > max_wiki_chars:
            break
    print(f"фрагменты Википедии: {len(wiki):,} ({total:,} символов)")
    texts = wiki + [t for t, _ in reviews]
    random.shuffle(texts)
    with open(OUT / "txt_kk.txt", "w") as f:
        for t in texts:
            f.write(t + "\n")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    english()
    kazakh(int(float(sys.argv[3])) if len(sys.argv) > 3 else 45_000_000)
