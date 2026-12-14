// node run_game.js file.html — открывает игру в Chromium, кликает по первой кнопке; печатает JSON {ok, n, errs}
const { chromium } = require("playwright");
(async () => {
  const html = require("fs").readFileSync(process.argv[2], "utf8");
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = [];
  pg.on("pageerror", e => errs.push(String(e).slice(0, 120)));
  await pg.setContent(html); await pg.waitForTimeout(300);
  // кнопки, холст, поля и всё, чему скрипт назначил onclick
  await pg.evaluate(() => [...document.querySelectorAll("*")].forEach(e => {
    if (e.onclick || ["BUTTON", "CANVAS", "INPUT"].includes(e.tagName)) e.setAttribute("data-act", "1"); }));
  const loc = pg.locator("[data-act]"); const n = await loc.count();
  const before = await pg.evaluate(() => document.body.innerText);
  try { if (n) await loc.first().click({ timeout: 1500 }); else await pg.mouse.click(100, 100); }
  catch (e) { errs.push("click: " + String(e).slice(0, 80)); }
  await pg.waitForTimeout(300);
  const changed = before !== await pg.evaluate(() => document.body.innerText);
  await b.close();
  console.log(JSON.stringify({ ok: n > 0 && !errs.length, n, changed, errs }));
})();
