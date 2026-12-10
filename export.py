"""
Экспорт обученной модели для браузера: веса сжимаются в int8
(по одному множителю на строку матрицы) и сохраняются в web/.
"""
import json
import os
from pathlib import Path

import numpy as np
import torch

HERE = Path(__file__).parent
ck = torch.load(HERE / "data" / os.environ.get("MODEL", "model.pt"), map_location="cpu")
tokj = json.load(open(os.environ.get("TOK", HERE / "data" / "tokenizer.json"), encoding="utf-8"))
out = HERE / "web"
out.mkdir(exist_ok=True)

blob = bytearray()
tensors = {}
for name, t in ck["model"].items():
    a = t.float().numpy()
    if a.ndim == 2:
        scale = np.abs(a).max(1, keepdims=True) / 127 + 1e-12
        q = np.round(a / scale).astype(np.int8)
        while len(blob) % 4:
            blob.append(0)
        s_off = len(blob)
        blob += scale.astype(np.float32).tobytes()
        q_off = len(blob)
        blob += q.tobytes()
        tensors[name] = {"shape": list(a.shape), "scale": s_off, "q": q_off}
    else:
        while len(blob) % 4:
            blob.append(0)
        off = len(blob)
        blob += a.astype(np.float32).tobytes()
        tensors[name] = {"shape": list(a.shape), "f32": off}

# делим на части по 4 МБ и пишем как base64-текст (так файлы можно выложить где угодно)
import base64
import re
import hashlib
TAG = os.environ.get("TAG", "")   # вторая модель: TAG=2 -> meta2.json и weights2_N.txt
WP = f"weights{TAG}_" if TAG else "weights"
for old in out.glob("weights*"):
    if re.fullmatch(re.escape(WP) + r"\d+\.txt", old.name):
        old.unlink()
CH = 4 * 1024 * 1024
parts = []
for i in range(0, len(blob), CH):
    p = f"{WP}{i // CH}.txt"
    (out / p).write_bytes(base64.b64encode(bytes(blob[i:i + CH])))
    parts.append(p)
import re
log = (HERE / "data" / "train_log.txt").read_text(encoding="utf-8") if (HERE / "data" / "train_log.txt").exists() else ""
vals = re.findall(r"шаг (\d+): val loss ([0-9.]+)", log)
n_params = sum(t.numel() for t in ck["model"].values())
train_tokens = sum(p.stat().st_size // 2 for p in (HERE / "data").glob("*_train.bin"))
stats = {"params": n_params, "train_tokens": train_tokens,
         "steps": int(vals[-1][0]) if vals else 0, "val_loss": float(vals[-1][1]) if vals else None,
         "curve": [[int(a), float(b)] for a, b in vals]}
ll = re.findall(r"val loss [0-9.]+ \((.*?)\)", log)
if ll:
    stats["lang_loss"] = {k: float(v) for k, v in (x.split() for x in ll[-1].split(", "))}
ft = re.findall(r"дообучение, шаг (\d+): ошибка на ответах ([0-9.]+)", log)
if ft:
    stats["ft_steps"] = int(ft[-1][0])
    stats["ft_loss"] = float(ft[-1][1])
# слова с большой буквы из базы знаний и диалогов Аида: их нельзя принимать за случайное имя собеседника
import sys
sys.path.insert(0, str(HERE))
import persona, knowledge
keep = set()
txt = []
for lg in ("ru", "kk", "en"):
    for qs, ans in persona.INTENTS[lg] + persona.FACTS[lg]:
        txt += ans + qs
for e in knowledge.KB:
    txt += list(e[4:7]) + [e[1][0], e[1][1], e[2], e[3]]
for t in txt:
    keep |= set(re.findall(r"[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ][a-zа-яёәғқңөұүһі]+", t))
from lang import exclusive_tokens
from tokenizer import BPETokenizer
meta_ex = exclusive_tokens(BPETokenizer.load(os.environ.get("TOK", HERE / "data" / "tokenizer.json")))
meta = {"lang_exclusive": [list(map(int, x)) for x in meta_ex], "keep_words": sorted(keep), "stats": stats, "cfg": ck["cfg"], "tensors": tensors, "parts": parts, "size": len(blob),
        "ver": hashlib.sha1(bytes(blob)).hexdigest()[:12],   # браузер кэширует веса и узнаёт по нему, что они сменились
        "vocab": tokj["vocab"], "merges": tokj["merges"]}
(out / f"meta{TAG}.json").write_text(json.dumps(meta, ensure_ascii=False))
print(f"веса: {len(blob) / 1e6:.1f} МБ в {len(parts)} частях")
