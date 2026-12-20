"""Тексты для AID 1 Hard: Википедия (ru, kk, en), FineWeb-Edu (учебные статьи на английском: наука, космос,
физика, история) и FineWeb-2 (казахский веб). Чистим, режем на куски по абзацам и кодируем так же, как
казахские тексты при обучении с нуля: <txt> текст <eod>.

usage: python3 prepare_hard.py NAME PARQUET [PARQUET...] --tokens N [--min-score S]
пишет data/hard_NAME_train.bin и data/hard_NAME_val.bin (uint16)."""
import argparse
import os
import random
import re
import sys
from multiprocessing import Pool

import numpy as np
import pyarrow.parquet as pq

from tokenizer import BPETokenizer, TXT, EOD

TOK = None
BAD = re.compile(r"[|{}=<>\[\]#_\\^~]|https?://|www\.")


def init():
    global TOK
    TOK = BPETokenizer.load("data/tokenizer3.json")


def pieces(text, size=900):
    """Абзацы без разметки и мусора, склеенные в куски до size символов."""
    out, buf = [], ""
    for para in text.split("\n"):
        para = re.sub(r"\s+", " ", para).strip()
        if len(para) < 80 or BAD.search(para) or sum(c.isdigit() for c in para) > len(para) * 0.15:
            continue
        if para.lower().startswith(("см. также", "примечания", "литература", "ссылки", "see also", "references",
                                    "external links", "дереккөздер", "сілтемелер")):
            break   # дальше обычно списки литературы и ссылки
        if buf and len(buf) + len(para) > size:
            out.append(buf)
            buf = ""
        buf = (buf + " " + para).strip()
        if len(buf) > size * 1.5:   # очень длинный абзац: режем по предложениям
            sents, buf2 = re.split(r"(?<=[.!?])\s+", buf), ""
            for s in sents:
                if buf2 and len(buf2) + len(s) > size:
                    out.append(buf2)
                    buf2 = ""
                buf2 = (buf2 + " " + s).strip()
            buf = buf2
    if len(buf) > 120:
        out.append(buf)
    return out


def encode(texts):
    ids, unk = [], 0
    for t in texts:
        for p in pieces(t):
            e = TOK.encode(" " + p)
            if e.count(1) > len(e) * 0.02:   # много неизвестных символов (чужая письменность, формулы) — пропускаем
                unk += 1
                continue
            ids += [TXT] + e + [EOD]
    return ids


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("name")
    ap.add_argument("files", nargs="+")
    ap.add_argument("--tokens", type=float, default=20e6)
    ap.add_argument("--min-score", type=float, default=0)   # FineWeb-Edu: оценка «учебности» 0..5
    ap.add_argument("--procs", type=int, default=4)
    a = ap.parse_args()
    random.seed(0)
    # читаем по частям (row groups) в случайном порядке: большие файлы целиком в память не грузим
    groups = []
    for f in a.files:
        n = pq.ParquetFile(f).num_row_groups
        groups += [(f, g) for g in range(n)]
    random.shuffle(groups)
    out, total = [], 0
    with Pool(a.procs, initializer=init) as pool:
        for f, g in groups:
            pf = pq.ParquetFile(f)
            cols = [c for c in ("text", "score") if c in pf.schema_arrow.names]
            t = pf.read_row_group(g, columns=cols)
            texts = t.column("text").to_pylist()
            if a.min_score and "score" in t.column_names:
                texts = [x for x, sc in zip(texts, t.column("score").to_pylist()) if sc is not None and sc >= a.min_score]
            random.shuffle(texts)
            step = max(len(texts) // (a.procs * 4), 50)
            for ids in pool.map(encode, [texts[j:j + step] for j in range(0, len(texts), step)]):
                out.append(np.array(ids, dtype=np.uint16))
                total += len(ids)
            print(f"  {a.name}: {total / 1e6:.1f} млн токенов", flush=True)
            if total >= a.tokens:
                break
    arr = np.concatenate(out)
    n_val = max(len(arr) // 200, 20000)
    arr[:-n_val].tofile(f"data/hard_{a.name}_train.bin")
    arr[-n_val:].tofile(f"data/hard_{a.name}_val.bin")
    print(f"готово: {a.name} {len(arr):,} токенов")


if __name__ == "__main__":
    sys.exit(main())
