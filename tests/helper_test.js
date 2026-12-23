// Проверка помощника: node tests/helper_test.js [порог]
const h = require("../web/helper.js"), fs = require("fs");
const facts = JSON.parse(fs.readFileSync(__dirname + "/../web/facts.json"));
const min = +process.argv[2] || h.MATCH_MIN;
// 1) по справочнику: убираем вопрос и смотрим, найдётся ли его ответ по остальным формулировкам
let ok = 0, wrong = 0, n = 0;
facts.forEach(([qs, a], i) => {
  if (qs.length < 3) return;
  for (let k = 0; k < qs.length; k += 3) {
    const rest = facts.map((f, j) => j === i ? [qs.filter(q => q.toLowerCase() !== qs[k].toLowerCase()), a] : f);
    const r = h.findFact(h.buildIndex(rest), qs[k], min);
    n++; if (r) r.a === a ? ok++ : wrong++;
  }
});
console.log(`порог ${min} | без своей формулировки: верно ${ok}/${n}, неверно ${wrong}`);
if (process.argv[3] === "dev") process.exit();
// 2) отложенный набор
const t = JSON.parse(fs.readFileSync(__dirname + "/paraphrase_test.json"));
const index = h.buildIndex(facts);
let good = 0, bad = [], miss = [], fp = [];
for (const [q, want] of t.same) {
  const r = h.findFact(index, q, min);
  if (!r) miss.push(q); else if (new RegExp(want, "i").test(r.a)) good++; else bad.push(q + " -> " + r.q);
}
for (const q of t.other) { const r = h.findFact(index, q, min); if (r) fp.push(q + " -> " + r.q); }
console.log(`другими словами: верно ${good}/${t.same.length}, неверно ${bad.length}, не нашёл ${miss.length}`);
console.log(`чужие вопросы: ложных срабатываний ${fp.length}/${t.other.length}`);
console.log("неверно:", bad, "\nне нашёл:", miss, "\nложные:", fp);
