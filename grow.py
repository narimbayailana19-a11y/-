"""
Рост модели без потери выученного: 8 слоёв -> 11, окно 128 -> 256 токенов.
Новые слои — копии соседних, но их выходы (att.proj, mlp.down) обнулены: слой с нулевым выходом
ничего не меняет (остаточная связь пропускает сигнал как есть), так что модель отвечает как раньше,
а при дообучении новые слои постепенно включаются.
python grow.py <старая.pt> <новая.pt> [слоёв] [окно]
"""
import sys

import torch

from model import GPT, Config

src, dst = sys.argv[1], sys.argv[2]
n_new = int(sys.argv[3]) if len(sys.argv) > 3 else 11
ctx = int(sys.argv[4]) if len(sys.argv) > 4 else 256
ck = torch.load(src, map_location="cpu")
old = ck["model"]
cfg = dict(ck["cfg"])
n_old = cfg["n_layers"]
cfg.update(n_layers=n_new, ctx=ctx)
model = GPT(Config(**cfg))
new = model.state_dict()

# куда ставить старые слои: новые вставляем равномерно между ними
extra = n_new - n_old
after = {round((k + 1) * n_old / (extra + 1)) - 1 for k in range(extra)}   # после каких старых слоёв
plan, j = [], 0
for i in range(n_old):
    plan.append((i, False))
    if i in after:
        plan.append((i, True))   # копия слоя i с нулевым выходом
assert len(plan) == n_new, plan

for k, v in old.items():
    if not k.startswith("blocks.") and k != "pos_emb.weight":
        new[k] = v.clone()
pe = old["pos_emb.weight"]
new["pos_emb.weight"][: pe.shape[0]] = pe
new["pos_emb.weight"][pe.shape[0]:] = pe[: ctx - pe.shape[0]]   # дальние позиции начинаем с копии ближних
for n, (i, zero) in enumerate(plan):
    for k, v in old.items():
        if k.startswith(f"blocks.{i}."):
            nk = f"blocks.{n}." + k[len(f"blocks.{i}."):]
            new[nk] = v.clone()
            if zero and (nk.endswith("att.proj.weight") or nk.endswith("mlp.down.weight")):
                new[nk].zero_()
model.load_state_dict(new)
torch.save({"cfg": cfg, "model": model.state_dict()}, dst)
print(f"{n_old} -> {n_new} слоёв, окно {pe.shape[0]} -> {ctx}, параметров: {model.n_params() / 1e6:.1f} млн; план: {plan}")
