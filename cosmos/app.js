/* Космостудия — интерфейс: жесты, плёнка времени, панели, сохранение, экспорт видео. */
'use strict';
{
  const C = window.Cosmo, M = C.M, clamp = C.clamp;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
  const clone = v => JSON.parse(JSON.stringify(v));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const icon = (id, s) => `<svg class="i"${s ? ` style="width:${s}px;height:${s}px"` : ''}><use href="#i-${id}"/></svg>`;
  const app = $('#app'), stage = $('#stage'), cv = $('#cv'), ctx = cv.getContext('2d'), sb = $('#sb');

  /* ---------- настройки приложения ---------- */
  const S = { autoKey: true, loop: true, haptics: true, quality: 'norm', grid: false, safe: false, onion: false, hint: true, lastId: null, tlh: 140, ease: 'smooth', brush: '#8fd3ff', bsize: 14, step: 2, dOnion: true };
  try { Object.assign(S, JSON.parse(localStorage.getItem('cosmos.s') || '{}')); } catch (e) { /* без хранилища */ }
  const saveS = () => { try { localStorage.setItem('cosmos.s', JSON.stringify(S)); } catch (e) { /* нет */ } };

  /* ---------- вибро-отклик (iOS 18: переключатель-«switch» щёлкает мотором) ---------- */
  const hapt = (() => {
    let lab = null;
    try { lab = document.createElement('label'); const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); lab.appendChild(i); lab.style.cssText = 'position:fixed;left:-200px;top:0;opacity:0;pointer-events:none'; lab.setAttribute('aria-hidden', 'true'); document.body.appendChild(lab); } catch (e) { lab = null; }
    return () => { if (!S.haptics) return; try { if (navigator.vibrate) navigator.vibrate(8); else if (lab) lab.click(); } catch (e) { /* нет */ } };
  })();
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* старый iOS */ }

  let toastT = 0;
  function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || 2000); }

  /* ---------- окна ---------- */
  function modal(o) {
    return new Promise(res => {
      $('#mT').textContent = o.title; $('#mP').textContent = o.text || ''; $('#mP').hidden = !o.text; $('#mF').innerHTML = o.fields || '';
      const mb = $('#mB'); mb.innerHTML = '';
      const done = id => { const vals = {}; $('#mF').querySelectorAll('[name]').forEach(i => { vals[i.name] = i.value; }); $('#modal').hidden = true; res({ id, vals }); };
      o.buttons.forEach(b => { const x = document.createElement('button'); x.className = 'btn' + (b.cls ? ' ' + b.cls : ''); x.textContent = b.label; x.onclick = () => done(b.id); mb.appendChild(x); });
      $('#mF').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); done(o.buttons[o.buttons.length - 1].id); } };
      $('#modal').hidden = false;
      const f = $('#mF').querySelector('input'); if (f) setTimeout(() => { f.focus(); if (f.select) f.select(); }, 60);
    });
  }
  const confirmBox = async (title, text, ok) => (await modal({ title, text, buttons: [{ id: 'no', label: 'Отмена' }, { id: 'ok', label: ok || 'Удалить', cls: 'dan' }] })).id === 'ok';
  async function promptBox(title, value, ok) { const r = await modal({ title, fields: `<input class="tin" name="v" value="${esc(value)}" maxlength="80" enterkeyhint="done" autocomplete="off">`, buttons: [{ id: 'no', label: 'Отмена' }, { id: 'ok', label: ok || 'Готово', cls: 'pri' }] }); return r.id === 'ok' ? r.vals.v : null; }
  function popMenu(x, y, items) {
    closeMenu();
    const v = document.createElement('div'); v.id = 'veil'; v.onclick = closeMenu; v.addEventListener('touchstart', e => { e.preventDefault(); closeMenu(); }, { passive: false });
    const m = document.createElement('div'); m.id = 'menu'; m.setAttribute('role', 'menu');
    items.forEach(it => { const b = document.createElement('button'); b.innerHTML = (it.icon ? icon(it.icon, 20) : '') + esc(it.label); if (it.dan) b.className = 'dan'; b.onclick = () => { closeMenu(); it.fn(); }; m.appendChild(b); });
    document.body.append(v, m);
    const r = m.getBoundingClientRect();
    m.style.left = clamp(x - r.width / 2, 8, innerWidth - r.width - 8) + 'px';
    m.style.top = clamp(y - r.height - 12, 8, innerHeight - r.height - 8) + 'px';
  }
  function closeMenu() { const a = $('#menu'), b = $('#veil'); if (a) a.remove(); if (b) b.remove(); }

  /* ---------- проект ---------- */
  let P = null, T = 0, playing = false, sel = null, selKey = null, mode = 'edit', recording = false;
  const assets = {};
  let view = { z: 1, x: 0, y: 0 }, dirty = true, tlDirty = true, fastUntil = 0;

  function newProject(name, aspect, dur) { return { v: 2, id: uid(), name, aspect: aspect || '9:16', dur: dur || 10, fps: 30, bg: { c1: C.BG0.c1, c2: C.BG0.c2 }, cam: { props: {}, keys: {} }, objs: [], audio: null, updated: Date.now() }; }
  function mk(type, props, extra) { const T0 = C.TYPES[type]; return Object.assign({ id: uid(), type, name: T0.l, props: Object.assign({}, props || {}), keys: {} }, extra || {}); }
  function key(o, k, list) { o.keys[k] = list.map(q => ({ t: q[0], v: q[1], e: q[2] || 'smooth' })); return o; }
  const fps = () => P.fps || 30;
  const snapT = t => Math.round(t * fps()) / fps();
  const fmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  const selObj = () => (sel && sel !== 'cam' ? P.objs.find(o => o.id === sel) || null : null);
  const tgt = id => (id === 'cam' ? P.cam : P.objs.find(o => o.id === id));
  function uniqueName(base) { const names = new Set(P.objs.map(o => o.name)); if (!names.has(base)) return base; let i = 2; while (names.has(base + ' ' + i)) i++; return base + ' ' + i; }

  /* ---------- шаблоны ---------- */
  const CRAWL = 'ГЛАВА ПЕРВАЯ\nТИХИЙ СИГНАЛ\n\nНа самом краю Солнечной системы маленькая ракета «Искра» поймала сигнал, которого не должно было быть.\n\nОн шёл из пустоты между звёздами, где карты молчат уже тысячу лет.\n\nПланеты переглянулись. Кажется, у них появился новый сосед...';
  /* ключ без привязки к текущему проекту: для шаблонов */
  function addK(o, k, t, v, e) {
    const ks = o.keys[k] || (o.keys[k] = []), i = ks.findIndex(q => Math.abs(q.t - t) < 1e-3);
    if (i >= 0) { ks[i].v = v; if (e) ks[i].e = e; } else { ks.push({ t: Math.round(t * 1000) / 1000, v, e: e || 'smooth' }); ks.sort((a, b) => a.t - b.t); }
  }
  function stepK(o, k, t, v, add) { if (!(o.keys[k] && o.keys[k].length) && t > 0.0001) add(o, k, 0, C.val(o, k, 0), 'step'); add(o, k, t, v, 'step'); }
  const emoK = (o, list) => list.forEach(([t, v]) => stepK(o, 'emo', t, v, addK));
  /* Реплика: пузырь с текстом, хвостик к герою, пузырь выскакивает, буквы печатаются, рот героя двигается.
     at, whoPos, whoR — в единицах кадра; place — где пузырь окажется в мире (если камера сдвинута). */
  function makeSay(who, t, text, at, whoPos, whoR, add, place, extra) {
    const n = [...text].length, typeT = clamp(n * 0.045, 0.4, 3.2), life = Math.max(2.2, typeT + 1.6 + n * 0.012);
    const b = mk('bubble', Object.assign({ text, pos: place ? place.pos : at.slice(), tin: t, tout: Math.round((t + life) * 1000) / 1000 }, extra || {}), { name: 'Реплика' + (who ? ': ' + who.name : '') });
    if (place && place.scale) b.props.scale = place.scale;
    if (whoPos) {
      const PB = C.evalProps(b, t); PB.tailLen = 0;
      const bx = C.TYPES.bubble.box(PB, b, t), hw = (bx[2] - bx[0]) / 2, hh = (bx[3] - bx[1]) / 2;
      const dx = whoPos[0] - at[0], dy = whoPos[1] - at[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const kb = 1 / Math.sqrt((ux * ux) / (hw * hw) + (uy * uy) / (hh * hh));
      b.props.tail = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
      b.props.tailLen = Math.round(clamp(d - kb - whoR * 1.06, 26, 520));
    } else b.props.tailLen = 0;
    const s = b.props.scale || 1;
    add(b, 'scale', t, s * 0.2, 'back'); add(b, 'scale', t + 0.3, s); add(b, 'scale', t + life - 0.2, s, 'in'); add(b, 'scale', t + life - 0.02, s * 0.05);
    add(b, 'reveal', t + 0.12, 0, 'linear'); add(b, 'reveal', t + 0.12 + typeT, 1);
    if (who && C.TYPES[who.type].hasFace) { stepK(who, 'talk', t + 0.12, 'on', add); stepK(who, 'talk', t + 0.12 + typeT + 0.2, 'off', add); }
    return b;
  }
  const radiusOf = o => { const p = o.props; return (p.radius || p.size || 100) * (p.scale || 1); };
  const tplSay = (who, t, text, at, extra) => makeSay(who, t, text, at, who ? C.val(who, 'pos', t) : null, who ? radiusOf(who) : 0, addK, null, extra);
  const TEMPLATES = [
    { name: 'Разговор планет', note: 'вертикальное · 9 с', thumbT: 2.6, make() {
      const p = newProject('Разговор планет', '9:16', 9);
      key(p.cam, 'zoom', [[0, 1], [9, 1.06]]); key(p.cam, 'fade', [[0, 1, 'out'], [0.5, 0]]);
      const sun = mk('star', { radius: 270, pos: [-560, -950], glow: 0.25, emo: 'sleep' }, { name: 'Солнце' });
      const earth = mk('planet', { kind: 'terra', radius: 230, pos: [-170, 330], clouds: 0.45, lookX: 0.5, lookY: -0.45 }, { name: 'Земля' });
      const mars = mk('planet', { kind: 'mars', c1: '#e0603a', c2: '#b8442a', c3: '#fbe9df', radius: 150, pos: [210, -260], lookX: -0.55, lookY: 0.5 }, { name: 'Марс' });
      key(mars, 'rot', [[0, -4], [4.5, 4], [9, -4]]);
      emoK(earth, [[0.5, 'happy'], [3.9, 'surprise'], [6.5, 'laugh'], [7.7, 'scared']]);
      emoK(mars, [[1.5, 'surprise'], [3.6, 'smug'], [6.8, 'angry'], [7.7, 'scared']]);
      emoK(sun, [[7.25, 'angry']]);
      for (const [o, x, y] of [[earth, -0.65, -0.8], [mars, -0.8, -0.55]]) { addK(o, 'lookX', 7.3, C.val(o, 'lookX', 0)); addK(o, 'lookX', 7.55, x); addK(o, 'lookY', 7.3, C.val(o, 'lookY', 0)); addK(o, 'lookY', 7.55, y); }
      key(earth, 'pos', [[6.55, [-170, 330], 'out'], [6.8, [-170, 250], 'in'], [7.05, [-170, 330]]]);
      key(sun, 'scale', [[7.2, 1, 'out'], [7.35, 1.08], [7.6, 1]]);
      const b1 = tplSay(earth, 0.6, 'Привет! Ты чего такой красный?', [140, 20]);
      const b2 = tplSay(mars, 3.8, 'Я не красный. Я загорелый!', [-180, -585]);
      const b3 = tplSay(sun, 7.4, 'Тише вы!', [-60, -620], { shape: 'shout', fill: '#ffe14a', size: 54 });
      b3.props.tout = 0; b3.keys.scale = b3.keys.scale.slice(0, 2);
      p.objs = [mk('stars', { density: 0.9 }), sun, mars, earth, b1, b2, b3];
      return p;
    } },
    { name: 'Ракета летит', note: 'горизонтальное · 7 с', thumbT: 3.3, make() {
      const p = newProject('Ракета летит', '16:9', 7);
      key(p.cam, 'fade', [[0, 1, 'out'], [0.4, 0], [6.4, 0, 'in'], [7, 1]]);
      const moon = mk('planet', { kind: 'rock', c1: '#c9c6bd', c2: '#a19d93', c3: '#e3e0d8', radius: 160, pos: [-560, 230] }, { name: 'Луна' });
      emoK(moon, [[1.4, 'surprise'], [4.4, 'happy']]);
      key(moon, 'lookX', [[0, -0.7], [3.5, 0.3], [5.5, 1]]); key(moon, 'lookY', [[0, 0.4], [3.5, -0.3], [5.5, -0.6]]);
      const gas = mk('planet', { kind: 'gas', c1: '#e7b47e', c2: '#c27a4c', c3: '#f6e3c6', radius: 380, pos: [760, 560], depth: 1.6, emo: 'sleep', faceY: -0.25 }, { name: 'Гигант' });
      const rk = mk('ship', { model: 'rocket', size: 250 }, { name: 'Ракета' });
      key(rk, 'pos', [[0, [-1150, 380]], [3.4, [-20, -30]], [7, [1250, -430]]]); key(rk, 'rot', [[0, -16], [3.4, -20], [7, -24]]);
      const lines = mk('warp', { mode: 'flow', dir: 200, power: 0.45, density: 0.5 }, { name: 'Линии скорости' });
      const b1 = tplSay(moon, 1.7, 'Ого! Куда так спешишь?', [-470, -150]);
      const b2 = tplSay(null, 3.9, 'На Марс!', [330, -300], { shape: 'shout', fill: '#ffe14a' });
      b2.props.tail = 160; b2.props.tailLen = 120;
      const tt = mk('text', { text: 'ПРОДОЛЖЕНИЕ СЛЕДУЕТ…', size: 64, pos: [0, 390], tin: 5.4 }, { name: 'Титр' }); key(tt, 'reveal', [[5.4, 0, 'linear'], [6.2, 1]]);
      p.objs = [mk('stars', { density: 1, driftX: -160 }), lines, gas, moon, rk, b1, b2, tt];
      return p;
    } },
    { name: 'Солнце и планеты', note: 'квадрат · 8 с', thumbT: 4.2, make() {
      const p = newProject('Солнце и планеты', '1:1', 8);
      key(p.cam, 'fade', [[0, 1, 'out'], [0.5, 0]]);
      const sun = mk('star', { radius: 175, emo: 'sleep' }, { name: 'Солнце' });
      emoK(sun, [[1.6, 'surprise'], [2.7, 'happy']]);
      key(sun, 'scale', [[1.55, 1, 'out'], [1.75, 1.12], [2.1, 1]]);
      const merc = mk('planet', { kind: 'rock', c1: '#b9ada0', c2: '#93877a', c3: '#d8cdc0', radius: 42, oR: 300, oTilt: 0.3, oSpeed: 42, oPhase: 20, emo: 'happy' }, { name: 'Меркурий', parent: sun.id });
      const ven = mk('planet', { kind: 'cloudy', c1: '#f0c27a', c2: '#e2a24f', c3: '#fbe1a8', radius: 58, oR: 420, oTilt: 0.3, oSpeed: 26, oPhase: 210, emo: 'calm' }, { name: 'Венера', parent: sun.id });
      emoK(ven, [[3.2, 'laugh']]);
      const b1 = tplSay(sun, 3.0, 'Доброе утро, планеты!', [0, -350]);
      p.objs = [mk('stars', { density: 0.8 }), sun, merc, ven, b1];
      return p;
    } },
    { name: 'Столкновение', note: 'горизонтальное · 6 с', thumbT: 3.25, make() {
      const p = newProject('Столкновение', '16:9', 6);
      key(p.cam, 'shake', [[2.95, 0], [3.02, 0.9], [3.9, 0]]); key(p.cam, 'zoom', [[0, 1], [2.9, 1.08], [3.1, 1]]);
      const pl = mk('planet', { kind: 'terra', radius: 250, pos: [430, 110], clouds: 0.4, lookX: -0.7, lookY: -0.2 }, { name: 'Земля' });
      emoK(pl, [[1.3, 'scared'], [3.1, 'dizzy'], [4.6, 'angry']]);
      key(pl, 'pos', [[2.98, [430, 110], 'out'], [3.15, [480, 130]], [3.7, [430, 110]]]);
      const as = mk('rock', { size: 85, emo: 'angry', spin: 160, tout: 3.02 }, { name: 'Астероид' });
      key(as, 'pos', [[0, [-1100, -330], 'in'], [3.0, [210, 40]]]);
      const bm = mk('boom', { kind: 'blast', start: 3.0, life: 1.3, size: 330, pos: [200, 40] }, { name: 'Взрыв' });
      const b1 = tplSay(pl, 3.7, 'Ай! Кто это кинул?!', [-80, -300], { shape: 'shout', fill: '#ffe14a' });
      p.objs = [mk('stars', { density: 1 }), pl, as, bm, b1];
      return p;
    } },
    { name: 'Титры', note: 'горизонтальное · 20 с', thumbT: 6, make() {
      const p = newProject('Титры', '16:9', 20);
      key(p.cam, 'fade', [[0, 1], [1, 0], [19, 0], [20, 1]]);
      const cr = mk('crawl', { text: CRAWL, size: 50, width: 1100, tilt: 0.65 }, { name: 'Титры' }); key(cr, 'scroll', [[0.5, 0, 'linear'], [20, 1]]);
      p.objs = [mk('stars', { density: 1 }), mk('planet', { kind: 'terra', radius: 900, pos: [0, 1150], face: false, clouds: 0.5 }, { name: 'Планета' }), cr];
      return p;
    } },
    { name: 'Пустой проект', note: 'вертикальное · 10 с', empty: true, make() { return newProject('Мой мультфильм', '9:16', 10); } },
  ];

  /* ---------- значения и ключи ---------- */
  const getV = (o, k) => C.val(o, k, T);
  const hasKeys = (o, k) => !!(o.keys[k] && o.keys[k].length);
  function keyAt(o, k, t) { const ks = o.keys[k]; if (!ks) return -1; const eps = 0.5 / fps(); return ks.findIndex(q => Math.abs(q.t - t) < eps); }
  function setKey(o, k, t, v, e) {
    t = clamp(snapT(t), 0, P.dur);
    const ks = o.keys[k] || (o.keys[k] = []), i = keyAt(o, k, t);
    if (i >= 0) { ks[i].v = v; if (e) ks[i].e = e; } else { ks.push({ t, v, e: e || S.ease }); ks.sort((a, b) => a.t - b.t); }
  }
  const autoGroup = sp => sp.g === 'pos' || sp.g === 'cam';
  function setVal(o, k, v) {
    const sp = C.specOf(o, k); if (!sp) return;
    if (hasKeys(o, k)) setKey(o, k, T, v);
    else if (S.autoKey && sp.a && autoGroup(sp)) {
      const old = getV(o, k);
      if (T > 0.0001 && !same(old, v)) setKey(o, k, 0, clone(old));
      setKey(o, k, T, v);
    } else o.props[k] = v;
    dirty = true; tlDirty = true;
  }
  /* ключ «скачком» (эмоция, рот): до этого момента остаётся старое значение */
  function stepKey(o, k, t, v) { t = snapT(t); if (!hasKeys(o, k) && t > 0.0001) setKey(o, k, 0, clone(getV(o, k)), 'step'); setKey(o, k, t, v, 'step'); dirty = tlDirty = true; }
  function delKey(o, k, t) { const i = keyAt(o, k, t); if (i < 0) return; const v = C.val(o, k, t), ks = o.keys[k]; ks.splice(i, 1); if (!ks.length) { delete o.keys[k]; o.props[k] = v; } }
  function toggleKey(o, k) { if (keyAt(o, k, T) >= 0) delKey(o, k, T); else setKey(o, k, T, clone(getV(o, k))); dirty = tlDirty = true; hapt(); commit(); }
  const keyState = (o, k) => (hasKeys(o, k) ? (keyAt(o, k, T) >= 0 ? 'on' : 'anim') : '');
  const MAINK = o => (o === P.cam ? ['pos', 'zoom', 'rot'] : C.TYPES[o.type].bg ? ['opacity'] : ['pos', 'scale', 'rot', 'opacity']);
  function mainKeyToggle() {
    const o = sel ? tgt(sel) : null;
    if (!o) { toast('Сначала выбери объект или камеру'); return; }
    const ks = MAINK(o), on = ks.some(k => keyAt(o, k, T) >= 0);
    ks.forEach(k => { if (on) delKey(o, k, T); else setKey(o, k, T, clone(getV(o, k))); });
    hapt(); toast(on ? 'Ключи убраны' : 'Ключ поставлен: ' + fmt(T)); dirty = tlDirty = true; commit();
  }

  /* ---------- история ---------- */
  const hist = { u: [], r: [] }; let snap = '';
  function commit() {
    const s = JSON.stringify(P); if (s === snap) return;
    hist.u.push(snap); if (hist.u.length > 80) hist.u.shift(); hist.r.length = 0; snap = s;
    markChanged(); updUndo(); refreshProps();
  }
  function undo() { if (!hist.u.length) return; hist.r.push(snap); snap = hist.u.pop(); P = JSON.parse(snap); afterLoad(); markChanged(); toast('Отменено', 900); }
  function redo() { if (!hist.r.length) return; hist.u.push(snap); snap = hist.r.pop(); P = JSON.parse(snap); afterLoad(); markChanged(); toast('Возвращено', 900); }
  function updUndo() { $('#bUndo').disabled = !hist.u.length; $('#bRedo').disabled = !hist.r.length; }

  /* ---------- хранение: устройство + облако Claude ---------- */
  const Store = (() => {
    const mem = new Map(); let ls = false;
    try { localStorage.setItem('cosmos.t', '1'); localStorage.removeItem('cosmos.t'); ls = true; } catch (e) { ls = false; }
    const idbP = new Promise(res => {
      try {
        if (!window.indexedDB) return res(null);
        const r = indexedDB.open('cosmostudio', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
        setTimeout(() => res(null), 3000);
      } catch (e) { res(null); }
    });
    async function get(k) {
      const d = await idbP;
      if (d) { try { return await new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } catch (e) { /* дальше */ } }
      if (mem.has(k)) return mem.get(k);
      if (ls) { try { const v = localStorage.getItem('cosmos.kv.' + k); return v == null ? undefined : JSON.parse(v); } catch (e) { /* нет */ } }
      return undefined;
    }
    async function set(k, v) {
      const d = await idbP;
      if (d) { try { await new Promise((res, rej) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); return 'dev'; } catch (e) { /* дальше */ } }
      mem.set(k, v);
      if (ls) { try { localStorage.setItem('cosmos.kv.' + k, JSON.stringify(v)); return 'dev'; } catch (e) { /* переполнено */ } }
      return 'mem';
    }
    async function del(k) {
      const d = await idbP; mem.delete(k);
      if (d) { try { await new Promise(res => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = res; tx.onerror = res; }); } catch (e) { /* нет */ } }
      if (ls) { try { localStorage.removeItem('cosmos.kv.' + k); } catch (e) { /* нет */ } }
    }
    return { get, set, del };
  })();
  const Cloud = (() => {
    let col = null, ready = null; const sent = new Map();
    function init() {
      if (ready) return ready;
      ready = (async () => {
        try {
          if (!window.claude || !window.claude.use) return false;
          const [db, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
          if (!db || !u) return false;
          const id = await u.id(); if (!id) return false;
          col = db.collection('data/users/' + id); return true;
        } catch (e) { return false; }
      })();
      return ready;
    }
    async function write(prefix, str, size) {
      const n = Math.max(1, Math.ceil(str.length / size));
      for (let i = 0; i < n; i++) { const id = prefix + i, part = str.slice(i * size, (i + 1) * size); if (sent.get(id) === part) continue; await col.doc(id).set({ kind: 'chunk', s: part }); sent.set(id, part); }
      return n;
    }
    async function read(prefix, n) { let s = ''; for (let i = 0; i < n; i++) { const d = await col.doc(prefix + i).get(); if (!d.exists) return null; const part = d.data().s; sent.set(prefix + i, part); s += part; } return s; }
    async function list() { if (!(await init())) return null; try { const q = await col.where('kind', '==', 'meta').get(); return q.docs.map(d => d.data()); } catch (e) { return null; } }
    async function saveProject(meta, json) {
      if (!(await init())) return false;
      const old = await col.doc('m-' + meta.id).get(), oldN = old.exists ? old.data().n || 0 : 0;
      const n = await write('p-' + meta.id + '-', json, 60000);
      await col.doc('m-' + meta.id).set(Object.assign({}, meta, { kind: 'meta', n }));
      for (let i = n; i < oldN; i++) { await col.doc('p-' + meta.id + '-' + i).delete(); sent.delete('p-' + meta.id + '-' + i); }
      return true;
    }
    async function loadProject(id) { if (!(await init())) return null; const m = await col.doc('m-' + id).get(); if (!m.exists) return null; const md = m.data(), s = await read('p-' + id + '-', md.n || 1); return s ? { meta: md, json: s } : null; }
    const known = new Set();
    async function saveAsset(aid, a) {
      if (!a || a.kind === 'video' || typeof a.data !== 'string') return true;
      if (!(await init()) || known.has(aid)) return true;
      const m = await col.doc('am-' + aid).get();
      if (!m.exists) { const n = await write('a-' + aid + '-', a.data, 200000); await col.doc('am-' + aid).set({ kind: 'asset', n, k: a.kind, name: a.name || '' }); }
      known.add(aid); return true;
    }
    async function loadAsset(aid) { if (!(await init())) return null; try { const m = await col.doc('am-' + aid).get(); if (!m.exists) return null; const md = m.data(), s = await read('a-' + aid + '-', md.n); known.add(aid); return s ? { kind: md.k, name: md.name, data: s } : null; } catch (e) { return null; } }
    async function delProject(id) { if (!(await init())) return; try { const m = await col.doc('m-' + id).get(); const n = m.exists ? m.data().n || 1 : 0; await col.doc('m-' + id).delete(); for (let i = 0; i < n; i++) await col.doc('p-' + id + '-' + i).delete(); } catch (e) { /* нет */ } }
    return { init, list, saveProject, loadProject, saveAsset, loadAsset, delProject, on: () => !!col };
  })();

  let saveTimer = 0, saving = Promise.resolve(), cloudMetas = [], localKind = 'dev';
  function setStatus(kind, txt) { const d = $('#sDot'); d.className = 'dot' + (kind === 'busy' ? ' busy' : kind === 'mem' ? ' mem' : ''); $('#sTxt').textContent = txt; }
  function markChanged() { P.updated = Date.now(); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1200); setStatus('busy', 'сохраняю…'); }
  function saveNow() { clearTimeout(saveTimer); saving = saving.then(doSave).catch(e => { console.warn(e); setStatus('mem', 'ошибка сохранения'); }); return saving; }
  function usedAssets(p) { const s = new Set(); p.objs.forEach(o => { if (o.asset) s.add(o.asset); }); if (p.audio && p.audio.id) s.add(p.audio.id); return [...s].filter(id => assets[id]); }
  const savedLocal = new Set();
  async function doSave() {
    const json = JSON.stringify(P), meta = { id: P.id, name: P.name, updated: P.updated, thumb: makeThumb(), aspect: P.aspect, dur: P.dur };
    localKind = await Store.set('p:' + P.id, json);
    for (const id of usedAssets(P)) if (!savedLocal.has(id)) { await Store.set('a:' + id, assets[id]); savedLocal.add(id); }
    const idx = (await Store.get('index')) || [], i = idx.findIndex(m => m.id === P.id);
    if (i >= 0) idx[i] = meta; else idx.push(meta);
    await Store.set('index', idx);
    let cloud = false;
    if (await Cloud.init()) {
      try { for (const id of usedAssets(P)) await Cloud.saveAsset(id, assets[id]); cloud = await Cloud.saveProject(meta, json); }
      catch (e) { console.warn('cloud', e); if (e && e.code === 'quota_exceeded') toast('Облако заполнено: удали старые проекты'); }
      if (cloud) { const j = cloudMetas.findIndex(m => m.id === P.id); const cm = Object.assign({}, meta); if (j >= 0) cloudMetas[j] = cm; else cloudMetas.push(cm); }
    }
    if (cloud) setStatus('ok', 'в облаке Claude');
    else if (localKind === 'mem') { setStatus('mem', 'не сохраняется!'); memWarn(); }
    else setStatus('ok', 'сохранено');
  }
  let warned = false;
  function memWarn() { if (warned) return; warned = true; toast('Здесь браузер не даёт сохранять. Сохраняй «Файл проекта» в меню ☰', 6000); }
  function makeThumb() {
    try {
      const [FW, FH] = C.frameSize(P), k = 140 / Math.max(FW, FH), c = document.createElement('canvas');
      c.width = Math.round(FW * k); c.height = Math.round(FH * k);
      C.render(c.getContext('2d'), P, T, { cw: c.width, ch: c.height, cx: c.width / 2, cy: c.height / 2, s: k, q: 1 });
      return c.toDataURL('image/jpeg', 0.72);
    } catch (e) { return ''; }
  }

  /* ---------- картинки и звук ---------- */
  const IMG = new Map();
  C.img = id => { const im = IMG.get(id); return im && im.complete && im.naturalWidth ? im : null; };
  function ensureImg(id) { if (IMG.has(id) || !assets[id] || typeof assets[id].data !== 'string' || assets[id].kind === 'video') return; const im = new Image(); im.onload = () => { dirty = true; }; im.src = assets[id].data; IMG.set(id, im); }
  const loadImg = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  async function loadAssetsFor(p) {
    for (const id of new Set([...p.objs.map(o => o.asset).filter(Boolean), ...(p.audio ? [p.audio.id] : [])])) {
      if (assets[id]) continue;
      let a = await Store.get('a:' + id);
      if (!a) a = await Cloud.loadAsset(id);
      if (a) { assets[id] = a; savedLocal.add(id); }
    }
    p.objs.forEach(o => o.asset && ensureMedia(o.asset));
  }
  const ensureMedia = id => { const a = assets[id]; if (!a) return; if (a.kind === 'video') ensureVid(id); else ensureImg(id); };
  let actx = null, abuf = null, abufId = null, peaks = null, asrc = null, aStartCtx = 0, aStartT = 0;
  function audioCtx() {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; try { actx = new AC(); } catch (e) { return null; } }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }
  function decodeAudio(buf) { const a = audioCtx(); return new Promise((res, rej) => { try { const p = a.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); } }); }
  async function dataToBuf(data) { const r = await fetch(data); return r.arrayBuffer(); }
  async function prepareAudio() {
    if (!P.audio || !assets[P.audio.id]) { abuf = null; abufId = null; peaks = null; aenv = null; return; }
    if (abufId === P.audio.id && abuf) return;
    try { abuf = await decodeAudio(await dataToBuf(assets[P.audio.id].data)); abufId = P.audio.id; peaks = makePeaks(abuf); aenv = makeEnv(abuf); tlDirty = true; }
    catch (e) { abuf = null; toast('Не удалось прочитать звук'); }
  }
  function makePeaks(b) {
    const n = 2000, d = b.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { let m = 0; const s = i * step; for (let j = 0; j < step; j += 4) { const v = Math.abs(d[s + j] || 0); if (v > m) m = v; } out[i] = m; }
    return out;
  }
  /* огибающая громкости — по ней двигается рот в режиме «Под звук» */
  const ENV_HZ = 100;
  let aenv = null;
  function makeEnv(b) {
    const d = b.getChannelData(0), d2 = b.numberOfChannels > 1 ? b.getChannelData(1) : null, step = Math.max(1, Math.round(b.sampleRate / ENV_HZ)), n = Math.ceil(d.length / step), raw = new Float32Array(n);
    for (let i = 0; i < n; i++) { let q = 0, c = 0; for (let j = i * step, e = Math.min(d.length, j + step); j < e; j += 3) { const v = d2 ? (d[j] + d2[j]) * 0.5 : d[j]; q += v * v; c++; } raw[i] = Math.sqrt(q / Math.max(1, c)); }
    const loud = Array.from(raw).filter(v => v > 0.004).sort((a, b) => a - b), ref = loud.length ? loud[Math.floor(loud.length * 0.95)] : 1;
    const out = new Float32Array(n); let y = 0;
    for (let i = 0; i < n; i++) { const x = Math.min(1, raw[i] / (ref || 1)); y += (x - y) * (x > y ? 0.65 : 0.2); out[i] = y; }
    return out;
  }
  /* все звуки ролика: музыка/озвучка + звук из видео-слоёв */
  function audioClips() {
    const out = [];
    if (P.audio && abuf && abufId === P.audio.id) out.push({ main: true, buf: abuf, env: aenv, at: P.audio.start || 0, off: P.audio.trim || 0, rate: 1, vol: P.audio.vol == null ? 1 : P.audio.vol, end: 0 });
    for (const o of P.objs) {
      if (o.type !== 'video' || o.hidden) continue;
      const vb = vbufs.get(o.asset); if (!vb) continue;
      out.push({ buf: vb.buf, env: vb.env, at: o.props.tin || 0, off: C.val(o, 'trim', 0), rate: C.val(o, 'rate', 0), vol: C.val(o, 'vol', 0), end: o.props.tout || 0 });
    }
    return out;
  }
  C.audio = t => {
    let m = 0;
    for (const c of audioClips()) {
      if (!c.env || t < c.at || (c.end && t >= c.end)) continue;
      const i = Math.floor(((t - c.at) * c.rate + c.off) * ENV_HZ);
      if (i >= 0 && i < c.env.length && c.env[i] > m) m = c.env[i];
    }
    return m < 0.12 ? 0 : (m - 0.12) / 0.88;
  };
  function audioStop() { if (asrc) { asrc.list.forEach(s => { try { s.stop(); } catch (e) { /* уже */ } }); asrc = null; } }
  function audioPlay(from) {
    audioStop();
    const clips = audioClips(); if (!clips.length) return;
    const a = audioCtx(); if (!a) return;
    const when = a.currentTime + 0.04, list = []; let mg = null;
    for (const c of clips) {
      if (c.end && from >= c.end) continue;
      const off = (from - c.at) * c.rate + c.off;
      if (from >= c.at && off >= c.buf.duration) continue;
      const src = a.createBufferSource(), g = a.createGain();
      src.buffer = c.buf; src.playbackRate.value = c.rate; g.gain.value = c.vol; src.connect(g); g.connect(a.destination);
      try {
        if (from >= c.at) src.start(when, off); else src.start(when + (c.at - from), c.off);
        if (c.end) src.stop(when + (c.end - from));
      } catch (e) { continue; }
      list.push(src); if (c.main) mg = g;
    }
    if (!list.length) return;
    asrc = { list, g: mg }; aStartCtx = when; aStartT = from;
  }

  /* ---------- видео-слои (монтаж) ---------- */
  const VID = new Map(), vbufs = new Map();
  C.video = o => { const r = VID.get(o.asset); return r && r.ready ? r.el : null; };
  function ensureVid(id) {
    const a = assets[id]; if (VID.has(id) || !a || !(a.blob instanceof Blob)) return;
    const el = document.createElement('video'), r = { el, url: URL.createObjectURL(a.blob), ready: false, bad: false };
    el.muted = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', ''); el.preload = 'auto';
    el.addEventListener('loadeddata', () => { r.ready = true; dirty = true; });
    el.addEventListener('seeked', () => { dirty = true; });
    el.addEventListener('error', () => { r.bad = true; });
    el.src = r.url; try { el.load(); } catch (e) { /* нет */ }
    VID.set(id, r);
    if (!vbufs.has(id)) a.blob.arrayBuffer().then(b => decodeAudio(b)).then(buf => { vbufs.set(id, { buf, env: makeEnv(buf) }); tlDirty = true; }).catch(() => { /* видео без звука */ });
  }
  const vidTime = (o, t) => Math.max(0, (t - (o.props.tin || 0)) * C.val(o, 'rate', 0) + C.val(o, 'trim', 0));
  function syncVideos() {
    for (const o of P.objs) {
      if (o.type !== 'video') continue;
      const r = VID.get(o.asset); if (!r || !r.ready) continue;
      const el = r.el, dur = isFinite(el.duration) ? el.duration : 1e9, raw = vidTime(o, T), want = Math.min(raw, Math.max(0, dur - 0.04));
      const on = playing && !recording && C.active(o, T) && !o.hidden && raw < dur - 0.05;
      const rate = C.val(o, 'rate', 0); if (el.playbackRate !== rate) el.playbackRate = rate;
      if (on) { if (el.paused) { el.currentTime = want; el.play().catch(() => {}); } else if (Math.abs(el.currentTime - want) > 0.3) el.currentTime = want; }
      else { if (!el.paused) el.pause(); if (!el.seeking && Math.abs(el.currentTime - want) > 0.015) el.currentTime = want; }
    }
  }
  /* для сборки видео: поставить каждый ролик точно на нужный кадр и дождаться его */
  async function seekVideos(t) {
    const waits = [];
    for (const o of P.objs) {
      if (o.type !== 'video' || o.hidden || !C.active(o, t)) continue;
      const r = VID.get(o.asset); if (!r || !r.ready) continue;
      const el = r.el, dur = isFinite(el.duration) ? el.duration : 1e9, want = Math.min(vidTime(o, t), Math.max(0, dur - 0.04));
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - want) < 0.002 && !el.seeking) continue;
      waits.push(new Promise(res => { let tm = 0; const done = () => { clearTimeout(tm); el.removeEventListener('seeked', done); res(); }; el.addEventListener('seeked', done); tm = setTimeout(done, 1500); el.currentTime = want; }));
    }
    if (waits.length) await Promise.all(waits);
  }
  async function videosReady() {
    const list = P.objs.filter(o => o.type === 'video').map(o => VID.get(o.asset)).filter(r => r && !r.ready && !r.bad);
    await Promise.all(list.map(r => new Promise(res => { const tm = setTimeout(res, 4000); r.el.addEventListener('loadeddata', () => { clearTimeout(tm); res(); }, { once: true }); })));
  }

  /* ---------- холст сцены ---------- */
  let CW = 0, CH = 0, DPR = 1, VP = null, lastEnv = null;
  function resize() {
    const r = stage.getBoundingClientRect(); CW = r.width; CH = r.height;
    DPR = Math.min(window.devicePixelRatio || 1, S.quality === 'eco' ? 1 : S.quality === 'max' ? 3 : 2);
    cv.width = Math.max(1, Math.round(CW * DPR)); cv.height = Math.max(1, Math.round(CH * DPR)); dirty = true;
  }
  function viewParams() {
    const [FW, FH] = C.frameSize(P), pad = 16, s0 = Math.max(0.01, Math.min((CW - pad * 2) / FW, (CH - pad * 2) / FH));
    const v = { cw: CW * DPR, ch: CH * DPR, cx: (CW / 2 + view.x) * DPR, cy: (CH / 2 + view.y) * DPR, s: s0 * view.z * DPR, editor: true, q: 1, onion: S.dOnion && mode === 'draw', selId: sel };
    const o = selObj();
    if (S.onion && o && mode !== 'draw' && !playing) { const st = 6 / fps(); v.ghost = { id: o.id, times: [-3, -2, -1, 1, 2, 3].map(k => T + k * st).filter(t => t >= 0 && t <= P.dur) }; }
    return v;
  }
  const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * DPR, (e.clientY - r.top) * DPR]; };
  function fitView() { view = { z: 1, x: 0, y: 0 }; dirty = true; }

  function draw() {
    if (!P || !CW) return;
    C.fast = fastUntil > performance.now();
    VP = viewParams();
    if (VID.size && !(EX && EX.running)) syncVideos();
    lastEnv = C.render(ctx, P, T, VP);
    overlay();
  }
  let H = null;
  function overlay() {
    const v = VP, x0 = v.cx - (v.FW / 2) * v.s, y0 = v.cy - (v.FH / 2) * v.s, w = v.FW * v.s, h = v.FH * v.s, d = DPR;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(3,5,13,0.74)'; ctx.beginPath(); ctx.rect(0, 0, v.cw, v.ch); ctx.rect(x0, y0, w, h); ctx.fill('evenodd');
    ctx.strokeStyle = mode === 'cam' ? '#8fd3ff' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = (mode === 'cam' ? 2 : 1) * d; ctx.strokeRect(x0, y0, w, h);
    if (S.grid) { ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = d; ctx.beginPath(); for (const k of [1 / 3, 2 / 3]) { ctx.moveTo(x0 + w * k, y0); ctx.lineTo(x0 + w * k, y0 + h); ctx.moveTo(x0, y0 + h * k); ctx.lineTo(x0 + w, y0 + h * k); } ctx.stroke(); }
    if (S.safe) safeZones(x0, y0, w, h);
    if (mode === 'draw' && brushPrev > performance.now()) { const r = Math.max(1, (S.bsize * v.s) / 2); ctx.fillStyle = eraser ? 'rgba(255,255,255,0.25)' : S.brush; ctx.strokeStyle = '#fff'; ctx.lineWidth = d; ctx.beginPath(); ctx.arc(v.cx, v.cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    H = null;
    if (G && (G.snapX || G.snapY)) { ctx.strokeStyle = '#ff5c8a'; ctx.lineWidth = d; ctx.setLineDash([4 * d, 4 * d]); ctx.beginPath(); if (G.snapX) { ctx.moveTo(v.cx, y0); ctx.lineTo(v.cx, y0 + h); } if (G.snapY) { ctx.moveTo(x0, v.cy); ctx.lineTo(x0 + w, v.cy); } ctx.stroke(); ctx.setLineDash([]); }
    const o = selObj();
    if (!o || o.hidden || mode === 'cam' || playing) return;
    const box = C.frameBox(o, T, lastEnv); if (!box) return;
    const m = C.objM(P, o, T, lastEnv), cs = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(q => M.ap(m, q[0], q[1]));
    const ctr = M.ap(m, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2), org = M.ap(m, 0, 0);
    const vis = C.active(o, T);
    ctx.strokeStyle = vis ? '#8fd3ff' : 'rgba(143,211,255,0.45)'; ctx.lineWidth = 1.5 * d; ctx.setLineDash([6 * d, 4 * d]);
    ctx.beginPath(); cs.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    pathOverlay(o);
    if (o.type === 'boom') { const age = T - getV(o, 'start'); if (age < 0 || age > getV(o, 'life') * 2.5) label(ctr[0], ctr[1], age < 0 ? 'взрыв в ' + getV(o, 'start').toFixed(1) + ' с' : 'взрыв уже был'); }
    if (!vis) label(ctr[0], ctr[1] + 22 * d, 'скрыт в это время');
    if (o.locked || mode !== 'edit') return;
    const tm = [(cs[0][0] + cs[1][0]) / 2, (cs[0][1] + cs[1][1]) / 2];
    let dx = tm[0] - ctr[0], dy = tm[1] - ctr[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const rh = [tm[0] + dx * 30 * d, tm[1] + dy * 30 * d], shd = cs[2];
    ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 1.5 * d; ctx.beginPath(); ctx.moveTo(tm[0], tm[1]); ctx.lineTo(rh[0], rh[1]); ctx.stroke();
    handle(rh[0], rh[1], 'rot'); handle(shd[0], shd[1], 'scale');
    ctx.fillStyle = '#8fd3ff'; ctx.beginPath(); ctx.arc(org[0], org[1], 3 * d, 0, Math.PI * 2); ctx.fill();
    H = Object.assign(H || {}, { rot: rh, scale: shd, ctr: org });
  }
  function handle(x, y, kind) {
    const d = DPR; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 2 * d;
    ctx.beginPath(); ctx.arc(x, y, 10 * d, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#06102a'; ctx.lineWidth = 1.6 * d; ctx.beginPath();
    if (kind === 'rot') { ctx.arc(x, y, 4.5 * d, -0.3, 4.2); } else { ctx.moveTo(x - 4 * d, y - 4 * d); ctx.lineTo(x + 4 * d, y + 4 * d); ctx.moveTo(x + 1 * d, y + 4 * d); ctx.lineTo(x + 4 * d, y + 4 * d); ctx.lineTo(x + 4 * d, y + 1 * d); }
    ctx.stroke();
  }
  function label(x, y, s) {
    const d = DPR; ctx.font = `600 ${13 * d}px "Exo 2", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(s).width + 16 * d; ctx.fillStyle = 'rgba(12,19,41,0.9)'; ctx.fillRect(x - w / 2, y - 12 * d, w, 24 * d); ctx.fillStyle = '#eef3ff'; ctx.fillText(s, x, y);
  }
  function pathOverlay(o) {
    const ks = o.keys.pos; if (!ks || ks.length < 2) return;
    const ps = C.parentSpace(P, o, T, lastEnv), d = DPR, t0 = ks[0].t, t1 = ks[ks.length - 1].t;
    ctx.strokeStyle = 'rgba(255,92,138,0.75)'; ctx.lineWidth = 1.5 * d; ctx.setLineDash([2 * d, 5 * d]); ctx.beginPath();
    const n = Math.min(400, Math.max(20, Math.ceil((t1 - t0) * 20)));
    for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * (i / n), p = C.interp(ks, t, 'pos'), q = M.ap(ps, p[0], p[1]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
    ctx.stroke(); ctx.setLineDash([]);
    H = H || {}; H.pk = [];
    const kr = (ks.length > 20 ? 3.5 : 6) * d;
    ks.forEach((k, i) => { const q = M.ap(ps, k.v[0], k.v[1]), on = Math.abs(k.t - T) < 0.5 / fps(); ctx.fillStyle = on ? '#ff5c8a' : '#0c1329'; ctx.strokeStyle = '#ff5c8a'; ctx.lineWidth = 2 * d; ctx.beginPath(); ctx.arc(q[0], q[1], kr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); H.pk.push({ i, x: q[0], y: q[1] }); });
  }
  function safeZones(x0, y0, w, h) {
    const d = DPR; ctx.save();
    const zone = (x, y, ww, hh, s) => { ctx.fillStyle = 'rgba(255,92,138,0.16)'; ctx.fillRect(x, y, ww, hh); ctx.strokeStyle = 'rgba(255,92,138,0.6)'; ctx.lineWidth = d; ctx.strokeRect(x, y, ww, hh); ctx.fillStyle = '#ffb3c8'; ctx.font = `600 ${12 * d}px "Exo 2", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x + ww / 2, y + hh / 2); };
    if (h > w) { zone(x0 + w * 0.84, y0 + h * 0.4, w * 0.14, h * 0.42, 'кнопки'); zone(x0 + w * 0.03, y0 + h * 0.8, w * 0.78, h * 0.15, 'подпись и ник'); zone(x0, y0, w, h * 0.07, 'верх приложения'); }
    else { ctx.strokeStyle = 'rgba(255,92,138,0.7)'; ctx.lineWidth = d; ctx.setLineDash([6 * d, 5 * d]); ctx.strokeRect(x0 + w * 0.05, y0 + h * 0.05, w * 0.9, h * 0.9); ctx.strokeRect(x0 + w * 0.1, y0 + h * 0.1, w * 0.8, h * 0.8); ctx.setLineDash([]); ctx.fillStyle = '#ffb3c8'; ctx.font = `600 ${12 * d}px "Exo 2", sans-serif`; ctx.textAlign = 'left'; ctx.fillText('граница титров', x0 + w * 0.1 + 6 * d, y0 + h * 0.1 + 14 * d); }
    ctx.restore();
  }

  /* ---------- попадание пальцем ---------- */
  function hitObjs(px, py) {
    const env = lastEnv; if (!env) return [];
    const res = [];
    for (let i = P.objs.length - 1; i >= 0; i--) {
      const o = P.objs[i];
      if (o.hidden || o.locked || C.TYPES[o.type].bg) continue;
      if (!C.active(o, T) && o.id !== sel) continue;
      if (o.type === 'boom' && o.id !== sel) { const age = T - C.val(o, 'start', T); if (age < 0 || age > C.val(o, 'life', T) * 2) continue; }
      const box = C.frameBox(o, T, env); if (!box) continue;
      const m = C.objM(P, o, T, env), inv = M.inv(m); if (!inv) continue;
      const l = M.ap(inv, px, py), ps = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1, tol = (14 * DPR) / ps;
      if (l[0] >= box[0] - tol && l[0] <= box[2] + tol && l[1] >= box[1] - tol && l[1] <= box[3] + tol) res.push(o);
    }
    return res;
  }

  /* ---------- жесты на сцене ---------- */
  const ptrs = new Map(); let G = null, lpTimer = 0, lastTap = { t: 0, x: 0, y: 0 }, penSeen = false, curStroke = null;
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); audioCtx();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* нет */ }
    const p = pt(e); ptrs.set(e.pointerId, { x: p[0], y: p[1], sx: p[0], sy: p[1] });
    if (e.pointerType === 'pen') penSeen = true;
    if (playing && mode !== 'rec') pause();
    if (ptrs.size === 1) startOne(e, p); else if (ptrs.size === 2) startTwo();
  });
  cv.addEventListener('pointermove', e => {
    const q = ptrs.get(e.pointerId); if (!q) return;
    const p = pt(e); q.x = p[0]; q.y = p[1];
    if (!G) return;
    if (G.two) moveTwo();
    else if (G.id === e.pointerId) moveOne(e, p);
  });
  function ptrEnd(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (!G) return;
    if (G.two) { if (ptrs.size < 2) { if (G.kind !== 'view') commit(); G = ptrs.size ? { dead: true } : null; dirty = true; } }
    else if (G.id === e.pointerId) { endOne(e); G = null; }
    if (!ptrs.size) G = null;
  }
  cv.addEventListener('pointerup', ptrEnd); cv.addEventListener('pointercancel', ptrEnd);

  function startOne(e, p) {
    clearTimeout(lpTimer);
    const id = e.pointerId;
    if (mode === 'draw') {
      if (penSeen && e.pointerType === 'touch') { G = { id, kind: 'pan', start: p, vx: view.x, vy: view.y }; return; }
      G = { id, kind: 'stroke' }; strokeStart(e, p); return;
    }
    if (mode === 'cam') { const c = getV(P.cam, 'pos'); G = { id, kind: 'camPan', start: p, c0: c.slice(), z: getV(P.cam, 'zoom'), r: getV(P.cam, 'rot') }; return; }
    if (H && mode === 'edit' && !playing) {
      const near = (q, r) => q && Math.hypot(p[0] - q[0], p[1] - q[1]) < r * DPR;
      const o = selObj();
      if (o && near(H.rot, 24)) { G = { id, kind: 'rot', o, c: H.ctr, a0: Math.atan2(p[1] - H.ctr[1], p[0] - H.ctr[0]), r0: getV(o, 'rot'), acc: 0, last: 0 }; G.last = G.a0; return; }
      if (o && near(H.scale, 24)) { G = { id, kind: 'scale', o, c: H.ctr, d0: Math.max(4, Math.hypot(p[0] - H.ctr[0], p[1] - H.ctr[1])), s0: getV(o, 'scale') }; return; }
      if (o && H.pk) { const k = H.pk.find(q => near([q.x, q.y], 18)); if (k) { G = { id, kind: 'pathKey', o, i: k.i, inv: M.inv(C.parentSpace(P, o, T, lastEnv)), moved: false, start: p }; return; } }
    }
    const hits = hitObjs(p[0], p[1]);
    if (mode === 'rec') {
      const o = selObj();
      if (o && hits.includes(o)) { G = { id, kind: 'rec', o }; prepMove(G, o, p); startRec(o, p); return; }
      toast('Нажми на выбранный объект и веди'); G = { id, kind: 'none' }; return;
    }
    let o = null;
    if (hits.length) o = hits.includes(selObj()) ? selObj() : hits[0];
    G = { id, kind: o ? 'obj' : 'empty', o, hits, start: p, moved: false, wasSel: !!o && sel === (o && o.id), vx: view.x, vy: view.y };
    if (o) {
      if (sel !== o.id) select(o.id);
      prepMove(G, o, p);
      lpTimer = setTimeout(() => { if (G && G.kind === 'obj' && !G.moved) { G.kind = 'none'; hapt(); objMenu(o, e.clientX, e.clientY); } }, 520);
    }
  }
  function prepMove(g, o, p) {
    const ps = C.parentSpace(P, o, T, lastEnv), pos = getV(o, 'pos'), sp = M.ap(ps, pos[0], pos[1]);
    g.ps = ps; g.inv = M.inv(ps); g.off = [sp[0] - p[0], sp[1] - p[1]];
  }
  function moveOne(e, p) {
    const dx = p[0] - (G.start ? G.start[0] : p[0]), dy = p[1] - (G.start ? G.start[1] : p[1]);
    if (!G.moved && Math.hypot(dx, dy) > 6 * DPR) { G.moved = true; clearTimeout(lpTimer); }
    switch (G.kind) {
      case 'obj': if (G.moved && !G.o.locked) moveObj(p); break;
      case 'empty': case 'pan': if (G.moved || G.kind === 'pan') { view.x = G.vx + dx / DPR; view.y = G.vy + dy / DPR; dirty = true; } break;
      case 'scale': { let s = G.s0 * Math.hypot(p[0] - G.c[0], p[1] - G.c[1]) / G.d0; if (Math.abs(s - 1) < 0.03) s = 1; setVal(G.o, 'scale', Math.round(clamp(s, 0.02, 40) * 1000) / 1000); break; }
      case 'rot': {
        const a = Math.atan2(p[1] - G.c[1], p[0] - G.c[0]); let da = a - G.last; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; G.acc += da; G.last = a;
        let r = G.r0 + G.acc * 180 / Math.PI; const sn = Math.round(r / 15) * 15; if (Math.abs(r - sn) < 3) r = sn;
        setVal(G.o, 'rot', Math.round(r * 10) / 10); break;
      }
      case 'camPan': {
        const r = G.r * Math.PI / 180, ux = dx / (VP.s * G.z), uy = dy / (VP.s * G.z);
        setVal(P.cam, 'pos', [Math.round((G.c0[0] - (ux * Math.cos(r) - uy * Math.sin(r))) * 10) / 10, Math.round((G.c0[1] - (ux * Math.sin(r) + uy * Math.cos(r))) * 10) / 10]); break;
      }
      case 'pathKey': if (G.inv) { const w = M.ap(G.inv, p[0], p[1]); G.o.keys.pos[G.i].v = [Math.round(w[0]), Math.round(w[1])]; G.moved = true; dirty = true; } break;
      case 'stroke': strokeMove(e, p); break;
      case 'rec': recPtr = p; break;
      default:
    }
  }
  function moveObj(p) {
    if (!G.inv) return;
    let q = [p[0] + G.off[0], p[1] + G.off[1]]; const thr = 7 * DPR;
    const sx = Math.abs(q[0] - VP.cx) < thr, sy = Math.abs(q[1] - VP.cy) < thr;
    if (sx) q[0] = VP.cx; if (sy) q[1] = VP.cy;
    if ((sx && !G.snapX) || (sy && !G.snapY)) hapt();
    G.snapX = sx; G.snapY = sy;
    const w = M.ap(G.inv, q[0], q[1]);
    setVal(G.o, 'pos', [Math.round(w[0] * 10) / 10, Math.round(w[1] * 10) / 10]);
  }
  function endOne(e) {
    clearTimeout(lpTimer);
    const k = G.kind;
    if (k === 'obj') {
      if (!G.moved) { if (G.wasSel && G.hits.length > 1) { const i = G.hits.indexOf(G.o); select(G.hits[(i + 1) % G.hits.length].id); hapt(); } }
      else commit();
      G.snapX = G.snapY = false; dirty = true;
    } else if (k === 'empty') {
      if (!G.moved) {
        const now = performance.now(), p = G.start;
        if (now - lastTap.t < 320 && Math.hypot(p[0] - lastTap.x, p[1] - lastTap.y) < 30 * DPR) { fitView(); lastTap.t = 0; }
        else { select(null); lastTap = { t: now, x: p[0], y: p[1] }; }
      }
    } else if (k === 'scale' || k === 'rot' || k === 'camPan' || (k === 'pathKey' && G.moved)) commit();
    else if (k === 'stroke') strokeEnd();
    else if (k === 'rec') endRec();
    dirty = true;
  }
  function startTwo() {
    clearTimeout(lpTimer);
    const [a, b] = [...ptrs.values()], c = [(a.x + b.x) / 2, (a.y + b.y) / 2], d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), an = Math.atan2(b.y - a.y, b.x - a.x);
    if (G && G.kind === 'stroke') strokeCancel();
    if (G && G.kind === 'rec') { endRec(); }
    const base = { two: true, c0: c, d0: d, a0: an };
    if (mode === 'cam') G = Object.assign(base, { kind: 'camT', z0: getV(P.cam, 'zoom'), r0: getV(P.cam, 'rot'), p0: getV(P.cam, 'pos').slice() });
    else if (mode === 'edit' && G && G.kind === 'obj' && G.o && !G.o.locked) { const o = G.o; G = Object.assign(base, { kind: 'objT', o, s0: getV(o, 'scale'), r0: getV(o, 'rot'), p0: getV(o, 'pos').slice(), inv: M.inv(C.parentSpace(P, o, T, lastEnv)) }); }
    else G = Object.assign(base, { kind: 'view', z0: view.z, x0: view.x, y0: view.y });
  }
  function moveTwo() {
    const v = [...ptrs.values()]; if (v.length < 2) return;
    const [a, b] = v, c = [(a.x + b.x) / 2, (a.y + b.y) / 2], d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), an = Math.atan2(b.y - a.y, b.x - a.x);
    let da = an - G.a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    const k = d / G.d0;
    if (G.kind === 'view') {
      const z = clamp(G.z0 * k, 0.15, 12), fc0x = CW / 2 + G.x0, fc0y = CH / 2 + G.y0;
      view.z = z; view.x = c[0] / DPR - (G.c0[0] / DPR - fc0x) * (z / G.z0) - CW / 2; view.y = c[1] / DPR - (G.c0[1] / DPR - fc0y) * (z / G.z0) - CH / 2; dirty = true;
    } else if (G.kind === 'objT') {
      let r = G.r0 + da * 180 / Math.PI; const sn = Math.round(r / 15) * 15; if (Math.abs(r - sn) < 2) r = sn;
      setVal(G.o, 'scale', Math.round(clamp(G.s0 * k, 0.02, 40) * 1000) / 1000);
      setVal(G.o, 'rot', Math.round(r * 10) / 10);
      if (G.inv) { const w0 = M.ap(G.inv, G.c0[0], G.c0[1]), w1 = M.ap(G.inv, c[0], c[1]); setVal(G.o, 'pos', [Math.round((G.p0[0] + w1[0] - w0[0]) * 10) / 10, Math.round((G.p0[1] + w1[1] - w0[1]) * 10) / 10]); }
    } else if (G.kind === 'camT') {
      const z = clamp(G.z0 * k, 0.1, 12), r = G.r0 - da * 180 / Math.PI, rr = G.r0 * Math.PI / 180, ux = (c[0] - G.c0[0]) / (VP.s * G.z0), uy = (c[1] - G.c0[1]) / (VP.s * G.z0);
      setVal(P.cam, 'zoom', Math.round(z * 1000) / 1000); setVal(P.cam, 'rot', Math.round(r * 10) / 10);
      setVal(P.cam, 'pos', [Math.round((G.p0[0] - (ux * Math.cos(rr) - uy * Math.sin(rr))) * 10) / 10, Math.round((G.p0[1] - (ux * Math.sin(rr) + uy * Math.cos(rr))) * 10) / 10]);
    }
  }
  stage.addEventListener('contextmenu', e => e.preventDefault());

  function objMenu(o, x, y) {
    popMenu(x, y, [
      { label: 'Свойства', icon: 'sl', fn: () => { select(o.id); openSheet('props'); } },
      { label: 'Копия', icon: 'copy', fn: () => duplicate(o) },
      { label: 'Выше', icon: 'up', fn: () => moveLayer(o, 1) },
      { label: 'Ниже', icon: 'prev', fn: () => moveLayer(o, -1) },
      { label: o.locked ? 'Разблокировать' : 'Заблокировать', icon: 'key', fn: () => { o.locked = !o.locked; commit(); dirty = true; } },
      { label: 'Удалить', icon: 'trash', dan: true, fn: () => removeObj(o) },
    ]);
  }
  function duplicate(o) { const c = clone(o); c.id = uid(); c.name = uniqueName(o.name); const p = getV(o, 'pos'); if (!hasKeys(c, 'pos')) c.props.pos = [p[0] + 40, p[1] + 40]; P.objs.splice(P.objs.indexOf(o) + 1, 0, c); select(c.id); commit(); toast('Копия создана'); }
  function moveLayer(o, d) { const i = P.objs.indexOf(o), j = clamp(i + d, 0, P.objs.length - 1); if (i === j) return; P.objs.splice(i, 1); P.objs.splice(j, 0, o); commit(); dirty = tlDirty = true; toast(d > 0 ? 'Слой выше' : 'Слой ниже', 900); }
  function removeObj(o) { P.objs = P.objs.filter(x => x !== o); P.objs.forEach(x => { if (x.parent === o.id) x.parent = null; }); if (sel === o.id) select(null); commit(); dirty = tlDirty = true; toast('Удалено. Вернуть — стрелкой назад'); }

  /* ---------- рисование ---------- */
  function drawObjSel() { const o = selObj(); return o && o.type === 'draw' ? o : null; }
  function enterDraw() {
    let o = drawObjSel();
    if (!o) { const c = C.camAt(P, T); o = mk('draw', { pos: [Math.round(c.x), Math.round(c.y)] }, { frames: [], name: uniqueName('Рисунок') }); P.objs.push(o); select(o.id); commit(); }
    if (!C.active(o, T)) toast('Рисунок скрыт в это время — смотри «Время» в свойствах');
    closeSheet(); mode = 'draw'; app.classList.add('drawing'); buildDrawbar(); hud(); tabsState(); dirty = tlDirty = true;
  }
  function exitDraw() { mode = 'edit'; app.classList.remove('drawing'); hud(); tabsState(); dirty = tlDirty = true; }
  function curFrame(o, create) {
    o.frames = o.frames || [];
    let f = C.frameAt(o, T);
    if (!f && create) { f = { t: snapT(T), s: [] }; o.frames.push(f); o.frames.sort((a, b) => a.t - b.t); }
    return f;
  }
  let eraser = false, brushPrev = 0;
  function strokeStart(e, p) {
    const o = drawObjSel(); if (!o) return;
    const m = C.objM(P, o, T, lastEnv), inv = M.inv(m); if (!inv) return;
    const ps = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1, l = M.ap(inv, p[0], p[1]);
    G.o = o; G.inv = inv; G.ps = ps;
    if (eraser) { G.erase = true; G.r = (S.bsize * VP.s * 1.6 + 10 * DPR) / ps; eraseAt(o, l); return; }
    const f = curFrame(o, true), pen = e.pointerType === 'pen', wk = C.val(o, 'width', T) || 1;
    curStroke = { c: S.brush, w: Math.round((S.bsize * VP.s / ps / wk) * 100) / 100, p: [r1(l[0]), r1(l[1]), pen ? r2(e.pressure || 0.5) : 1] };
    if (pen) curStroke.pr = 1;
    f.s.push(curStroke); G.f = f; dirty = true; hud();
  }
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  function strokeMove(e, p) {
    if (!G.inv) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    const list = evs.length ? evs.map(ev => ({ p: pt(ev), pr: ev.pressure })) : [{ p, pr: e.pressure }];
    for (const it of list) {
      const l = M.ap(G.inv, it.p[0], it.p[1]);
      if (G.erase) { eraseAt(G.o, l); continue; }
      if (!curStroke) return;
      const a = curStroke.p, n = a.length;
      if (Math.hypot(l[0] - a[n - 3], l[1] - a[n - 2]) < (1.4 * DPR) / G.ps) continue;
      a.push(r1(l[0]), r1(l[1]), curStroke.pr ? r2(it.pr || 0.5) : 1);
    }
    dirty = true;
  }
  function strokeEnd() { curStroke = null; commit(); dirty = true; }
  function strokeCancel() { if (curStroke && G && G.f) { G.f.s = G.f.s.filter(s => s !== curStroke); } curStroke = null; dirty = true; }
  function eraseAt(o, l) {
    const f = curFrame(o, false); if (!f) return;
    const r = G.r, n0 = f.s.length;
    f.s = f.s.filter(s => { for (let i = 0; i < s.p.length; i += 3) if (Math.hypot(s.p[i] - l[0], s.p[i + 1] - l[1]) < r) return false; return true; });
    if (f.s.length !== n0) { dirty = true; hapt(); }
  }
  function buildDrawbar() {
    const cols = ['#ffffff', '#8fd3ff', '#ff5c8a', '#5cffb0', '#ffd166', '#c38bff', '#ff8a3d', '#1b2340'];
    $('#dbColors').innerHTML = cols.map(c => `<button class="sw" data-c="${c}" style="background:${c}" aria-label="Цвет ${c}" aria-pressed="${S.brush === c}"></button>`).join('') + `<input type="color" id="dCol" value="${esc(S.brush)}" aria-label="Свой цвет">`;
    $('#dSize').value = S.bsize; $('#dSizeV').textContent = S.bsize;
    $('#dStep').textContent = 'Шаг: ' + S.step;
    $('#dOnion').setAttribute('aria-pressed', S.dOnion); $('#dBrush').setAttribute('aria-pressed', !eraser); $('#dErase').setAttribute('aria-pressed', eraser);
    const o = drawObjSel(); $('#dGlow').setAttribute('aria-pressed', !!(o && getV(o, 'glow') > 0));
  }
  $('#dbColors').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; S.brush = b.dataset.c; eraser = false; saveS(); buildDrawbar(); });
  $('#dbColors').addEventListener('input', e => { if (e.target.id === 'dCol') { S.brush = e.target.value; eraser = false; saveS(); $('#dbColors').querySelectorAll('.sw').forEach(b => b.setAttribute('aria-pressed', 'false')); } });
  $('#dSize').addEventListener('input', e => { S.bsize = +e.target.value; $('#dSizeV').textContent = S.bsize; saveS(); brushPrev = performance.now() + 900; dirty = true; setTimeout(() => { dirty = true; }, 950); });
  $('#dBrush').onclick = () => { eraser = false; buildDrawbar(); };
  $('#dErase').onclick = () => { eraser = true; buildDrawbar(); };
  $('#dOnion').onclick = () => { S.dOnion = !S.dOnion; saveS(); buildDrawbar(); dirty = true; };
  $('#dGlow').onclick = () => { const o = drawObjSel(); if (!o) return; const g = getV(o, 'glow') > 0 ? 0 : 0.6; if (hasKeys(o, 'glow')) delete o.keys.glow; o.props.glow = g; commit(); buildDrawbar(); dirty = true; };
  $('#dStep').onclick = () => { S.step = S.step >= 4 ? 1 : S.step + 1; saveS(); buildDrawbar(); toast('Новый кадр через ' + S.step + ' кадр' + (S.step === 1 ? '' : 'а') + ' видео'); };
  $('#dDone').onclick = exitDraw;
  function frameNav(d) {
    const o = drawObjSel(); if (!o || !o.frames || !o.frames.length) return;
    const eps = 0.5 / fps(), fr = o.frames;
    const f = d < 0 ? [...fr].reverse().find(x => x.t < T - eps) : fr.find(x => x.t > T + eps);
    if (f) seek(f.t); else toast(d < 0 ? 'Это первый кадр' : 'Это последний кадр', 900);
  }
  $('#dPrevF').onclick = () => frameNav(-1); $('#dNextF').onclick = () => frameNav(1);
  function newFrame(copy) {
    const o = drawObjSel(); if (!o) return;
    o.frames = o.frames || [];
    const cur = C.frameAt(o, T), eps = 0.5 / fps();
    let nt = cur && Math.abs(cur.t - T) < eps ? T + S.step / fps() : T;
    nt = snapT(nt);
    if (nt > P.dur) { toast('Конец ролика. Увеличь длительность в меню'); return; }
    let f = o.frames.find(x => Math.abs(x.t - nt) < eps);
    if (!f) { f = { t: nt, s: copy && cur ? clone(cur.s) : [] }; o.frames.push(f); o.frames.sort((a, b) => a.t - b.t); }
    seek(nt); commit(); hapt(); hud();
  }
  $('#dNewF').onclick = () => newFrame(false); $('#dDupF').onclick = () => newFrame(true);
  $('#dDelF').onclick = () => { const o = drawObjSel(); if (!o) return; const f = C.frameAt(o, T); if (!f) return; o.frames = o.frames.filter(x => x !== f); commit(); hud(); toast('Кадр удалён'); };

  /* ---------- запись движения пальцем ---------- */
  let recData = null, recPtr = null;
  function startRec(o, p) {
    recPtr = p; recData = { o, t0: T, s: [], stash: o.keys.pos };
    const pos = getV(o, 'pos'); o.keys.pos = [{ t: 0, v: pos.slice(), e: 'linear' }];
    recording = true; play(); hud();
  }
  function recTick() {
    if (!recData || !recPtr || !G || !G.inv) return;
    const q = [recPtr[0] + G.off[0], recPtr[1] + G.off[1]], w = M.ap(G.inv, q[0], q[1]);
    recData.o.keys.pos[0].v = [w[0], w[1]]; recData.s.push([T, w[0], w[1]]);
  }
  function endRec() {
    if (!recData) return;
    const { o, s, stash, t0 } = recData; recData = null; recording = false; pause();
    o.keys.pos = stash || []; if (!o.keys.pos.length) delete o.keys.pos;
    if (s.length < 2) { mode = 'edit'; hud(); dirty = true; return; }
    const t1 = s[s.length - 1][0], keep = rdp(s, 6);
    const ks = (o.keys.pos || []).filter(k => k.t < t0 - 1e-3 || k.t > t1 + 1e-3);
    keep.forEach(q => ks.push({ t: snapT(q[0]), v: [Math.round(q[1]), Math.round(q[2])], e: 'linear' }));
    ks.sort((a, b) => a.t - b.t);
    const out = []; ks.forEach(k => { if (!out.length || Math.abs(out[out.length - 1].t - k.t) > 1e-4) out.push(k); });
    o.keys.pos = out; delete o.props.pos;
    mode = 'edit'; hud(); tabsState(); commit(); hapt(); toast('Движение записано: ' + keep.length + ' ключей'); dirty = tlDirty = true;
  }
  function rdp(pts, eps) {
    if (pts.length < 3) return pts.slice();
    const tk = 60, d = (p, a, b) => { const ax = a[0] * tk, bx = b[0] * tk, px = p[0] * tk, dx = bx - ax, dy = b[1] - a[1], dz = b[2] - a[2], L = dx * dx + dy * dy + dz * dz; let u = L ? ((px - ax) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / L : 0; u = clamp(u, 0, 1); return Math.hypot(px - ax - u * dx, p[1] - a[1] - u * dy, p[2] - a[2] - u * dz); };
    let mi = 0, md = 0; for (let i = 1; i < pts.length - 1; i++) { const v = d(pts[i], pts[0], pts[pts.length - 1]); if (v > md) { md = v; mi = i; } }
    if (md > eps) return rdp(pts.slice(0, mi + 1), eps).slice(0, -1).concat(rdp(pts.slice(mi), eps));
    return [pts[0], pts[pts.length - 1]];
  }

  /* ---------- выбор, режимы, время ---------- */
  function select(id) {
    if (sel === id) return;
    sel = id; selKey = null; showCtx();
    if (sheetName() === 'props') buildSheet('props');
    if (mode === 'draw' && !drawObjSel()) exitDraw();
    dirty = tlDirty = true; updKeyBtn(); hud();
  }
  function seek(t) {
    T = clamp(snapT(t), 0, P.dur);
    if (playing && !recording) audioPlay(T);
    dirty = tlDirty = true; updTime(); updKeyBtn(); refreshPropsSoon(); if (mode === 'draw') hud();
  }
  function play() {
    if (playing) return;
    if (T >= P.dur - 1e-3) T = 0;
    playing = true; lastTs = performance.now(); audioCtx(); audioPlay(T); updPlay(); dirty = true;
  }
  function pause() { if (!playing) return; playing = false; audioStop(); T = snapT(T); updPlay(); dirty = tlDirty = true; updTime(); updKeyBtn(); refreshProps(); }
  const togglePlay = () => (playing ? pause() : play());
  function updPlay() { $('#play').innerHTML = icon(playing ? 'pause' : 'play'); $('#play').setAttribute('aria-label', playing ? 'Пауза' : 'Играть'); }
  function updTime() { $('#tCur').textContent = fmt(T); $('#tTot').textContent = 'из ' + fmt(P.dur).replace(/\.0$/, '') + ' · кадр ' + Math.round(T * fps()); }
  function updKeyBtn() {
    const o = sel ? tgt(sel) : null, b = $('#keyb');
    if (!o) { b.dataset.s = ''; return; }
    const ks = MAINK(o); b.dataset.s = ks.some(k => keyAt(o, k, T) >= 0) ? 'on' : ks.some(k => hasKeys(o, k)) ? 'anim' : '';
  }
  function hud() {
    const h = [];
    if (mode === 'cam') h.push('<span class="pill cam">Камера: палец — сдвиг, два пальца — наезд и крен</span>');
    if (mode === 'rec') h.push('<span class="pill rec">Нажми на объект и веди — время пойдёт</span><button class="pill" id="recX">Отмена</button>');
    if (mode === 'draw') { const o = drawObjSel(), fr = (o && o.frames) || [], f = o ? C.frameAt(o, T) : null; h.push(`<span class="pill">${esc(o ? o.name : '')} · кадр ${f ? fr.indexOf(f) + 1 : 0} из ${fr.length}</span>`); if (penSeen) h.push('<span class="pill">Палец двигает холст, стилус рисует</span>'); }
    $('#hud').innerHTML = h.join('');
    const x = $('#recX'); if (x) x.onclick = () => { mode = 'edit'; hud(); };
  }
  function tabsState() { const n = mode === 'draw' ? 'draw' : sheetName(); document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === n)); }

  /* ---------- контекстная строка ключа ---------- */
  function keysAtSel() {
    if (!selKey) return [];
    const o = tgt(selKey.oid); if (!o) return [];
    const props = selKey.k ? [selKey.k] : Object.keys(o.keys);
    const out = []; props.forEach(k => { const i = keyAt(o, k, selKey.t); if (i >= 0) out.push(o.keys[k][i]); });
    return out;
  }
  function showCtx() {
    const c = $('#ctx'), ks = keysAtSel();
    if (!ks.length) { selKey = null; c.hidden = true; return; }
    const e = ks[0].e || 'smooth';
    c.innerHTML = `<span class="lab">Ключ ${fmt(selKey.t)} →</span><div class="chips">${C.EASE_NAMES.map(([k, l]) => `<button class="chip" data-e="${k}" aria-pressed="${k === e}">${l}</button>`).join('')}</div><button class="ib" data-a="del" aria-label="Удалить ключ">${icon('trash')}</button><button class="ib" data-a="x" aria-label="Закрыть">${icon('x')}</button>`;
    c.hidden = false;
  }
  $('#ctx').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.e) { keysAtSel().forEach(k => { k.e = b.dataset.e; }); S.ease = b.dataset.e; saveS(); commit(); showCtx(); dirty = tlDirty = true; hapt(); }
    else if (b.dataset.a === 'del') { const o = tgt(selKey.oid); (selKey.k ? [selKey.k] : Object.keys(o.keys)).forEach(k => delKey(o, k, selKey.t)); selKey = null; commit(); showCtx(); dirty = tlDirty = true; }
    else if (b.dataset.a === 'x') { selKey = null; showCtx(); tlDirty = true; }
  });

  /* ---------- плёнка времени ---------- */
  const tlEl = $('#tl'), tlc = $('#tlc'), tx = tlc.getContext('2d');
  let TW = 0, TH = 0, tlStart = 0, tlPPS = 40, tlScroll = 0, tlRows = [], tlAuto = true;
  const NW = 104, RH = 26, ROW = 32;
  function tlResize() { const r = tlEl.getBoundingClientRect(); TW = r.width; TH = r.height; tlc.width = Math.max(1, Math.round(TW * DPR)); tlc.height = Math.max(1, Math.round(TH * DPR)); if (tlAuto && P) tlFit(); tlDirty = true; }
  function tlFit() { tlPPS = Math.max(2, (TW - NW - 16) / Math.max(0.5, P.dur)); tlStart = 0; }
  const tX = t => NW + (t - tlStart) * tlPPS, tT = x => tlStart + (x - NW) / tlPPS;
  function buildRows() {
    const rows = [{ k: 'cam', o: P.cam, label: 'Камера' }];
    if (sel === 'cam') C.CAM.forEach(s => { if (hasKeys(P.cam, s.k)) rows.push({ k: 'prop', o: P.cam, p: s.k, label: s.l, oid: 'cam' }); });
    if (P.audio) rows.push({ k: 'audio', label: 'Звук' });
    for (let i = P.objs.length - 1; i >= 0; i--) {
      const o = P.objs[i]; rows.push({ k: 'obj', o, label: o.name });
      if (sel === o.id) C.SPECS[o.type].forEach(s => { if (hasKeys(o, s.k)) rows.push({ k: 'prop', o, p: s.k, label: s.l, oid: o.id }); });
    }
    tlRows = rows;
  }
  function keyTimes(o) { const s = new Set(); for (const k in o.keys) o.keys[k].forEach(q => s.add(Math.round(q.t * 1000) / 1000)); return [...s].sort((a, b) => a - b); }
  function diamond(x, y, r, fill, stroke) { tx.beginPath(); tx.moveTo(x, y - r); tx.lineTo(x + r, y); tx.lineTo(x, y + r); tx.lineTo(x - r, y); tx.closePath(); tx.fillStyle = fill; tx.fill(); if (stroke) { tx.strokeStyle = stroke; tx.lineWidth = 2; tx.stroke(); } }
  function drawTL() {
    if (!TW) return;
    buildRows();
    tx.setTransform(DPR, 0, 0, DPR, 0, 0); tx.clearRect(0, 0, TW, TH);
    tx.fillStyle = '#0a1024'; tx.fillRect(0, 0, TW, TH);
    tlScroll = clamp(tlScroll, 0, Math.max(0, tlRows.length * ROW - (TH - RH) + 8));
    if (playing && !tlAuto) { const xp = tX(T); if (xp > TW - 24 || xp < NW) tlStart = T - 0.1 * (TW - NW) / tlPPS; }
    tx.save(); tx.beginPath(); tx.rect(NW, RH, TW - NW, TH - RH); tx.clip();
    const xe = tX(P.dur); if (xe < TW) { tx.fillStyle = 'rgba(0,0,0,0.45)'; tx.fillRect(xe, RH, TW - xe, TH - RH); }
    const eps = 0.5 / fps();
    tlRows.forEach((r, i) => {
      const y = RH + i * ROW - tlScroll; if (y > TH || y + ROW < RH) return;
      const cy = y + ROW / 2, isSel = (r.k === 'obj' && r.o.id === sel) || (r.k === 'cam' && sel === 'cam');
      tx.fillStyle = isSel ? 'rgba(143,211,255,0.10)' : i % 2 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0)'; tx.fillRect(NW, y, TW - NW, ROW);
      if (r.k === 'obj') {
        const a = r.o.props.tin || 0, b = r.o.props.tout || P.dur;
        tx.fillStyle = r.o.hidden ? 'rgba(147,160,200,0.08)' : 'rgba(143,211,255,0.16)'; tx.fillRect(tX(a), cy - 6, Math.max(2, tX(b) - tX(a)), 12);
        if (r.o.type === 'draw') (r.o.frames || []).forEach(f => { tx.fillStyle = '#5cffb0'; tx.fillRect(tX(f.t) - 3, cy - 3, 6, 6); });
        if (r.o.type === 'boom') { const st = C.val(r.o, 'start', T), lf = C.val(r.o, 'life', T); tx.fillStyle = 'rgba(255,122,42,0.55)'; tx.fillRect(tX(st), cy - 3, Math.max(3, lf * tlPPS), 6); }
        keyTimes(r.o).forEach(t => { const on = selKey && selKey.oid === r.o.id && !selKey.k && Math.abs(selKey.t - t) < eps; diamond(tX(t), cy, 6, on ? '#fff' : '#ff5c8a', on ? '#ff5c8a' : null); });
      } else if (r.k === 'cam') {
        keyTimes(r.o).forEach(t => { const on = selKey && selKey.oid === 'cam' && !selKey.k && Math.abs(selKey.t - t) < eps; diamond(tX(t), cy, 6, on ? '#fff' : '#8fd3ff', on ? '#8fd3ff' : null); });
      } else if (r.k === 'prop') {
        const ks = r.o.keys[r.p] || [];
        tx.strokeStyle = 'rgba(255,92,138,0.45)'; tx.lineWidth = 2;
        for (let j = 0; j < ks.length - 1; j++) { tx.setLineDash(ks[j].e === 'step' ? [3, 4] : []); tx.beginPath(); tx.moveTo(tX(ks[j].t), cy); tx.lineTo(tX(ks[j + 1].t), cy); tx.stroke(); }
        tx.setLineDash([]);
        ks.forEach(q => { const on = selKey && selKey.oid === r.oid && selKey.k === r.p && Math.abs(selKey.t - q.t) < eps; diamond(tX(q.t), cy, 7, on ? '#fff' : r.oid === 'cam' ? '#8fd3ff' : '#ff5c8a', on ? '#ff5c8a' : null); });
      } else if (r.k === 'audio' && peaks && abuf) {
        tx.fillStyle = 'rgba(92,255,176,0.55)';
        const st = P.audio.start || 0, tr = P.audio.trim || 0;
        for (let x = Math.max(NW, tX(st)); x < Math.min(TW, tX(P.dur)); x += 2) {
          const t = tT(x) - st + tr; if (t < 0 || t > abuf.duration) continue;
          const v = peaks[Math.min(peaks.length - 1, Math.floor((t / abuf.duration) * peaks.length))] * (P.audio.vol == null ? 1 : P.audio.vol);
          const hh = Math.max(1, Math.min(ROW - 8, v * (ROW - 8))); tx.fillRect(x, cy - hh / 2, 1.4, hh);
        }
      }
    });
    tx.restore();
    tx.fillStyle = '#0c1329'; tx.fillRect(0, RH, NW, TH - RH);
    tx.save(); tx.beginPath(); tx.rect(0, RH, NW, TH - RH); tx.clip();
    tlRows.forEach((r, i) => {
      const y = RH + i * ROW - tlScroll; if (y > TH || y + ROW < RH) return;
      const isSel = (r.k === 'obj' && r.o.id === sel) || (r.k === 'cam' && sel === 'cam');
      if (isSel) { tx.fillStyle = 'rgba(143,211,255,0.14)'; tx.fillRect(0, y, NW, ROW); tx.fillStyle = '#8fd3ff'; tx.fillRect(0, y + 4, 3, ROW - 8); }
      tx.font = (r.k === 'prop' ? '500 13px' : '600 13px') + ' "Exo 2", system-ui, sans-serif'; tx.textBaseline = 'middle'; tx.textAlign = 'left';
      tx.fillStyle = r.k === 'prop' ? '#93a0c8' : r.k === 'obj' && r.o.hidden ? '#5a6690' : r.k === 'cam' ? '#8fd3ff' : '#eef3ff';
      const lx = r.k === 'prop' ? 18 : 10, maxw = NW - lx - (r.k === 'obj' ? 30 : 6);
      let s = r.label; while (s.length > 1 && tx.measureText(s).width > maxw) s = s.slice(0, -1); if (s !== r.label) s = s.slice(0, -1) + '…';
      tx.fillText(s, lx, y + ROW / 2);
      if (r.k === 'obj') { tx.strokeStyle = r.o.hidden ? '#5a6690' : '#93a0c8'; tx.lineWidth = 1.5; const ex = NW - 16, ey = y + ROW / 2; tx.beginPath(); tx.ellipse(ex, ey, 7, 4.5, 0, 0, Math.PI * 2); tx.stroke(); tx.beginPath(); tx.arc(ex, ey, 1.8, 0, Math.PI * 2); tx.stroke(); if (r.o.hidden) { tx.beginPath(); tx.moveTo(ex - 8, ey + 6); tx.lineTo(ex + 8, ey - 6); tx.stroke(); } if (r.o.locked) { tx.fillStyle = '#ff5c8a'; tx.fillRect(NW - 30, ey - 1, 4, 4); } }
    });
    tx.restore();
    tx.fillStyle = '#1f2a4d'; tx.fillRect(NW - 1, RH, 1, TH - RH);
    tx.fillStyle = '#0c1329'; tx.fillRect(0, 0, TW, RH); tx.fillStyle = '#1f2a4d'; tx.fillRect(0, RH - 1, TW, 1);
    const steps = [1 / fps(), 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120];
    const major = steps.find(s => s * tlPPS >= 54) || 120, minor = major / (major >= 1 ? 4 : 5);
    tx.save(); tx.beginPath(); tx.rect(NW, 0, TW - NW, RH); tx.clip();
    tx.strokeStyle = '#3a4878'; tx.lineWidth = 1; tx.beginPath();
    const t0 = Math.floor(tlStart / minor) * minor;
    for (let t = t0; tX(t) < TW; t += minor) { if (t < -1e-6) continue; const x = Math.round(tX(t)) + 0.5, isM = Math.abs(t / major - Math.round(t / major)) < 1e-6; tx.moveTo(x, isM ? RH - 11 : RH - 5); tx.lineTo(x, RH - 1); }
    tx.stroke();
    tx.fillStyle = '#93a0c8'; tx.font = '500 12px "Exo 2", system-ui, sans-serif'; tx.textAlign = 'left'; tx.textBaseline = 'top';
    for (let t = Math.ceil(tlStart / major) * major; tX(t) < TW - 22; t += major) { if (t < -1e-6) continue; tx.fillText(major < 1 ? t.toFixed(major < 0.1 ? 2 : 1) : fmt(t).replace(/\.0$/, ''), tX(t) + 3, 3); }
    tx.restore();
    tx.fillStyle = '#93a0c8'; tx.font = '600 12px "Exo 2", system-ui, sans-serif'; tx.textAlign = 'center'; tx.textBaseline = 'middle'; tx.fillText(tlAuto ? 'весь ролик' : 'вписать', NW / 2, RH / 2);
    const xp = tX(T);
    if (xp >= NW - 1) {
      tx.fillStyle = '#ff5c8a'; tx.fillRect(Math.round(xp) - 1, RH - 2, 2, TH - RH + 2);
      tx.beginPath(); tx.moveTo(xp - 6, 0); tx.lineTo(xp + 6, 0); tx.lineTo(xp + 6, 10); tx.lineTo(xp, 16); tx.lineTo(xp - 6, 10); tx.closePath(); tx.fill();
    }
  }
  function keyHit(r, x) {
    if (!r) return null;
    let best = null, bd = 14;
    const test = (t, kind, extra) => { const d = Math.abs(tX(t) - x); if (d < bd) { bd = d; best = Object.assign({ t, kind }, extra); } };
    if (r.k === 'obj') { keyTimes(r.o).forEach(t => test(t, 'sum', { oid: r.o.id })); if (r.o.type === 'draw') (r.o.frames || []).forEach(f => test(f.t, 'frame', { oid: r.o.id, f })); }
    else if (r.k === 'cam') keyTimes(P.cam).forEach(t => test(t, 'sum', { oid: 'cam' }));
    else if (r.k === 'prop') (r.o.keys[r.p] || []).forEach(q => test(q.t, 'prop', { oid: r.oid, p: r.p }));
    return best;
  }
  const tp = new Map(); let TG = null;
  const tlPt = e => { const r = tlc.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  tlc.addEventListener('pointerdown', e => {
    e.preventDefault(); try { tlc.setPointerCapture(e.pointerId); } catch (err) { /* нет */ }
    const [x, y] = tlPt(e); tp.set(e.pointerId, { x, y });
    if (tp.size === 2) { const [a, b] = [...tp.values()]; TG = { kind: 'pinch', d0: Math.max(10, Math.abs(a.x - b.x)), pps0: tlPPS, tc: tT((a.x + b.x) / 2), sc0: tlScroll, y0: (a.y + b.y) / 2 }; tlAuto = false; return; }
    if (tp.size > 2) return;
    if (playing) pause();
    if (y < RH) { if (x < NW) { TG = { kind: 'fit' }; return; } TG = { kind: 'scrub' }; seek(tT(x)); return; }
    const ri = Math.floor((y - RH + tlScroll) / ROW), row = tlRows[ri];
    if (x < NW) { TG = { kind: 'name', row, sx: x, sy: y, sc0: tlScroll, moved: false }; return; }
    const kh = keyHit(row, x);
    if (kh) { TG = { kind: 'key', row, kh, sx: x, moved: false }; return; }
    TG = { kind: 'lane', row, sx: x, sy: y, sc0: tlScroll, dir: null };
  });
  tlc.addEventListener('pointermove', e => {
    const q = tp.get(e.pointerId); if (!q) return;
    const [x, y] = tlPt(e); q.x = x; q.y = y;
    if (!TG) return;
    if (TG.kind === 'pinch') {
      const v = [...tp.values()]; if (v.length < 2) return;
      const [a, b] = v, d = Math.max(10, Math.abs(a.x - b.x));
      tlPPS = clamp(TG.pps0 * d / TG.d0, 2, 3000); tlStart = Math.max(-0.5, TG.tc - ((a.x + b.x) / 2 - NW) / tlPPS);
      tlScroll = TG.sc0 - ((a.y + b.y) / 2 - TG.y0); tlDirty = true; return;
    }
    if (TG.kind === 'scrub') seek(tT(x));
    else if (TG.kind === 'name') { if (Math.abs(y - TG.sy) > 6) TG.moved = true; if (TG.moved) { tlScroll = TG.sc0 - (y - TG.sy); tlDirty = true; } }
    else if (TG.kind === 'key') { if (Math.abs(x - TG.sx) > 5) TG.moved = true; if (TG.moved) dragKey(TG, x); }
    else if (TG.kind === 'lane') {
      if (!TG.dir && Math.hypot(x - TG.sx, y - TG.sy) > 6) TG.dir = Math.abs(x - TG.sx) > Math.abs(y - TG.sy) ? 'h' : 'v';
      if (TG.dir === 'h') seek(tT(x)); else if (TG.dir === 'v') { tlScroll = TG.sc0 - (y - TG.sy); tlDirty = true; }
    }
  });
  function tlUp(e) {
    if (!tp.has(e.pointerId)) return;
    const [x] = tlPt(e); tp.delete(e.pointerId);
    if (!TG) return;
    if (TG.kind === 'pinch') { if (tp.size < 2) TG = tp.size ? { kind: 'dead' } : null; return; }
    if (TG.kind === 'fit') { tlAuto = true; tlFit(); }
    else if (TG.kind === 'name' && !TG.moved && TG.row) {
      const r = TG.row;
      if (r.k === 'obj' && TG.sx > NW - 34) { r.o.hidden = !r.o.hidden; commit(); hapt(); }
      else if (r.k === 'obj' || r.k === 'prop') select(r.k === 'prop' ? r.oid : r.o.id);
      else if (r.k === 'cam') select('cam');
      else if (r.k === 'audio') openSheet('sound');
    } else if (TG.kind === 'key') {
      if (!TG.moved) { const kh = TG.kh; if (kh.kind !== 'frame') { if (sel !== kh.oid) select(kh.oid); selKey = { oid: kh.oid, k: kh.kind === 'prop' ? kh.p : null, t: kh.t }; showCtx(); } else select(kh.oid); seek(kh.t); hapt(); }
      else commit();
    } else if (TG.kind === 'lane' && !TG.dir) {
      const r = TG.row;
      if (r && r.k === 'obj') select(r.o.id); else if (r && r.k === 'cam') select('cam'); else if (r && r.k === 'prop') select(r.oid);
      seek(tT(x));
    }
    if (!tp.size) TG = null;
    tlDirty = true;
  }
  tlc.addEventListener('pointerup', tlUp); tlc.addEventListener('pointercancel', tlUp);
  function dragKey(g, x) {
    const o = tgt(g.kh.oid); if (!o) return;
    const nt = clamp(snapT(tT(x)), 0, P.dur), ot = g.kh.t; if (Math.abs(nt - ot) < 1e-6) return;
    if (g.kh.kind === 'frame') { if ((o.frames || []).some(f => f !== g.kh.f && Math.abs(f.t - nt) < 1e-4)) return; g.kh.f.t = nt; o.frames.sort((a, b) => a.t - b.t); }
    else {
      const props = g.kh.kind === 'prop' ? [g.kh.p] : Object.keys(o.keys);
      props.forEach(k => { const i = keyAt(o, k, ot); if (i < 0) return; const ks = o.keys[k], j = keyAt(o, k, nt); const item = ks[i]; if (j >= 0 && j !== i) ks.splice(j, 1); item.t = nt; ks.sort((a, b) => a.t - b.t); });
      if (selKey) selKey.t = nt;
    }
    g.kh.t = nt; seek(nt); dirty = tlDirty = true;
  }
  (() => {
    const grip = $('#tlgrip'); let y0 = 0, h0 = 0, id = null;
    grip.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; y0 = e.clientY; h0 = tlEl.getBoundingClientRect().height; try { grip.setPointerCapture(id); } catch (err) { /* нет */ } });
    grip.addEventListener('pointermove', e => { if (e.pointerId !== id) return; S.tlh = Math.round(clamp(h0 - (e.clientY - y0), 84, innerHeight * 0.5)); document.documentElement.style.setProperty('--tlh', S.tlh + 'px'); });
    const end = e => { if (e.pointerId === id) { id = null; saveS(); } };
    grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  })();

  /* ---------- панели ---------- */
  const sheetName = () => (app.classList.contains('sheet-open') ? $('#sheet').dataset.name : '');
  const TITLES = { add: 'Добавить', props: 'Свойства', cam: 'Камера и вид кадра', sound: 'Звук', projects: 'Проекты', export: 'Готовое видео', templates: 'Новый проект' };
  function openSheet(name) {
    if (mode === 'draw') exitDraw();
    if (mode === 'rec') mode = 'edit';
    $('#sheet').dataset.name = name; app.classList.add('sheet-open');
    if (name === 'cam') { mode = 'cam'; select('cam'); } else if (mode === 'cam') mode = 'edit';
    buildSheet(name); sb.scrollTop = 0; tabsState(); hud(); dirty = true;
  }
  function closeSheet() {
    if (!app.classList.contains('sheet-open')) return;
    if (sheetName() === 'export' && EX && EX.running) { EX.cancel = true; }
    app.classList.remove('sheet-open'); $('#sheet').dataset.name = '';
    if (mode === 'cam') mode = 'edit';
    tabsState(); hud(); dirty = tlDirty = true;
  }
  function buildSheet(name) {
    $('#sheetTitle').textContent = name === 'props' ? (selObj() ? selObj().name : 'Слои') : TITLES[name] || '';
    if (name === 'add') buildAdd(); else if (name === 'props') buildProps(); else if (name === 'cam') buildCam(); else if (name === 'sound') buildSound();
    else if (name === 'projects') buildProjects(); else if (name === 'export') buildExport(); else if (name === 'templates') buildTemplates();
  }
  $('#sheetClose').onclick = closeSheet;
  (() => {
    const hd = $('#sheetHead'); let y0 = null;
    hd.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; });
    hd.addEventListener('pointermove', e => { if (y0 != null && e.clientY - y0 > 60) { y0 = null; closeSheet(); } });
    hd.addEventListener('pointerup', () => { y0 = null; }); hd.addEventListener('pointercancel', () => { y0 = null; });
  })();
  document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.tab;
    if (t === 'draw') { enterDraw(); return; }
    if (sheetName() === t) closeSheet(); else openSheet(t);
  }));

  /* --- общие строки свойств --- */
  const COLORS = ['#ffffff', '#8fd3ff', '#5fb8ff', '#3b2a8c', '#c2417a', '#ff5c8a', '#ff7a2a', '#ffd166', '#5cffb0', '#1f5fa8', '#e8c9a0', '#000000'];
  const toR = (sp, v) => (sp.log ? Math.round(1000 * Math.log(clamp(v, sp.min, sp.max) / sp.min) / Math.log(sp.max / sp.min)) : v);
  const fromR = (sp, r) => { if (!sp.log) return +r; const v = sp.min * Math.pow(sp.max / sp.min, r / 1000); return Math.round(v * 1000) / 1000; };
  function fmtV(sp, v) {
    if (sp.zero && !v) return sp.zero;
    if (sp.pct) return Math.round(v * 100) + '%';
    const d = sp.step >= 1 ? 0 : sp.step >= 0.1 ? 1 : 2;
    return (+v).toFixed(d) + (sp.u ? ' ' + sp.u : '');
  }
  function rangeAttrs(sp, v, i) {
    const min = sp.log ? 0 : sp.min, max = sp.log ? 1000 : sp.k === 'tin' || sp.k === 'tout' || sp.k === 'start' ? P.dur : sp.max, step = sp.log ? 1 : sp.step;
    const r = sp.t === 'pos' ? v[i] : toR(sp, v), p = clamp(((r - min) / (max - min || 1)) * 100, 0, 100);
    return `min="${min}" max="${max}" step="${step}" value="${r}" style="--p:${p}%"`;
  }
  function kbtn(o, sp) { return sp.a ? `<button class="kb" data-act="key" data-k="${sp.k}" data-s="${keyState(o, sp.k)}" aria-label="Ключ: ${esc(sp.l)}">${icon('key')}</button>` : ''; }
  function propRow(o, sp) {
    const v = getV(o, sp.k);
    if (sp.t === 'num') return `<div class="row" data-k="${sp.k}"><div class="rl"><span class="lbl">${esc(sp.l)}</span><button class="val" data-act="num" data-k="${sp.k}">${esc(fmtV(sp, v))}</button>${kbtn(o, sp)}</div><input type="range" data-k="${sp.k}" ${rangeAttrs(sp, v)} aria-label="${esc(sp.l)}">${sp.hint ? `<div class="hint2">${esc(sp.hint)}</div>` : ''}</div>`;
    if (sp.t === 'pos') {
      const lim = 3000, row = i => `<div class="rl"><span class="lbl">${i ? 'Вверх-вниз' : 'Влево-вправо'}</span><button class="val" data-act="num" data-k="pos" data-i="${i}">${Math.round(v[i])}</button>${i ? '<span class="kb" data-dis></span>' : kbtn(o, sp)}</div><input type="range" data-k="pos" data-i="${i}" min="${-lim}" max="${lim}" step="1" value="${v[i]}" style="--p:${((v[i] + lim) / (2 * lim)) * 100}%" aria-label="${i ? 'Y' : 'X'}">`;
      return `<div class="row" data-k="pos">${row(0)}${row(1)}</div>`;
    }
    if (sp.t === 'color') return `<div class="row" data-k="${sp.k}"><div class="rl"><span class="lbl">${esc(sp.l)}</span><input type="color" data-k="${sp.k}" value="${esc(v)}" aria-label="${esc(sp.l)}">${kbtn(o, sp)}</div><div class="colr">${COLORS.map(c => `<button class="sw" data-act="col" data-k="${sp.k}" data-v="${c}" style="background:${c}" aria-label="${c}" aria-pressed="${c === v}"></button>`).join('')}</div></div>`;
    if (sp.t === 'choice') {
      const isFont = sp.k === 'font';
      return `<div class="row" data-k="${sp.k}"><div class="rl"><span class="lbl">${esc(sp.l)}</span>${kbtn(o, sp)}</div><div class="chipsw">${sp.o.map(([k, l]) => `<button class="chip" data-act="choice" data-k="${sp.k}" data-v="${esc(k)}" aria-pressed="${k === v}"${isFont ? ` style="font-family:'${esc(k)}'"` : ''}>${esc(l)}</button>`).join('')}</div></div>`;
    }
    if (sp.t === 'bool') return `<div class="row" data-k="${sp.k}"><div class="rl"><span class="lbl">${esc(sp.l)}</span><label class="sw2"><input type="checkbox" data-k="${sp.k}" ${v ? 'checked' : ''} aria-label="${esc(sp.l)}"><span></span></label></div></div>`;
    if (sp.t === 'text') return `<div class="row" data-k="${sp.k}"><textarea data-k="${sp.k}" rows="${sp.k === 'text' && o.type === 'crawl' ? 6 : 2}" aria-label="${esc(sp.l)}" enterkeyhint="enter">${esc(v)}</textarea></div>`;
    return '';
  }
  let propsTarget = null, lastInput = { el: null, t: 0 };
  function rowsHTML(o, specs) { return specs.map(sp => propRow(o, sp)).join(''); }
  const KIND_COL = { terra: ['#3d8bfd', '#52c46a', '#ffffff'], mars: ['#e0603a', '#b8442a', '#fbe9df'], gas: ['#e7b47e', '#c27a4c', '#f6e3c6'], ice: ['#7fd6f5', '#a8e8fb', '#3f8fc7'], rock: ['#c9c6bd', '#a19d93', '#e3e0d8'], cloudy: ['#f0c27a', '#e2a24f', '#fbe1a8'], lava: ['#3b2b33', '#ff6a1f', '#ffd04a'], plain: ['#9b7bff', '#7b5ce0', '#ffffff'] };
  const BGS = [['#0b0e24', 'Тёмный космос'], ['#000000', 'Чёрный'], ['#1a1238', 'Фиолетовый'], ['#0d2a5c', 'Синий'], ['#3b1d4a', 'Сливовый'], ['#00b140', 'Зелёный для хромакея'], ['#ffffff', 'Белый']];
  const bgRow = inAdd => `<div class="row"><div class="rl"><span class="lbl">Цвет фона</span><input type="color" id="bg1" value="${esc(P.bg.c1)}" aria-label="Свой цвет фона"></div><div class="colr">${BGS.map(([c, l]) => `<button class="sw" data-act="bgcol" data-v="${c}" style="background:${c}" aria-label="${esc(l)}" aria-pressed="${c === P.bg.c1 && (!P.bg.c2 || P.bg.c2 === P.bg.c1)}"></button>`).join('')}</div><div class="hint2">Зелёный — если потом будешь вырезать фон в другом редакторе (хромакей).${inAdd ? ' Ниже — звёзды и своя картинка фоном.' : ' Звёзды и свою картинку фоном — «Добавить» → «Фон».'}</div></div>`;

  /* быстрые анимации от текущего времени */
  const notBg = o => !C.TYPES[o.type].bg;
  const hasFace = o => C.TYPES[o.type].hasFace && !!getV(o, 'face');
  const PRESETS = [
    { id: 'jump', l: 'Подпрыгнуть', ok: notBg, fn: o => { const p = getV(o, 'pos').slice(), h = Math.max(60, Math.min(220, objR(o) * 0.6)); setKey(o, 'pos', T, p, 'out'); setKey(o, 'pos', T + 0.28, [p[0], p[1] - h], 'in'); setKey(o, 'pos', T + 0.56, p); } },
    { id: 'shake', l: 'Трястись', ok: notBg, fn: o => { const p = getV(o, 'pos').slice(); for (let i = 0; i <= 8; i++) setKey(o, 'pos', T + i * 0.06, i === 8 ? p : [p[0] + (i % 2 ? 1 : -1) * 14 * (1 - i / 9), p[1]], 'linear'); } },
    { id: 'nod', l: 'Кивнуть', ok: notBg, fn: o => { const p = getV(o, 'pos').slice(); [[0, 0], [0.15, 22], [0.3, 0], [0.45, 16], [0.6, 0]].forEach(q => setKey(o, 'pos', T + q[0], [p[0], p[1] + q[1]])); } },
    { id: 'flip', l: 'Кувырок', ok: notBg, fn: o => { const r = getV(o, 'rot'); setKey(o, 'rot', T, r); setKey(o, 'rot', T + 0.7, r + 360); } },
    { id: 'turn', l: 'Развернуться', ok: notBg, fn: o => { stepKey(o, 'flipX', T, !getV(o, 'flipX')); } },
    { id: 'in', l: 'Появление', ok: () => true, fn: o => { const v = getV(o, 'opacity') || 1; setKey(o, 'opacity', T, 0, 'out'); setKey(o, 'opacity', T + 0.8, v); } },
    { id: 'out', l: 'Исчезание', ok: () => true, fn: o => { setKey(o, 'opacity', T, getV(o, 'opacity'), 'in'); setKey(o, 'opacity', T + 0.8, 0); } },
    { id: 'pop', l: 'Выпрыгивание', ok: notBg, fn: o => { const s = getV(o, 'scale'); setKey(o, 'scale', T, s * 0.15, 'back'); setKey(o, 'scale', T + 0.5, s); } },
    { id: 'fl', l: 'Влёт слева', ok: notBg, fn: o => flyIn(o, -1) },
    { id: 'fr', l: 'Влёт справа', ok: notBg, fn: o => flyIn(o, 1) },
    { id: 'up', l: 'Улёт вверх', ok: notBg, fn: o => { const p = getV(o, 'pos').slice(), FH = C.frameSize(P)[1]; setKey(o, 'pos', T, p, 'in'); setKey(o, 'pos', T + 1.2, [p[0], p[1] - FH]); } },
    { id: 'pulse', l: 'Пульс', ok: notBg, fn: o => { const s = getV(o, 'scale'); setKey(o, 'scale', T, s); setKey(o, 'scale', T + 0.3, s * 1.15); setKey(o, 'scale', T + 0.6, s); } },
    { id: 'wob', l: 'Покачивание', ok: notBg, fn: o => { const r = getV(o, 'rot'); [[0, r], [0.4, r + 8], [0.8, r - 8], [1.2, r]].forEach(q => setKey(o, 'rot', T + q[0], q[1])); } },
    { id: 'away', l: 'Улетает вдаль', ok: notBg, fn: o => { const s = getV(o, 'scale'); setKey(o, 'scale', T, s, 'in'); setKey(o, 'scale', T + 2, s * 0.05); setKey(o, 'opacity', T + 1.6, getV(o, 'opacity')); setKey(o, 'opacity', T + 2, 0); } },
    { id: 'type', l: 'Печать букв', ok: o => o.type === 'text' || o.type === 'bubble', fn: o => { const n = [...String(getV(o, 'text'))].length; setKey(o, 'reveal', T, 0, 'linear'); setKey(o, 'reveal', T + clamp(n * 0.045, 0.4, 4), 1); } },
    { id: 'drawon', l: 'Прорисовка', ok: o => o.type === 'draw', fn: o => { setKey(o, 'reveal', T, 0, 'linear'); setKey(o, 'reveal', T + 1.5, 1); } },
    { id: 'boomnow', l: 'Взрыв сейчас', ok: o => o.type === 'boom', fn: o => { o.props.start = snapT(T); } },
    { id: 'shoot', l: 'Выстрел сейчас', ok: o => o.type === 'laser', fn: o => { if (getV(o, 'mode') === 'bolts') o.props.start = snapT(T); else { setKey(o, 'reach', T, 0, 'out'); setKey(o, 'reach', T + 0.25, 1); setKey(o, 'power', T + 0.6, 1); setKey(o, 'power', T + 0.9, 0); } } },
    { id: 'jump2', l: 'Линии нарастают', ok: o => o.type === 'warp', fn: o => { setKey(o, 'power', T, 0, 'in'); setKey(o, 'power', T + 1, 1); } },
  ];
  const LOOKS = [['L', 'Влево', -1, 0], ['R', 'Вправо', 1, 0], ['U', 'Вверх', 0, -1], ['D', 'Вниз', 0, 1], ['C', 'На зрителя', 0, 0]];
  function lookAt(o, x, y) { for (const [k, v] of [['lookX', x], ['lookY', y]]) { if (T > 0.0001 || hasKeys(o, k)) { setKey(o, k, T, getV(o, k)); setKey(o, k, T + 0.25, v); } else o.props[k] = v; } dirty = tlDirty = true; }
  /* примерный радиус объекта в его собственных единицах, с учётом масштаба */
  function objR(o) { const env = C.mkEnv(P, T, { cw: 1, ch: 1, cx: 0, cy: 0, s: 1 }), b = C.frameBox(o, T, env); return b ? Math.max(b[2] - b[0], b[3] - b[1]) / 2 * (getV(o, 'scale') || 1) : 100; }
  /* «Сказать»: пузырь над героем на текущем кадре, хвостик к нему, рот двигается, пока печатаются буквы */
  function sayNow(o, text) {
    text = String(text || '').trim(); if (!text) { toast('Сначала напиши, что сказать'); return null; }
    const t = snapT(T), env = C.mkEnv(P, t, { cw: 1, ch: 1, cx: 0, cy: 0, s: 1 }), m = C.objM(P, o, t, env), c = [m[4], m[5]];
    const bx = C.frameBox(o, t, env), sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1, r = bx ? (Math.max(bx[2] - bx[0], bx[3] - bx[1]) / 2) * sc : 100;
    const [FW, FH] = C.frameSize(P);
    let sx = c[0] + (c[0] > 0 ? -1 : 1) * r * 0.35, sy = c[1] - r - 170;
    if (sy < -FH / 2 + 150) sy = c[1] + r + 170;
    sx = clamp(sx, -FW / 2 + 270, FW / 2 - 270); sy = clamp(sy, -FH / 2 + 130, FH / 2 - 130);
    const tmp = mk('bubble', {}), ps = C.parentSpace(P, tmp, t, Object.assign(env, { pc: new Map() })), inv = M.inv(ps), k = Math.sqrt(Math.abs(ps[0] * ps[3] - ps[1] * ps[2])) || 1;
    const w = inv ? M.ap(inv, sx, sy) : [sx, sy];
    const b = makeSay(o, t, text, [sx, sy], c, r, (q, kk, tt, v, e) => setKey(q, kk, tt, v, e), { pos: [Math.round(w[0]), Math.round(w[1])], scale: Math.round((1 / k) * 100) / 100 });
    if (b.props.tout > P.dur) b.props.tout = 0;
    P.objs.push(b);
    return b;
  }
  function flyIn(o, side) { const p = getV(o, 'pos').slice(), FW = C.frameSize(P)[0]; setKey(o, 'pos', T, [p[0] + side * FW, p[1]], 'out'); setKey(o, 'pos', T + 1.2, p); }

  function buildProps() {
    const o = selObj();
    if (!o) { buildLayers(); return; }
    propsTarget = o;
    const specs = C.TYPES[o.type].specs, isBg = !!C.TYPES[o.type].bg;
    const face = hasFace(o), fsp = specs.filter(s => s.g === 'face' && s.k !== 'emo');
    const txt = specs.find(s => s.t === 'text' && s.k === 'text');
    const look = specs.filter(s => !s.g && s !== txt), pos = specs.filter(s => s.g === 'pos'), mov = specs.filter(s => s.g === 'move'), tim = specs.filter(s => s.g === 'time');
    const others = P.objs.filter(x => x !== o && !C.TYPES[x.type].bg && !isDesc(x, o));
    let h = `<input class="tin" id="oName" value="${esc(o.name)}" maxlength="40" aria-label="Название объекта" enterkeyhint="done" autocomplete="off">
      ${txt ? `<div class="sec">Текст</div>${propRow(o, txt)}` : ''}
      <div class="acts">
        <button class="btn" data-act="dup">${icon('copy', 18)}Копия</button>
        <button class="btn" data-act="up">Выше</button>
        <button class="btn" data-act="down">Ниже</button>
        <button class="btn" data-act="hide">${o.hidden ? 'Показать' : 'Скрыть'}</button>
        <button class="btn" data-act="lock">${o.locked ? 'Открепить' : 'Закрепить'}</button>
        ${isBg ? '' : '<button class="btn" data-act="rec" style="color:var(--pink)">Записать движение</button>'}
        ${o.type === 'draw' ? '<button class="btn" data-act="drawmode">Рисовать</button>' : ''}
        ${o.type === 'image' ? '<button class="btn" data-act="rmbg">Убрать фон</button><button class="btn" data-act="cover">На весь кадр</button><button class="btn" data-act="reimg">Заменить</button>' : ''}
        ${o.type === 'video' ? '<button class="btn" data-act="cover">На весь кадр</button>' : ''}
        ${o.type === 'planet' ? `<button class="btn" data-act="ptex">Своя текстура</button>${o.asset ? '<button class="btn" data-act="unptex">Убрать текстуру</button>' : ''}` : ''}
        <button class="btn" data-act="clear">Убрать анимацию</button>
        <button class="btn dan" data-act="del">${icon('trash', 18)}Удалить</button>
      </div>
      ${face ? `<div class="sec" data-tt="Эмоция с ">Эмоция с ${fmt(T)}</div><div class="chipsw" id="emoChips">${C.EMOS.map(([k, l]) => `<button class="chip" data-act="emo" data-v="${k}" aria-pressed="${k === getV(o, 'emo')}">${esc(l)}</button>`).join('')}</div>
      <div class="sec">Сказать фразу</div><div class="row sayrow"><textarea id="sayTxt" rows="2" maxlength="200" placeholder="Например: Привет! Ты чего такой красный?" aria-label="Что сказать" enterkeyhint="done"></textarea><button class="btn pri" data-act="say" data-tt="Сказать с ">Сказать с ${fmt(T)}</button><div class="hint2">Появится облачко с текстом, а рот будет двигаться, пока печатаются буквы.</div></div>
      <div class="sec">Смотреть</div><div class="chipsw">${LOOKS.map(([k, l]) => `<button class="chip" data-act="look" data-v="${k}">${esc(l)}</button>`).join('')}</div>` : ''}
      <div class="sec" data-tt="Быстрая анимация с ">Быстрая анимация с ${fmt(T)}</div><div class="chipsw">${PRESETS.filter(p => p.ok(o)).map(p => `<button class="chip" data-act="preset" data-v="${p.id}">${esc(p.l)}</button>`).join('')}</div>`;
    if (look.length) h += `<div class="sec">Вид</div>${rowsHTML(o, look)}`;
    if (fsp.length) h += `<details class="grp"${face ? '' : ' open'}><summary>Лицо: настройки</summary>${rowsHTML(o, face ? fsp : fsp.filter(s => s.k === 'face'))}${face ? '<p class="note">«Рот: Под звук» шевелит губами под музыку или голос из вкладки «Звук». Эмоцию и рот можно менять в любой момент ролика — ставится ключ.</p>' : '<p class="note">Включи лицо — появятся глаза, рот и эмоции.</p>'}</details>`;
    if (pos.length) h += `<details class="grp" open><summary>Положение</summary>${rowsHTML(o, pos)}</details>`;
    if (mov.length) h += `<details class="grp"${getV(o, 'oR') > 0 || o.parent || getV(o, 'spin') ? ' open' : ''}><summary>Вращение, орбита, привязка</summary>
      <div class="row"><div class="rl"><span class="lbl">Привязать к</span></div><select class="tin" id="oParent" aria-label="Привязать к объекту"><option value="">ни к чему</option>${others.map(x => `<option value="${esc(x.id)}"${o.parent === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select><div class="hint2">Привязанный объект летит вместе с главным, а орбита крутится вокруг него.</div></div>
      ${rowsHTML(o, mov)}</details>`;
    h += `<details class="grp"><summary>Когда виден</summary>${rowsHTML(o, tim)}<div class="acts"><button class="btn" data-act="tin">Появится с ${fmt(T)}</button><button class="btn" data-act="tout">Исчезнет в ${fmt(T)}</button></div></details>`;
    if (o.type === 'planet') h += `<p class="note">Узор сразу ставит подходящие цвета — их можно поменять. «Своя текстура» натянет на планету любую картинку из Фото.</p>`;
    if (o.type === 'bubble') h += `<p class="note">Реплику с движением рта проще делать у героя: выбери его → «Сказать фразу». Хвостик поворачивается ползунком «Хвостик: куда».</p>`;
    if (o.type === 'image') h += `<p class="note">«Убрать фон» вырежет однотонный фон вокруг героя. Лицо можно включить в разделе «Лицо: настройки».</p>`;
    if (o.type === 'video') h += `<p class="note">Видео играет с момента «Появляется». Звук видео попадёт в ролик; громкость — ползунком выше.</p>`;
    if (o.type === 'boom') h += `<p class="note">Взрыв срабатывает во время «Когда». Нажми «Взрыв сейчас», чтобы он грянул в текущий момент.</p>`;
    if (o.type === 'text' || o.type === 'crawl') h += `<p class="note">Шрифты с кириллицей. Перенос строки — кнопкой ввода на клавиатуре.</p>`;
    sb.innerHTML = h;
  }
  function isDesc(x, o) { let q = x, g = 0; while (q && q.parent && g++ < 20) { if (q.parent === o.id) return true; q = P.objs.find(z => z.id === q.parent); } return false; }
  function buildLayers() {
    propsTarget = null;
    const items = P.objs.slice().reverse();
    sb.innerHTML = `<p class="note">Выбери объект на кадре или здесь. Верхний в списке рисуется поверх остальных.</p>
      <div class="plist">${items.map(o => `<button class="pitem" data-act="pick" data-v="${esc(o.id)}" style="grid-template-columns:minmax(0,1fr) auto;text-align:left"><span><b>${esc(o.name)}</b><small>${esc(C.TYPES[o.type].l)}${o.hidden ? ' · скрыт' : ''}${Object.keys(o.keys).length ? ' · анимирован' : ''}</small></span>${icon('next', 20)}</button>`).join('')}</div>
      <div class="acts"><button class="btn pri" data-act="goadd">${icon('plus', 18)}Добавить объект</button><button class="btn" data-act="pickcam">${icon('cam', 18)}Камера</button></div>`;
  }
  function buildCam() {
    propsTarget = P.cam;
    const cs = C.CAM.filter(s => s.g === 'cam'), ls = C.CAM.filter(s => s.g === 'look');
    const objs = P.objs.filter(o => !C.TYPES[o.type].bg);
    sb.innerHTML = `<p class="note">Пока открыта эта панель, пальцы двигают камеру: один — сдвиг, два — наезд и крен. Ключи камеры — голубые на плёнке.</p>
      <div class="sec">Пролёты с ${fmt(T)}</div>
      <div class="chipsw">${CAMP.map(p => `<button class="chip" data-act="camp" data-v="${p.id}">${esc(p.l)}</button>`).join('')}</div>
      <div class="row"><div class="rl"><span class="lbl">Камера следит за</span></div><select class="tin" id="camFollow" aria-label="Следить за объектом"><option value="">выбери объект</option>${objs.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select><div class="hint2">Ставит ключи камеры по всему ролику, чтобы объект был в центре.</div></div>
      <div class="sec">Камера</div>${rowsHTML(P.cam, cs)}
      <details class="grp" open><summary>Вид кадра</summary>${rowsHTML(P.cam, ls)}</details>
      <div class="acts"><button class="btn" data-act="camreset">Сбросить камеру</button></div>`;
  }
  const CAMP = [
    { id: 'in', l: 'Наезд', fn: () => { const z = getV(P.cam, 'zoom'); setKey(P.cam, 'zoom', T, z); setKey(P.cam, 'zoom', T + 3, z * 1.6); } },
    { id: 'out', l: 'Отъезд', fn: () => { const z = getV(P.cam, 'zoom'); setKey(P.cam, 'zoom', T, z); setKey(P.cam, 'zoom', T + 3, z / 1.6); } },
    { id: 'pr', l: 'Панорама вправо', fn: () => { const p = getV(P.cam, 'pos').slice(); setKey(P.cam, 'pos', T, p); setKey(P.cam, 'pos', T + 4, [p[0] + C.frameSize(P)[0] * 0.6, p[1]]); } },
    { id: 'pu', l: 'Панорама вверх', fn: () => { const p = getV(P.cam, 'pos').slice(); setKey(P.cam, 'pos', T, p); setKey(P.cam, 'pos', T + 4, [p[0], p[1] - C.frameSize(P)[1] * 0.5]); } },
    { id: 'roll', l: 'Крен', fn: () => { const r = getV(P.cam, 'rot'); setKey(P.cam, 'rot', T, r); setKey(P.cam, 'rot', T + 3, r + 12); } },
    { id: 'shake', l: 'Тряска', fn: () => { setKey(P.cam, 'shake', T, 0); setKey(P.cam, 'shake', T + 0.1, 0.9); setKey(P.cam, 'shake', T + 1.2, 0); } },
    { id: 'fo', l: 'В темноту', fn: () => { setKey(P.cam, 'fade', T, getV(P.cam, 'fade')); setKey(P.cam, 'fade', T + 1, 1); } },
    { id: 'fi', l: 'Из темноты', fn: () => { setKey(P.cam, 'fade', T, 1); setKey(P.cam, 'fade', T + 1, 0); } },
    { id: 'flash', l: 'Белая вспышка', fn: () => { setKey(P.cam, 'fadeColor', T, '#ffffff', 'step'); setKey(P.cam, 'fade', T, 0, 'out'); setKey(P.cam, 'fade', T + 0.08, 1, 'in'); setKey(P.cam, 'fade', T + 0.7, 0); } },
    { id: 'bars', l: 'Кинополосы', fn: () => { setKey(P.cam, 'bars', T, getV(P.cam, 'bars')); setKey(P.cam, 'bars', T + 0.8, getV(P.cam, 'bars') > 0.5 ? 0 : 1); } },
  ];
  function followObj(id) {
    const o = P.objs.find(x => x.id === id); if (!o) return;
    const dep = C.val(o, 'depth', 0) || 1, ks = [];
    for (let t = 0; t <= P.dur + 1e-6; t += 0.25) {
      const env = C.mkEnv(P, t, { cw: 1, ch: 1, cx: 0, cy: 0, s: 1 }); env.cam = { x: 0, y: 0, zoom: 1, rot: 0 };
      const m = C.objM(P, o, t, env); ks.push({ t: snapT(Math.min(t, P.dur)), v: [Math.round(m[4] * dep), Math.round(m[5] * dep)], e: 'linear' });
    }
    P.cam.keys.pos = ks; commit(); toast('Камера следит за «' + o.name + '»'); dirty = tlDirty = true;
  }
  function buildSound() {
    const a = P.audio;
    if (!a) {
      sb.innerHTML = `<p class="note">Музыка или озвучка ляжет под анимацию и попадёт в видео. Подойдёт MP3, M4A, WAV или видео — звук возьмём из него.</p>
        <button class="btn pri" data-act="aud" style="width:100%">${icon('note', 20)}Выбрать файл</button>
        <p class="note">Совет: в приложении «Файлы» лежит всё, что ты сохранял. Музыка из Apple Music защищена и сюда не загрузится.</p>`;
      return;
    }
    const sp = (k, l, min, max, step, v, u) => `<div class="row" data-k="${k}"><div class="rl"><span class="lbl">${l}</span><button class="val" data-act="anum" data-k="${k}">${(+v).toFixed(step >= 1 ? 0 : 2)}${u || ''}</button></div><input type="range" data-ak="${k}" min="${min}" max="${max}" step="${step}" value="${v}" style="--p:${((v - min) / (max - min)) * 100}%"></div>`;
    sb.innerHTML = `<div class="pitem" style="grid-template-columns:minmax(0,1fr)"><span><b>${esc(a.name)}</b><small>${abuf ? fmt(abuf.duration) : 'загрузка'} · волна видна на плёнке</small></span></div>
      ${sp('vol', 'Громкость', 0, 1.5, 0.01, a.vol == null ? 1 : a.vol)}
      ${sp('start', 'Начинается в ролике', 0, P.dur, 0.05, a.start || 0, ' с')}
      ${sp('trim', 'Пропустить начало файла', 0, abuf ? Math.max(0, abuf.duration - 0.5) : 60, 0.05, a.trim || 0, ' с')}
      <div class="acts"><button class="btn" data-act="afit">Длина ролика как у звука</button><button class="btn" data-act="aud">Заменить</button><button class="btn dan" data-act="adel">Убрать звук</button></div>
      <p class="note">Если звука не слышно, проверь беззвучный режим и громкость телефона.</p>`;
  }

  /* --- библиотека --- */
  const LIB = [
    ['Планеты', [
      ['Земля', 'planet', { kind: 'terra' }],
      ['Красная', 'planet', { kind: 'mars', c1: '#e0603a', c2: '#b8442a', c3: '#fbe9df', radius: 170, emo: 'smug' }],
      ['Полосатый гигант', 'planet', { kind: 'gas', c1: '#e7b47e', c2: '#c27a4c', c3: '#f6e3c6', radius: 300, rings: true, emo: 'sleep' }],
      ['Ледяная', 'planet', { kind: 'ice', c1: '#7fd6f5', c2: '#a8e8fb', c3: '#3f8fc7', radius: 180, emo: 'scared' }],
      ['Облачная', 'planet', { kind: 'cloudy', c1: '#f0c27a', c2: '#e2a24f', c3: '#fbe1a8', radius: 190, emo: 'happy' }],
      ['Лавовая', 'planet', { kind: 'lava', c1: '#3b2b33', c2: '#ff6a1f', c3: '#ffd04a', radius: 160, emo: 'angry' }],
      ['Луна', 'planet', { kind: 'rock', c1: '#c9c6bd', c2: '#a19d93', c3: '#e3e0d8', radius: 100, emo: 'calm' }],
      ['С кольцом', 'planet', { kind: 'plain', c1: '#46c7b0', c2: '#2f9c8a', c3: '#ffffff', radius: 170, rings: true, ringColor: '#ffd98a', emo: 'surprise' }],
      ['Однотонная', 'planet', { kind: 'plain', c1: '#9b7bff', c2: '#7b5ce0', c3: '#ffffff', radius: 170 }],
      ['Астероид', 'rock', {}],
      ['Поле астероидов', 'rocks', {}],
    ]],
    ['Звёзды', [
      ['Солнце', 'star', {}],
      ['Голубая звезда', 'star', { c1: '#bfe6ff', c2: '#3f8cff', c3: '#7cc0ff', radius: 140, emo: 'smug' }],
      ['Красный карлик', 'star', { c1: '#ff8a5c', c2: '#d8342a', c3: '#ff6a3d', radius: 80, emo: 'angry' }],
      ['Чёрная дыра', 'blackhole', {}],
      ['Комета', 'comet', {}],
      ['Галактика', 'galaxy', {}],
      ['Туманность', 'nebula', {}],
      ['Искорка', 'flare', {}],
    ]],
    ['Техника', [
      ['Ракета', 'ship', { model: 'rocket' }],
      ['Остроносый', 'ship', { model: 'arrow', c1: '#e9ecf5', c2: '#7a5cff', c3: '#6fd3ff', flame: '#6fd6ff' }],
      ['Тарелка', 'ship', { model: 'ufo', c1: '#c9d2e6', c2: '#5cffb0', c3: '#9ff3ff', thrust: 0 }],
      ['Спутник', 'ship', { model: 'satellite', c2: '#ffd23f', thrust: 0 }],
      ['Космонавт', 'astro', {}],
    ]],
    ['Реплики', [
      ['Реплика', 'bubble', {}],
      ['Мысли', 'bubble', { shape: 'think', text: 'Хм…', tail: 120, tailLen: 90 }],
      ['Крик', 'bubble', { shape: 'shout', text: 'А-А-А!', fill: '#ffe066' }],
      ['Табличка', 'bubble', { shape: 'box', text: 'Тем временем…', tailLen: 0 }],
      ['Заголовок', 'text', {}],
      ['Подпись', 'text', { text: 'Эпизод 1', font: 'Nunito', size: 56, style: 'shadow' }],
      ['Пиксельный', 'text', { text: 'ИГРА ОКОНЧЕНА', font: 'Press Start 2P', size: 40, color: '#5cffb0' }],
      ['Наклонные титры', 'crawl', { text: CRAWL }],
    ]],
    ['Эффекты', [
      ['Взрыв', 'boom', { kind: 'blast' }],
      ['Хлопок', 'boom', { kind: 'pop', size: 180, life: 0.6 }],
      ['Искры', 'boom', { kind: 'sparks' }],
      ['Ударная волна', 'boom', { kind: 'ring', size: 600, life: 1.4 }],
      ['Вспышка', 'boom', { kind: 'flash', life: 0.6 }],
      ['Линии скорости', 'warp', {}],
      ['Поток', 'warp', { mode: 'flow' }],
      ['Лазерный луч', 'laser', {}],
      ['Выстрелы', 'laser', { mode: 'bolts', color: '#5cffb0', width: 8 }],
    ]],
    ['Фон', [
      ['Звёзды', 'stars', {}],
      ['Редкие звёзды', 'stars', { density: 0.45, sparkle: 0.25 }],
      ['Картинка фоном', 'image', null, 'bg'],
    ]],
    ['Своё', [
      ['Картинка из Фото', 'image', null, 'img'],
      ['Видео', 'video', null, 'vid'],
      ['Рисунок пальцем', 'draw', null, 'draw'],
      ['Планета из картинки', 'planet', null, 'tex'],
      ['Лицо', 'face', {}],
      ['Круг', 'shape', {}],
      ['Звезда', 'shape', { kind: 'star', fill: '#ffd23f' }],
      ['Сердце', 'shape', { kind: 'heart', fill: '#ff4d6d' }],
      ['Прямоугольник', 'shape', { kind: 'rect', w: 320, h: 180, fill: '#6fd3ff' }],
    ]],
  ];
  const THUMBS = new Map();
  let libCat = 0, addTok = 0;
  async function buildAdd() {
    const tok = ++addTok, nm = LIB[libCat][0];
    let h = `<div class="cat">${LIB.map((c, i) => `<button class="chip" data-act="cat" data-v="${i}" aria-pressed="${i === libCat}">${esc(c[0])}</button>`).join('')}</div>`;
    if (nm === 'Фон') h += bgRow(true);
    h += `<div class="lib">${LIB[libCat][1].map((it, i) => `<button class="tile" data-act="addit" data-v="${i}"><i class="th" data-th="${libCat}-${i}"></i><span>${esc(it[0])}</span></button>`).join('')}</div>`;
    if (nm === 'Фон' || nm === 'Своё') {
      const L = await myLib(); if (tok !== addTok || sheetName() !== 'add') return;
      if (L.length) h += `<div class="sec">Мои картинки${nm === 'Фон' ? ' — нажми, чтобы сделать фоном' : ''}</div><div class="lib">${L.map(x => `<div class="tilew"><button class="tile" data-act="mylib" data-v="${esc(x.id)}" data-m="${nm === 'Фон' ? 'bg' : 'new'}"><i class="th mine" style="background-image:url(${/^data:image\//.test(x.thumb || '') ? x.thumb : ''})"></i><span>${esc(x.name)}</span></button><button class="tdel" data-act="mylibdel" data-v="${esc(x.id)}" aria-label="Убрать из моих картинок">${icon('x', 14)}</button></div>`).join('')}</div>`;
    }
    if (nm === 'Своё') h += `<p class="note">«Лицо» прилепится к выбранному объекту — например, к твоей картинке. Герой без фона: в «Фото» долго держи палец на герое → «Скопировать», затем вставь сюда:</p><div class="tin" id="pasteBox" contenteditable="true" role="textbox" aria-label="Вставить картинку" style="height:56px;display:flex;align-items:center;color:var(--mute)">Вставить картинку сюда</div>`;
    if (nm === 'Планеты') h += `<p class="note">Лицо, эмоции и реплики настраиваются в «Свойствах» после добавления.</p>`;
    sb.innerHTML = h;
    fillThumbs();
    const pb = $('#pasteBox');
    if (pb) { pb.addEventListener('paste', e => { e.preventDefault(); const f = [...((e.clipboardData && e.clipboardData.items) || [])].find(i => i.type.startsWith('image/')); if (f) { imgMode = { kind: 'new' }; importImage(f.getAsFile()); } else toast('В буфере нет картинки'); pb.blur(); }); pb.addEventListener('input', () => { pb.textContent = 'Вставить картинку сюда'; }); }
  }
  function fillThumbs() {
    const els = [...sb.querySelectorAll('[data-th]')];
    let i = 0;
    const next = () => {
      if (i >= els.length) return;
      const el = els[i++]; if (!el.isConnected) return;
      const key = el.dataset.th, [ci, ii] = key.split('-').map(Number), it = LIB[ci][1][ii];
      if (!THUMBS.has(key)) THUMBS.set(key, thumbFor(it));
      el.style.backgroundImage = `url(${THUMBS.get(key)})`;
      setTimeout(next, THUMBS.size > 40 ? 0 : 16);
    };
    next();
  }
  function iconThumb(x, flag) {
    x.fillStyle = '#141a3c'; x.fillRect(0, 0, 200, 200);
    x.strokeStyle = '#8fd3ff'; x.fillStyle = '#8fd3ff'; x.lineWidth = 7; x.lineCap = 'round'; x.lineJoin = 'round';
    const pic = (x0, y0, w, h) => { x.strokeRect(x0, y0, w, h); x.beginPath(); x.moveTo(x0 + w * 0.12, y0 + h * 0.86); x.lineTo(x0 + w * 0.42, y0 + h * 0.45); x.lineTo(x0 + w * 0.6, y0 + h * 0.68); x.lineTo(x0 + w * 0.72, y0 + h * 0.55); x.lineTo(x0 + w * 0.88, y0 + h * 0.86); x.stroke(); x.beginPath(); x.arc(x0 + w * 0.74, y0 + h * 0.28, Math.min(w, h) * 0.08, 0, Math.PI * 2); x.fill(); };
    if (flag === 'img') pic(46, 58, 108, 84);
    else if (flag === 'bg') { x.setLineDash([10, 10]); x.strokeRect(22, 34, 156, 132); x.setLineDash([]); pic(40, 52, 120, 96); }
    else if (flag === 'vid') { x.beginPath(); x.roundRect ? x.roundRect(40, 56, 120, 88, 14) : x.rect(40, 56, 120, 88); x.stroke(); x.beginPath(); x.moveTo(88, 80); x.lineTo(120, 100); x.lineTo(88, 120); x.closePath(); x.fill(); }
    else if (flag === 'draw') { x.beginPath(); x.moveTo(50, 140); x.bezierCurveTo(70, 60, 110, 160, 150, 60); x.stroke(); x.beginPath(); x.moveTo(140, 152); x.lineTo(156, 136); x.stroke(); }
    else if (flag === 'tex') { x.beginPath(); x.arc(100, 100, 62, 0, Math.PI * 2); x.stroke(); x.save(); x.beginPath(); x.arc(100, 100, 58, 0, Math.PI * 2); x.clip(); x.lineWidth = 6; pic(58, 66, 84, 68); x.restore(); }
  }
  function thumbFor(it) {
    const [, type, props, flag] = it;
    const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d');
    if (flag) { iconThumb(x, flag); return c.toDataURL('image/png'); }
    const pj = { aspect: '1:1', dur: 10, fps: 30, bg: { c1: '#141a3c', c2: '#141a3c' }, cam: { props: { vignette: 0, grain: 0 }, keys: {} }, objs: [] };
    let t = 2;
    const o = mk(type, Object.assign({}, props));
    if (type === 'boom') { o.props.start = 0; const k = o.props.kind; t = C.val(o, 'life', 0) * (k === 'flash' ? 0.15 : k === 'pop' ? 0.22 : k === 'ring' ? 0.4 : 0.3); }
    if (type === 'crawl') { o.props.scroll = 0.05; o.props.size = 60; }
    if (type === 'laser' && o.props.mode === 'bolts') t = 0.6;
    if (type === 'face') o.props.emo = 'happy';
    if (type === 'stars') { o.props.size = (o.props.size || 1) * 2.4; o.props.density = (o.props.density || 1) * 1.4; }
    pj.objs.push(o);
    const view = { cw: 200, ch: 200, cx: 100, cy: 100, s: 0.2, q: 1 };
    const env = C.mkEnv(pj, t, view), b = C.frameBox(o, t, env);
    if (b && !C.TYPES[type].bg) {
      const bw = b[2] - b[0], bh = b[3] - b[1], k = Math.min(840 / Math.max(1, bw), 840 / Math.max(1, bh), type === 'warp' || type === 'flare' ? 1 : 6);
      o.props.scale = k; o.props.pos = [-((b[0] + b[2]) / 2) * k, -((b[1] + b[3]) / 2) * k];
    }
    try { C.render(x, pj, t, view); } catch (e) { /* пусто */ }
    return c.toDataURL('image/jpeg', 0.85);
  }
  function camCenter(depth) { const c = C.camAt(P, T), d = depth || 1; return [Math.round(c.x / d), Math.round(c.y / d)]; }
  function addItem(it) {
    const [label, type, props, flag] = it;
    if (flag === 'img' || flag === 'bg' || flag === 'tex') { imgMode = { kind: flag === 'img' ? 'new' : flag === 'bg' ? 'bg' : 'newtex' }; $('#fImg').click(); return; }
    if (flag === 'vid') { $('#fVid').click(); return; }
    if (flag === 'draw') { closeSheet(); const o = drawObjSel(); if (o) select(null); enterDraw(); return; }
    const o = mk(type, Object.assign({}, props), { name: uniqueName(label) });
    const T0 = C.TYPES[type], cur = selObj();
    let msg = 'Добавлено: ' + o.name + '. Тяни пальцем, настройки — «Свойства»';
    if (!T0.bg && type !== 'flare') o.props.pos = camCenter(o.props.depth);
    if (type === 'boom' || type === 'laser') o.props.start = snapT(T);
    if (type === 'crawl') { setKey(o, 'scroll', T, 0, 'linear'); setKey(o, 'scroll', P.dur, 1); }
    if (type === 'bubble' && T > 0.05) { o.props.tin = snapT(T); setKey(o, 'scale', T, 0.2, 'back'); setKey(o, 'scale', T + 0.3, 1); }
    if (type === 'face' && cur && !C.TYPES[cur.type].bg && cur.type !== 'face') {
      o.parent = cur.id; o.props.pos = [0, 0]; o.props.size = Math.round(clamp((objR(cur) / (getV(cur, 'scale') || 1)) * 1.1, 30, 900));
      msg = 'Лицо прилеплено к «' + cur.name + '» и двигается вместе с ним';
    }
    if (T0.bg) P.objs.unshift(o);
    else if (type === 'nebula' || type === 'galaxy') { let i = 0; while (i < P.objs.length && (C.TYPES[P.objs[i].type].bg || ['nebula', 'galaxy'].includes(P.objs[i].type))) i++; P.objs.splice(i, 0, o); o.props.depth = o.props.depth || 5; }
    else P.objs.push(o);
    closeSheet(); select(o.id); commit(); hapt(); dirty = tlDirty = true;
    toast(msg, 2600);
  }

  /* --- картинки: свои герои, фон, текстура планеты --- */
  let imgMode = null;
  async function readImage(file, max) {
    const url = URL.createObjectURL(file);
    try {
      const im = await loadImg(url), k = Math.min(1, (max || 1600) / Math.max(im.width, im.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }
  function hasAlpha(c) {
    try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) return true; } catch (e) { return true; }
    return false;
  }
  async function importImage(file) {
    const md = imgMode || { kind: 'new' }; imgMode = null;
    if (!file) return;
    try {
      const c = await readImage(file, md.kind === 'bg' ? 2200 : 1600), alpha = /png|webp|gif/.test(file.type || 'image/png') && hasAlpha(c);
      const data = c.toDataURL(alpha ? 'image/png' : 'image/jpeg', 0.9), id = 'a' + uid();
      assets[id] = { kind: 'img', name: (file.name || 'картинка').replace(/\.[^.]+$/, '').slice(0, 40) || 'картинка', data }; ensureImg(id);
      placeImage(id, c.width, c.height, md);
      libAdd(id, c);
    } catch (e) { console.warn(e); toast('Не удалось открыть картинку'); }
  }
  function coverFrame(o, w, h) {
    const [FW, FH] = C.frameSize(P), k = Math.max(FW / w, FH / h) * 1.04;
    o.iw = Math.round(w * k); o.ih = Math.round(h * k); o.parent = null;
    ['pos', 'scale', 'rot', 'depth'].forEach(q => delete o.keys[q]);
    o.props.depth = 20; o.props.pos = camCenter(20); o.props.scale = 1; o.props.rot = 0;
  }
  function placeImage(id, w, h, md) {
    const kk = 420 / Math.max(w, h), iw = Math.round(w * kk), ih = Math.round(h * kk);
    let o = md.o && P.objs.includes(md.o) ? md.o : null, msg = 'Картинка добавлена. «Убрать фон» и лицо — в «Свойствах»';
    if (md.kind === 'replace' && o) {
      o.asset = id;
      if (o.props.depth === 20 && !o.parent) coverFrame(o, w, h);
      else { const k = Math.sqrt(((o.iw || iw) * (o.ih || ih)) / (iw * ih)); o.iw = Math.round(iw * k); o.ih = Math.round(ih * k); }
      msg = 'Картинка заменена';
    } else if (md.kind === 'tex' && o) { o.asset = id; msg = 'Картинка натянута на планету'; }
    else if (md.kind === 'newtex') { o = mk('planet', { pos: camCenter(), kind: 'plain', radius: 180 }, { asset: id, name: uniqueName('Планета') }); P.objs.push(o); msg = 'Планета из картинки готова. «Узор крутится» вращает её'; }
    else if (md.kind === 'bg') {
      o = mk('image', {}, { asset: id, name: uniqueName('Фон'), locked: true }); coverFrame(o, w, h); P.objs.unshift(o);
      msg = 'Фон готов и закреплён, чтобы не мешал. Двигать его — «Слои» → «Фон» → «Открепить»';
    } else { o = mk('image', { pos: camCenter() }, { asset: id, iw, ih, name: uniqueName('Картинка') }); P.objs.push(o); }
    if (o && !o.locked) select(o.id); else select(null);
    closeSheet(); commit(); dirty = tlDirty = true; toast(msg, 3200);
  }
  /* «Мои картинки»: всё, что ты загружал, можно снова вставить в любой проект */
  let MYLIB = null;
  async function myLib() { if (!MYLIB) { const v = await Store.get('mylib'); MYLIB = Array.isArray(v) ? v : []; } return MYLIB; }
  async function libAdd(id, c) {
    try {
      const L = await myLib(); if (L.some(x => x.id === id)) return;
      const t = document.createElement('canvas'), k = 160 / Math.max(c.width, c.height); t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k)); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      if (!savedLocal.has(id)) { await Store.set('a:' + id, assets[id]); savedLocal.add(id); }
      L.unshift({ id, name: assets[id].name, w: c.width, h: c.height, thumb: t.toDataURL('image/png') });
      L.splice(40);
      await Store.set('mylib', L);
    } catch (e) { /* не критично */ }
  }
  async function useLib(id, kind) {
    const L = await myLib(), it = L.find(x => x.id === id); if (!it) return;
    if (!assets[id]) { const a = await Store.get('a:' + id); if (!a) { toast('Картинка не найдена на этом устройстве'); MYLIB = L.filter(x => x.id !== id); await Store.set('mylib', MYLIB); buildAdd(); return; } assets[id] = a; savedLocal.add(id); }
    ensureImg(id); placeImage(id, it.w, it.h, { kind });
  }
  /* «Убрать фон»: однотонный фон вокруг героя становится прозрачным, картинка обрезается по герою */
  async function removeBg(o) {
    const im = C.img(o.asset); if (!im) { toast('Картинка ещё загружается'); return; }
    const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    let d; try { d = x.getImageData(0, 0, w, h); } catch (e) { toast('Не получилось прочитать картинку'); return; }
    const px = d.data, N = w * h, cnt = new Map(); let tr = 0, tot = 0;
    const visit = p => { const k = p * 4; tot++; if (px[k + 3] < 24) { tr++; return; } const key = ((px[k] >> 4) << 8) | ((px[k + 1] >> 4) << 4) | (px[k + 2] >> 4); const e = cnt.get(key) || [0, 0, 0, 0]; e[0]++; e[1] += px[k]; e[2] += px[k + 1]; e[3] += px[k + 2]; cnt.set(key, e); };
    for (let i = 0; i < w; i += 2) { visit(i); visit((h - 1) * w + i); }
    for (let j = 0; j < h; j += 2) { visit(j * w); visit(j * w + w - 1); }
    if (tr > tot * 0.6) { toast('У этой картинки фон уже прозрачный'); return; }
    let best = null; cnt.forEach(e => { if (!best || e[0] > best[0]) best = e; });
    const R = best[1] / best[0], G = best[2] / best[0], B = best[3] / best[0], tol = 58, tol2 = tol * tol;
    const dist2 = p => { const k = p * 4; if (px[k + 3] < 24) return 0; const a = px[k] - R, b = px[k + 1] - G, cc = px[k + 2] - B; return a * a + b * b + cc * cc; };
    const bg = new Uint8Array(N), st = new Int32Array(N); let sp = 0, removed = 0;
    const push = p => { if (!bg[p] && dist2(p) <= tol2) { bg[p] = 1; st[sp++] = p; } };
    for (let i = 0; i < w; i++) { push(i); push((h - 1) * w + i); }
    for (let j = 0; j < h; j++) { push(j * w); push(j * w + w - 1); }
    while (sp) { const p = st[--sp], xx = p % w; removed++; if (xx > 0) push(p - 1); if (xx < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < N - w) push(p + w); }
    if (removed < N * 0.01) { toast('Не нашёл однотонный фон вокруг героя'); return; }
    if (removed > N * 0.985) { toast('Фон не отделяется: картинка почти однотонная'); return; }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let p = 0; p < N; p++) {
      const k = p * 4;
      if (bg[p]) { px[k + 3] = 0; continue; }
      const xx = p % w, yy = (p - xx) / w;
      const edge = (xx > 0 && bg[p - 1]) || (xx < w - 1 && bg[p + 1]) || (yy > 0 && bg[p - w]) || (yy < h - 1 && bg[p + w]);
      if (edge) { const f = clamp((Math.sqrt(dist2(p)) - tol) / (tol * 1.5), 0.25, 1); px[k + 3] = Math.round(px[k + 3] * f); }
      if (px[k + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    }
    if (x1 < 0) { toast('После удаления фона ничего не осталось'); return; }
    x.putImageData(d, 0, 0);
    const pad = 2; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, out = document.createElement('canvas'); out.width = cw; out.height = ch; out.getContext('2d').drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
    const id = 'a' + uid(), old = assets[o.asset];
    assets[id] = { kind: 'img', name: ((old && old.name) || 'картинка') + ' без фона', data: out.toDataURL('image/png') }; ensureImg(id);
    const sx = (o.iw || w) / w, sy = (o.ih || h) / h, dx = (x0 + cw / 2 - w / 2) * sx, dy = (y0 + ch / 2 - h / 2) * sy;
    const env = C.mkEnv(P, T, Object.assign({}, VP)), m = C.objM(P, o, T, env), ps = C.parentSpace(P, o, T, env), inv = M.inv(ps);
    if (inv) { const a = M.ap(inv, ...M.ap(m, 0, 0)), b2 = M.ap(inv, ...M.ap(m, dx, dy)), ddx = b2[0] - a[0], ddy = b2[1] - a[1]; if (hasKeys(o, 'pos')) o.keys.pos.forEach(q => { q.v = [q.v[0] + ddx, q.v[1] + ddy]; }); else { const p0 = getV(o, 'pos'); o.props.pos = [Math.round(p0[0] + ddx), Math.round(p0[1] + ddy)]; } }
    o.asset = id; o.iw = Math.round(cw * sx); o.ih = Math.round(ch * sy);
    commit(); dirty = tlDirty = true; buildProps(); hapt(); toast('Фон убран. Вернуть — стрелкой назад', 2600);
    libAdd(id, out);
  }
  /* --- видео из «Фото» --- */
  async function importVideo(file) {
    if (!file) return;
    if (file.size > 400e6) { toast('Видео больше 400 МБ — обрежь его в «Фото»'); return; }
    toast('Открываю видео…', 5000);
    const id = 'v' + uid(); assets[id] = { kind: 'video', name: (file.name || 'видео').replace(/\.[^.]+$/, '').slice(0, 40), blob: file };
    ensureVid(id); const r = VID.get(id);
    const ok = r && (r.ready || await new Promise(res => { const tm = setTimeout(() => res(r.ready), 10000); r.el.addEventListener('loadeddata', () => { clearTimeout(tm); res(true); }, { once: true }); r.el.addEventListener('error', () => { clearTimeout(tm); res(false); }, { once: true }); }));
    if (!ok) { if (r) { URL.revokeObjectURL(r.url); VID.delete(id); } delete assets[id]; toast('Это видео не открывается. Попробуй MP4 или MOV', 3500); return; }
    const el = r.el, vw = el.videoWidth || 1280, vh = el.videoHeight || 720, [FW, FH] = C.frameSize(P), k = Math.min(FW / vw, FH / vh), t0 = snapT(T);
    const o = mk('video', { pos: camCenter(), tin: t0 }, { asset: id, iw: Math.round(vw * k), ih: Math.round(vh * k), name: uniqueName('Видео') });
    const len = isFinite(el.duration) ? el.duration : 0;
    let msg = 'Видео добавлено с ' + fmt(t0) + '. Герои и реплики — поверх него';
    if (len > 0) {
      if (t0 + len > P.dur + 0.05) { const nd = Math.min(600, Math.ceil((t0 + len) * 10) / 10); if (nd > P.dur) { P.dur = nd; msg += '. Ролик удлинён до ' + fmt(nd); } }
      else o.props.tout = Math.round((t0 + len) * 1000) / 1000;
    }
    let i = 0; while (i < P.objs.length && C.TYPES[P.objs[i].type].bg) i++;
    while (i < P.objs.length && P.objs[i].type === 'image' && P.objs[i].props.depth === 20) i++;
    P.objs.splice(i, 0, o);
    select(o.id); closeSheet(); commit(); afterLoad(); tlFit(); dirty = tlDirty = true; toast(msg, 3600);
  }
  $('#fImg').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importImage(f); else imgMode = null; });
  $('#fVid').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; importVideo(f); });
  $('#fAud').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 25e6) { toast('Файл больше 25 МБ — возьми покороче'); return; }
    toast('Читаю звук…', 3000);
    try {
      const buf = await f.arrayBuffer(), dec = await decodeAudio(buf.slice(0));
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
      const id = 'a' + uid(); assets[id] = { kind: 'audio', name: f.name, data };
      P.audio = { id, name: f.name.replace(/\.[^.]+$/, ''), start: 0, trim: 0, vol: 1 };
      abuf = dec; abufId = id; peaks = makePeaks(dec); aenv = makeEnv(dec);
      commit(); tlDirty = true; if (sheetName() === 'sound') buildSound();
      toast('Звук добавлен: ' + fmt(dec.duration));
    } catch (err) { toast('Этот файл не читается. Попробуй MP3 или M4A'); }
  });

  /* --- проекты --- */
  async function buildProjects() {
    const aspects = [['9:16', 'Вертикальное'], ['16:9', 'YouTube'], ['1:1', 'Квадрат'], ['4:5', 'Пост'], ['21:9', 'Кино']];
    sb.innerHTML = `<div class="acts"><button class="btn pri" data-act="newp">${icon('plus', 18)}Новый проект</button><button class="btn" data-act="dupp">${icon('copy', 18)}Копия</button><button class="btn" data-act="savep">Файл проекта</button><button class="btn" data-act="openp">Открыть файл</button></div>
      <div class="sec">Этот проект</div>
      <div class="row"><input class="tin" id="pjName" value="${esc(P.name)}" maxlength="60" aria-label="Название проекта" enterkeyhint="done"></div>
      <div class="row"><div class="rl"><span class="lbl">Формат кадра</span></div><div class="chipsw">${aspects.map(([k, l]) => `<button class="chip" data-act="aspect" data-v="${k}" aria-pressed="${P.aspect === k}">${k} ${l}</button>`).join('')}</div></div>
      <div class="row"><div class="rl"><span class="lbl">Длительность</span><button class="val" data-act="durnum">${P.dur} с</button></div><input type="range" id="pjDur" min="1" max="180" step="1" value="${P.dur}" style="--p:${(P.dur - 1) / 179 * 100}%" aria-label="Длительность"></div>
      <div class="row"><div class="rl"><span class="lbl">Кадров в секунду</span></div><div class="chipsw">${[12, 24, 30, 60].map(f => `<button class="chip" data-act="fps" data-v="${f}" aria-pressed="${P.fps === f}">${f}${f === 12 ? ' рисовка' : f === 24 ? ' кино' : ''}</button>`).join('')}</div></div>
      ${bgRow()}
      <div class="sec">Мои проекты</div><div class="plist" id="plist"><p class="note">Загрузка…</p></div>
      <div class="sec">Приложение</div>
      ${sw('autoKey', 'Автоключи при перемещении', 'Сдвинул объект в другом времени — появилось движение')}
      ${sw('loop', 'Повторять при просмотре')}
      ${sw('haptics', 'Лёгкая вибрация')}
      <div class="row"><div class="rl"><span class="lbl">Качество предпросмотра</span></div><div class="chipsw">${[['eco', 'Экономно'], ['norm', 'Обычное'], ['max', 'Максимум']].map(([k, l]) => `<button class="chip" data-act="qual" data-v="${k}" aria-pressed="${S.quality === k}">${l}</button>`).join('')}</div><div class="hint2">На видео не влияет. «Экономно» бережёт батарею.</div></div>
      <div class="acts"><button class="btn" data-act="showhint">Показать подсказку</button></div>
      <p class="note">Проекты сохраняются сами, на этом устройстве и в Claude (если ты вошёл). «Файл проекта» — запасная копия, его можно открыть на любом устройстве.</p>`;
    fillProjList();
  }
  const sw = (k, l, h) => `<div class="row"><div class="rl"><span class="lbl">${esc(l)}</span><label class="sw2"><input type="checkbox" data-s="${k}" ${S[k] ? 'checked' : ''} aria-label="${esc(l)}"><span></span></label></div>${h ? `<div class="hint2">${esc(h)}</div>` : ''}</div>`;
  async function allMetas() {
    const local = (await Store.get('index')) || [], map = new Map();
    local.forEach(m => map.set(m.id, Object.assign({ src: 'dev' }, m)));
    cloudMetas.forEach(m => { const l = map.get(m.id); if (!l || (m.updated || 0) > (l.updated || 0)) map.set(m.id, Object.assign({ src: 'cloud' }, m)); else l.cloud = true; });
    return [...map.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  }
  async function fillProjList() {
    const el = $('#plist'); if (!el) return;
    const list = await allMetas();
    if (!list.length) { el.innerHTML = '<p class="note">Пока только этот проект.</p>'; return; }
    const when = ts => { const d = new Date(ts), n = new Date(); const hm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? 'сегодня ' + hm : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) + ' ' + hm; };
    el.innerHTML = list.map(m => `<div class="pitem${m.id === P.id ? ' cur' : ''}"><button class="th" data-act="openid" data-v="${esc(m.id)}" aria-label="Открыть" style="background-image:url(${/^data:image\//.test(m.thumb || '') ? m.thumb : ''})"></button><button data-act="openid" data-v="${esc(m.id)}" style="text-align:left"><b>${esc(m.name)}</b><small>${esc(m.aspect || '')} · ${m.dur || '?'} с · ${m.updated ? when(m.updated) : ''}</small></button><button class="ib" data-act="pmenu" data-v="${esc(m.id)}" aria-label="Ещё">⋯</button></div>`).join('');
  }
  function buildTemplates() {
    sb.innerHTML = `<p class="note">Начни с готовой сцены — всё в ней можно менять.</p><div class="tpls">${TEMPLATES.map((t, i) => `<button class="tile tpl" data-act="tpl" data-v="${i}"><i class="th" data-tp="${i}"></i><span>${esc(t.name)}</span><small style="color:var(--mute);font-weight:500">${esc(t.note)}</small></button>`).join('')}</div>`;
    let i = 0; const els = [...sb.querySelectorAll('[data-tp]')];
    const next = () => {
      if (i >= els.length) return; const el = els[i++]; if (!el.isConnected) return;
      const k = 'tpl' + el.dataset.tp;
      if (!THUMBS.has(k)) { const p = TEMPLATES[+el.dataset.tp].make(), c = document.createElement('canvas'), [FW, FH] = C.frameSize(p), s = 240 / FW; c.width = 240; c.height = 150; const tp = TEMPLATES[+el.dataset.tp]; C.render(c.getContext('2d'), p, tp.thumbT != null ? tp.thumbT : p.dur * 0.45, { cw: 240, ch: 150, cx: 120, cy: 75, s: Math.max(s, 150 / FH), q: 1 }); THUMBS.set(k, c.toDataURL('image/jpeg', 0.8)); }
      el.style.backgroundImage = `url(${THUMBS.get(k)})`; setTimeout(next, 20);
    };
    next();
  }
  async function openProject(id) {
    await saveNow();
    let json = await Store.get('p:' + id);
    const cm = cloudMetas.find(m => m.id === id), lm = ((await Store.get('index')) || []).find(m => m.id === id);
    if (cm && (!lm || (cm.updated || 0) > (lm.updated || 0) || !json)) { setStatus('busy', 'загрузка из облака'); const r = await Cloud.loadProject(id); if (r) json = r.json; }
    if (!json) { toast('Не удалось открыть проект'); return; }
    try { P = JSON.parse(json); } catch (e) { toast('Файл проекта повреждён'); return; }
    await loadAssetsFor(P); resetAfterOpen(); closeSheet(); toast('Открыт: ' + P.name);
  }
  function resetAfterOpen() {
    fixProject(P);
    T = 0; sel = null; selKey = null; playing = false; audioStop(); mode = 'edit'; app.classList.remove('drawing');
    hist.u.length = 0; hist.r.length = 0; snap = JSON.stringify(P); view = { z: 1, x: 0, y: 0 }; tlAuto = true; tlScroll = 0;
    S.lastId = P.id; saveS(); abuf = null; abufId = null; peaks = null; aenv = null;
    afterLoad(); tlFit(); updPlay();
  }
  function fixProject(p) {
    p.objs = (p.objs || []).filter(o => o && C.TYPES[o.type]); p.objs.forEach(o => { o.props = o.props || {}; o.keys = o.keys || {}; o.id = o.id || uid(); o.name = o.name || C.TYPES[o.type].l; });
    p.cam = p.cam || { props: {}, keys: {} }; p.cam.props = p.cam.props || {}; p.cam.keys = p.cam.keys || {};
    p.bg = p.bg || { c1: C.BG0.c1, c2: C.BG0.c2 };
    p.objs.forEach(o => { if (o.props.flip != null) { o.props.flipX = !!o.props.flip; delete o.props.flip; } }); p.fps = p.fps || 30; p.dur = clamp(+p.dur || 10, 1, 600); p.aspect = p.aspect || '9:16'; p.name = p.name || 'Проект';
  }
  async function newFromTemplate(i) { await saveNow(); P = TEMPLATES[i].make(); resetAfterOpen(); closeSheet(); markChanged(); toast('Новый проект: ' + P.name); }
  async function deleteProject(id) {
    const list = await allMetas(), m = list.find(x => x.id === id);
    if (!(await confirmBox('Удалить проект?', '«' + (m ? m.name : '') + '» исчезнет с этого устройства и из облака.'))) return;
    await Store.del('p:' + id); const idx = ((await Store.get('index')) || []).filter(x => x.id !== id); await Store.set('index', idx);
    cloudMetas = cloudMetas.filter(x => x.id !== id); Cloud.delProject(id);
    if (id === P.id) { const rest = (await allMetas()).filter(x => x.id !== id); if (rest.length) await openProject(rest[0].id); else { P = TEMPLATES.find(x => x.empty).make(); resetAfterOpen(); markChanged(); } }
    fillProjList(); toast('Проект удалён');
  }
  async function exportProjectFile() {
    const used = {}; let vids = 0; usedAssets(P).forEach(id => { if (assets[id].kind === 'video') vids++; else used[id] = assets[id]; });
    if (vids) toast('Видео в файл проекта не входят — они хранятся только на этом устройстве', 4000);
    const blob = new Blob([JSON.stringify({ cosmostudio: 1, project: P, assets: used })], { type: 'application/json' });
    await saveFile(blob, safeName(P.name) + '.json');
  }
  $('#fProj').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text()), p = d.project || d;
      if (!p || !Array.isArray(p.objs)) throw new Error('bad');
      await saveNow();
      Object.entries(d.assets || {}).forEach(([k, v]) => { if (v && typeof v.data === 'string' && /^data:(image|audio|video)\//.test(v.data)) assets[k] = v; });
      p.id = uid(); P = p; resetAfterOpen(); closeSheet(); markChanged(); P.objs.forEach(o => o.asset && ensureMedia(o.asset)); toast('Проект открыт: ' + P.name);
    } catch (err) { toast('Это не файл проекта Космостудии'); }
  });
  const safeName = s => (String(s || 'kosmos').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'kosmos');

  /* --- клики в панели --- */
  sb.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, v = b.dataset.v, o = propsTarget;
    switch (act) {
      case 'key': toggleKey(o, b.dataset.k); break;
      case 'num': {
        const k = b.dataset.k, sp = C.specOf(o, k), i = b.dataset.i, cur = getV(o, k);
        const r = await promptBox(sp.l + (i === '1' ? ' (Y)' : i === '0' ? ' (X)' : ''), String(i != null ? Math.round(cur[+i]) : sp.pct ? Math.round(cur * 100) : cur), 'Готово');
        if (r == null) break;
        let n = parseFloat(String(r).replace(',', '.')); if (!isFinite(n)) break;
        if (sp.pct) n /= 100;
        if (sp.t === 'pos') { const p = cur.slice(); p[+i] = n; setVal(o, k, p); } else setVal(o, k, clamp(n, sp.min, sp.k === 'tin' || sp.k === 'tout' ? P.dur : sp.max));
        commit(); refreshProps(); break;
      }
      case 'col': setVal(o, b.dataset.k, v); commit(); refreshProps(); break;
      case 'choice': {
        const k = b.dataset.k, sp = C.specOf(o, k);
        if (sp && sp.a && (hasKeys(o, k) || T > 0.0001)) stepKey(o, k, T, v); else setVal(o, k, v);
        if (o.type === 'planet' && k === 'kind' && KIND_COL[v]) { const c = KIND_COL[v]; ['c1', 'c2', 'c3'].forEach((q, j) => { if (!hasKeys(o, q)) o.props[q] = c[j]; }); if (o.asset) delete o.asset; }
        commit(); if (sp && sp.t === 'choice' && k !== 'kind' && k !== 'model' && k !== 'mode' && k !== 'shape') { refreshProps(); dirty = tlDirty = true; } else buildSheet('props'); break;
      }
      case 'emo': { if (T > 0.0001 || hasKeys(o, 'emo')) stepKey(o, 'emo', T, v); else o.props.emo = v; commit(); refreshProps(); dirty = tlDirty = true; hapt(); break; }
      case 'look': { const L = LOOKS.find(q => q[0] === v); if (L) { lookAt(o, L[2], L[3]); commit(); refreshProps(); hapt(); } break; }
      case 'say': { const ta = $('#sayTxt'), nb = sayNow(o, ta ? ta.value : ''); if (nb) { if (ta) ta.value = ''; commit(); dirty = tlDirty = true; hapt(); toast('Реплика добавлена с ' + fmt(T) + '. Нажми ▶, чтобы посмотреть', 2800); } break; }
      case 'rmbg': removeBg(o); break;
      case 'cover': { coverFrame(o, o.iw || 200, o.ih || 200); const i = P.objs.indexOf(o); if (o.type === 'image' && i > 0) { P.objs.splice(i, 1); P.objs.unshift(o); } commit(); dirty = tlDirty = true; buildProps(); toast(o.type === 'image' ? 'Картинка растянута на весь кадр и стала фоном' : 'Видео растянуто на весь кадр'); break; }
      case 'ptex': imgMode = { kind: 'tex', o }; $('#fImg').click(); break;
      case 'unptex': delete o.asset; commit(); buildProps(); dirty = true; break;
      case 'bgcol': { P.bg.c1 = P.bg.c2 = v; commit(); dirty = true; sb.querySelectorAll('[data-act=bgcol]').forEach(q => q.setAttribute('aria-pressed', q.dataset.v === v)); const ci = $('#bg1'); if (ci) ci.value = v; hapt(); break; }
      case 'mylib': useLib(v, b.dataset.m === 'bg' ? 'bg' : 'new'); break;
      case 'mylibdel': { const L = await myLib(); MYLIB = L.filter(x => x.id !== v); await Store.set('mylib', MYLIB); buildAdd(); toast('Убрано из «Моих картинок»'); break; }
      case 'dup': duplicate(o); break;
      case 'up': moveLayer(o, 1); break;
      case 'down': moveLayer(o, -1); break;
      case 'hide': o.hidden = !o.hidden; commit(); buildProps(); dirty = tlDirty = true; break;
      case 'lock': o.locked = !o.locked; commit(); buildProps(); dirty = true; break;
      case 'del': removeObj(o); buildSheet('props'); break;
      case 'clear': if (await confirmBox('Убрать анимацию?', 'Все ключи объекта удалятся, он застынет в текущем виде.', 'Убрать')) { for (const k in o.keys) { o.props[k] = clone(getV(o, k)); } o.keys = {}; commit(); buildProps(); dirty = tlDirty = true; } break;
      case 'rec': closeSheet(); mode = 'rec'; hud(); toast('Нажми на объект и веди пальцем'); break;
      case 'drawmode': enterDraw(); break;
      case 'reimg': imgMode = { kind: 'replace', o }; $('#fImg').click(); break;
      case 'tin': o.props.tin = snapT(T); commit(); buildProps(); tlDirty = dirty = true; break;
      case 'tout': o.props.tout = snapT(T) || 0; commit(); buildProps(); tlDirty = dirty = true; break;
      case 'preset': { const p = PRESETS.find(x => x.id === v); if (p) { p.fn(o); commit(); hapt(); toast(p.l + ': готово'); play(); } break; }
      case 'pick': select(v); buildSheet('props'); break;
      case 'goadd': openSheet('add'); break;
      case 'pickcam': openSheet('cam'); break;
      case 'camp': { const p = CAMP.find(x => x.id === v); if (p) { p.fn(); commit(); hapt(); refreshProps(); toast(p.l + ': готово'); } break; }
      case 'camreset': P.cam.keys = {}; P.cam.props = { vignette: getV(P.cam, 'vignette'), grain: getV(P.cam, 'grain') }; commit(); buildCam(); dirty = tlDirty = true; break;
      case 'cat': libCat = +v; buildAdd(); break;
      case 'addit': addItem(LIB[libCat][1][+v]); break;
      case 'aud': $('#fAud').click(); break;
      case 'anum': { const k = b.dataset.k, r = await promptBox(k === 'vol' ? 'Громкость' : 'Секунды', String(P.audio[k] == null ? (k === 'vol' ? 1 : 0) : P.audio[k])); if (r != null) { const n = parseFloat(r.replace(',', '.')); if (isFinite(n)) { P.audio[k] = Math.max(0, n); commit(); buildSound(); } } break; }
      case 'afit': if (abuf) { P.dur = Math.min(600, Math.max(1, Math.ceil((abuf.duration - (P.audio.trim || 0) + (P.audio.start || 0)) * 10) / 10)); commit(); afterLoad(); tlFit(); toast('Длина ролика: ' + fmt(P.dur)); } break;
      case 'adel': P.audio = null; abuf = null; abufId = null; peaks = null; aenv = null; audioStop(); commit(); buildSound(); tlDirty = true; break;
      case 'newp': openSheet('templates'); break;
      case 'tpl': newFromTemplate(+v); break;
      case 'dupp': { await saveNow(); const c = clone(P); c.id = uid(); c.name = P.name + ' (копия)'; P = c; resetAfterOpen(); markChanged(); closeSheet(); toast('Создана копия проекта'); break; }
      case 'savep': exportProjectFile(); break;
      case 'openp': $('#fProj').click(); break;
      case 'aspect': P.aspect = v; commit(); buildProjects(); fitView(); break;
      case 'fps': P.fps = +v; commit(); buildProjects(); updTime(); break;
      case 'durnum': { const r = await promptBox('Длительность, секунд', String(P.dur)); if (r != null) { const n = parseFloat(r.replace(',', '.')); if (isFinite(n)) { P.dur = clamp(Math.round(n * 10) / 10, 1, 600); commit(); afterLoad(); tlFit(); } } break; }
      case 'qual': S.quality = v; saveS(); resize(); tlResize(); buildProjects(); break;
      case 'showhint': S.hint = true; saveS(); closeSheet(); $('#hint').hidden = false; break;
      case 'openid': if (v !== P.id) openProject(v); else closeSheet(); break;
      case 'pmenu': { const r = b.getBoundingClientRect(); popMenu(r.left, r.top, [{ label: 'Переименовать', fn: async () => { const m = (await allMetas()).find(x => x.id === v); const n = await promptBox('Название', m ? m.name : ''); if (n) { if (v === P.id) { P.name = n; commit(); $('#pName').textContent = n; } else { const json = await Store.get('p:' + v); if (json) { const p = JSON.parse(json); p.name = n; await Store.set('p:' + v, JSON.stringify(p)); const idx = (await Store.get('index')) || []; const it = idx.find(x => x.id === v); if (it) { it.name = n; await Store.set('index', idx); } } } fillProjList(); } } }, { label: 'Удалить', dan: true, icon: 'trash', fn: () => deleteProject(v) }]); break; }
      case 'exp': runExport(); break;
      case 'expcancel': if (EX) EX.cancel = true; break;
      case 'expsave': if (EX && EX.blob) saveFile(EX.blob, EX.name); break;
      case 'png': savePNG(); break;
      case 'res': S.res = +v; saveS(); buildExport(); break;
      case 'br': S.br = v; saveS(); buildExport(); break;
      default:
    }
  });
  sb.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'oName' && propsTarget) { propsTarget.name = t.value || C.TYPES[propsTarget.type].l; $('#sheetTitle').textContent = propsTarget.name; tlDirty = true; return; }
    if (t.id === 'pjName') { P.name = t.value || 'Проект'; $('#pName').textContent = P.name; return; }
    if (t.id === 'pjDur') { P.dur = +t.value; t.style.setProperty('--p', ((P.dur - 1) / 179) * 100 + '%'); const vb = t.parentElement.querySelector('.val'); if (vb) vb.textContent = P.dur + ' с'; if (T > P.dur) T = P.dur; tlFit(); updTime(); dirty = tlDirty = true; return; }
    if (t.id === 'bg1') { P.bg.c1 = P.bg.c2 = t.value; dirty = true; sb.querySelectorAll('[data-act=bgcol]').forEach(q => q.setAttribute('aria-pressed', 'false')); return; }
    if (t.dataset.s) { S[t.dataset.s] = t.checked; saveS(); if (t.dataset.s === 'autoKey') updAuto(); return; }
    if (t.dataset.ak) { const k = t.dataset.ak; P.audio[k] = +t.value; t.style.setProperty('--p', ((+t.value - +t.min) / (+t.max - +t.min)) * 100 + '%'); const vb = t.parentElement.querySelector('.val'); if (vb) vb.textContent = (+t.value).toFixed(2) + (k === 'vol' ? '' : ' с'); if (asrc && asrc.g && k === 'vol') asrc.g.gain.value = +t.value; tlDirty = true; return; }
    const k = t.dataset.k; if (!k || !propsTarget) return;
    const o = propsTarget, sp = C.specOf(o, k); if (!sp) return;
    if (t.type === 'range') {
      fastUntil = performance.now() + 350; lastInput = { el: t, t: performance.now() };
      let v = fromR(sp, +t.value);
      if (sp.t === 'pos') { const cur = getV(o, 'pos').slice(); cur[+t.dataset.i] = v; v = cur; }
      setVal(o, k, v); updRow(t.closest('.row'), o, sp);
    } else if (t.type === 'color') setVal(o, k, t.value);
    else if (t.type === 'checkbox') { setVal(o, k, t.checked); commit(); if (k === 'face') buildProps(); }
    else if (t.tagName === 'TEXTAREA') { o.props[k] = t.value; dirty = true; }
  });
  sb.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'oParent' && propsTarget) {
      const o = propsTarget, np = t.value || null;
      const env = lastEnv, m = C.objM(P, o, T, env), org = [m[4], m[5]];
      o.parent = np;
      const ps = C.parentSpace(P, o, T, C.mkEnv(P, T, Object.assign({}, VP))), inv = M.inv(ps);
      if (inv && !hasKeys(o, 'pos')) { const w = M.ap(inv, org[0], org[1]); o.props.pos = [Math.round(w[0]), Math.round(w[1])]; }
      commit(); dirty = tlDirty = true; toast(np ? 'Привязан' : 'Отвязан'); return;
    }
    if (t.id === 'camFollow' && t.value) { followObj(t.value); t.value = ''; buildCam(); return; }
    if (t.id === 'oName' || t.id === 'pjName' || t.id === 'pjDur' || t.id === 'bg1' || t.dataset.ak) { commit(); if (t.id === 'pjDur') afterLoad(); if (t.dataset.ak === 'start' || t.dataset.ak === 'trim') { if (playing) audioPlay(T); } return; }
    if (t.dataset.k) { fastUntil = 0; commit(); dirty = true; if (propsTarget && propsTarget.type === 'video' && playing) audioPlay(T); }
  });
  function updRow(row, o, sp) {
    if (!row) return;
    const v = getV(o, sp.k);
    if (sp.t === 'pos') row.querySelectorAll('.val').forEach((b, i) => { b.textContent = Math.round(v[i]); });
    else { const b = row.querySelector('.val'); if (b) b.textContent = fmtV(sp, v); }
    row.querySelectorAll('input[type=range]').forEach(r => { const val = sp.t === 'pos' ? v[+r.dataset.i] : toR(sp, v); if (!(lastInput.el === r && performance.now() - lastInput.t < 400)) r.value = val; r.style.setProperty('--p', clamp(((+r.value - +r.min) / ((+r.max - +r.min) || 1)) * 100, 0, 100) + '%'); });
    const kb = row.querySelector('.kb[data-act]'); if (kb) kb.dataset.s = keyState(o, sp.k);
    const ci = row.querySelector('input[type=color]'); if (ci && ci.value !== v) ci.value = v;
    row.querySelectorAll('.sw[data-act=col]').forEach(s => s.setAttribute('aria-pressed', s.dataset.v === v));
  }
  function refreshProps() {
    const n = sheetName(); if (n !== 'props' && n !== 'cam') return;
    const o = propsTarget; if (!o) return;
    sb.querySelectorAll('.row[data-k]').forEach(row => { const sp = C.specOf(o, row.dataset.k); if (sp && sp.t !== 'text' && sp.t !== 'choice' && sp.t !== 'bool') updRow(row, o, sp); });
    sb.querySelectorAll('[data-tt]').forEach(el => { const h = el.innerHTML, i = h.lastIndexOf(el.dataset.tt); if (i >= 0) el.innerHTML = h.slice(0, i) + el.dataset.tt + fmt(T); });
    const sec = sb.querySelector('.sec'); if (sec && /^Пролёты/.test(sec.textContent)) sec.textContent = sec.textContent.replace(/\d+:\d+\.\d/, fmt(T));
    if (o.type) {
      sb.querySelectorAll('[data-act=emo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === getV(o, 'emo')));
      sb.querySelectorAll('.row[data-k]').forEach(row => { const sp = C.specOf(o, row.dataset.k); if (!sp || sp.t !== 'choice') return; const v = getV(o, sp.k); row.querySelectorAll('[data-act=choice]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); const kb = row.querySelector('.kb[data-act]'); if (kb) kb.dataset.s = keyState(o, sp.k); });
    }
    sb.querySelectorAll('[data-act=tin]').forEach(b => { b.textContent = 'Появится с ' + fmt(T); });
    sb.querySelectorAll('[data-act=tout]').forEach(b => { b.textContent = 'Исчезнет в ' + fmt(T); });
  }
  let rpT = 0; function refreshPropsSoon() { clearTimeout(rpT); rpT = setTimeout(refreshProps, 60); }

  /* ---------- сохранение файлов ---------- */
  let dlP = null;
  const getDL = () => (dlP || (dlP = (window.claude && window.claude.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null))));
  async function saveFile(blob, name) {
    const dl = await getDL();
    if (dl) {
      try { await dl.save({ filename: name, data: blob }); toast('Готово'); return true; }
      catch (e) {
        const c = e && e.code;
        if (c === 'declined') { toast('Отменено'); return false; }
        if (c === 'rate_limited') { toast('Подожди пару секунд и нажми ещё раз'); return false; }
        if (c === 'host_unavailable') { toast('Это приложение не сохраняет файлы. Открой страницу в Safari', 4000); return false; }
        if (c === 'too_large') { toast('Файл слишком большой. Выбери 720p', 4000); return false; }
      }
    }
    try {
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    try { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true; }
    catch (e) { toast('Не получилось сохранить файл'); return false; }
  }

  /* ---------- экспорт видео ---------- */
  let EX = null;
  function outSize(res) { const [FW, FH] = C.frameSize(P); let W, Hh; if (FW <= FH) { W = res; Hh = Math.round((res * FH) / FW / 2) * 2; } else { Hh = res; W = Math.round((res * FW) / FH / 2) * 2; } return [W, Hh]; }
  function buildExport() {
    const res = S.res || 1080, br = S.br || 'hi', [W, Hh] = outSize(res);
    const mbps = { std: 6, hi: 12, max: 24 }[br] * (res / 1080) * (res / 1080) * (P.fps / 30);
    const est = (mbps * P.dur / 8).toFixed(1);
    if (EX && EX.running) return;
    sb.innerHTML = `<div class="exp">
      <div class="prev" id="xPrev"></div>
      <div class="row"><div class="rl"><span class="lbl">Размер</span></div><div class="chipsw">${[[720, '720p'], [1080, '1080p'], [1440, '1440p'], [2160, '4K']].map(([k, l]) => `<button class="chip" data-act="res" data-v="${k}" aria-pressed="${res === k}">${l}</button>`).join('')}</div><div class="hint2">${W}×${Hh}, ${P.fps} кадров в секунду, ${fmt(P.dur)}. Около ${est} МБ.</div></div>
      <div class="row"><div class="rl"><span class="lbl">Качество</span></div><div class="chipsw">${[['std', 'Обычное'], ['hi', 'Высокое'], ['max', 'Максимум']].map(([k, l]) => `<button class="chip" data-act="br" data-v="${k}" aria-pressed="${br === k}">${l}</button>`).join('')}</div></div>
      ${P.audio || P.objs.some(o => o.type === 'video') ? sw('expAudio', 'Со звуком') : ''}
      <button class="btn pri" data-act="exp" style="width:100%;height:52px;font-size:17px">${icon('up', 20)}Создать видео MP4</button>
      <div class="acts"><button class="btn" data-act="png">Кадр в PNG</button><button class="btn" data-act="savep">Файл проекта</button></div>
      <p class="note">Видео собирается кадр за кадром прямо на телефоне — не своди приложение, пока идёт сборка. Потом нажми «Сохранить» и выбери «Сохранить видео», чтобы оно попало в Фото.</p></div>`;
    if (S.expAudio == null) S.expAudio = true;
    const pv = $('#xPrev'), c = document.createElement('canvas'), k = Math.min(1, 380 / Math.max(W, Hh)); c.width = Math.round(W * k); c.height = Math.round(Hh * k);
    const [FW] = C.frameSize(P); C.render(c.getContext('2d'), P, T, { cw: c.width, ch: c.height, cx: c.width / 2, cy: c.height / 2, s: c.width / FW, q: 1 }); pv.appendChild(c);
  }
  let muxP = null;
  function loadMuxer() {
    if (window.Mp4Muxer) return Promise.resolve(true);
    if (muxP) return muxP;
    const srcs = ['mp4-muxer.js', 'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.js', 'https://unpkg.com/mp4-muxer@5.2.2/build/mp4-muxer.js'];
    muxP = (async () => {
      for (const src of srcs) {
        const ok = await new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(!!window.Mp4Muxer); s.onerror = () => res(false); document.head.appendChild(s); });
        if (ok) return true;
      }
      muxP = null; return false;
    })();
    return muxP;
  }
  async function pickVideoCodec(W, Hh, f, bitrate) {
    if (!window.VideoEncoder || !window.VideoFrame) return null;
    const list = [['avc', 'avc1.640033'], ['avc', 'avc1.640028'], ['avc', 'avc1.4d0033'], ['avc', 'avc1.42e033'], ['avc', 'avc1.42001f'], ['vp9', 'vp09.00.40.08'], ['av1', 'av01.0.08M.08']];
    for (const [mc, codec] of list) {
      const cfg = { codec, width: W, height: Hh, bitrate, framerate: f, latencyMode: 'quality' };
      if (mc === 'avc') cfg.avc = { format: 'avc' };
      try { const r = await VideoEncoder.isConfigSupported(cfg); if (r && r.supported) return { mc, cfg: r.config || cfg }; } catch (e) { /* следующий */ }
    }
    return null;
  }
  async function pickAudioCodec() {
    if (!window.AudioEncoder || !window.AudioData) return null;
    const list = [['mp4a.40.2', 48000], ['mp4a.40.2', 44100], ['opus', 48000]];
    for (const [codec, sr] of list) { const cfg = { codec, sampleRate: sr, numberOfChannels: 2, bitrate: 192000 }; try { const r = await AudioEncoder.isConfigSupported(cfg); if (r && r.supported) return cfg; } catch (e) { /* дальше */ } }
    return null;
  }
  async function mixAudio(sr) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, len = Math.ceil(P.dur * sr), oc = new OAC(2, len, sr);
    for (const c of audioClips()) {
      const src = oc.createBufferSource(), g = oc.createGain(); src.buffer = c.buf; src.playbackRate.value = c.rate; g.gain.value = c.vol; src.connect(g); g.connect(oc.destination);
      src.start(c.at, c.off); if (c.end) src.stop(c.end);
    }
    return oc.startRendering();
  }
  function expUI(frac, txt) { const b = $('#xBar'); if (b) b.style.width = Math.round(frac * 100) + '%'; const s = $('#xStat'); if (s) s.textContent = txt; }
  async function runExport() {
    if (EX && EX.running) return;
    pause();
    const res = S.res || 1080, [W, Hh] = outSize(res), f = P.fps, n = Math.max(1, Math.round(P.dur * f));
    const bitrate = Math.round({ std: 6, hi: 12, max: 24 }[S.br || 'hi'] * 1e6 * (res / 1080) * (res / 1080) * (f / 30));
    const withAudio = audioClips().length > 0 && S.expAudio !== false;
    EX = { running: true, cancel: false, blob: null, vid: P.objs.some(o => o.type === 'video') };
    sb.innerHTML = `<div class="exp"><div class="prev" id="xPrev"></div><div class="bar"><i id="xBar"></i></div><div class="stat"><span id="xStat">Готовлю…</span><span id="xEta"></span></div><button class="btn dan" data-act="expcancel" style="width:100%">Остановить</button><p class="note">Не своди приложение и не блокируй экран, пока идёт сборка.</p></div>`;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = Hh; canvas.style.cssText = 'max-width:100%;max-height:190px';
    $('#xPrev').appendChild(canvas);
    if (EX.vid) { expUI(0, 'Загружаю видео…'); await videosReady(); }
    const x = canvas.getContext('2d', { alpha: false }), [FW] = C.frameSize(P), view = { cw: W, ch: Hh, cx: W / 2, cy: Hh / 2, s: W / FW, q: 2 };
    let wake = null; try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { wake = null; }
    let blob = null, ext = 'mp4', err = null;
    try {
      let vc = await pickVideoCodec(W, Hh, f, bitrate), ac = null;
      if (vc && withAudio) { ac = await pickAudioCodec(); if (!ac) vc = null; }
      if (vc && !(await loadMuxer())) vc = null;
      if (vc) blob = await exportWC(canvas, x, view, n, f, vc, ac);
      if (!blob && !EX.cancel) { const r = await exportMR(canvas, x, view, f, bitrate, withAudio); if (r) { blob = r.blob; ext = r.ext; } }
    } catch (e) { err = e; console.warn(e); if (!EX.cancel) { try { const r = await exportMR(canvas, x, view, f, bitrate, withAudio); if (r) { blob = r.blob; ext = r.ext; err = null; } } catch (e2) { err = e2; } } }
    try { if (wake) wake.release(); } catch (e) { /* нет */ }
    EX.running = false;
    if (EX.cancel || !blob) { buildExport(); toast(EX.cancel ? 'Сборка остановлена' : 'Не получилось собрать видео' + (err ? ': ' + (err.message || err) : ''), 4000); return; }
    EX.blob = blob; EX.name = safeName(P.name) + '.' + ext;
    const url = URL.createObjectURL(blob);
    sb.innerHTML = `<div class="exp"><div class="prev"><video src="${url}" controls playsinline loop muted></video></div>
      <div class="stat"><span>${W}×${Hh} · ${fmt(P.dur)}</span><span>${(blob.size / 1e6).toFixed(1)} МБ</span></div>
      <button class="btn pri" data-act="expsave" style="width:100%;height:52px;font-size:17px">${icon('up', 20)}Сохранить видео</button>
      <div class="acts"><button class="btn" data-act="exp">Собрать заново</button><button class="btn" data-act="png">Кадр в PNG</button></div>
      <p class="note">В меню «Поделиться» выбери «Сохранить видео» — ролик окажется в Фото. Оттуда его можно выложить в TikTok, Reels или Shorts.</p></div>`;
    hapt(); toast('Видео готово!');
  }
  async function exportWC(canvas, x, view, n, f, vc, ac) {
    const Mx = window.Mp4Muxer, target = new Mx.ArrayBufferTarget();
    const mux = new Mx.Muxer({ target, video: { codec: vc.mc, width: canvas.width, height: canvas.height, frameRate: f }, audio: ac ? { codec: ac.codec === 'opus' ? 'opus' : 'aac', numberOfChannels: 2, sampleRate: ac.sampleRate } : undefined, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    let err = null;
    const ve = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: e => { err = e; } });
    ve.configure(vc.cfg);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      if (EX.cancel) { try { ve.close(); } catch (e) { /* нет */ } return null; }
      if (err) throw err;
      if (EX.vid) await seekVideos(i / f);
      C.render(x, P, i / f, view);
      const fr = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / f), duration: Math.round(1e6 / f) });
      ve.encode(fr, { keyFrame: i % (f * 2) === 0 }); fr.close();
      while (ve.encodeQueueSize > 4 && !err) await sleep(2);
      if (i % 2 === 0) { const el = (performance.now() - t0) / 1000, eta = (el / (i + 1)) * (n - i - 1); expUI((i + 1) / n * (ac ? 0.92 : 0.98), 'Кадр ' + (i + 1) + ' из ' + n); const e2 = $('#xEta'); if (e2) e2.textContent = 'осталось ~' + Math.ceil(eta) + ' с'; await sleep(0); }
    }
    await ve.flush(); ve.close(); if (err) throw err;
    if (ac) {
      expUI(0.94, 'Сводим звук…');
      const ab = await mixAudio(ac.sampleRate);
      const ae = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: e => { err = e; } });
      ae.configure(ac);
      const L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L, CHK = 4096;
      for (let i = 0; i < ab.length; i += CHK) {
        const m = Math.min(CHK, ab.length - i), data = new Float32Array(m * 2); data.set(L.subarray(i, i + m), 0); data.set(R.subarray(i, i + m), m);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: ac.sampleRate, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round((i / ac.sampleRate) * 1e6), data });
        ae.encode(ad); ad.close();
        if (err) throw err;
      }
      await ae.flush(); ae.close(); if (err) throw err;
    }
    expUI(0.99, 'Упаковываю…'); await sleep(0);
    mux.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  }
  async function exportMR(canvas, x, view, f, bitrate, withAudio) {
    if (!canvas.captureStream || !window.MediaRecorder) throw new Error('этот браузер не умеет записывать видео');
    const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } });
    if (!mime) throw new Error('нет подходящего формата видео');
    const stream = canvas.captureStream(f);
    const srcs = []; let dest = null;
    if (withAudio) { const a = audioCtx(); if (a) { dest = a.createMediaStreamDestination(); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); } }
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate }), parts = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    const stopped = new Promise(r => { rec.onstop = r; });
    C.render(x, P, 0, view);
    expUI(0, 'Запись в реальном времени…');
    rec.start(250);
    const start = performance.now() + 60;
    if (dest) { const a = audioCtx(), w0 = a.currentTime + 0.06; for (const c of audioClips()) { const s2 = a.createBufferSource(), g = a.createGain(); s2.buffer = c.buf; s2.playbackRate.value = c.rate; g.gain.value = c.vol; s2.connect(g); g.connect(dest); try { s2.start(w0 + c.at, c.off); if (c.end) s2.stop(w0 + c.end); srcs.push(s2); } catch (e) { /* пропуск */ } } }
    const vids = P.objs.filter(o => o.type === 'video' && !o.hidden).map(o => [o, VID.get(o.asset)]).filter(q => q[1] && q[1].ready);
    await new Promise(res => {
      const tick = () => {
        if (EX.cancel) return res();
        const t = (performance.now() - start) / 1000;
        if (t >= P.dur) { C.render(x, P, P.dur - 1e-3, view); return res(); }
        for (const [o, r] of vids) { const el = r.el, on = C.active(o, t) && vidTime(o, t) < (el.duration || 1e9) - 0.05; if (on && el.paused) { el.currentTime = vidTime(o, t); el.play().catch(() => {}); } else if (!on && !el.paused) el.pause(); }
        C.render(x, P, Math.max(0, t), view); expUI(t / P.dur, fmt(Math.max(0, t)) + ' из ' + fmt(P.dur));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await sleep(200); rec.stop(); srcs.forEach(s2 => { try { s2.stop(); } catch (e) { /* нет */ } }); vids.forEach(([, r]) => r.el.pause());
    await stopped;
    if (EX.cancel) return null;
    const type = mime.split(';')[0];
    return { blob: new Blob(parts, { type }), ext: type === 'video/mp4' ? 'mp4' : 'webm' };
  }
  async function savePNG() {
    const [W, Hh] = outSize(S.res || 1080), c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const [FW] = C.frameSize(P); C.render(c.getContext('2d'), P, T, { cw: W, ch: Hh, cx: W / 2, cy: Hh / 2, s: W / FW, q: 2 });
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    if (blob) saveFile(blob, safeName(P.name) + '-' + T.toFixed(2).replace('.', '_') + '.png');
  }

  /* ---------- главный цикл ---------- */
  let lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!P) return;
    if (playing) {
      const dt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
      if (asrc && actx && actx.state === 'running' && !recording) T = aStartT + Math.max(0, actx.currentTime - aStartCtx); else T += dt;
      if (recording) recTick();
      if (T >= P.dur) {
        if (recording) { T = P.dur; recTick(); endRec(); }
        else if (S.loop) { T = 0; audioPlay(0); }
        else { T = P.dur; pause(); }
      }
      dirty = tlDirty = true; updTime();
    }
    lastTs = ts;
    if (dirty) { dirty = false; draw(); }
    if (tlDirty) { tlDirty = false; drawTL(); }
  }

  /* ---------- кнопки ---------- */
  $('#play').onclick = () => { audioCtx(); togglePlay(); };
  $('#tStart').onclick = () => { pause(); seek(0); };
  const stepper = (id, d) => {
    const b = $(id); let rep = 0, del = 0;
    const go = () => { pause(); seek(T + d / fps()); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); go(); del = setTimeout(() => { rep = setInterval(go, 70); }, 380); });
    const stop = () => { clearTimeout(del); clearInterval(rep); };
    b.addEventListener('pointerup', stop); b.addEventListener('pointercancel', stop); b.addEventListener('pointerleave', stop);
    b.addEventListener('click', e => e.preventDefault());
  };
  stepper('#tPrev', -1); stepper('#tNext', 1);
  $('#tTime').onclick = async () => { const r = await promptBox('Перейти ко времени, секунды', T.toFixed(2)); if (r != null) { const n = parseFloat(r.replace(',', '.')); if (isFinite(n)) seek(n); } };
  $('#keyb').onclick = mainKeyToggle;
  function updAuto() { $('#autok').setAttribute('aria-pressed', S.autoKey); $('#autok').setAttribute('aria-label', S.autoKey ? 'Автоключи включены' : 'Автоключи выключены'); }
  $('#autok').onclick = () => { S.autoKey = !S.autoKey; saveS(); updAuto(); hapt(); toast(S.autoKey ? 'Автоключи: перемещение в другом времени создаёт движение' : 'Автоключи выключены: объект просто переставляется', 2600); };
  $('#bUndo').onclick = undo; $('#bRedo').onclick = redo;
  $('#bMenu').onclick = () => (sheetName() === 'projects' ? closeSheet() : openSheet('projects'));
  $('#bTitle').onclick = async () => { const n = await promptBox('Название проекта', P.name); if (n) { P.name = n; $('#pName').textContent = n; commit(); } };
  $('#bExport').onclick = () => openSheet('export');
  const tgl = (id, k) => { const b = $(id); b.setAttribute('aria-pressed', !!S[k]); b.onclick = () => { S[k] = !S[k]; saveS(); b.setAttribute('aria-pressed', S[k]); dirty = true; hapt(); if (k === 'onion' && S[k]) toast('Призраки: видно, где объект был и будет'); if (k === 'safe' && S[k]) toast('Красным — места, которые закроют кнопки соцсетей'); }; };
  tgl('#fGrid', 'grid'); tgl('#fSafe', 'safe'); tgl('#fOnion', 'onion');
  $('#fFit').onclick = () => { fitView(); };
  $('#hintOk').onclick = () => { $('#hint').hidden = true; S.hint = false; saveS(); };

  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
    if (!$('#modal').hidden) return;
    const mod = e.metaKey || e.ctrlKey;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); pause(); seek(T - (e.shiftKey ? 1 : 1 / fps())); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); pause(); seek(T + (e.shiftKey ? 1 : 1 / fps())); }
    else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); const o = selObj(); if (o) duplicate(o); }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && selObj()) { e.preventDefault(); removeObj(selObj()); }
    else if (e.key.toLowerCase() === 'k' && !mod) mainKeyToggle();
    else if (e.key === 'Escape') { if (mode !== 'edit') { if (mode === 'draw') exitDraw(); else { mode = 'edit'; hud(); } } else if (sheetName()) closeSheet(); else select(null); }
  });
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('gesturechange', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => { if (!e.target.closest('#sb,.chips,.cat,#dbColors,#drawbar .r,textarea,#modal,.chipsw')) e.preventDefault(); }, { passive: false });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!(EX && EX.running)) pause(); saveNow(); } });
  addEventListener('pagehide', () => { saveNow(); });

  /* ---------- запуск ---------- */
  function afterLoad() {
    fixProject(P);
    if (sel && sel !== 'cam' && !P.objs.find(o => o.id === sel)) sel = null;
    selKey = null; showCtx();
    $('#pName').textContent = P.name; T = clamp(T, 0, P.dur);
    updTime(); updUndo(); updKeyBtn(); hud(); updAuto();
    const n = sheetName(); if (n && n !== 'export') buildSheet(n);
    P.objs.forEach(o => o.asset && ensureMedia(o.asset));
    prepareAudio(); dirty = tlDirty = true;
  }
  const roS = new ResizeObserver(() => { resize(); }); roS.observe(stage);
  const roT = new ResizeObserver(() => { tlResize(); }); roT.observe(tlEl);
  document.documentElement.style.setProperty('--tlh', S.tlh + 'px');
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { dirty = tlDirty = true; THUMBS.clear(); });
  if (document.fonts && document.fonts.load) C.FONTS.forEach(f => { document.fonts.load(f[2] + ' 40px "' + f[0] + '"', 'АБВabc').then(() => { dirty = true; }).catch(() => {}); });

  async function start(hot) {
    let opened = false;
    if (hot && typeof hot.p === 'string') { try { P = JSON.parse(hot.p); T = +hot.t || 0; opened = true; } catch (e) { opened = false; } }
    if (!opened && S.lastId) { const js = await Store.get('p:' + S.lastId); if (js) { try { P = JSON.parse(js); opened = true; } catch (e) { opened = false; } } }
    if (!opened) { const idx = (await Store.get('index')) || []; idx.sort((a, b) => (b.updated || 0) - (a.updated || 0)); for (const m of idx) { const js = await Store.get('p:' + m.id); if (js) { try { P = JSON.parse(js); opened = true; break; } catch (e) { /* следующий */ } } } }
    const fresh = !opened;
    if (!opened) P = TEMPLATES[0].make();
    fixProject(P);
    await loadAssetsFor(P);
    S.lastId = P.id; saveS();
    snap = JSON.stringify(P); afterLoad(); resize(); tlResize(); updPlay();
    if (fresh) T = TEMPLATES[0].thumbT || 0;
    updTime();
    if (S.hint) $('#hint').hidden = false;
    setStatus('ok', 'открыт');
    requestAnimationFrame(frame);
    if (fresh) saveNow();
    getDL();
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) { try { window.claude.hot.snapshot(() => ({ p: JSON.stringify(P), t: T })); } catch (e) { /* нет */ } }
    const ok = await Cloud.init();
    if (!ok) { if (!fresh) setStatus('ok', 'сохранено'); return; }
    setStatus('ok', 'облако Claude');
    const list = await Cloud.list(); cloudMetas = list || [];
    const cm = cloudMetas.find(m => m.id === P.id);
    if (cm && (cm.updated || 0) > (P.updated || 0) && !hist.u.length) {
      const r = await Cloud.loadProject(P.id); if (r) { try { P = JSON.parse(r.json); await loadAssetsFor(P); resetAfterOpen(); toast('Загружена свежая версия из облака'); } catch (e) { /* остаёмся */ } }
    } else if (fresh && cloudMetas.length && !hist.u.length) {
      const latest = cloudMetas.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0))[0];
      const r = await Cloud.loadProject(latest.id); if (r) { try { P = JSON.parse(r.json); await loadAssetsFor(P); resetAfterOpen(); toast('Открыт последний проект из облака'); } catch (e) { /* остаёмся */ } }
    }
    if (sheetName() === 'projects') fillProjList();
    saveNow();
  }
  window.cosmostudio = { state: () => ({ P, T, sel, mode, selKey, view, rows: tlRows.map(r => r.label), tlScroll }), lib: LIB, mk };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
}
