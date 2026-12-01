"""Переписывает готовые data/*_{train,val}.bin: многозначные числа-токены (« 23») -> по одной цифре (« 2», «3»).
Старые файлы сохраняются в data/bins_v1/."""
import shutil
from pathlib import Path

import numpy as np

from tokenizer import BPETokenizer, DIGITS

tok = BPETokenizer.load("data/tokenizer.json")
V = len(tok.vocab)
repl = [[i] for i in range(V)]
for i, w in enumerate(tok.vocab):
    if i >= 5 and DIGITS.fullmatch(w) and len(w.strip()) > 1:
        repl[i] = tok._encode_word(w)
lens = np.array([len(r) for r in repl])
flat = np.array([x for r in repl for x in r], dtype=np.uint16)
start = np.concatenate([[0], np.cumsum(lens)[:-1]])
Path("data/bins_v1").mkdir(exist_ok=True)
for f in sorted(Path("data").glob("*_*.bin")):
    if not (f.stem.endswith("_train") or f.stem.endswith("_val")) or f.stem.startswith("math"):
        continue
    bak = Path("data/bins_v1") / f.name
    if not bak.exists():
        shutil.copy(f, bak)
    a = np.fromfile(bak, dtype=np.uint16).astype(np.int64)
    L = lens[a]
    pos = np.repeat(start[a], L) + (np.arange(L.sum()) - np.repeat(np.cumsum(L) - L, L))
    out = flat[pos]
    out.tofile(f)
    print(f.name, len(a), "->", len(out))
