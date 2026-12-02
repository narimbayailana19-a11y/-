"""
Проверка: браузерная версия (JavaScript, int8-веса) считает то же, что и PyTorch.
Запускает web/ в headless-браузере и сравнивает вероятности следующего токена.
"""
import os
import subprocess
import sys
import time

import torch
import json

from model import GPT, Config
from tokenizer import BPETokenizer, SEP

ck = torch.load("data/" + os.environ.get("MODEL", "model.pt"), map_location="cpu")
model = GPT(Config(**ck["cfg"]))
model.load_state_dict(ck["model"])
model.eval()
tok = BPETokenizer.load("data/tokenizer.json")

prompts = ["Привет! Как дела?", "Сәлем! Қалың қалай?", "Hi! What are you doing tonight?"]
ref = []
for s in prompts:
    ids = [SEP] + tok.encode(" " + s) + [SEP]
    with torch.no_grad():
        lg = model(torch.tensor([ids]))[0][0, -1]
    ref.append({"prompt": s, "ids": ids, "logits": lg.tolist()})
json.dump(ref, open("data/ref.json", "w"))

srv = subprocess.Popen([sys.executable, "-m", "http.server", "8765", "-d", "web"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
NODE = r"""
const { chromium } = require('playwright');
const ref = require(process.cwd() + '/data/ref.json');
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => document.getElementById('loader').hidden, null, { timeout: 60000 });
  const out = [];
  for (const r of ref) out.push(await pg.evaluate((s) => {
    const ids = [2, ...tok.encode(' ' + s), 2];
    gpt.cached = [];
    return { ids, logits: Array.from(gpt.prefill(ids)) };
  }, r.prompt));
  console.log(JSON.stringify(out));
  await b.close();
})();
"""
try:
    res = json.loads(subprocess.run(["node", "-e", NODE], capture_output=True, text=True, check=True).stdout)
finally:
    srv.terminate()
ok = True
for r, js in zip(ref, res):
    a, b = torch.tensor(r["logits"]), torch.tensor(js["logits"])
    t_py, t_js = torch.topk(a, 5).indices.tolist(), torch.topk(b, 5).indices.tolist()
    diff = (a - b).abs().max().item()
    print(f"{r['prompt']!r}: токены совпали={r['ids'] == js['ids']}, топ-1 совпал={t_py[0] == t_js[0]}, "
          f"макс. расхождение логитов={diff:.3f}")
    print("   PyTorch:", [tok.vocab[i] for i in t_py])
    print("   JS     :", [tok.vocab[i] for i in t_js])
    ok &= r["ids"] == js["ids"] and diff < 0.5
print("OK" if ok else "РАСХОЖДЕНИЕ")
