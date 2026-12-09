/* Космостудия — движок сцены.
   Плоский мультяшный 2D-стиль: заливки без объёма, лица с эмоциями, реплики.
   Всё, что видно в кадре, — чистая функция от времени t: одинаково в превью и в экспорте видео. */
'use strict';
(function (G) {
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const INK = '#1b1530';

  /* ---------- цвет ---------- */
  const RGBC = new Map();
  function hex2rgb(h) {
    let c = RGBC.get(h);
    if (c) return c;
    let s = String(h || '#000').replace('#', '');
    if (s.length === 3) s = s.split('').map(x => x + x).join('');
    const n = parseInt(s.slice(0, 6), 16) || 0;
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    if (RGBC.size > 4000) RGBC.clear();
    RGBC.set(h, c);
    return c;
  }
  const hx = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  const rgb2hex = (r, g, b) => '#' + hx(r) + hx(g) + hx(b);
  function mixHex(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
  function rgba(h, a) { const c = hex2rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
  const lighten = (h, k) => mixHex(h, '#ffffff', k);
  const darken = (h, k) => mixHex(h, '#000000', k);

  /* ---------- случайность и шум ---------- */
  function RNG(seed) { let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function hash(x, y, s) {
    let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function strHash(s) { s = String(s || ''); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  function noise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  /* ---------- плавность ---------- */
  const EASE = {
    smooth: u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    linear: u => u,
    in: u => u * u * u,
    out: u => 1 - Math.pow(1 - u, 3),
    back: u => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); },
    bounce: u => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75; if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375; return n * (u -= 2.625 / d) * u + 0.984375; },
    elastic: u => (u <= 0 ? 0 : u >= 1 ? 1 : Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * TAU / 3) + 1),
    step: () => 0,
  };
  const EASE_NAMES = [['smooth', 'Плавно'], ['linear', 'Ровно'], ['in', 'Разгон'], ['out', 'Торможение'], ['back', 'С перелётом'], ['bounce', 'Отскок'], ['elastic', 'Пружина'], ['step', 'Скачком']];

  /* ---------- матрицы 2D ---------- */
  const M = {
    mul: (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]],
    tr: (x, y) => [1, 0, 0, 1, x, y],
    rot: a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, 0, 0]; },
    sc: (x, y) => [x, 0, 0, y == null ? x : y, 0, 0],
    inv: m => { const det = m[0] * m[3] - m[1] * m[2]; if (!det) return null; const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det; return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])]; },
    ap: (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]],
  };

  /* ---------- описание свойств ---------- */
  const N = (k, l, min, max, step, d, o) => Object.assign({ k, l, t: 'num', min, max, step, d, a: true }, o);
  const C = (k, l, d, o) => Object.assign({ k, l, t: 'color', d, a: true }, o);
  const S = (k, l, opts, d, o) => Object.assign({ k, l, t: 'choice', o: opts, d, a: false }, o);
  const B = (k, l, d, o) => Object.assign({ k, l, t: 'bool', d, a: false }, o);
  const TX = (k, l, d, o) => Object.assign({ k, l, t: 'text', d, a: false }, o);
  const LINE = (d, col) => [N('line', 'Обводка', 0, 3, 0.05, d == null ? 1 : d), C('lineColor', 'Цвет обводки', col || INK, { a: false })];

  const COMMON = [
    { k: 'pos', l: 'Положение', t: 'pos', d: [0, 0], a: true, g: 'pos' },
    N('scale', 'Масштаб', 0.05, 8, 0.01, 1, { g: 'pos', log: true }),
    N('rot', 'Поворот', -720, 720, 1, 0, { g: 'pos', u: '°' }),
    N('opacity', 'Видимость', 0, 1, 0.01, 1, { g: 'pos', pct: true }),
    B('flipX', 'Отразить', false, { g: 'pos' }),
    N('depth', 'Глубина', 0.2, 20, 0.05, 1, { g: 'pos', log: true, hint: '1 — рядом с камерой, больше — дальше (медленнее плывёт)' }),
    N('spin', 'Вращение', -360, 360, 1, 0, { g: 'move', u: '°/с', rate: 1 }),
    N('oR', 'Радиус орбиты', 0, 3000, 1, 0, { g: 'move' }),
    N('oTilt', 'Наклон орбиты', 0.02, 1, 0.01, 0.3, { g: 'move' }),
    N('oSpeed', 'Скорость по орбите', -360, 360, 1, 30, { g: 'move', u: '°/с', rate: 1 }),
    N('oPhase', 'Начало орбиты', 0, 360, 1, 0, { g: 'move', u: '°' }),
    B('oBehind', 'Заходить за центр', true, { g: 'move' }),
    N('tin', 'Появляется', 0, 600, 0.05, 0, { g: 'time', a: false, u: 'с' }),
    N('tout', 'Исчезает', 0, 600, 0.05, 0, { g: 'time', a: false, u: 'с', zero: 'в конце' }),
  ];
  const TIME_ONLY = COMMON.filter(s => s.g === 'time');

  /* ---------- лица ---------- */
  const EMOS = [['calm', 'Спокойно'], ['happy', 'Радость'], ['laugh', 'Смех'], ['sad', 'Грусть'], ['angry', 'Злость'], ['surprise', 'Удивление'], ['scared', 'Страх'], ['smug', 'Хитрость'], ['sleep', 'Сон'], ['dizzy', 'Кружится голова']];
  const TALK = [['off', 'Молчит'], ['on', 'Говорит'], ['audio', 'Под звук']];
  const EMO_DEF = { lid: 0.08, slope: 0, bot: 0, pupil: 1, mc: 0.4, mo: 0, mw: 1, blush: 0, brow: 0, browR: 0, browT: 0, look: 0, tall: 1 };
  const EMO_NUM = Object.keys(EMO_DEF);
  const EMO = {
    calm: {},
    happy: { lid: 0, bot: 0.3, mc: 0.8, mo: 0.5, mw: 1.12, blush: 1 },
    laugh: { closed: 'up', mc: 0.85, mo: 0.95, mw: 1.25, blush: 1, teeth: 1 },
    sad: { lid: 0.32, slope: -0.4, mc: -0.6, mw: 0.8, brow: 1, browR: 0.02, browT: -0.45, tear: 1 },
    angry: { lid: 0.36, slope: 0.5, pupil: 0.9, mc: -0.35, mo: 0.3, mw: 1, brow: 1, browR: -0.06, browT: 0.6, teeth: 1 },
    surprise: { lid: 0, pupil: 0.6, tall: 1.12, mc: 0, mo: 0.8, mw: 0.45, round: 1, brow: 1, browR: 0.2 },
    scared: { lid: 0, pupil: 0.45, tall: 1.08, mc: -0.35, mo: 0.45, mw: 0.95, teeth: 1, sweat: 1, shake: 1, brow: 1, browR: 0.16, browT: -0.4 },
    smug: { lid: 0.48, look: 0.55, mc: 0.55, mw: 0.85, skew: 0.6, brow: 1, browR: 0.02, one: 1 },
    sleep: { closed: 'down', mc: 0, mo: 0.16, mw: 0.35, round: 1, zzz: 1 },
    dizzy: { spiral: 1, mc: 0, mw: 0.9, wavy: 1 },
  };
  for (const k in EMO) EMO[k] = Object.assign({}, EMO_DEF, EMO[k]);

  const FACE = on => [
    B('face', 'Лицо', on, { g: 'face' }),
    S('emo', 'Эмоция', EMOS, 'calm', { g: 'face', a: true }),
    S('talk', 'Рот', TALK, 'off', { g: 'face', a: true }),
    N('lookX', 'Взгляд влево-вправо', -1, 1, 0.01, 0, { g: 'face' }),
    N('lookY', 'Взгляд вверх-вниз', -1, 1, 0.01, 0, { g: 'face' }),
    B('blinks', 'Моргает сам', true, { g: 'face' }),
    N('faceSize', 'Размер лица', 0.2, 2, 0.01, 1, { g: 'face' }),
    N('faceX', 'Лицо влево-вправо', -1, 1, 0.01, 0, { g: 'face' }),
    N('faceY', 'Лицо вверх-вниз', -1, 1, 0.01, 0, { g: 'face' }),
    C('eyeColor', 'Цвет зрачков', INK, { g: 'face', a: false }),
  ];

  const FONTS = [
    ['Nunito', 'Nunito', 800], ['Russo One', 'Russo', 400], ['Unbounded', 'Unbounded', 700], ['Comfortaa', 'Comfortaa', 700],
    ['Exo 2', 'Exo', 700], ['Oswald', 'Oswald', 600], ['Press Start 2P', 'Пиксели', 400], ['Marck Script', 'Рукопись', 400],
  ];
  const fontCss = (key, size) => { const f = FONTS.find(x => x[0] === key) || FONTS[0]; return f[2] + ' ' + size + 'px "' + f[0] + '", system-ui, sans-serif'; };
  const FONT_OPTS = FONTS.map(f => [f[0], f[1]]);

  /* ---------- кеш ---------- */
  const TEX = new Map();
  function tex(key, make) {
    let v = TEX.get(key);
    if (v) { TEX.delete(key); TEX.set(key, v); return v; }
    v = make();
    TEX.set(key, v);
    if (TEX.size > 80) TEX.delete(TEX.keys().next().value);
    return v;
  }
  function mkCanvas(w, h) {
    const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c;
  }
  const MC = mkCanvas(8, 8).getContext('2d');

  /* ---------- общие помощники рисования ---------- */
  function glowDot(ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.4, rgba(col, a * 0.4)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function rrect(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function blobPts(r, n, rough) { const a = []; for (let i = 0; i < n; i++) a.push(1 - rough / 2 + r() * rough); return a; }
  /* гладкая клякса через середины отрезков; beginPath не вызывает, чтобы можно было собрать несколько в один путь */
  function blobPath(ctx, cx, cy, rx, ry, pts) {
    const n = pts.length, pt = i => { i = ((i % n) + n) % n; const a = (i / n) * TAU; return [cx + Math.cos(a) * rx * pts[i], cy + Math.sin(a) * ry * pts[i]]; };
    const p0 = pt(0), p1 = pt(1);
    ctx.moveTo((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
    for (let i = 1; i <= n; i++) { const a = pt(i), b = pt(i + 1); ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    ctx.closePath();
  }
  function sparklePath(ctx, x, y, r, k) {
    k = k == null ? 0.16 : k;
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * k, y - r * k, x + r, y);
    ctx.quadraticCurveTo(x + r * k, y + r * k, x, y + r);
    ctx.quadraticCurveTo(x - r * k, y + r * k, x - r, y);
    ctx.quadraticCurveTo(x - r * k, y - r * k, x, y - r);
    ctx.closePath();
  }
  function starPath(ctx, n, ro, ri, rot) {
    for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU - Math.PI / 2, r = i % 2 ? ri : ro; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath();
  }
  function dropPath(ctx, x, y, r) {
    ctx.moveTo(x, y - r * 1.8);
    ctx.bezierCurveTo(x + r * 0.5, y - r * 1.1, x + r, y - r * 0.4, x + r, y + r * 0.1);
    ctx.arc(x, y + r * 0.1, r, 0, Math.PI);
    ctx.bezierCurveTo(x - r, y - r * 0.4, x - r * 0.5, y - r * 1.1, x, y - r * 1.8);
    ctx.closePath();
  }
  /* толщина обводки: растёт с размером, но не тоньше пикселя */
  function olw(P, R, env) { return P.line > 0 ? Math.max(1 / env.ps, P.line * clamp(R * 0.034, 2.5, 16)) : 0; }
  function ink(ctx, w, col) { if (!(w > 0)) return; ctx.lineWidth = w; ctx.strokeStyle = col || INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  /* плоское пламя, бьёт влево от точки (x, y) */
  function flame(ctx, x, y, w, len, cols, t, sd) {
    if (len <= 0.002) return;
    const fl = len * (0.8 + 0.2 * noise(t * 13 + sd * 7, sd * 3.1, 7));
    const L = [[cols[0], 1, 1], [cols[1], 0.68, 0.66], [cols[2], 0.38, 0.36]];
    for (const [c, kl, kw] of L) {
      const l = fl * kl, ww = w * kw, wob = Math.sin(t * 29 + sd * 5) * ww * 0.22;
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y - ww);
      ctx.bezierCurveTo(x - l * 0.35, y - ww * 1.15, x - l * 0.75, y - ww * 0.45 + wob, x - l, y + wob);
      ctx.bezierCurveTo(x - l * 0.75, y + ww * 0.45 + wob, x - l * 0.35, y + ww * 1.15, x, y + ww);
      ctx.closePath(); ctx.fill();
    }
  }
  function lamp(ctx, x, y, r, col, t, ph) {
    const on = ((t + ph) % 1.3) < 0.3;
    ctx.fillStyle = on ? col : darken(col, 0.5); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (on) { ctx.fillStyle = rgba('#ffffff', 0.85); ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, TAU); ctx.fill(); }
  }

  /* ---------- лицо: глаза, брови, рот ---------- */
  function emoState(o, t) {
    const cur = val(o, 'emo', t), e = EMO[cur] || EMO.calm, ks = o.keys && o.keys.emo;
    if (!ks || ks.length < 2) return e;
    let i = -1; for (let j = 0; j < ks.length; j++) { if (ks[j].t <= t + 1e-6) i = j; else break; }
    if (i < 1) return e;
    const D = 0.16, dt = t - ks[i].t;
    if (dt >= D || ks[i - 1].v === ks[i].v) return e;
    const a = EMO[ks[i - 1].v] || EMO.calm, u = sstep(0, 1, dt / D), r = Object.assign({}, u < 0.5 ? a : e);
    for (const k of EMO_NUM) r[k] = lerp(a[k], e[k], u);
    return r;
  }
  function talkLevel(P, t, sd) {
    if (P.talk === 'on') { const n = noise(t * 6.5 + sd, sd, 13); return clamp(n * 1.8 - 0.35, 0, 1) * (0.55 + 0.45 * Math.abs(Math.sin(t * 19 + sd))); }
    if (P.talk === 'audio' && G.Cosmo.audio) return clamp(G.Cosmo.audio(t) * 1.3, 0, 1);
    return 0;
  }
  function drawFace(ctx, o, P, t, R, env) {
    if (!P.face) return;
    const e = emoState(o, t), F = R * 0.82 * (P.faceSize == null ? 1 : P.faceSize);
    if (F * env.ps < 2.5) return;
    const hid = strHash(o.id), h1 = hash(hid, 3, 9), h2 = hash(hid, 7, 1);
    ctx.save();
    ctx.translate((P.faceX || 0) * R, (P.faceY || 0) * R);
    if (e.shake) ctx.translate(Math.sin(t * 61) * F * 0.014, Math.cos(t * 53) * F * 0.01);
    const lw = Math.max(1 / env.ps, F * 0.042), col = P.eyeColor || INK;
    let bl = 0;
    if (P.blinks !== false) { const per = 2.7 + 2.3 * h1, u = (t + h2 * per) % per; if (u < 0.16) bl = Math.sin(Math.PI * u / 0.16); }
    const talk = talkLevel(P, t, h1 * 50);
    const lx = clamp((P.lookX || 0) + e.look, -1, 1), ly = clamp(P.lookY || 0, -1, 1);
    if (e.blush > 0.01) { ctx.fillStyle = rgba('#ff5f8f', 0.36 * e.blush); for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.5 * F, 0.17 * F, 0.12 * F, 0.065 * F, 0, 0, TAU); ctx.fill(); } }
    for (const s of [-1, 1]) drawEye(ctx, s, F, e, bl, lx, ly, lw, col, t);
    if (e.brow > 0.05) drawBrows(ctx, F, e, col);
    drawMouth(ctx, F, e, talk, lw, col, t);
    if (e.tear) {
      for (const s of [-1, 1]) { const u = (t * 0.7 + (s > 0 ? 0.45 : 0)) % 1; ctx.fillStyle = rgba('#5cc8ff', 0.9 * (1 - u)); ctx.beginPath(); dropPath(ctx, s * 0.36 * F, 0.08 * F + u * 0.5 * F, F * 0.045); ctx.fill(); }
    }
    if (e.sweat) { const y = -0.42 * F + Math.sin(t * 3) * F * 0.02; ctx.beginPath(); dropPath(ctx, 0.56 * F, y, F * 0.07); ctx.fillStyle = '#9fe0ff'; ctx.fill(); ink(ctx, lw * 0.7, col); }
    if (e.zzz) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col;
      for (let i = 0; i < 3; i++) { const u = (t * 0.45 + i / 3) % 1; ctx.save(); ctx.globalAlpha *= Math.min(1, u * 5) * (1 - u); ctx.font = fontCss('Nunito', F * (0.16 + u * 0.14)); ctx.fillText('z', 0.5 * F + u * 0.35 * F, -0.45 * F - u * 0.55 * F); ctx.restore(); }
    }
    ctx.restore();
  }
  function drawEye(ctx, side, F, e, bl, lx, ly, lw, col, t) {
    const rx = 0.165 * F, ry = 0.205 * F * e.tall;
    ctx.save(); ctx.translate(side * 0.31 * F, -0.08 * F); if (side > 0) ctx.scale(-1, 1);
    const mlx = side > 0 ? -lx : lx, hl = side > 0 ? 1 : -1;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = col;
    if (e.spiral) {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill(); ctx.lineWidth = lw; ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) { const u = i / 48, a = t * 7 + u * TAU * 2.3, r = u * rx * 0.82; const x = Math.cos(a) * r, y = Math.sin(a) * r * (ry / rx); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.lineWidth = lw * 0.9; ctx.stroke(); ctx.restore(); return;
    }
    const lid = clamp(Math.max(e.lid, bl), 0, 1);
    if (e.closed || lid > 0.94) {
      ctx.lineWidth = lw * 1.3; ctx.beginPath();
      if (e.closed === 'up') { ctx.moveTo(-rx, ry * 0.3); ctx.quadraticCurveTo(0, -ry * 0.8, rx, ry * 0.3); }
      else { const y0 = e.slope * ry * 0.3; ctx.moveTo(-rx, -y0); ctx.quadraticCurveTo(0, ry * 0.5, rx, y0); }
      ctx.stroke(); ctx.restore(); return;
    }
    const yc = -ry + 2 * ry * lid, sl = e.slope * ry * 1.1, lidY = x => yc + sl * (x / rx), W = rx * 1.7;
    ctx.beginPath(); ctx.moveTo(-W, lidY(-W)); ctx.lineTo(W, lidY(W)); ctx.lineTo(W, ry * 2); ctx.lineTo(-W, ry * 2); ctx.closePath(); ctx.clip();
    const yb = ry * (1 - e.bot * 1.5);
    if (e.bot > 0.01) { ctx.beginPath(); ctx.moveTo(-W, -ry * 2); ctx.lineTo(W, -ry * 2); ctx.lineTo(W, yb + ry * 0.25); ctx.quadraticCurveTo(0, yb - ry * e.bot * 1.3, -W, yb + ry * 0.25); ctx.closePath(); ctx.clip(); }
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.save(); ctx.clip();
    const pr = rx * 0.6 * e.pupil, px = mlx * (rx - pr) * 0.9, py = ly * (ry - pr) * 0.75 + ry * 0.07;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px + hl * pr * 0.38, py - pr * 0.4, Math.max(pr * 0.3, rx * 0.12), 0, TAU); ctx.fill();
    ctx.lineWidth = lw * 2;
    if (lid > 0.02) { ctx.beginPath(); ctx.moveTo(-W, lidY(-W)); ctx.lineTo(W, lidY(W)); ctx.stroke(); }
    if (e.bot > 0.01) { ctx.beginPath(); ctx.moveTo(W, yb + ry * 0.25); ctx.quadraticCurveTo(0, yb - ry * e.bot * 1.3, -W, yb + ry * 0.25); ctx.stroke(); }
    ctx.restore();
    ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  function drawBrows(ctx, F, e, col) {
    ctx.save(); ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = F * 0.06 * Math.min(1, e.brow);
    for (const s of [-1, 1]) {
      const raise = e.browR + (e.one && s > 0 ? 0.13 : 0), tilt = e.one ? (s > 0 ? -0.15 : 0.2) : e.browT;
      const cx = s * 0.31 * F, cy = -0.08 * F - 0.205 * F * e.tall - 0.1 * F - raise * F, len = 0.14 * F;
      const xi = cx - s * len, xo = cx + s * len, yi = cy + tilt * 0.12 * F, yo = cy - tilt * 0.12 * F;
      ctx.beginPath(); ctx.moveTo(xo, yo); ctx.quadraticCurveTo(cx, cy - 0.045 * F, xi, yi); ctx.stroke();
    }
    ctx.restore();
  }
  function drawMouth(ctx, F, e, talk, lw, col, t) {
    const y = 0.27 * F, w = 0.2 * F * e.mw, c = e.mc * 0.14 * F, sk = (e.skew || 0) * w * 0.6;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.lineWidth = lw * 1.15;
    if (e.wavy) {
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) { const u = i / 28, x = (u - 0.5) * 2 * w, yy = y + Math.sin(u * TAU * 2 + t * 8) * F * 0.03; i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); }
      ctx.stroke(); ctx.restore(); return;
    }
    const o = clamp(Math.max(e.mo, talk * 0.9), 0, 1);
    let path, top, bottom;
    if (e.round) {
      const rx = w * (0.55 + 0.4 * o), ry = F * (0.04 + 0.13 * o), cy = y + ry * 0.3;
      path = () => { ctx.beginPath(); ctx.ellipse(0, cy, rx, ry, 0, 0, TAU); }; top = cy - ry; bottom = cy + ry;
    } else if (o < 0.04) {
      ctx.beginPath(); ctx.moveTo(-w, y - c * 0.5); ctx.quadraticCurveTo(sk, y + c, w, y - c * 0.5 - sk * 0.35); ctx.stroke(); ctx.restore(); return;
    } else {
      const H = F * 0.3 * o, yl = y - c * 0.5, yr = y - c * 0.5 - sk * 0.35, ym = y + c * 0.35;
      path = () => { ctx.beginPath(); ctx.moveTo(-w, yl); ctx.quadraticCurveTo(sk, ym, w, yr); ctx.quadraticCurveTo(sk, ym + H * 2, -w, yl); ctx.closePath(); };
      top = Math.min(yl, ym); bottom = 0.25 * yl + 0.5 * (ym + H * 2) + 0.25 * yr;
    }
    path(); ctx.fillStyle = '#5a1530'; ctx.fill();
    ctx.save(); path(); ctx.clip();
    ctx.fillStyle = '#ff7f9f'; ctx.beginPath(); ctx.ellipse(sk * 0.4, bottom, w * 0.62, Math.max(F * 0.05, (bottom - top) * 0.45), 0, 0, TAU); ctx.fill();
    if (e.teeth) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-w * 1.3, top - F * 0.3, w * 2.6, F * 0.3 + Math.min(F * 0.055, (bottom - top) * 0.3)); }
    ctx.restore();
    path(); ctx.stroke();
    ctx.restore();
  }

  /* ---------- планеты: плоские узоры ---------- */
  const KINDS = [['terra', 'Земля'], ['mars', 'Красная'], ['gas', 'Полосатая'], ['ice', 'Ледяная'], ['rock', 'Кратеры'], ['cloudy', 'Облачная'], ['lava', 'Лавовая'], ['plain', 'Однотонная']];
  const KIND_ALIAS = { ocean: 'terra', desert: 'mars', toxic: 'cloudy' };
  function edgesFor(r, n, amp, seed) {
    const ws = []; let s = 0;
    for (let i = 0; i < n; i++) { const w = 0.6 + r() * 0.8; ws.push(w); s += w; }
    const e = [{ y: -1.1, a: 0, k: 1, p: 0 }]; let y = -1.1;
    for (let i = 0; i < n; i++) { y += (ws[i] / s) * 2.2; e.push({ y, a: i === n - 1 ? 0 : amp * (0.4 + r() * 0.8), k: 1 + Math.floor(r() * 3), p: r() * TAU }); }
    return e;
  }
  function planetPattern(kind, seed) {
    return tex('pp' + kind + '|' + seed, () => {
      const r = RNG(seed * 131 + 977), o = { blobs: [], craters: [], bands: [], edges: null, lines: [], cracks: [], wisps: [], caps: 0, spot: null };
      if (kind === 'terra') {
        const n = 4 + Math.floor(r() * 2);
        for (let i = 0; i < n; i++) {
          const x = (i / n) * 2 + r() * 0.2, y = (r() - 0.5) * 1.0, rx = 0.2 + r() * 0.2, ry = rx * (0.75 + r() * 0.45);
          o.blobs.push({ x, y, rx, ry, pts: blobPts(r, 11, 0.55), c: 2 });
          o.blobs.push({ x: x + (r() - 0.5) * rx * 1.2, y: y + (r() - 0.5) * ry, rx: rx * 0.6, ry: ry * 0.55, pts: blobPts(r, 9, 0.5), c: 2 });
          if (r() < 0.85) o.blobs.push({ x: x + (r() - 0.5) * rx * 0.5, y: y + (r() - 0.5) * ry * 0.4, rx: rx * 0.36, ry: ry * 0.3, pts: blobPts(r, 8, 0.5), c: 'd2' });
        }
        o.caps = 0.2;
        for (let i = 0; i < 5; i++) o.wisps.push({ x: r() * 2, y: (r() - 0.5) * 1.3, w: 0.28 + r() * 0.3, h: 0.07 + r() * 0.035 });
      } else if (kind === 'mars') {
        for (let i = 0; i < 5; i++) o.blobs.push({ x: r() * 2, y: (r() - 0.5) * 1.3, rx: 0.18 + r() * 0.24, ry: 0.1 + r() * 0.13, pts: blobPts(r, 10, 0.55), c: 2 });
        for (let i = 0; i < 6; i++) o.craters.push({ x: r() * 2, y: (r() - 0.5) * 1.5, r: 0.05 + r() * 0.07 });
        o.caps = 0.13;
      } else if (kind === 'gas') {
        const n = 7 + Math.floor(r() * 3); o.edges = edgesFor(r, n, 0.035, seed);
        const cols = [1, 2, 1, 3, 2, 1, 3, 1, 2, 3];
        for (let i = 0; i < n; i++) o.bands.push({ i, c: cols[(i + seed) % cols.length] });
        o.spot = { x: r() * 2, y: 0.18 + r() * 0.3, rx: 0.2, ry: 0.11 };
      } else if (kind === 'ice') {
        o.edges = edgesFor(r, 5, 0.05, seed);
        for (let i = 0; i < 5; i++) o.bands.push({ i, c: i % 2 ? 2 : 1 });
        o.spot = { x: r() * 2, y: -0.25 + r() * 0.5, rx: 0.13, ry: 0.07, dark: 1 };
      } else if (kind === 'rock') {
        for (let i = 0; i < 3; i++) o.blobs.push({ x: r() * 2, y: (r() - 0.5) * 1.2, rx: 0.2 + r() * 0.2, ry: 0.14 + r() * 0.14, pts: blobPts(r, 10, 0.5), c: 'm' });
        for (let i = 0; i < 11; i++) o.craters.push({ x: r() * 2, y: (r() - 0.5) * 1.7, r: 0.05 + Math.pow(r(), 2) * 0.16 });
      } else if (kind === 'cloudy') {
        for (let i = 0; i < 6; i++) o.lines.push({ y: -0.85 + i * 0.34 + (r() - 0.5) * 0.12, a: 0.06 + r() * 0.06, k: 1 + Math.floor(r() * 2), p: r() * TAU, w: 0.09 + r() * 0.08, c: i % 2 ? 3 : 2 });
      } else if (kind === 'lava') {
        for (let i = 0; i < 7; i++) { const pts = []; let x = 0, y = 0; const st = 4 + Math.floor(r() * 4), a = r() * TAU; for (let j = 0; j < st; j++) { const d = 0.08 + r() * 0.1, b = a + (r() - 0.5) * 1.4; x += Math.cos(b) * d; y += Math.sin(b) * d; pts.push([x, y]); } o.cracks.push({ x: r() * 2, y: (r() - 0.5) * 1.5, pts }); }
        for (let i = 0; i < 5; i++) o.blobs.push({ x: r() * 2, y: (r() - 0.5) * 1.5, rx: 0.06 + r() * 0.08, ry: 0.05 + r() * 0.06, pts: blobPts(r, 8, 0.4), c: 2 });
      }
      const rank = c => (c === 'm' ? 0 : c === 2 ? 1 : 2);
      o.blobs.sort((a, b) => rank(a.c) - rank(b.c));
      o.capPts = [blobPts(r, 14, 0.35), blobPts(r, 14, 0.35)];
      return o;
    });
  }
  function drawPlanetSurface(ctx, o, P, R) {
    const kind = KIND_ALIAS[P.kind] || P.kind, pt = planetPattern(kind, P.seed | 0), sh = ((P.i_spin2 || 0) / 360) * 2;
    const col = c => (c === 2 ? P.c2 : c === 3 ? P.c3 : c === 'd2' ? mixHex(P.c2, '#000000', 0.18) : c === 'm' ? mixHex(P.c1, P.c2, 0.45) : P.c1);
    const W = (x, r, fn) => { const px = ((((x - sh) % 2) + 2) % 2) - 1; fn(px); if (px - r < -1) fn(px + 2); if (px + r > 1) fn(px - 2); };
    ctx.save(); ctx.scale(R, R);
    ctx.fillStyle = P.c1; ctx.fillRect(-1.05, -1.05, 2.1, 2.1);
    if (pt.edges) {
      const ey = (e, x) => e.y + e.a * Math.sin((x + sh) * Math.PI * e.k + e.p);
      for (const b of pt.bands) {
        if (b.c === 1) continue;
        const e0 = pt.edges[b.i], e1 = pt.edges[b.i + 1];
        ctx.fillStyle = col(b.c); ctx.beginPath();
        for (let i = 0; i <= 24; i++) { const x = -1.05 + (i / 24) * 2.1; i ? ctx.lineTo(x, ey(e0, x)) : ctx.moveTo(x, ey(e0, x)); }
        for (let i = 24; i >= 0; i--) { const x = -1.05 + (i / 24) * 2.1; ctx.lineTo(x, ey(e1, x)); }
        ctx.closePath(); ctx.fill();
      }
    }
    if (pt.spot) {
      const s = pt.spot;
      W(s.x, s.rx, px => {
        ctx.fillStyle = s.dark ? darken(P.c1, 0.28) : P.c3; ctx.beginPath(); ctx.ellipse(px, s.y, s.rx, s.ry, 0, 0, TAU); ctx.fill();
        if (!s.dark) { ctx.fillStyle = mixHex(P.c2, '#8a2a18', 0.45); ctx.beginPath(); ctx.ellipse(px + 0.02, s.y + 0.005, s.rx * 0.62, s.ry * 0.55, 0, 0, TAU); ctx.fill(); }
      });
    }
    for (const l of pt.lines) {
      ctx.strokeStyle = col(l.c); ctx.lineWidth = l.w; ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i <= 30; i++) { const x = -1.1 + (i / 30) * 2.2, y = l.y + l.a * Math.sin((x + sh) * Math.PI * l.k + l.p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
    let lastC = null;
    for (let i = 0; i < pt.blobs.length; i++) {
      const b = pt.blobs[i];
      if (b.c !== lastC) { if (lastC !== null) ctx.fill(); ctx.fillStyle = col(b.c); ctx.beginPath(); lastC = b.c; }
      W(b.x, b.rx * 1.3, px => blobPath(ctx, px, b.y, b.rx, b.ry, b.pts));
    }
    if (lastC !== null) ctx.fill();
    if (pt.cracks.length) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [lwk, c] of [[0.055, P.c2], [0.022, P.c3]]) {
        ctx.strokeStyle = c; ctx.lineWidth = lwk; ctx.beginPath();
        for (const k of pt.cracks) W(k.x, 0.9, px => { ctx.moveTo(px, k.y); for (const q of k.pts) ctx.lineTo(px + q[0], k.y + q[1]); });
        ctx.stroke();
      }
    }
    if (pt.craters.length) {
      const cf = kind === 'rock' ? P.c2 : mixHex(P.c1, P.c2, 0.75), cr = kind === 'rock' ? P.c3 : lighten(P.c1, 0.28);
      for (const k of pt.craters) W(k.x, k.r, px => {
        ctx.save(); ctx.beginPath(); ctx.arc(px, k.y, k.r, 0, TAU); ctx.clip();
        ctx.fillStyle = cr; ctx.fill(); ctx.fillStyle = cf; ctx.beginPath(); ctx.arc(px - k.r * 0.22, k.y - k.r * 0.22, k.r, 0, TAU); ctx.fill();
        ctx.restore();
      });
    }
    if (pt.caps) {
      ctx.fillStyle = P.c3; ctx.beginPath();
      blobPath(ctx, 0, -1.02, 1.3, pt.caps * 1.6, pt.capPts[0]); blobPath(ctx, 0, 1.02, 1.3, pt.caps * 1.3, pt.capPts[1]);
      ctx.fill();
    }
    if (pt.wisps.length && P.clouds > 0) {
      ctx.fillStyle = rgba('#ffffff', Math.min(1, 0.95 * P.clouds * 1.6));
      ctx.beginPath();
      const n = Math.ceil(pt.wisps.length * Math.min(1, P.clouds * 1.4));
      for (let i = 0; i < n; i++) { const w = pt.wisps[i]; W(w.x - sh * 0.3, w.w, px => { rrect(ctx, px - w.w / 2, w.y - w.h / 2, w.w, w.h, w.h / 2); rrect(ctx, px - w.w * 0.15, w.y + w.h * 0.25, w.w * 0.55, w.h * 0.9, w.h * 0.45); }); }
      ctx.fill();
    }
    ctx.restore();
  }
  function ringPart(ctx, P, R, front, ow) {
    const Ro = R * P.ringSize, Ri = R * Math.max(1.1, P.ringSize * 0.64), tl = P.ringTilt;
    ctx.save(); ctx.rotate((P.ringAngle || 0) * D2R);
    ctx.beginPath(); if (front) ctx.rect(-Ro * 1.2, 0, Ro * 2.4, Ro * 1.2); else ctx.rect(-Ro * 1.2, -Ro * 1.2, Ro * 2.4, Ro * 1.2); ctx.clip();
    const band = (ro, ri) => { ctx.beginPath(); ctx.ellipse(0, 0, ro, ro * tl, 0, 0, TAU); ctx.moveTo(ri, 0); ctx.ellipse(0, 0, ri, ri * tl, 0, 0, TAU); };
    band(Ro, Ri); ctx.fillStyle = P.ringColor; ctx.fill('evenodd');
    band(lerp(Ri, Ro, 0.62), lerp(Ri, Ro, 0.46)); ctx.fillStyle = darken(P.ringColor, 0.2); ctx.fill('evenodd');
    band(lerp(Ri, Ro, 0.25), lerp(Ri, Ro, 0.14)); ctx.fillStyle = lighten(P.ringColor, 0.3); ctx.fill('evenodd');
    if (ow) { ctx.beginPath(); ctx.ellipse(0, 0, Ro, Ro * tl, 0, 0, TAU); ctx.moveTo(Ri, 0); ctx.ellipse(0, 0, Ri, Ri * tl, 0, 0, TAU); ink(ctx, ow, P.lineColor); }
    ctx.restore();
  }
  function shadeAndGloss(ctx, P, R) {
    const a = ((P.light == null ? -135 : P.light) - (P.rot || 0) - (P.i_spin || 0)) * D2R;
    if (P.shade > 0) {
      ctx.fillStyle = rgba('#120a35', 0.45 * P.shade); ctx.beginPath(); ctx.rect(-R * 1.1, -R * 1.1, R * 2.2, R * 2.2);
      ctx.moveTo(Math.cos(a) * R * 0.3 + R * 1.06, Math.sin(a) * R * 0.3); ctx.arc(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3, R * 1.06, 0, TAU); ctx.fill('evenodd');
    }
    if (P.gloss) {
      ctx.fillStyle = rgba('#ffffff', 0.55); ctx.beginPath(); ctx.ellipse(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, R * 0.2, R * 0.085, a + Math.PI / 2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(Math.cos(a + 0.5) * R * 0.66, Math.sin(a + 0.5) * R * 0.66, R * 0.04, 0, TAU); ctx.fill();
    }
  }

  /* ---------- камни ---------- */
  function rockShape(seed, rough) {
    return tex('rk' + seed + '|' + rough.toFixed(2), () => {
      const r = RNG(seed * 59 + 13), pts = blobPts(r, 12, 0.25 + rough * 0.5), cr = [];
      for (let i = 0; i < 3 + Math.floor(r() * 2); i++) { const a = r() * TAU, d = r() * 0.55; cr.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8, r: 0.1 + r() * 0.14 }); }
      const path = new Path2D(); blobPath(path, 0, 0, 1, 0.86, pts);
      return { pts, cr, path };
    });
  }
  function drawRock(ctx, sh, R, c1, c2, ow, lc, craters) {
    ctx.save(); ctx.scale(R, R);
    ctx.fillStyle = c1; ctx.fill(sh.path);
    if (craters) {
      ctx.save(); ctx.clip(sh.path);
      for (const k of sh.cr) { if (craters === 'edge' && Math.hypot(k.x, k.y) < 0.5) continue; ctx.save(); ctx.beginPath(); ctx.arc(k.x, k.y, k.r, 0, TAU); ctx.clip(); ctx.fillStyle = lighten(c1, 0.25); ctx.fill(); ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(k.x - k.r * 0.22, k.y - k.r * 0.22, k.r, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.restore();
    }
    if (ow > 0) { ctx.lineWidth = ow / R; ctx.strokeStyle = lc; ctx.lineJoin = 'round'; ctx.stroke(sh.path); }
    ctx.restore();
  }

  /* ---------- корабли ---------- */
  const SHIPS = [['rocket', 'Ракета'], ['arrow', 'Остроносый'], ['ufo', 'Тарелка'], ['satellite', 'Спутник']];
  const SHIP_BOX = { rocket: [0.56, 0.4], arrow: [0.66, 0.38], ufo: [0.54, 0.32], satellite: [0.56, 0.36], fighter: [0.66, 0.38], cruiser: [0.56, 0.4], station: [0.56, 0.36] };
  const SHIP_ALIAS = { fighter: 'arrow', cruiser: 'rocket', station: 'satellite', shuttle: 'rocket' };
  function shipPaths() {
    return tex('shipPaths', () => {
      const p = s => new Path2D(s);
      return {
        rocket: {
          body: p('M0.54 0 C0.44 -0.12 0.28 -0.18 0.08 -0.18 L-0.36 -0.165 Q-0.44 -0.16 -0.44 -0.1 L-0.44 0.1 Q-0.44 0.16 -0.36 0.165 L0.08 0.18 C0.28 0.18 0.44 0.12 0.54 0 Z'),
          nose: p('M0.33 -0.3 Q0.27 0 0.33 0.3 L0.7 0.3 L0.7 -0.3 Z'),
          band: p('M-0.3 -0.3 L-0.22 -0.3 L-0.22 0.3 L-0.3 0.3 Z'),
          finT: p('M-0.1 -0.16 Q-0.3 -0.2 -0.43 -0.37 L-0.51 -0.35 Q-0.48 -0.22 -0.43 -0.12 Z'),
          finB: p('M-0.1 0.16 Q-0.3 0.2 -0.43 0.37 L-0.51 0.35 Q-0.48 0.22 -0.43 0.12 Z'),
          finM: p('M-0.12 0 L-0.43 -0.04 L-0.51 -0.035 L-0.51 0.035 L-0.43 0.04 Z'),
          nozzle: p('M-0.44 -0.09 L-0.52 -0.12 L-0.52 0.12 L-0.44 0.09 Z'),
        },
        arrow: {
          body: p('M0.64 0 L0.2 -0.06 Q0 -0.09 -0.32 -0.085 L-0.43 -0.07 L-0.43 0.07 L-0.32 0.085 Q0 0.09 0.2 0.06 Z'),
          wingT: p('M0.12 -0.06 L-0.2 -0.33 Q-0.27 -0.37 -0.34 -0.36 L-0.3 -0.07 Z'),
          wingB: p('M0.12 0.06 L-0.2 0.33 Q-0.27 0.37 -0.34 0.36 L-0.3 0.07 Z'),
          tips: p('M-0.5 -0.5 L0.2 -0.5 L0.2 -0.27 L-0.5 -0.27 Z M-0.5 0.5 L0.2 0.5 L0.2 0.27 L-0.5 0.27 Z'),
          finT: p('M-0.24 -0.075 L-0.39 -0.17 L-0.44 -0.165 L-0.41 -0.06 Z'),
          finB: p('M-0.24 0.075 L-0.39 0.17 L-0.44 0.165 L-0.41 0.06 Z'),
          stripe: p('M0.5 -0.008 L-0.43 -0.028 L-0.43 0.028 L0.5 0.008 Z'),
          noseTip: p('M0.47 -0.2 L0.8 -0.2 L0.8 0.2 L0.47 0.2 Z'),
          eng: p('M-0.43 -0.075 L-0.48 -0.07 L-0.48 -0.02 L-0.43 -0.02 Z M-0.43 0.075 L-0.48 0.07 L-0.48 0.02 L-0.43 0.02 Z'),
        },
        ufo: {
          dome: p('M-0.22 -0.01 C-0.22 -0.3 0.22 -0.3 0.22 -0.01 Z'),
        },
        satellite: {
          panL: p('M-0.54 -0.1 L-0.2 -0.1 L-0.2 0.1 L-0.54 0.1 Z'),
          panR: p('M0.2 -0.1 L0.54 -0.1 L0.54 0.1 L0.2 0.1 Z'),
          body: p('M-0.13 -0.12 Q-0.13 -0.14 -0.11 -0.14 L0.11 -0.14 Q0.13 -0.14 0.13 -0.12 L0.13 0.12 Q0.13 0.14 0.11 0.14 L-0.11 0.14 Q-0.13 0.14 -0.13 0.12 Z'),
          dish: p('M-0.13 -0.2 Q0 -0.08 0.13 -0.2 Z'),
        },
      };
    });
  }
  function drawShip(ctx, P, t, env) {
    const L = P.size, model = SHIP_ALIAS[P.model] || P.model, SP = shipPaths()[model] || shipPaths().rocket, ow = olw(P, L * 0.5, env), lw = ow / L;
    const FL = [P.flame, '#ffd23f', '#fff6d6'];
    ctx.save(); ctx.scale(L, L); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const fillInk = (path, col) => { ctx.fillStyle = col; ctx.fill(path); if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = P.lineColor; ctx.stroke(path); } };
    if (model === 'rocket') {
      flame(ctx, -0.52, 0, 0.1, 0.6 * P.thrust, FL, t, 1);
      fillInk(SP.finT, P.c2); fillInk(SP.finB, P.c2); fillInk(SP.nozzle, '#7d8599');
      ctx.fillStyle = P.c1; ctx.fill(SP.body);
      ctx.save(); ctx.clip(SP.body); ctx.fillStyle = P.c2; ctx.fill(SP.nose); ctx.fill(SP.band); ctx.restore();
      if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = P.lineColor; ctx.stroke(SP.body); }
      ctx.beginPath(); ctx.arc(0.12, 0, 0.085, 0, TAU); ctx.fillStyle = '#e8edf5'; ctx.fill(); if (lw > 0) ink(ctx, lw, P.lineColor);
      ctx.beginPath(); ctx.arc(0.12, 0, 0.058, 0, TAU); ctx.fillStyle = P.c3; ctx.fill(); if (lw > 0) ink(ctx, lw * 0.8, P.lineColor);
      ctx.fillStyle = rgba('#ffffff', 0.85); ctx.beginPath(); ctx.arc(0.1, -0.02, 0.018, 0, TAU); ctx.fill();
    } else if (model === 'arrow') {
      flame(ctx, -0.48, -0.045, 0.032, 0.42 * P.thrust, FL, t, 1); flame(ctx, -0.48, 0.045, 0.032, 0.42 * P.thrust, FL, t, 2.3);
      for (const w of [SP.wingT, SP.wingB]) { ctx.fillStyle = P.c1; ctx.fill(w); ctx.save(); ctx.clip(w); ctx.fillStyle = P.c2; ctx.fill(SP.tips); ctx.restore(); if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = P.lineColor; ctx.stroke(w); } }
      fillInk(SP.finT, P.c2); fillInk(SP.finB, P.c2); fillInk(SP.eng, '#7d8599');
      ctx.fillStyle = P.c1; ctx.fill(SP.body);
      ctx.save(); ctx.clip(SP.body); ctx.fillStyle = P.c2; ctx.fill(SP.stripe); ctx.fill(SP.noseTip); ctx.restore();
      if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = P.lineColor; ctx.stroke(SP.body); }
      ctx.beginPath(); ctx.ellipse(0.14, -0.028, 0.13, 0.04, -0.05, 0, TAU); ctx.fillStyle = P.c3; ctx.fill(); if (lw > 0) ink(ctx, lw, P.lineColor);
      ctx.fillStyle = rgba('#ffffff', 0.8); ctx.beginPath(); ctx.ellipse(0.17, -0.042, 0.05, 0.011, -0.08, 0, TAU); ctx.fill();
    } else if (model === 'ufo') {
      if (P.thrust > 0.01) {
        ctx.save(); ctx.globalAlpha *= Math.min(1, P.thrust) * 0.45; ctx.fillStyle = P.flame; ctx.beginPath(); ctx.moveTo(-0.14, 0.1); ctx.lineTo(0.14, 0.1); ctx.lineTo(0.42, 0.95); ctx.lineTo(-0.42, 0.95); ctx.closePath(); ctx.fill();
        ctx.globalAlpha *= 0.6; ctx.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) { const u = (t * 0.9 + i / 3) % 1, y = 0.12 + u * 0.8, hw = 0.14 + u * 0.28; ctx.fillRect(-hw, y, hw * 2, 0.025); } ctx.restore();
      }
      ctx.save(); ctx.globalAlpha *= 0.92; fillInk(SP.dome, P.c3); ctx.restore();
      ctx.fillStyle = rgba('#ffffff', 0.7); ctx.beginPath(); ctx.ellipse(-0.08, -0.15, 0.06, 0.025, -0.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0.03, 0.52, 0.13, 0, 0, TAU); ctx.fillStyle = P.c1; ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = darken(P.c1, 0.22); ctx.fillRect(-0.6, 0.06, 1.2, 0.2); ctx.restore();
      ctx.beginPath(); ctx.ellipse(0, 0.03, 0.52, 0.13, 0, 0, TAU); if (lw > 0) ink(ctx, lw, P.lineColor);
      if (P.lights) [-0.36, -0.18, 0, 0.18, 0.36].forEach((x, i) => lamp(ctx, x, 0.035 + Math.abs(x) * -0.05, 0.035, P.c2, t, i * 0.26));
    } else {
      ctx.strokeStyle = '#8a93a8'; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(-0.2, 0); ctx.lineTo(0.2, 0); ctx.moveTo(0, -0.14); ctx.lineTo(0, -0.3); ctx.stroke();
      for (const pn of [SP.panL, SP.panR]) {
        fillInk(pn, P.c3); ctx.save(); ctx.clip(pn); ctx.strokeStyle = darken(P.c3, 0.35); ctx.lineWidth = 0.012; ctx.beginPath();
        for (let x = -0.54; x <= 0.54; x += 0.085) { ctx.moveTo(x, -0.1); ctx.lineTo(x, 0.1); } ctx.moveTo(-0.6, 0); ctx.lineTo(0.6, 0); ctx.stroke(); ctx.restore();
        if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = P.lineColor; ctx.stroke(pn); }
      }
      fillInk(SP.dish, P.c1); fillInk(SP.body, P.c2);
      ctx.fillStyle = darken(P.c2, 0.2); ctx.fillRect(-0.13, 0.03, 0.26, 0.03);
      if (P.lights) lamp(ctx, 0, -0.31, 0.03, '#ff4d6d', t, 0); else { ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(0, -0.31, 0.03, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }

  /* ---------- космонавт ---------- */
  function drawAstro(ctx, o, P, t, env) {
    const H = P.size, ow = olw(P, H * 0.5, env), lw = ow / H, wv = P.wave;
    ctx.save(); ctx.scale(H, H); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const limb = (x0, y0, x1, y1, w, col) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); if (lw > 0) { ctx.strokeStyle = P.lineColor; ctx.lineWidth = w + lw * 2; ctx.stroke(); } ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); };
    const shape = (fn, col) => { ctx.beginPath(); fn(); ctx.fillStyle = col; ctx.fill(); if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = P.lineColor; ctx.stroke(); } };
    shape(() => rrect(ctx, -0.23, -0.12, 0.46, 0.34, 0.07), darken(P.c1, 0.16));
    limb(-0.08, 0.2, -0.1, 0.4, 0.12, P.c1); limb(0.08, 0.2, 0.1, 0.4, 0.12, P.c1);
    shape(() => rrect(ctx, -0.17, 0.38, 0.14, 0.08, 0.035), P.c3); shape(() => rrect(ctx, 0.03, 0.38, 0.14, 0.08, 0.035), P.c3);
    const la = 1.95 + Math.sin(t * 2.1) * 0.06, hx = -0.17 + Math.cos(la) * 0.25, hy = 0.02 + Math.sin(la) * 0.25;
    limb(-0.17, 0.02, hx, hy, 0.105, P.c1);
    shape(() => rrect(ctx, -0.19, -0.07, 0.38, 0.32, 0.1), P.c1);
    shape(() => rrect(ctx, -0.09, 0.02, 0.18, 0.1, 0.025), '#d9dfeb');
    ctx.fillStyle = P.c3; ctx.beginPath(); ctx.arc(-0.045, 0.07, 0.02, 0, TAU); ctx.fill(); ctx.fillStyle = '#5ad1ff'; ctx.beginPath(); ctx.arc(0.01, 0.07, 0.02, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0.055, 0.07, 0.015, 0, TAU); ctx.fill();
    const ra = lerp(1.2, -1.45, Math.min(1, wv * 2.2)) - wv * 0.5 * Math.sin(t * 7), rhx = 0.17 + Math.cos(ra) * 0.25, rhy = 0.02 + Math.sin(ra) * 0.25;
    limb(0.17, 0.02, rhx, rhy, 0.105, P.c1);
    shape(() => ctx.arc(hx, hy, 0.06, 0, TAU), P.c3); shape(() => ctx.arc(rhx, rhy, 0.06, 0, TAU), P.c3);
    limb(0.12, -0.36, 0.17, -0.45, 0.018, '#9aa3b8'); shape(() => ctx.arc(0.17, -0.45, 0.028, 0, TAU), P.c3);
    shape(() => ctx.arc(0, -0.22, 0.2, 0, TAU), P.c1);
    ctx.beginPath(); ctx.ellipse(0, -0.21, 0.152, 0.122, 0, 0, TAU);
    if (P.face) { ctx.fillStyle = P.skin; ctx.fill(); } else { ctx.fillStyle = P.c2; ctx.fill(); }
    ctx.restore();
    if (P.face) { ctx.save(); ctx.beginPath(); ctx.ellipse(0, -0.21 * H, 0.152 * H, 0.122 * H, 0, 0, TAU); ctx.clip(); ctx.translate(0, -0.2 * H); drawFace(ctx, o, Object.assign({}, P, { faceY: (P.faceY || 0) + 0.04 }), t, 0.15 * H, env); ctx.restore(); }
    ctx.save(); ctx.scale(H, H);
    ctx.beginPath(); ctx.ellipse(0, -0.21, 0.152, 0.122, 0, 0, TAU);
    if (P.face) { ctx.fillStyle = rgba(P.c2, 0.22); ctx.fill(); }
    if (lw > 0) ink(ctx, lw, P.lineColor);
    ctx.fillStyle = rgba('#ffffff', 0.75); ctx.beginPath(); ctx.ellipse(-0.07, -0.27, 0.045, 0.018, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ---------- текст ---------- */
  function textLines(P) { return String(P.text == null ? '' : P.text).split('\n'); }
  function lineW(ln, sp) { if (!sp) return MC.measureText(ln).width; let w = 0; for (const ch of ln) w += MC.measureText(ch).width + sp; return Math.max(0, w - sp); }
  function measureText(P) {
    MC.font = fontCss(P.font, P.size);
    const sp = (P.spacing || 0) * P.size, lines = textLines(P);
    let w = 0;
    for (const ln of lines) w = Math.max(w, lineW(ln, sp));
    const pad = P.style === 'cartoon' || P.style === 'shadow' ? P.size * 0.12 : 0;
    return [w + pad * 2, lines.length * P.size * 1.18 + pad * 2];
  }
  /* рисует строки с печатью букв; paint(строка, x, y, альфа) решает, как именно */
  function typeLines(ctx, lines, widths, maxW, lh, align, sp, shown, paint) {
    let left = shown;
    const base = ctx.globalAlpha;
    lines.forEach((ln, i) => {
      const y = (i - (lines.length - 1) / 2) * lh, w = widths[i];
      let x = align === 'left' ? -maxW / 2 : align === 'right' ? maxW / 2 - w : -w / 2;
      const chars = [...ln];
      ctx.textAlign = 'left';
      if (!sp && left >= chars.length) { paint(ln, x, y, 1); left -= chars.length; return; }
      for (const ch of chars) {
        if (left <= 0) break;
        paint(ch, x, y, Math.min(1, left));
        x += MC.measureText(ch).width + sp; left -= 1;
      }
    });
    ctx.globalAlpha = base;
  }
  function drawText(ctx, P, env) {
    ctx.font = fontCss(P.font, P.size); MC.font = ctx.font;
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const lines = textLines(P), lh = P.size * 1.18, sp = (P.spacing || 0) * P.size;
    const total = lines.reduce((a, l) => a + [...l].length, 0), shown = P.reveal >= 1 ? Infinity : P.reveal * total;
    const widths = lines.map(l => lineW(l, sp)), maxW = Math.max(1, ...widths), base = ctx.globalAlpha;
    const pass = (fn) => typeLines(ctx, lines, widths, maxW, lh, P.align, sp, shown, (s, x, y, a) => { ctx.globalAlpha = base * a; fn(s, x, y); });
    if (P.glow > 0) { ctx.save(); ctx.shadowColor = P.glowColor; ctx.shadowBlur = P.glow * P.size * 0.5 * env.ps; ctx.fillStyle = P.color; pass((s, x, y) => ctx.fillText(s, x, y)); ctx.restore(); }
    if (P.style === 'cartoon') { ctx.strokeStyle = P.stroke; ctx.lineWidth = P.size * 0.2; pass((s, x, y) => ctx.strokeText(s, x, y)); }
    if (P.style === 'shadow') { ctx.fillStyle = P.stroke; const d = P.size * 0.07; pass((s, x, y) => ctx.fillText(s, x + d, y + d)); }
    if (P.style === 'outline') { ctx.strokeStyle = P.color; ctx.lineWidth = Math.max(1 / env.ps, P.size * 0.05); pass((s, x, y) => ctx.strokeText(s, x, y)); return; }
    ctx.fillStyle = P.color; pass((s, x, y) => ctx.fillText(s, x, y));
    ctx.globalAlpha = base;
  }
  function wrapLines(P) {
    MC.font = fontCss(P.font, P.size);
    const out = [];
    for (const para of String(P.text == null ? '' : P.text).split('\n')) {
      const words = para.split(/\s+/).filter(Boolean); let line = '';
      if (!words.length) { out.push(''); continue; }
      for (const w of words) { const tl = line ? line + ' ' + w : w; if (MC.measureText(tl).width > P.width && line) { out.push(line); line = w; } else line = tl; }
      out.push(line);
    }
    return out;
  }
  function drawCrawl(ctx, P) {
    const lines = wrapLines(P), lh = P.size * 1.35, Hc = lines.length * lh, Bt = 520, Ht = 420, F = 520;
    ctx.font = fontCss(P.font, P.size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = P.color;
    const travel = Hc + F * 2.2, base = ctx.globalAlpha;
    for (let i = 0; i < lines.length; i++) {
      const p = P.scroll * travel - (i + 1) * lh;
      if (p < -lh * 1.5) continue;
      const s = F / (F + Math.max(0, p) * (0.6 + P.tilt)); const y = Bt - (Bt + Ht) * (1 - s) - (p < 0 ? p : 0);
      if (s < 0.06) continue;
      ctx.save(); ctx.translate(0, y); ctx.scale(s, s * (1 - 0.45 * P.tilt)); ctx.globalAlpha = base * sstep(0.06, 0.25, s) * (p < 0 ? clamp(1 + p / lh, 0, 1) : 1);
      ctx.fillText(lines[i], 0, 0); ctx.restore();
    }
  }

  /* ---------- реплика (пузырь) ---------- */
  function bubbleGeom(P) {
    const lines = wrapLines(P), sp = 0;
    MC.font = fontCss(P.font, P.size);
    const widths = lines.map(l => lineW(l, sp)), maxW = Math.max(P.size * 1.2, ...widths), lh = P.size * 1.2;
    const pad = P.size * 0.6, hw = maxW / 2 + pad, hh = (lines.length * lh) / 2 + pad * 0.75;
    const a = P.tail * D2R, dx = Math.cos(a), dy = Math.sin(a);
    let k;
    if (P.shape === 'box') k = Math.min(hw / Math.max(1e-6, Math.abs(dx)), hh / Math.max(1e-6, Math.abs(dy)));
    else k = 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh));
    const bx = dx * k, by = dy * k, tx = bx + dx * P.tailLen, ty = by + dy * P.tailLen;
    return { lines, widths, maxW, lh, hw, hh, dx, dy, bx, by, tx, ty };
  }
  function bodyPath(ctx, P, g) {
    const { hw, hh } = g;
    if (P.shape === 'box') { rrect(ctx, -hw, -hh, hw * 2, hh * 2, Math.min(hh, P.size * 0.35)); return; }
    if (P.shape === 'shout') {
      const n = Math.max(12, Math.round((hw + hh) / (P.size * 0.35)));
      for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, k = i % 2 ? 1.0 : 1.22 + 0.1 * Math.sin(i * 1.7); const x = Math.cos(a) * hw * k, y = Math.sin(a) * hh * k; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); return;
    }
    if (P.shape === 'think') {
      const n = Math.max(8, Math.round((hw + hh) / (P.size * 0.55)));
      const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push([Math.cos(a) * hw, Math.sin(a) * hh]); }
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < n; i++) { const p0 = pts[i], p1 = pts[(i + 1) % n], mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, len = Math.hypot(mx, my) || 1; ctx.quadraticCurveTo(mx + (mx / len) * P.size * 0.55, my + (my / len) * P.size * 0.55, p1[0], p1[1]); }
      ctx.closePath(); return;
    }
    const r = Math.min(hh, hw) * 0.95;
    rrect(ctx, -hw, -hh, hw * 2, hh * 2, r);
  }
  function tailPath(ctx, P, g) {
    if (P.tailLen < 1) return;
    const { dx, dy, bx, by, tx, ty, hw, hh } = g, nx = -dy, ny = dx, bw = Math.min(hw, hh) * 0.42;
    if (P.shape === 'think') {
      for (let i = 0; i < 3; i++) { const u = 0.25 + i * 0.32, r = P.size * (0.34 - i * 0.09); ctx.moveTo(bx + (tx - bx) * u + r, by + (ty - by) * u); ctx.arc(bx + (tx - bx) * u, by + (ty - by) * u, r, 0, TAU); }
      return;
    }
    const ix = bx - dx * bw * 0.9, iy = by - dy * bw * 0.9;
    ctx.moveTo(ix + nx * bw, iy + ny * bw);
    ctx.quadraticCurveTo(bx + nx * bw * 0.2 + (tx - bx) * 0.5, by + ny * bw * 0.2 + (ty - by) * 0.5, tx, ty);
    ctx.quadraticCurveTo(bx - nx * bw * 0.6 + (tx - bx) * 0.35, by - ny * bw * 0.6 + (ty - by) * 0.35, ix - nx * bw, iy - ny * bw);
    ctx.closePath();
  }
  function drawBubble(ctx, P, env) {
    const g = bubbleGeom(P), ow = P.line > 0 ? Math.max(1 / env.ps, P.line * P.size * 0.1) : 0;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); bodyPath(ctx, P, g); tailPath(ctx, P, g);
    if (ow > 0) { ctx.lineWidth = ow * 2; ctx.strokeStyle = P.lineColor; ctx.stroke(); }
    ctx.fillStyle = P.fill; ctx.beginPath(); bodyPath(ctx, P, g); ctx.fill(); ctx.beginPath(); tailPath(ctx, P, g); ctx.fill();
    ctx.font = fontCss(P.font, P.size); MC.font = ctx.font; ctx.textBaseline = 'middle'; ctx.fillStyle = P.color;
    const total = g.lines.reduce((a, l) => a + [...l].length, 0), shown = P.reveal >= 1 ? Infinity : P.reveal * total, base = ctx.globalAlpha;
    typeLines(ctx, g.lines, g.widths, g.maxW, g.lh, 'center', 0, shown, (s, x, y, a) => { ctx.globalAlpha = base * a; ctx.fillText(s, x, y + P.size * 0.04); });
  }

  /* ---------- рисунок ---------- */
  function frameAt(o, t) { const fr = o.frames || []; let f = null; for (const x of fr) { if (x.t <= t + 1e-6) f = x; else break; } return f || null; }
  function strokesPath(ctx, p, n) {
    ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    if (n === 1) { ctx.lineTo(p[0] + 0.01, p[1]); return; }
    for (let i = 1; i < n - 1; i++) { const x = p[i * 3], y = p[i * 3 + 1], nx = p[i * 3 + 3], ny = p[i * 3 + 4]; ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2); }
    ctx.lineTo(p[(n - 1) * 3], p[(n - 1) * 3 + 1]);
  }
  function drawStrokes(ctx, strokes, P, reveal, tint, alpha) {
    if (!strokes || !strokes.length) return;
    let total = 0; for (const s of strokes) total += s.p.length / 3;
    let left = reveal >= 1 ? Infinity : reveal * total;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const base = ctx.globalAlpha * (alpha == null ? 1 : alpha);
    for (const s of strokes) {
      if (left <= 0) break;
      const n = Math.min(s.p.length / 3, Math.ceil(left)); left -= s.p.length / 3;
      const col = tint || s.c, w = s.w * P.width;
      if (P.glow > 0 && !tint) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = base * 0.22 * P.glow; ctx.strokeStyle = col; ctx.lineWidth = w * 3.2; strokesPath(ctx, s.p, n); ctx.stroke();
        ctx.globalAlpha = base * 0.4 * P.glow; ctx.lineWidth = w * 1.8; ctx.stroke(); ctx.restore();
      }
      ctx.globalAlpha = base; ctx.strokeStyle = col;
      if (!s.pr) { ctx.lineWidth = w; strokesPath(ctx, s.p, n); ctx.stroke(); }
      else for (let i = 1; i < n; i++) { ctx.lineWidth = w * (0.25 + s.p[i * 3 + 2] * 1.1); ctx.beginPath(); ctx.moveTo(s.p[i * 3 - 3], s.p[i * 3 - 2]); ctx.lineTo(s.p[i * 3], s.p[i * 3 + 1]); ctx.stroke(); }
    }
    ctx.globalAlpha = base;
  }
  function strokesBox(o, t) {
    const f = frameAt(o, t); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    if (f) for (const s of f.s) for (let i = 0; i < s.p.length; i += 3) { x0 = Math.min(x0, s.p[i]); y0 = Math.min(y0, s.p[i + 1]); x1 = Math.max(x1, s.p[i]); y1 = Math.max(y1, s.p[i + 1]); }
    if (x0 > x1) return [-60, -60, 60, 60];
    return [x0 - 10, y0 - 10, x1 + 10, y1 + 10];
  }

  /* ---------- взрывы и эффекты ---------- */
  const easeOut = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
  function burstPath(ctx, n, ro, ri, rnd, rot) {
    for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, r = (i % 2 ? ri : ro) * (0.82 + 0.36 * rnd[i % rnd.length]); i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath();
  }
  function drawBoom(ctx, P, t, env) {
    const age = t - P.start, life = Math.max(0.1, P.life), p = age / life, Sz = P.size;
    if (age < 0 || p > 1) return;
    const r = RNG(P.seed * 31 + 7), rnd = []; for (let i = 0; i < 24; i++) rnd.push(r());
    const base = ctx.globalAlpha, kind = P.kind === 'nova' ? 'ring' : P.kind;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (kind === 'flash') {
      const k = easeOut(p / 0.35); ctx.globalAlpha = base * (1 - sstep(0.15, 1, p)); ctx.fillStyle = P.c1; ctx.beginPath(); ctx.arc(0, 0, Sz * (0.3 + 0.7 * k), 0, TAU); ctx.fill();
      ctx.globalAlpha = base * (1 - sstep(0, 0.6, p)); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, Sz * 0.6 * k, 0, TAU); ctx.fill();
      return;
    }
    if (kind === 'ring') {
      ctx.globalAlpha = base * (1 - sstep(0, 0.25, p)); ctx.fillStyle = P.c1; ctx.beginPath(); ctx.arc(0, 0, Sz * 0.45 * easeOut(p * 4), 0, TAU); ctx.fill();
      for (let i = 0; i < 3; i++) { const q = clamp((p - i * 0.12) / 0.7, 0, 1); if (q <= 0 || q >= 1) continue; ctx.globalAlpha = base * (1 - q); ctx.strokeStyle = i === 1 ? P.c2 : P.c3; ctx.lineWidth = Sz * 0.06 * (1 - q * 0.6); ctx.beginPath(); ctx.arc(0, 0, Sz * easeOut(q), 0, TAU); ctx.stroke(); }
      return;
    }
    if (kind === 'sparks') {
      const n = 14;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd[i] * 0.4, d = Sz * easeOut(p) * (0.5 + rnd[(i + 5) % 24] * 0.6), s = Sz * 0.12 * (1 - p) * (0.6 + rnd[i % 24] * 0.6); ctx.globalAlpha = base * (1 - sstep(0.6, 1, p)); ctx.fillStyle = i % 2 ? P.c1 : P.c2; ctx.beginPath(); sparklePath(ctx, Math.cos(a) * d, Math.sin(a) * d, s, 0.18); ctx.fill(); }
      return;
    }
    if (kind === 'pop') {
      const g = easeOut(p * 2.2), sh = 1 - sstep(0.45, 1, p);
      ctx.globalAlpha = base * sh; ctx.fillStyle = P.c3;
      ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + rnd[i], d = Sz * 0.45 * g, rr = Sz * (0.22 + rnd[i + 7] * 0.12) * (0.4 + 0.6 * g) * sh; ctx.moveTo(Math.cos(a) * d + rr, Math.sin(a) * d); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, rr, 0, TAU); }
      ctx.fill();
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3, d = Sz * (0.6 + 0.5 * easeOut(p)); ctx.fillStyle = P.c1; ctx.beginPath(); sparklePath(ctx, Math.cos(a) * d, Math.sin(a) * d, Sz * 0.11 * (1 - p), 0.18); ctx.fill(); }
      return;
    }
    /* обычный мультяшный взрыв */
    if (p < 0.12) { ctx.globalAlpha = base * (1 - p / 0.12); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, Sz * 1.1 * easeOut(p / 0.12), 0, TAU); ctx.fill(); }
    const sp = clamp((p - 0.2) / 0.8, 0, 1);
    if (sp > 0) {
      ctx.globalAlpha = base * (1 - sstep(0.5, 1, sp)); ctx.fillStyle = '#4b4560'; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + rnd[i] * 0.6, d = Sz * (0.35 + 0.55 * easeOut(sp)) * (0.7 + rnd[i + 8] * 0.4), rr = Sz * (0.18 + rnd[i + 4] * 0.12) * (0.5 + sp); ctx.moveTo(Math.cos(a) * d + rr, Math.sin(a) * d - sp * Sz * 0.15); ctx.arc(Math.cos(a) * d, Math.sin(a) * d - sp * Sz * 0.15, rr, 0, TAU); }
      ctx.fill();
    }
    const grow = easeOut(p * 3.2), shrink = 1 - sstep(0.45, 0.95, p), R1 = Sz * (0.35 + 0.65 * grow) * shrink;
    if (R1 > 0.5) {
      ctx.globalAlpha = base;
      const rot = p * 0.6;
      const layers = [[P.c2, 1, 0.62], ['#ffb21f', 0.74, 0.5], [P.c1, 0.44, 0.36]];
      for (const [c, k, ki] of layers) { ctx.fillStyle = c; ctx.beginPath(); burstPath(ctx, 11, R1 * k, R1 * k * ki, rnd, rot); ctx.fill(); }
    }
    const n = Math.round(P.debris);
    if (n > 0) {
      const rd = RNG(P.seed * 17 + 3);
      for (let i = 0; i < n; i++) {
        const a = rd() * TAU, v = 0.6 + rd() * 0.9, s = Sz * (0.03 + rd() * 0.05), spin = (rd() - 0.5) * 12, hot = rd() < 0.4;
        const d = Sz * 1.3 * v * easeOut(p * 1.3); ctx.globalAlpha = base * (1 - sstep(0.7, 1, p));
        ctx.save(); ctx.translate(Math.cos(a) * d, Math.sin(a) * d); ctx.rotate(spin * p);
        ctx.fillStyle = hot ? '#ffb21f' : '#3a3346'; ctx.beginPath(); ctx.moveTo(-s, -s * 0.6); ctx.lineTo(s, -s * 0.3); ctx.lineTo(s * 0.5, s * 0.7); ctx.lineTo(-s * 0.8, s * 0.4); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }
    if (P.shock > 0) { const q = clamp(p / 0.6, 0, 1); if (q < 1) { ctx.globalAlpha = base * (1 - q) * P.shock; ctx.strokeStyle = P.c3; ctx.lineWidth = Sz * 0.035; ctx.beginPath(); ctx.arc(0, 0, Sz * 1.35 * easeOut(q), 0, TAU); ctx.stroke(); } }
    ctx.globalAlpha = base;
  }

  /* ---------- звёздное небо ---------- */
  function drawStars(ctx, o, P, t, env) {
    const { cw, ch, cx, cy, s } = env.view, cam = env.cam;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const layers = 3, cr = Math.cos(cam.rot * D2R), sr = Math.sin(cam.rot * D2R), TS = 800, per = Math.round(5 + 26 * P.density), seed = P.seed | 0;
    const base = ctx.globalAlpha, cols = [P.c1, P.c1, P.c1, P.c2, '#ffffff'];
    for (let L = 0; L < layers; L++) {
      const d = P.near * Math.pow(P.far / P.near, L / (layers - 1)), f = 1 / d, z = Math.pow(cam.zoom, f);
      const ox = (cam.x + P.i_driftX) * f, oy = (cam.y + P.i_driftY) * f;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const q of [[0, 0], [cw, 0], [0, ch], [cw, ch]]) {
        const ux = (q[0] - cx) / s, uy = (q[1] - cy) / s, wx = (ux * cr - uy * sr) / z + ox, wy = (ux * sr + uy * cr) / z + oy;
        x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); y0 = Math.min(y0, wy); y1 = Math.max(y1, wy);
      }
      const tx0 = Math.floor(x0 / TS), tx1 = Math.floor(x1 / TS), ty0 = Math.floor(y0 / TS), ty1 = Math.floor(y1 / TS);
      const nt = (tx1 - tx0 + 1) * (ty1 - ty0 + 1), stride = Math.max(1, Math.ceil(nt / 64));
      const sizeK = P.size * s * Math.sqrt(z) * (1.3 - L * 0.25), dim = 1 - L * 0.2;
      let cnt = 0;
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        if ((cnt++ % stride) !== 0) continue;
        const r = RNG((Math.imul(tx, 73856093) ^ Math.imul(ty, 19349663) ^ Math.imul(L + 1, 83492791) ^ Math.imul(seed, 2654435761)) >>> 1);
        for (let i = 0; i < per; i++) {
          const wx = (tx + r()) * TS, wy = (ty + r()) * TS, mag = r(), ci = Math.floor(r() * 5), ph = r() * TAU, sp = 1 + r() * 3, sk = r();
          const qx = (wx - ox) * z, qy = (wy - oy) * z;
          const px = cx + (qx * cr + qy * sr) * s, py = cy + (-qx * sr + qy * cr) * s;
          if (px < -20 || py < -20 || px > cw + 20 || py > ch + 20) continue;
          const tw = 1 - P.twinkle * 0.6 * (0.5 + 0.5 * Math.sin(t * sp + ph));
          const sz = (1.1 + Math.pow(mag, 4) * 3.2) * sizeK;
          ctx.fillStyle = cols[ci];
          if (L < 2 && sk < P.sparkle * 0.07 && sz * 3.2 > 2.5) { ctx.globalAlpha = base * dim; ctx.beginPath(); sparklePath(ctx, px, py, sz * 3.2 * (0.55 + 0.45 * tw), 0.14); ctx.fill(); }
          else { ctx.globalAlpha = base * clamp((0.35 + 0.65 * mag) * dim * tw, 0, 1); if (sz < 1.6) { const w = Math.max(1, sz); ctx.fillRect(px - w / 2, py - w / 2, w, w); } else { ctx.beginPath(); ctx.arc(px, py, sz * 0.6, 0, TAU); ctx.fill(); } }
        }
      }
    }
  }

  /* ---------- типы объектов ---------- */
  const TYPES = {
    stars: {
      l: 'Звёзды', bg: true,
      props: [N('density', 'Густота', 0, 3, 0.05, 1), N('size', 'Размер звёзд', 0.2, 3, 0.05, 1), N('sparkle', 'Звёздочки-искры', 0, 1, 0.01, 0.5), N('twinkle', 'Мерцание', 0, 1, 0.01, 0.5),
        C('c1', 'Цвет', '#ffffff', { a: false }), C('c2', 'Второй цвет', '#ffe38a', { a: false }),
        N('driftX', 'Полёт по X', -2000, 2000, 1, 0, { u: '/с', rate: 1 }), N('driftY', 'Полёт по Y', -2000, 2000, 1, 0, { u: '/с', rate: 1 }),
        N('near', 'Ближний слой', 0.5, 10, 0.1, 1.5), N('far', 'Дальний слой', 2, 80, 0.5, 20), N('seed', 'Вариант', 1, 99, 1, 1, { a: false }), N('opacity', 'Видимость', 0, 1, 0.01, 1, { pct: true })],
      draw: drawStars,
    },
    planet: {
      l: 'Планета', face: true,
      props: [N('radius', 'Радиус', 8, 1500, 1, 200), S('kind', 'Узор', KINDS, 'terra'), C('c1', 'Основной цвет', '#3d8bfd', { a: false }), C('c2', 'Второй цвет', '#52c46a', { a: false }), C('c3', 'Третий цвет', '#ffffff', { a: false }),
        N('seed', 'Вариант узора', 1, 99, 1, 4, { a: false }), N('clouds', 'Облака', 0, 1, 0.01, 0.6, { hint: 'Для узора «Земля»' }), ...LINE(0),
        N('shade', 'Плоская тень', 0, 1, 0.01, 0), N('light', 'Откуда свет', -180, 180, 1, -135, { u: '°' }), B('gloss', 'Блик', false), N('atmo', 'Ореол', 0, 1, 0.01, 0), C('atmoColor', 'Цвет ореола', '#8fd3ff'),
        B('rings', 'Кольца', false), C('ringColor', 'Цвет колец', '#e8cf9a'), N('ringSize', 'Размер колец', 1.3, 3.5, 0.01, 2), N('ringTilt', 'Наклон колец', 0.05, 1, 0.01, 0.25), N('ringAngle', 'Поворот колец', -60, 60, 1, -10, { u: '°' }),
        N('spin2', 'Узор крутится', -120, 120, 0.5, 0, { u: '°/с', rate: 1 })],
      box: P => { const R = P.radius * (1 + P.atmo * 0.12); if (!P.rings) return [-R, -R, R, R]; const Ro = R * P.ringSize; return [-Ro, -Math.max(R, Ro * 0.6), Ro, Math.max(R, Ro * 0.6)]; },
      draw(ctx, o, P, t, env) {
        const R = P.radius, ow = olw(P, R, env);
        if (P.atmo > 0) { ctx.fillStyle = rgba(P.atmoColor, 0.35); ctx.beginPath(); ctx.arc(0, 0, R * (1 + P.atmo * 0.12), 0, TAU); ctx.fill(); ctx.fillStyle = rgba(P.atmoColor, 0.35); ctx.beginPath(); ctx.arc(0, 0, R * (1 + P.atmo * 0.06), 0, TAU); ctx.fill(); }
        if (P.rings) ringPart(ctx, P, R, false, ow);
        const img = o.asset && G.Cosmo.img && G.Cosmo.img(o.asset);
        ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip();
        if (img) { const k = (2 * R) / Math.min(img.width, img.height), sh = (((P.i_spin2 || 0) / 360) * img.width * k) % (img.width * k); for (const dx of [0, -img.width * k, img.width * k]) ctx.drawImage(img, -img.width * k / 2 - sh + dx, -img.height * k / 2, img.width * k, img.height * k); }
        else drawPlanetSurface(ctx, o, P, R);
        shadeAndGloss(ctx, P, R);
        ctx.restore();
        if (ow) { ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ink(ctx, ow, P.lineColor); }
        if (P.rings) ringPart(ctx, P, R, true, ow);
        drawFace(ctx, o, P, t, R, env);
      },
    },
    star: {
      l: 'Солнце', face: true,
      props: [N('radius', 'Радиус', 5, 800, 1, 150), C('c1', 'Цвет', '#ffd23f'), C('c2', 'Пламя снаружи', '#ff8a1f'), C('c3', 'Пламя внутри', '#ffb52e'), N('corona', 'Пламя вокруг', 0, 2, 0.01, 1), N('flow', 'Скорость пламени', 0, 3, 0.01, 1),
        N('rays', 'Лучи', 0, 1.5, 0.01, 0), N('spots', 'Пятна', 0, 1, 0.01, 0.3), N('glow', 'Сияние', 0, 1.5, 0.01, 0.35), ...LINE(0, '#c2410c'), N('seed', 'Вариант', 1, 99, 1, 1, { a: false })],
      box: P => { const k = 1 + 0.3 * P.corona + 0.5 * P.rays; return [-P.radius * k, -P.radius * k, P.radius * k, P.radius * k]; },
      draw(ctx, o, P, t, env) {
        const R = P.radius, ft = t * P.flow, ow = olw(P, R, env);
        if (P.glow > 0) glowDot(ctx, 0, 0, R * (1.7 + P.glow), P.c2, 0.3 * Math.min(1, P.glow));
        if (P.rays > 0) {
          ctx.fillStyle = P.c3; ctx.beginPath();
          const n = 12;
          for (let i = 0; i < n; i++) { const a = (i / n) * TAU + ft * 0.12, l = R * (1.25 + 0.5 * P.rays * (i % 2 ? 0.65 : 1)); ctx.moveTo(Math.cos(a - 0.13) * R, Math.sin(a - 0.13) * R); ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l); ctx.lineTo(Math.cos(a + 0.13) * R, Math.sin(a + 0.13) * R); ctx.closePath(); }
          ctx.fill();
        }
        if (P.corona > 0) {
          for (const [col, k0, amp, dir] of [[P.c2, 0.17, 0.12, 1], [P.c3, 0.08, 0.07, -1.25]]) {
            ctx.fillStyle = col; ctx.beginPath();
            const n = 96;
            for (let i = 0; i <= n; i++) {
              const a = (i / n) * TAU, w = Math.pow(Math.abs(Math.sin(a * 6 + ft * 1.3 * dir)), 0.7) * 0.6 + 0.4 * Math.sin(a * 11 - ft * 2.1 * dir + 1);
              const rr = R * (1 + (k0 + amp * w) * P.corona); i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            }
            ctx.closePath(); ctx.fill();
          }
        }
        ctx.fillStyle = P.c1; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        if (P.spots > 0) {
          const r = RNG(P.seed * 41 + 3); ctx.save(); ctx.clip(); ctx.fillStyle = mixHex(P.c1, P.c2, 0.45); ctx.globalAlpha *= Math.min(1, P.spots * 1.5); ctx.beginPath();
          for (let i = 0; i < 6; i++) { const a = r() * TAU, d = r() * 0.8 * R, rr = R * (0.06 + r() * 0.1); blobPath(ctx, Math.cos(a + ft * 0.05) * d, Math.sin(a + ft * 0.05) * d, rr, rr * 0.8, blobPts(r, 8, 0.4)); }
          ctx.fill(); ctx.restore();
        }
        if (ow) { ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ink(ctx, ow, P.lineColor); }
        drawFace(ctx, o, P, t, R, env);
      },
    },
    blackhole: {
      l: 'Чёрная дыра', face: false,
      props: [N('radius', 'Радиус', 8, 800, 1, 110), C('c1', 'Яркое кольцо', '#ffe7a3'), C('c2', 'Диск', '#ff7a1a'), N('disk', 'Размер диска', 1.6, 6, 0.05, 3.2), N('tilt', 'Наклон диска', 0.05, 0.9, 0.01, 0.24),
        N('turn', 'Скорость диска', -360, 360, 1, 60, { u: '°/с', rate: 1 }), N('glow', 'Сияние', 0, 1.5, 0.01, 0.4)],
      box: P => { const R = P.radius, D = R * P.disk; return [-D, -Math.max(R * 1.15, D * P.tilt), D, Math.max(R * 1.15, D * P.tilt)]; },
      draw(ctx, o, P, t, env) {
        const R = P.radius, D = R * P.disk, tl = P.tilt, ang = P.i_turn * D2R, Ri = R * 1.22;
        if (P.glow > 0) glowDot(ctx, 0, 0, D * 1.1, P.c2, 0.3 * Math.min(1, P.glow));
        const disk = front => {
          ctx.save(); ctx.beginPath(); if (front) ctx.rect(-D * 1.2, 0, D * 2.4, D * 1.2); else ctx.rect(-D * 1.2, -D * 1.2, D * 2.4, D * 1.2); ctx.clip();
          const band = (ro, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, ro, ro * tl, 0, 0, TAU); ctx.moveTo(Ri, 0); ctx.ellipse(0, 0, Ri, Ri * tl, 0, 0, TAU); ctx.fill('evenodd'); };
          band(D, P.c2); band(lerp(Ri, D, 0.6), mixHex(P.c2, P.c1, 0.5)); band(lerp(Ri, D, 0.25), P.c1);
          ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineCap = 'round'; ctx.lineWidth = Math.max(R * 0.045, 1 / env.ps);
          for (let i = 0; i < 9; i++) { const rr = lerp(Ri, D, 0.18 + (i % 3) * 0.3), a0 = ang * (1.5 - (i % 3) * 0.35) + i * 0.7; ctx.beginPath(); ctx.ellipse(0, 0, rr, rr * tl, 0, a0, a0 + 0.45); ctx.stroke(); }
          ctx.restore();
        };
        disk(false);
        ctx.strokeStyle = P.c1; ctx.lineWidth = R * 0.12; ctx.beginPath(); ctx.arc(0, 0, R * 1.05, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        disk(true);
        drawFace(ctx, o, P, t, R, env);
      },
    },
    comet: {
      l: 'Комета', face: false,
      props: [N('size', 'Ядро', 3, 200, 1, 28), N('tail', 'Длина хвоста', 30, 3000, 5, 380), C('c1', 'Ядро', '#e8fbff'), C('c2', 'Хвост', '#5cc8ff'), C('c3', 'Хвост внутри', '#c9f1ff'),
        B('auto', 'Хвост против движения', true), N('tailAngle', 'Угол хвоста', -180, 180, 1, 160, { u: '°' }), ...LINE(0.8)],
      box: P => { const s = P.size * 1.4, a = P.tailAngle * D2R, x = Math.cos(a) * P.tail * 0.85, y = Math.sin(a) * P.tail * 0.85; return [Math.min(-s, x - s * 1.5), Math.min(-s, y - s * 1.5), Math.max(s, x + s * 1.5), Math.max(s, y + s * 1.5)]; },
      draw(ctx, o, P, t, env) {
        let a = P.tailAngle * D2R;
        if (P.auto && env.vel) { const v = env.vel; if (Math.hypot(v[0], v[1]) > 0.5) a = Math.atan2(-v[1], -v[0]) - ((P.rot || 0) + (P.i_spin || 0)) * D2R; }
        const s = P.size, Lt = P.tail, ow = olw(P, s, env);
        ctx.save(); ctx.rotate(a);
        const layer = (len, wid, col, ph) => {
          ctx.fillStyle = col; ctx.beginPath();
          const n = 30, pts = [];
          for (let i = 0; i <= n; i++) { const u = i / n, w = s * wid * (1 + 1.5 * u) * Math.sqrt(Math.max(0, 1 - u * u)) + Math.sin(u * 10 - t * 7 + ph) * s * 0.16 * u; pts.push([u * len, w]); }
          ctx.moveTo(0, -s * wid);
          for (const q of pts) ctx.lineTo(q[0], -q[1]);
          for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] * (0.9 + 0.1 * Math.sin(i + t * 5)));
          ctx.closePath(); ctx.fill();
        };
        layer(Lt, 1.05, P.c2, 0); layer(Lt * 0.72, 0.75, P.c3, 1.7); layer(Lt * 0.4, 0.5, '#ffffff', 3.1);
        const r = RNG(5);
        for (let i = 0; i < 10; i++) { const k = (r() + t * (0.3 + r() * 0.3)) % 1, x = k * Lt * 0.95, y = (r() - 0.5) * s * 2 * (1 + k * 2.2); ctx.fillStyle = i % 2 ? P.c3 : '#ffffff'; ctx.beginPath(); sparklePath(ctx, x, y, s * 0.3 * (1 - k), 0.2); ctx.fill(); }
        ctx.restore();
        ctx.fillStyle = P.c1; ctx.beginPath(); ctx.arc(0, 0, s, 0, TAU); ctx.fill(); if (ow) ink(ctx, ow, P.lineColor);
        drawFace(ctx, o, P, t, s, env);
      },
    },
    rock: {
      l: 'Астероид', face: true,
      props: [N('size', 'Размер', 5, 800, 1, 90), C('c1', 'Цвет', '#a59484'), C('c2', 'Кратеры', '#7d6e61'), N('rough', 'Неровность', 0, 1, 0.01, 0.45, { a: false }), ...LINE(0.8), N('seed', 'Вариант', 1, 99, 1, 3, { a: false })],
      box: P => [-P.size * 1.15, -P.size * 1.0, P.size * 1.15, P.size * 1.0],
      draw(ctx, o, P, t, env) {
        drawRock(ctx, rockShape(P.seed | 0, P.rough), P.size, P.c1, P.c2, olw(P, P.size, env), P.lineColor, P.face ? 'edge' : true);
        drawFace(ctx, o, P, t, P.size * 0.85, env);
      },
    },
    rocks: {
      l: 'Астероиды',
      props: [N('count', 'Сколько', 1, 120, 1, 14, { a: false }), N('spread', 'Разброс', 0, 3000, 5, 600), N('flat', 'Сплюснутость', 0.05, 1, 0.01, 0.45), N('size', 'Размер', 4, 400, 1, 34),
        N('drift', 'Течение', -1500, 1500, 1, 30, { u: '/с', rate: 1 }), N('tumble', 'Кувырки', 0, 360, 1, 40, { u: '°/с', rate: 1 }), C('color', 'Цвет камня', '#9b8a7a', { a: false }), ...LINE(0.6), N('seed', 'Вариант', 1, 99, 1, 2, { a: false })],
      box: P => [-(P.spread + P.size), -(P.spread * P.flat + P.size), P.spread + P.size, P.spread * P.flat + P.size],
      draw(ctx, o, P, t, env) {
        const r = RNG(P.seed * 7 + 1), n = Math.round(P.count), sp = P.spread, c2 = darken(P.color, 0.22);
        for (let i = 0; i < n; i++) {
          const a = r() * TAU, rr = Math.sqrt(r()), sz = P.size * (0.35 + 1.1 * Math.pow(r(), 2.2)), tb = (r() - 0.5) * 2 * P.tumble, ph = r() * 360, dv = 0.55 + 0.9 * r(), sh = r();
          let x = Math.cos(a) * rr * sp + P.i_drift * dv; const y = Math.sin(a) * rr * sp * P.flat;
          if (sp > 0) x = ((((x + sp) % (2 * sp)) + 2 * sp) % (2 * sp)) - sp; else x = P.i_drift * dv;
          ctx.save(); ctx.translate(x, y); ctx.rotate((ph + (P.tumble ? (tb / P.tumble) * P.i_tumble : 0)) * D2R);
          drawRock(ctx, rockShape(P.seed * 10 + (i % 8), 0.5), sz, sh < 0.5 ? P.color : mixHex(P.color, '#ffffff', 0.12), c2, olw(P, sz, env), P.lineColor, sz * env.ps > 14);
          ctx.restore();
        }
      },
    },
    ship: {
      l: 'Корабль',
      props: [S('model', 'Модель', SHIPS, 'rocket'), N('size', 'Длина', 10, 2000, 1, 220), C('c1', 'Корпус', '#f2f4f8'), C('c2', 'Акцент', '#ff4d6d'), C('c3', 'Стекло', '#6fd3ff'), C('flame', 'Пламя', '#ff7a1a'),
        N('thrust', 'Тяга двигателя', 0, 1.6, 0.01, 0.8), B('lights', 'Мигалки', true), ...LINE(1)],
      box: P => { const b = SHIP_BOX[P.model] || [0.56, 0.4]; return [-b[0] * P.size, -b[1] * P.size, b[0] * P.size, (P.model === 'ufo' && P.thrust > 0.01 ? 0.95 : b[1]) * P.size]; },
      draw(ctx, o, P, t, env) { drawShip(ctx, P, t, env); },
    },
    astro: {
      l: 'Космонавт', face: true,
      props: [N('size', 'Рост', 10, 1000, 1, 220), C('c1', 'Скафандр', '#f4f6fb'), C('c2', 'Стекло шлема', '#6fb8ff'), C('c3', 'Акцент', '#ff6b4a'), C('skin', 'Цвет лица', '#ffd9b8', { a: false }), N('wave', 'Машет рукой', 0, 1, 0.01, 0.6), ...LINE(1)],
      box: P => [-P.size * 0.36, -P.size * 0.48, P.size * 0.36, P.size * 0.48],
      draw(ctx, o, P, t, env) { drawAstro(ctx, o, P, t, env); },
    },
    face: {
      l: 'Лицо', face: true,
      props: [N('size', 'Размер', 10, 1000, 1, 140)],
      box: P => [-P.size * 0.8, -P.size * 0.7, P.size * 0.8, P.size * 0.7],
      draw(ctx, o, P, t, env) {
        if (!P.face && env.editor) { ctx.setLineDash([8, 6]); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2 / env.ps; ctx.strokeRect(-P.size * 0.6, -P.size * 0.5, P.size * 1.2, P.size); return; }
        drawFace(ctx, o, P, t, P.size, env);
      },
    },
    bubble: {
      l: 'Реплика',
      props: [TX('text', 'Текст', 'Привет!'), S('shape', 'Форма', [['round', 'Обычная'], ['think', 'Мысли'], ['shout', 'Крик'], ['box', 'Табличка']], 'round'),
        S('font', 'Шрифт', FONT_OPTS, 'Nunito'), N('size', 'Размер текста', 10, 200, 1, 46), N('width', 'Ширина строки', 80, 1600, 10, 460, { a: false }),
        C('color', 'Цвет текста', INK), C('fill', 'Заливка', '#ffffff'), ...LINE(0.6), N('tail', 'Хвостик: куда', -180, 180, 1, 115, { u: '°' }), N('tailLen', 'Хвостик: длина', 0, 800, 1, 70), N('reveal', 'Печать букв', 0, 1, 0.01, 1, { pct: true })],
      box: P => { const g = bubbleGeom(P), m = P.shape === 'shout' ? 1.3 : P.shape === 'think' ? 1.0 + (P.size * 0.6) / Math.max(g.hw, 1) : 1.02; const x0 = Math.min(-g.hw * m, g.tx), x1 = Math.max(g.hw * m, g.tx), y0 = Math.min(-g.hh * m, g.ty), y1 = Math.max(g.hh * m, g.ty); return [x0 - 6, y0 - 6, x1 + 6, y1 + 6]; },
      draw(ctx, o, P, t, env) { drawBubble(ctx, P, env); },
    },
    text: {
      l: 'Текст',
      props: [TX('text', 'Текст', 'ЗАГОЛОВОК'), S('font', 'Шрифт', FONT_OPTS, 'Russo One'), N('size', 'Размер', 8, 500, 1, 80), C('color', 'Цвет', '#ffffff'),
        S('style', 'Стиль', [['cartoon', 'С обводкой'], ['shadow', 'С тенью'], ['fill', 'Простой'], ['outline', 'Контур']], 'cartoon'), C('stroke', 'Цвет обводки и тени', INK),
        N('glow', 'Свечение', 0, 1.5, 0.01, 0), C('glowColor', 'Цвет свечения', '#8fd3ff'),
        S('align', 'Выравнивание', [['left', 'Слева'], ['center', 'Центр'], ['right', 'Справа']], 'center'), N('spacing', 'Разрядка', -0.1, 1, 0.01, 0.04), N('reveal', 'Печать букв', 0, 1, 0.01, 1, { pct: true })],
      box: P => { const [w, h] = measureText(P); return [-w / 2 - 8, -h / 2, w / 2 + 8, h / 2]; },
      draw(ctx, o, P, t, env) { drawText(ctx, P, env); },
    },
    crawl: {
      l: 'Наклонные титры',
      props: [TX('text', 'Текст', 'Текст титров'), S('font', 'Шрифт', FONT_OPTS, 'Exo 2'), N('size', 'Размер', 16, 160, 1, 54), C('color', 'Цвет', '#ffd75e'),
        N('width', 'Ширина', 200, 2400, 10, 900, { a: false }), N('scroll', 'Прокрутка', 0, 1, 0.001, 0, { pct: true }), N('tilt', 'Наклон', 0, 1, 0.01, 0.6)],
      box: P => [-P.width / 2, -420, P.width / 2, 520],
      draw(ctx, o, P) { drawCrawl(ctx, P); },
    },
    boom: {
      l: 'Взрыв',
      props: [S('kind', 'Вид', [['blast', 'Взрыв'], ['pop', 'Хлопок'], ['sparks', 'Искры'], ['ring', 'Волна'], ['flash', 'Вспышка']], 'blast'), N('start', 'Когда', 0, 600, 0.05, 1, { a: false, u: 'с' }), N('life', 'Длительность', 0.2, 8, 0.05, 1.2, { a: false, u: 'с' }),
        N('size', 'Размер', 10, 3000, 5, 260), C('c1', 'Середина', '#fff3b0', { a: false }), C('c2', 'Огонь', '#ff5a1f', { a: false }), C('c3', 'Волна и дым', '#ffffff', { a: false }),
        N('debris', 'Обломки', 0, 120, 1, 16, { a: false }), N('shock', 'Ударная волна', 0, 1, 0.01, 1, { a: false }), N('seed', 'Вариант', 1, 99, 1, 3, { a: false })],
      box: P => [-P.size, -P.size, P.size, P.size],
      draw(ctx, o, P, t, env) { drawBoom(ctx, P, t, env); },
    },
    warp: {
      l: 'Линии скорости',
      props: [S('mode', 'Вид', [['radial', 'К центру'], ['flow', 'Поток']], 'radial'), N('power', 'Сила', 0, 1, 0.01, 1), C('color', 'Цвет', '#ffffff'), N('density', 'Густота', 0, 1, 0.01, 0.6, { a: false }),
        N('dir', 'Направление потока', -180, 180, 1, 180, { u: '°' }), N('speed', 'Скорость', 0.1, 4, 0.05, 1.2, { rate: 1 }), N('seed', 'Вариант', 1, 99, 1, 1, { a: false })],
      box: () => [-40, -40, 40, 40],
      draw(ctx, o, P, t, env) {
        if (P.power <= 0.002) return;
        const c = M.ap(env.m, 0, 0), v = env.view, Rm = Math.hypot(v.FW, v.FH) * v.s * 0.6;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = P.color; ctx.strokeStyle = P.color;
        const base = ctx.globalAlpha;
        if (P.mode === 'flow') {
          const a = P.dir * D2R, ca = Math.cos(a), sa = Math.sin(a), r = RNG(P.seed * 13 + 3), n = Math.round(14 + 50 * P.density), span = Rm * 2.4;
          ctx.lineCap = 'round';
          for (let i = 0; i < n; i++) {
            const off = (r() - 0.5) * Rm * 2, ph = r(), len = Rm * (0.15 + r() * 0.45) * (0.4 + 0.6 * P.power), w = (1.5 + r() * 4) * v.s * 2;
            const k = ((((ph + P.i_speed * (0.6 + r() * 0.8) * 0.7) % 1) + 1) % 1), d = (k - 0.5) * span;
            const x = c[0] + ca * d - sa * off, y = c[1] + sa * d + ca * off;
            ctx.globalAlpha = base * P.power * 0.75; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - ca * len, y - sa * len); ctx.stroke();
          }
          ctx.globalAlpha = base; return;
        }
        const fr = Math.floor(t * 12), r = RNG(P.seed * 13 + 3 + fr * 7919), n = Math.round(40 + 120 * P.density);
        ctx.globalAlpha = base * Math.min(1, P.power * 1.2); ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = r() * TAU, rin = Rm * (0.42 + r() * 0.4) * (1.25 - P.power * 0.55), w = Rm * (0.004 + r() * 0.012), ca = Math.cos(a), sa = Math.sin(a), Ro = Rm * 1.3;
          ctx.moveTo(c[0] + ca * rin, c[1] + sa * rin); ctx.lineTo(c[0] + ca * Ro - sa * w, c[1] + sa * Ro + ca * w); ctx.lineTo(c[0] + ca * Ro + sa * w, c[1] + sa * Ro - ca * w); ctx.closePath();
        }
        ctx.fill(); ctx.globalAlpha = base;
      },
    },
    laser: {
      l: 'Лазер',
      props: [S('mode', 'Режим', [['beam', 'Луч'], ['bolts', 'Выстрелы']], 'beam'), N('length', 'Длина', 20, 4000, 5, 700), N('width', 'Толщина', 1, 80, 0.5, 12), C('color', 'Цвет', '#ff3b6b'),
        N('power', 'Мощность', 0, 1.5, 0.01, 1), N('reach', 'Дальность луча', 0, 1, 0.01, 1, { pct: true }), N('rate', 'Выстрелов в секунду', 0.5, 20, 0.5, 4, { a: false }), N('speed', 'Скорость выстрелов', 100, 6000, 10, 1600, { a: false }), N('start', 'Начало стрельбы', 0, 600, 0.05, 0, { a: false, u: 'с' })],
      box: P => [0, -Math.max(20, P.width * 2), P.length, Math.max(20, P.width * 2)],
      draw(ctx, o, P, t) {
        if (P.power <= 0.001) return;
        ctx.lineCap = 'round';
        const fl = 1 + 0.1 * Math.sin(t * 60), pw = Math.min(1, P.power);
        const seg = (x0, x1, w) => { ctx.strokeStyle = P.color; ctx.lineWidth = w * 2.2 * fl; ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x1, 0); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.8 * fl; ctx.stroke(); };
        if (P.mode === 'beam') {
          const L = P.length * P.reach; if (L < 0.5) return;
          seg(0, L, P.width * pw);
          ctx.fillStyle = P.color; ctx.beginPath(); ctx.arc(0, 0, P.width * 1.8 * pw, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, P.width * 0.9 * pw, 0, TAU); ctx.fill();
          ctx.fillStyle = P.color; ctx.beginPath(); sparklePath(ctx, L, 0, P.width * 3 * pw * fl, 0.2); ctx.fill();
        } else {
          const el = t - P.start; if (el < 0) return;
          const kmax = Math.floor(el * P.rate), kmin = Math.max(0, Math.floor((el - P.length / P.speed) * P.rate) - 1), bl = Math.max(P.width * 6, 30);
          for (let k = kmin; k <= kmax; k++) { const d = (el - k / P.rate) * P.speed; if (d < 0 || d > P.length) continue; seg(Math.max(0, d - bl), d, P.width * pw); }
          if (el * P.rate - kmax < 0.25) { ctx.fillStyle = P.color; ctx.beginPath(); sparklePath(ctx, 0, 0, P.width * 3, 0.2); ctx.fill(); }
        }
      },
    },
    flare: {
      l: 'Искорка',
      props: [N('size', 'Размер', 4, 600, 1, 50), C('color', 'Цвет', '#ffffff'), N('twinkle', 'Мерцание', 0, 1, 0.01, 0.6), N('speed', 'Скорость мерцания', 0.1, 6, 0.05, 1.5), N('power', 'Яркость', 0, 1.5, 0.01, 1)],
      box: P => [-P.size, -P.size, P.size, P.size],
      draw(ctx, o, P, t) {
        if (P.power <= 0.001) return;
        const k = (1 - P.twinkle * 0.5 * (1 + Math.sin(t * P.speed * 3))) * Math.min(1.2, P.power), s = P.size * k;
        ctx.rotate(t * 0.4); ctx.fillStyle = P.color; ctx.beginPath(); sparklePath(ctx, 0, 0, s, 0.13); ctx.fill();
        ctx.rotate(Math.PI / 4); ctx.globalAlpha *= 0.6; ctx.beginPath(); sparklePath(ctx, 0, 0, s * 0.55, 0.13); ctx.fill();
      },
    },
    galaxy: {
      l: 'Галактика',
      props: [N('size', 'Размер', 40, 3000, 5, 300), C('c1', 'Ядро', '#fff1c4'), C('c2', 'Рукава', '#8fb4ff'), C('c3', 'Искры', '#ff8fd0'), N('arms', 'Рукава', 1, 6, 1, 2, { a: false }), N('tilt', 'Наклон', 0.1, 1, 0.01, 0.55), N('turn', 'Скорость кружения', -60, 60, 0.5, 6, { u: '°/с', rate: 1 }), N('seed', 'Вариант', 1, 99, 1, 2, { a: false })],
      box: P => [-P.size, -P.size * P.tilt, P.size, P.size * P.tilt],
      draw(ctx, o, P, t) {
        const S0 = P.size, r = RNG(P.seed * 23 + 1), n = Math.round(P.arms);
        ctx.scale(1, P.tilt); ctx.rotate(P.i_turn * D2R);
        const arm = (a0, wk, col) => {
          const m = 40, L = [], Rr = [];
          for (let i = 0; i <= m; i++) { const u = i / m, a = a0 + u * 3.4, d = S0 * (0.1 + u * 0.9), w = S0 * 0.13 * wk * Math.pow(1 - u, 0.8) + S0 * 0.004; L.push([Math.cos(a) * (d - w), Math.sin(a) * (d - w)]); Rr.push([Math.cos(a) * (d + w), Math.sin(a) * (d + w)]); }
          ctx.fillStyle = col; ctx.beginPath(); L.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); for (let i = Rr.length - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]); ctx.closePath(); ctx.fill();
        };
        for (let k = 0; k < n; k++) arm((k / n) * TAU, 1, P.c2);
        for (let k = 0; k < n; k++) arm((k / n) * TAU + 0.05, 0.45, mixHex(P.c2, '#ffffff', 0.45));
        ctx.fillStyle = P.c3; for (let i = 0; i < 18; i++) { const a = r() * TAU, d = S0 * (0.2 + r() * 0.75), s = S0 * (0.012 + r() * 0.02); ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, s, 0, TAU); ctx.fill(); }
        ctx.fillStyle = P.c1; ctx.beginPath(); ctx.arc(0, 0, S0 * 0.2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, S0 * 0.1, 0, TAU); ctx.fill();
      },
    },
    nebula: {
      l: 'Туманность',
      props: [N('size', 'Размер', 100, 4000, 10, 700), C('c1', 'Цвет 1', '#3b2a8c'), C('c2', 'Цвет 2', '#c2417a'), C('c3', 'Цвет 3', '#59d4ff'), N('density', 'Плотность', 0.1, 1, 0.01, 0.5), N('flow', 'Дыхание', 0, 1, 0.01, 0.4), N('seed', 'Вариант', 1, 99, 1, 3, { a: false })],
      box: P => [-P.size * 0.8, -P.size * 0.55, P.size * 0.8, P.size * 0.55],
      draw(ctx, o, P, t) {
        const r = RNG(P.seed * 37 + 11), Sz = P.size, base = ctx.globalAlpha;
        for (const [col, k] of [[P.c1, 1], [P.c2, 0.7], [P.c3, 0.42]]) {
          ctx.globalAlpha = base * P.density; ctx.fillStyle = col; ctx.beginPath();
          for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r() * Sz * 0.45 * k, rr = Sz * (0.12 + r() * 0.16) * k * (1 + 0.05 * P.flow * Math.sin(t * 0.8 + i)); const x = Math.cos(a) * d * 1.4, y = Math.sin(a) * d * 0.8; ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, TAU); }
          ctx.fill();
        }
        ctx.globalAlpha = base;
      },
    },
    shape: {
      l: 'Фигура',
      props: [S('kind', 'Форма', [['circle', 'Круг'], ['rect', 'Прямоугольник'], ['star', 'Звезда'], ['tri', 'Треугольник'], ['heart', 'Сердце'], ['ring', 'Кольцо']], 'circle'),
        N('w', 'Ширина', 4, 3000, 1, 200), N('h', 'Высота', 4, 3000, 1, 200), N('corner', 'Скругление', 0, 1, 0.01, 0.2), C('fill', 'Заливка', '#ffd23f'), ...LINE(1)],
      box: P => [-P.w / 2, -P.h / 2, P.w / 2, P.h / 2],
      draw(ctx, o, P, t, env) {
        const w = P.w / 2, h = P.h / 2, ow = olw(P, Math.min(w, h), env);
        ctx.beginPath();
        if (P.kind === 'rect') rrect(ctx, -w, -h, w * 2, h * 2, Math.min(w, h) * P.corner);
        else if (P.kind === 'star') { ctx.save(); ctx.scale(w, h); starPath(ctx, 5, 1, 0.45, 0); ctx.restore(); }
        else if (P.kind === 'tri') { ctx.moveTo(0, -h); ctx.lineTo(w, h); ctx.lineTo(-w, h); ctx.closePath(); }
        else if (P.kind === 'heart') { ctx.moveTo(0, h); ctx.bezierCurveTo(-w * 1.25, h * 0.05, -w * 0.9, -h * 1.15, 0, -h * 0.45); ctx.bezierCurveTo(w * 0.9, -h * 1.15, w * 1.25, h * 0.05, 0, h); ctx.closePath(); }
        else if (P.kind === 'ring') { ctx.ellipse(0, 0, w, h, 0, 0, TAU); ctx.moveTo(w * 0.6, 0); ctx.ellipse(0, 0, w * 0.6, h * 0.6, 0, 0, TAU); }
        else ctx.ellipse(0, 0, w, h, 0, 0, TAU);
        ctx.fillStyle = P.fill; ctx.fill('evenodd'); if (ow) ink(ctx, ow, P.lineColor);
      },
    },
    image: {
      l: 'Картинка', face: false,
      props: [N('glow', 'Свечение', 0, 1, 0.01, 0), C('glowColor', 'Цвет свечения', '#8fd3ff')],
      box: (P, o) => [-(o.iw || 200) / 2, -(o.ih || 200) / 2, (o.iw || 200) / 2, (o.ih || 200) / 2],
      draw(ctx, o, P, t, env) {
        const img = G.Cosmo.img && G.Cosmo.img(o.asset), w = o.iw || 200, h = o.ih || 200;
        if (!img) { ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.setLineDash([]); }
        else {
          if (P.glow > 0) { ctx.save(); ctx.shadowColor = P.glowColor; ctx.shadowBlur = P.glow * 60 * env.ps; ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore(); }
          ctx.drawImage(img, -w / 2, -h / 2, w, h);
        }
        drawFace(ctx, o, P, t, Math.min(w, h) / 2, env);
      },
    },
    video: {
      l: 'Видео',
      props: [N('vol', 'Громкость', 0, 1.5, 0.01, 1, { a: false }), N('trim', 'Пропустить начало', 0, 3600, 0.05, 0, { a: false, u: 'с' }), N('rate', 'Скорость', 0.25, 4, 0.05, 1, { a: false })],
      box: (P, o) => [-(o.iw || 320) / 2, -(o.ih || 180) / 2, (o.iw || 320) / 2, (o.ih || 180) / 2],
      draw(ctx, o, P, t, env) {
        const v = G.Cosmo.video && G.Cosmo.video(o, t), w = o.iw || 320, h = o.ih || 180;
        if (!v) { ctx.fillStyle = 'rgba(20,24,48,0.9)'; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 3 / env.ps; ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.setLineDash([]); return; }
        ctx.drawImage(v, -w / 2, -h / 2, w, h);
      },
    },
    draw: {
      l: 'Рисунок',
      props: [N('width', 'Толщина линий', 0.2, 4, 0.05, 1), N('glow', 'Неон', 0, 1.5, 0.01, 0), N('reveal', 'Прорисовка', 0, 1, 0.01, 1, { pct: true })],
      box: (P, o, t) => strokesBox(o, t),
      draw(ctx, o, P, t, env) {
        if (env.editor && env.onion && env.selId === o.id) {
          const fr = o.frames || [], f = frameAt(o, t), i = fr.indexOf(f);
          if (i > 0) drawStrokes(ctx, fr[i - 1].s, P, 1, '#ff5c8a', 0.28);
          if (i >= 0 && i < fr.length - 1) drawStrokes(ctx, fr[i + 1].s, P, 1, '#5cffb0', 0.2);
        }
        const f = frameAt(o, t); if (f) drawStrokes(ctx, f.s, P, P.reveal);
      },
    },
  };

  const CAM = [
    { k: 'pos', l: 'Положение камеры', t: 'pos', d: [0, 0], a: true, g: 'cam' },
    N('zoom', 'Приближение', 0.1, 12, 0.01, 1, { g: 'cam', log: true }),
    N('rot', 'Крен', -360, 360, 0.5, 0, { g: 'cam', u: '°' }),
    N('shake', 'Тряска', 0, 1.5, 0.01, 0, { g: 'cam' }),
    N('fade', 'Затемнение', 0, 1, 0.01, 0, { g: 'look', pct: true }), C('fadeColor', 'Цвет затемнения', '#000000', { g: 'look' }),
    N('bars', 'Кинополосы', 0, 1, 0.01, 0, { g: 'look', pct: true }), N('vignette', 'Виньетка', 0, 1, 0.01, 0, { g: 'look' }), N('grain', 'Плёночное зерно', 0, 1, 0.01, 0, { g: 'look' }),
  ];

  const SPECS = {}, SPECMAP = {};
  for (const k in TYPES) {
    const T = TYPES[k];
    T.hasFace = T.face !== undefined;
    T.specs = T.bg ? T.props.concat(TIME_ONLY) : T.props.concat(T.hasFace ? FACE(!!T.face) : [], COMMON);
    SPECS[k] = T.specs; SPECMAP[k] = {}; for (const s of T.specs) SPECMAP[k][s.k] = s;
  }
  SPECMAP.cam = {}; for (const s of CAM) SPECMAP.cam[s.k] = s;

  /* ---------- значения и ключи ---------- */
  function cr(p0, p1, p2, p3, u) { const u2 = u * u, u3 = u2 * u; return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3); }
  function interp(ks, t, kind) {
    const n = ks.length;
    if (n === 1 || t <= ks[0].t) return ks[0].v;
    if (t >= ks[n - 1].t) return ks[n - 1].v;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ks[m].t <= t) lo = m; else hi = m; }
    const a = ks[lo], b = ks[hi], u = (t - a.t) / (b.t - a.t || 1), e = (EASE[a.e] || EASE.smooth)(u);
    if (kind === 'color') return mixHex(a.v, b.v, clamp(e, 0, 1));
    if (kind === 'pos') {
      const p0 = lo > 0 ? ks[lo - 1].v : [2 * a.v[0] - b.v[0], 2 * a.v[1] - b.v[1]], p3 = hi < n - 1 ? ks[hi + 1].v : [2 * b.v[0] - a.v[0], 2 * b.v[1] - a.v[1]];
      return [cr(p0[0], a.v[0], b.v[0], p3[0], e), cr(p0[1], a.v[1], b.v[1], p3[1], e)];
    }
    if (typeof a.v !== 'number') return a.v;
    return a.v + (b.v - a.v) * e;
  }
  function specOf(o, k) { return (o.type ? SPECMAP[o.type] : SPECMAP.cam)[k]; }
  function val(o, k, t) {
    const ks = o.keys && o.keys[k];
    const sp = specOf(o, k);
    if (ks && ks.length) return interp(ks, t, sp ? sp.t : 'num');
    const v = o.props[k];
    if (v !== undefined) return v;
    return sp ? (Array.isArray(sp.d) ? sp.d.slice() : sp.d) : undefined;
  }
  function integ(o, k, t) {
    const ks = o.keys && o.keys[k];
    if (!ks || !ks.length) return (val(o, k, t) || 0) * t;
    if (ks.length === 1) return ks[0].v * t;
    const n = clamp(Math.ceil(Math.abs(t) * 12), 4, 800), h = t / n; let s = 0;
    for (let i = 0; i < n; i++) s += interp(ks, (i + 0.5) * h, 'num');
    return s * h;
  }
  function evalProps(o, t) {
    const P = {}, specs = SPECS[o.type] || [];
    for (const s of specs) { P[s.k] = val(o, s.k, t); if (s.rate) P['i_' + s.k] = integ(o, s.k, t); }
    return P;
  }
  function camAt(p, t) {
    const c = p.cam, P = {};
    for (const s of CAM) P[s.k] = val(c, s.k, t);
    P.x = P.pos[0]; P.y = P.pos[1];
    if (P.shake > 0) {
      const k = P.shake;
      P.x += k * 26 * (Math.sin(t * 13.1) + 0.6 * Math.sin(t * 29.3 + 1.3) + 0.3 * Math.sin(t * 47.7));
      P.y += k * 26 * (Math.sin(t * 15.7 + 2) + 0.6 * Math.sin(t * 31.1 + 0.4) + 0.3 * Math.sin(t * 43.9 + 3));
      P.rot += k * 1.6 * Math.sin(t * 11.3 + 0.7);
    }
    return P;
  }
  function frameSize(p) { const [w, h] = String(p.aspect || '9:16').split(':').map(Number); const a = (w || 9) / (h || 16); return a < 1 ? [1000, 1000 / a] : [1000 * a, 1000]; }
  function active(o, t) { const a = o.props.tin || 0, b = o.props.tout || 0; return t >= a - 1e-6 && (!b || t < b - 1e-6); }

  /* ---------- матрица объекта ---------- */
  function localM(o, P, t) {
    let ox = 0, oy = 0, sk = 1;
    if (P.oR > 0) { const a = (P.oPhase + P.i_oSpeed) * D2R; ox = Math.cos(a) * P.oR; oy = Math.sin(a) * P.oR * P.oTilt; sk = 1 + 0.14 * Math.sin(a) * (1 - P.oTilt); }
    const pos = P.pos || [0, 0], sc = P.scale == null ? 1 : P.scale;
    return M.mul(M.mul(M.tr(pos[0] + ox, pos[1] + oy), M.rot(((P.rot || 0) + (P.i_spin || 0)) * D2R)), M.sc(sc * sk));
  }
  function getP(env, o, t) { let P = env.pc.get(o); if (!P) { P = evalProps(o, t); env.pc.set(o, P); } return P; }
  function parentChain(p, o, t, env) {
    let m = null, depth = null, q = o, guard = 0;
    const byId = env.byId;
    while (q.parent && guard++ < 16) {
      const par = byId.get(q.parent); if (!par || par === o) break;
      const PP = getP(env, par, t);
      m = m ? M.mul(localM(par, PP, t), m) : localM(par, PP, t);
      depth = PP.depth; q = par;
    }
    return { m, depth };
  }
  function camM(cam, depth) {
    const f = 1 / Math.max(0.05, depth || 1), z = Math.pow(Math.max(0.01, cam.zoom), f);
    return M.mul(M.mul(M.rot(-cam.rot * D2R), M.sc(z)), M.tr(-cam.x * f, -cam.y * f));
  }
  function viewM(v) { return M.mul(M.tr(v.cx, v.cy), M.sc(v.s)); }
  /* Матрица родителя (без собственного положения объекта): нужна, чтобы перевести палец в координаты объекта. */
  function parentSpace(p, o, t, env) {
    const P = getP(env, o, t), ch = parentChain(p, o, t, env);
    let m = M.mul(viewM(env.view), camM(env.cam, ch.depth != null ? ch.depth : P.depth));
    if (ch.m) m = M.mul(m, ch.m);
    return m;
  }
  function objM(p, o, t, env) {
    const P = getP(env, o, t);
    return M.mul(parentSpace(p, o, t, env), localM(o, P, t));
  }

  function mkEnv(p, t, view) {
    const [FW, FH] = frameSize(p); view.FW = FW; view.FH = FH;
    const byId = new Map(); for (const o of p.objs) byId.set(o.id, o);
    return { p, t, view, cam: camAt(p, t), q: view.q || 1, editor: !!view.editor, fast: !!G.Cosmo.fast, pc: new Map(), byId, onion: !!view.onion, selId: view.selId };
  }
  function drawList(p, t, env) {
    const list = p.objs.filter(o => !o.hidden && active(o, t));
    for (const o of list.slice()) {
      if (!o.parent) continue;
      const P = getP(env, o, t);
      if (!(P.oR > 0) || P.oBehind === false) continue;
      const a = (P.oPhase + P.i_oSpeed) * D2R;
      if (Math.sin(a) >= 0) continue;
      const pi = list.findIndex(x => x.id === o.parent), ci = list.indexOf(o);
      if (pi >= 0 && ci > pi) { list.splice(ci, 1); list.splice(pi, 0, o); }
    }
    return list;
  }
  function velocity(o, t) {
    const ks = o.keys && o.keys.pos; if (!ks || ks.length < 2) return null;
    const a = interp(ks, t - 0.06, 'pos'), b = interp(ks, t + 0.06, 'pos'); return [b[0] - a[0], b[1] - a[1]];
  }
  function drawObj(ctx, o, env, alphaMul) {
    const T = TYPES[o.type]; if (!T) return;
    const t = env.t, P = getP(env, o, t), m = objM(env.p, o, t, env);
    env.m = m; env.ps = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
    env.vel = o.type === 'comet' ? velocity(o, t) : null;
    ctx.save();
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    if (P.flipX && o.type !== 'warp') { ctx.scale(-1, 1); if (env.vel) env.vel = [-env.vel[0], env.vel[1]]; }
    ctx.globalAlpha = clamp(P.opacity == null ? 1 : P.opacity, 0, 1) * (alphaMul == null ? 1 : alphaMul);
    ctx.globalCompositeOperation = 'source-over';
    try { if (ctx.globalAlpha > 0.001) T.draw(ctx, o, P, t, env); } catch (e) { if (!drawObj.warned) { drawObj.warned = 1; console.warn('draw', o.type, e); } }
    ctx.restore();
  }
  const GRAIN = { c: null };
  function grainTex() {
    if (GRAIN.c) return GRAIN.c;
    const c = mkCanvas(160, 160), x = c.getContext('2d'), d = x.createImageData(160, 160), r = RNG(99);
    for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() - 0.5) * 120; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); return (GRAIN.c = c);
  }
  function post(ctx, cam, v) {
    const x0 = v.cx - (v.FW / 2) * v.s, y0 = v.cy - (v.FH / 2) * v.s, w = v.FW * v.s, h = v.FH * v.s;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (cam.vignette > 0) {
      const g = ctx.createRadialGradient(v.cx, v.cy, Math.min(w, h) * 0.3, v.cx, v.cy, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,' + (cam.vignette * 0.85).toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, w, h);
    }
    if (cam.grain > 0) {
      const pat = ctx.createPattern(grainTex(), 'repeat');
      if (pat) {
        const fr = Math.floor(v.t * 24), ox = (fr * 53) % 160, oy = (fr * 97) % 160;
        ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
        ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = Math.min(1, cam.grain * 0.35);
        const k = Math.max(1, v.s * 1.4); ctx.translate(x0 - ox * k, y0 - oy * k); ctx.scale(k, k); ctx.fillStyle = pat; ctx.fillRect(0, 0, w / k + 320, h / k + 320); ctx.restore();
      }
    }
    if (cam.bars > 0) { const bh = Math.min(w, h) * 0.13 * cam.bars; ctx.fillStyle = '#000'; ctx.fillRect(x0, y0, w, bh); ctx.fillRect(x0, y0 + h - bh, w, bh); }
    if (cam.fade > 0) { ctx.fillStyle = rgba(cam.fadeColor, cam.fade); ctx.fillRect(x0, y0, w, h); }
  }
  const BG0 = { c1: '#0b0e24', c2: '#0b0e24' };
  function render(ctx, p, t, view) {
    const env = mkEnv(p, t, view); view.t = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const bg = p.bg || BG0;
    if (!bg.c2 || bg.c2 === bg.c1) ctx.fillStyle = bg.c1;
    else { const g = ctx.createLinearGradient(0, view.cy - (view.FH / 2) * view.s, 0, view.cy + (view.FH / 2) * view.s); g.addColorStop(0, bg.c1); g.addColorStop(1, bg.c2); ctx.fillStyle = g; }
    ctx.fillRect(0, 0, view.cw, view.ch);
    const list = drawList(p, t, env);
    if (view.ghost) {
      const o = env.byId.get(view.ghost.id);
      if (o && !o.hidden) for (const gt of view.ghost.times) { const e2 = mkEnv(p, gt, view); drawObj(ctx, o, e2, 0.22); }
      view.t = t;
    }
    for (const o of list) drawObj(ctx, o, env);
    post(ctx, env.cam, view);
    return env;
  }

  function frameBox(o, t, env) {
    const T = TYPES[o.type]; if (!T || !T.box) return null;
    const P = getP(env, o, t); return T.box(P, o, t);
  }

  G.Cosmo = {
    TYPES, SPECS, SPECMAP, CAM, EASE, EASE_NAMES, FONTS, KINDS, SHIPS, EMOS, TALK, INK, BG0, M, fast: false, img: null, audio: null, video: null,
    clamp, lerp, mixHex, rgba, hex2rgb, RNG, val, interp, evalProps, camAt, frameSize, active, render, mkEnv, objM, parentSpace, frameBox, getP, frameAt, specOf, fontCss, measureText,
  };
})(window);
