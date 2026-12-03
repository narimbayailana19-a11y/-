"""Проверка: зрение в браузере (JS, int8) считает то же, что PyTorch, и точность на тестовых картинках."""
import json, subprocess, sys, numpy as np, torch
from vision import Net, norm
net = Net(); net.load_state_dict(torch.load("data/vision/net.pt")); net.eval()
d = np.load("data/vision/test110.npz"); idx = np.random.default_rng(1).choice(len(d["y"]), 200, replace=False)
x = torch.tensor(d["x"][idx]).permute(0, 3, 1, 2).contiguous(); y = d["y"][idx]
with torch.no_grad(): ref = net(norm(x)).numpy()
json.dump({"x": x.numpy().reshape(len(idx), -1).tolist()}, open("data/vision/sample.json", "w"))
js = """
const { Vision } = require('./web/vision.js'); const fs = require('fs');
const v = new Vision(JSON.parse(fs.readFileSync('web/vision.json')));
const s = JSON.parse(fs.readFileSync('data/vision/sample.json'));
const t0 = Date.now(); const out = s.x.map(a => Array.from(v.forward(Float32Array.from(a))));
console.error('мс на картинку:', ((Date.now() - t0) / s.x.length).toFixed(1));
console.log(JSON.stringify(out));
"""
r = subprocess.run(["node", "-e", js], capture_output=True, text=True); print(r.stderr.strip())
out = np.array(json.loads(r.stdout))
print("макс. разница логитов:", np.abs(out - ref).max().round(4), "| совпадение ответа:", (out.argmax(1) == ref.argmax(1)).mean(),
      "| точность torch:", (ref.argmax(1) == y).mean(), "JS:", (out.argmax(1) == y).mean())
