"""Расширение словаря модели: новые токены (символы кода) получают средний вектор старых плюс немного шума."""
import sys, json, torch
src, dst, tokp = sys.argv[1], sys.argv[2], sys.argv[3]
ck = torch.load(src, map_location="cpu"); V = len(json.load(open(tokp))["vocab"])
w = ck["model"]["tok_emb.weight"]; old = w.shape[0]
g = torch.Generator().manual_seed(0)
add = w.mean(0, keepdim=True) + torch.randn(V - old, w.shape[1], generator=g) * w.std(0, keepdim=True) * 0.3
ck["model"]["tok_emb.weight"] = torch.cat([w, add]); ck["cfg"] = dict(ck["cfg"], vocab_size=V)
torch.save(ck, dst); print(f"словарь {old} -> {V}")
