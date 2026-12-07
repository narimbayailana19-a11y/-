/* Космостудия — движок сцены.
   Всё, что видно в кадре, — чистая функция от времени t: одинаково в превью и в экспорте видео. */
'use strict';
(function (G) {
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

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
  function noise(x, y, s, px) {
    let xi = Math.floor(x); const yi = Math.floor(y), xf = x - xi, yf = y - yi;
    let x1 = xi + 1;
    if (px) { xi = ((xi % px) + px) % px; x1 = ((x1 % px) + px) % px; }
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(x1, yi, s), c = hash(xi, yi + 1, s), d = hash(x1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s, oct, px) {
    let v = 0, a = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { v += a * noise(x * f, y * f, s + i * 101, px ? px * f : 0); n += a; f *= 2; a *= 0.5; }
    return v / n;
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

  const COMMON = [
    { k: 'pos', l: 'Положение', t: 'pos', d: [0, 0], a: true, g: 'pos' },
    N('scale', 'Масштаб', 0.05, 8, 0.01, 1, { g: 'pos', log: true }),
    N('rot', 'Поворот', -720, 720, 1, 0, { g: 'pos', u: '°' }),
    N('opacity', 'Видимость', 0, 1, 0.01, 1, { g: 'pos', pct: true }),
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

  const FONTS = [
    ['Unbounded', 'Unbounded', 700], ['Russo One', 'Russo', 400], ['Exo 2', 'Exo', 700], ['Oswald', 'Oswald', 600],
    ['Comfortaa', 'Comfortaa', 700], ['Press Start 2P', 'Пиксели', 400], ['Marck Script', 'Рукопись', 400],
  ];
  const fontCss = (key, size) => { const f = FONTS.find(x => x[0] === key) || FONTS[0]; return f[2] + ' ' + size + 'px "' + f[0] + '", system-ui, sans-serif'; };

  /* ---------- кеш текстур ---------- */
  const TEX = new Map();
  function tex(key, make) {
    let v = TEX.get(key);
    if (v) { TEX.delete(key); TEX.set(key, v); return v; }
    v = make();
    TEX.set(key, v);
    if (TEX.size > 60) TEX.delete(TEX.keys().next().value);
    return v;
  }
  function mkCanvas(w, h) {
    const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c;
  }
  const MC = mkCanvas(8, 8).getContext('2d');

  /* ---------- спрайты звёзд ---------- */
  const STAR_COLS = ['#ffb38a', '#ffe7b8', '#ffffff', '#cfe0ff', '#a9c8ff'];
  function starSprite(i, spikes) {
    return tex('ss' + i + (spikes ? 's' : ''), () => {
      const c = mkCanvas(64, 64), x = c.getContext('2d'), col = STAR_COLS[i];
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.12, rgba(col, 0.95)); g.addColorStop(0.3, rgba(col, 0.25)); g.addColorStop(1, rgba(col, 0));
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      if (spikes) {
        x.globalCompositeOperation = 'lighter';
        for (const [w, h] of [[64, 2], [2, 64]]) {
          const lg = w > h ? x.createLinearGradient(0, 0, 64, 0) : x.createLinearGradient(0, 0, 0, 64);
          lg.addColorStop(0, rgba(col, 0)); lg.addColorStop(0.5, rgba(col, 0.9)); lg.addColorStop(1, rgba(col, 0));
          x.fillStyle = lg; x.fillRect(32 - w / 2, 32 - h / 2, w, h);
        }
      }
      return c;
    });
  }

  /* ---------- общие помощники рисования ---------- */
  function glowDot(ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.35, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function poly(ctx, pts, L) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0] * L, p[1] * L) : ctx.moveTo(p[0] * L, p[1] * L))); ctx.closePath(); }
  function rrect(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function hullGrad(ctx, L, y0, y1, col) {
    const g = ctx.createLinearGradient(0, y0 * L, 0, y1 * L);
    g.addColorStop(0, lighten(col, 0.45)); g.addColorStop(0.45, col); g.addColorStop(1, darken(col, 0.55));
    return g;
  }
  function flame(ctx, x, y, w, len, col, t, sd) {
    if (len <= 0.5) return;
    const fl = len * (0.86 + 0.1 * Math.sin(t * 37 + sd) + 0.05 * Math.sin(t * 91 + sd * 3));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createLinearGradient(x, y, x - fl, y);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.18, rgba(col, 0.9)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y - w); ctx.quadraticCurveTo(x - fl * 0.45, y - w * 0.85, x - fl, y); ctx.quadraticCurveTo(x - fl * 0.45, y + w * 0.85, x, y + w); ctx.closePath(); ctx.fill();
    glowDot(ctx, x, y, w * 3.2, col, 0.55);
    ctx.restore();
  }
  function blink(ctx, x, y, r, col, t, ph) {
    const on = ((t + ph) % 1.4) < 0.18;
    if (!on) { ctx.fillStyle = darken(col, 0.4); ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, TAU); ctx.fill(); return; }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, x, y, r * 4, col, 0.9); ctx.restore();
  }

  /* ---------- текстуры планет ---------- */
  const KINDS = [['terra', 'Землеподобная'], ['ocean', 'Океан'], ['gas', 'Газовый гигант'], ['ice', 'Ледяная'], ['lava', 'Лава'], ['desert', 'Пустыня'], ['rock', 'Каменная луна'], ['toxic', 'Ядовитая']];
  function planetTex(P, lvl) {
    const TW = lvl === 0 ? 256 : lvl === 2 ? 1024 : 512, TH = TW / 2;
    const key = ['pt', P.kind, P.c1, P.c2, P.c3, P.seed, TW].join('|');
    return tex(key, () => {
      const col = new Uint8ClampedArray(TW * TH * 3), cl = new Uint8Array(TW * TH), em = new Uint8Array(TW * TH);
      const A = hex2rgb(P.c1), Bc = hex2rgb(P.c2), Cc = hex2rgb(P.c3), s = (P.seed | 0) * 13 + 1, kind = P.kind;
      let craters = null;
      if (kind === 'rock' || kind === 'desert') {
        const r = RNG(s * 7 + 3); craters = [];
        const n = kind === 'rock' ? 70 : 22;
        for (let i = 0; i < n; i++) craters.push([r(), 0.12 + r() * 0.76, (0.008 + Math.pow(r(), 3) * 0.06)]);
      }
      const mixc = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
      const c = [0, 0, 0], tmp = [0, 0, 0];
      for (let y = 0; y < TH; y++) {
        const v = y / TH, lat = (v - 0.5) * 2, coslat = Math.cos(lat * Math.PI / 2);
        for (let x = 0; x < TW; x++) {
          const u = x / TW, i = y * TW + x;
          let e = 0, cloud = 0;
          if (kind === 'terra' || kind === 'ocean') {
            const h = fbm(u * 8, v * 4, s, 6, 8), sea = kind === 'ocean' ? 0.6 : 0.5;
            if (h < sea) { mixc(A, [A[0] * 0.35, A[1] * 0.4, A[2] * 0.55], clamp((sea - h) * 3.2, 0, 1), c); }
            else {
              const k = (h - sea) / (1 - sea);
              mixc(Bc, Cc, sstep(0.08, 0.55, k), c);
              if (kind === 'terra' && Math.abs(lat) < 0.65 && fbm(u * 48, v * 24, s + 3, 3, 48) > 0.62) e = 1;
            }
            if (Math.abs(lat) > 0.74 + 0.16 * fbm(u * 12, v * 6, s + 5, 3, 12)) mixc(c, [236, 244, 252], 0.92, c);
            cloud = sstep(0.5, 0.72, fbm(u * 6 + 0.31, v * 3, s + 7, 5, 6));
          } else if (kind === 'gas' || kind === 'toxic') {
            const n = fbm(u * 4, v * 10, s, 4, 4);
            const band = Math.sin(v * Math.PI * (kind === 'gas' ? 11 : 7) + n * (kind === 'gas' ? 4.5 : 7)) * 0.5 + 0.5;
            if (band < 0.5) mixc(A, Bc, band * 2, c); else mixc(Bc, Cc, (band - 0.5) * 2, c);
            const st = 0.88 + 0.24 * fbm(u * 32, v * 64, s + 5, 2, 32);
            c[0] *= st; c[1] *= st; c[2] *= st;
            if (kind === 'gas') {
              let du = Math.abs(u - 0.3); du = Math.min(du, 1 - du);
              const d = Math.hypot(du / 0.07, (v - 0.64) / 0.035);
              if (d < 1.4) { const sw = 0.5 + 0.5 * Math.sin(d * 9 - Math.atan2(v - 0.64, du) * 2); mixc(c, mixc(Cc, Bc, sw, tmp), sstep(1.4, 0.6, d) * 0.85, c); }
            } else cloud = sstep(0.55, 0.8, fbm(u * 5, v * 2.5, s + 9, 4, 5)) * 0.6;
          } else if (kind === 'ice') {
            const n = fbm(u * 6, v * 3, s, 5, 6), ridge = 1 - Math.abs(fbm(u * 14, v * 7, s + 9, 4, 14) * 2 - 1);
            mixc(A, Bc, n, c);
            if (ridge > 0.9) mixc(c, Cc, (ridge - 0.9) * 8, c);
            cloud = sstep(0.62, 0.8, fbm(u * 5, v * 2.5, s + 2, 4, 5)) * 0.5;
          } else if (kind === 'lava') {
            const n = fbm(u * 6, v * 3, s, 5, 6), ridge = 1 - Math.abs(fbm(u * 9, v * 4.5, s + 4, 5, 9) * 2 - 1);
            mixc(A, [A[0] * 0.45, A[1] * 0.45, A[2] * 0.45], n, c);
            e = sstep(0.84, 0.97, ridge) + sstep(0.72, 0.85, n) * 0.4;
          } else if (kind === 'desert') {
            const n = fbm(u * 5, v * 2.5, s, 5, 5), dn = 0.5 + 0.5 * Math.sin(u * 120 + fbm(u * 3, v * 3, s + 1, 3, 3) * 18);
            mixc(A, Bc, n, c); const k = 0.9 + 0.12 * dn * sstep(0.3, 0.6, n); c[0] *= k; c[1] *= k; c[2] *= k;
            if (n > 0.62) mixc(c, Cc, (n - 0.62) * 2.5, c);
          } else {
            const n = fbm(u * 8, v * 4, s, 5, 8);
            mixc(A, Bc, n, c);
            if (n > 0.6) mixc(c, Cc, (n - 0.6) * 2, c);
          }
          if (craters) {
            for (let k = 0; k < craters.length; k++) {
              const cr = craters[k]; let du = Math.abs(u - cr[0]); du = Math.min(du, 1 - du);
              const dx = du * 2 * coslat, dy = v - cr[1]; if (Math.abs(dy) > cr[2] * 1.4 || dx > cr[2] * 1.4) continue;
              const d = Math.hypot(dx, dy) / cr[2];
              if (d < 1) { const f = d < 0.78 ? 0.72 + 0.1 * d : 1.15; c[0] *= f; c[1] *= f; c[2] *= f; }
            }
          }
          col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
          cl[i] = clamp(cloud, 0, 1) * 255; em[i] = clamp(e, 0, 1) * 255;
        }
      }
      return { TW, TH, col, cl, em };
    });
  }
  const LUTS = new Map();
  function sphereLUT(S) {
    let L = LUTS.get(S);
    if (L) return L;
    const idx = [], u0 = [], vv = [], nx = [], ny = [], nz = [], cov = [];
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      let x = ((px + 0.5) / S) * 2 - 1, y = ((py + 0.5) / S) * 2 - 1;
      const d = Math.hypot(x, y), cv = clamp((1 - d) * S / 2 + 0.5, 0, 1);
      if (cv <= 0) continue;
      if (d >= 0.9999) { x *= 0.9999 / d; y *= 0.9999 / d; }
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      idx.push(py * S + px); u0.push(Math.atan2(x, z) / TAU); vv.push(Math.asin(y) / Math.PI + 0.5);
      nx.push(x); ny.push(y); nz.push(z); cov.push(cv);
    }
    L = { n: idx.length, idx: Int32Array.from(idx), u0: Float32Array.from(u0), v: Float32Array.from(vv), nx: Float32Array.from(nx), ny: Float32Array.from(ny), nz: Float32Array.from(nz), cov: Float32Array.from(cov) };
    LUTS.set(S, L);
    if (LUTS.size > 12) LUTS.delete(LUTS.keys().next().value);
    return L;
  }
  const SPH = new Map();
  function sphereCanvas(S) {
    let o = SPH.get(S);
    if (!o) { const c = mkCanvas(S, S), x = c.getContext('2d'); o = { c, x, img: x.createImageData(S, S) }; SPH.set(S, o); if (SPH.size > 8) SPH.delete(SPH.keys().next().value); }
    return o;
  }
  function drawSphere(ctx, P, t, env) {
    const R = P.radius;
    let S = Math.round(2 * R * env.ps * 1.1);
    S = clamp(S, 12, env.q > 1 ? 1200 : (env.fast ? 220 : 480)) & ~1;
    const L = sphereLUT(S), T = planetTex(P, env.fast || S < 160 ? 0 : S > 520 ? 2 : 1), sc = sphereCanvas(S), d = sc.img.data;
    let off = (P.i_spin2 / 360) % 1, offc = ((P.i_spin2 * 1.3) / 360 + 0.17) % 1; if (off < 0) off += 1; if (offc < 0) offc += 1;
    const la = (P.light - P.rot - P.i_spin) * D2R, th = clamp(P.shadow, 0, 1.6) * Math.PI / 2;
    const Lx = Math.sin(th) * Math.cos(la), Ly = Math.sin(th) * Math.sin(la), Lz = Math.cos(th);
    const at = hex2rgb(P.atmoColor), atmo = P.atmo, clouds = P.clouds, lights = P.kind === 'terra' ? 1 : 0;
    const ec = P.kind === 'lava' ? hex2rgb(P.c3) : [255, 196, 120];
    const TW = T.TW, TH = T.TH, col = T.col, cl = T.cl, em = T.em;
    for (let i = 0; i < L.n; i++) {
      let uu = L.u0[i] + off; uu -= Math.floor(uu);
      const fy = clamp(L.v[i] * TH - 0.5, 0, TH - 1.001), y0 = fy | 0, wy = fy - y0, r0 = y0 * TW, r1 = r0 + TW;
      const fx = uu * TW - 0.5 + TW, xa = (fx | 0) % TW, xb = (xa + 1) % TW, wx = fx - (fx | 0);
      const a00 = (r0 + xa) * 3, a01 = (r0 + xb) * 3, a10 = (r1 + xa) * 3, a11 = (r1 + xb) * 3;
      const w00 = (1 - wx) * (1 - wy), w01 = wx * (1 - wy), w10 = (1 - wx) * wy, w11 = wx * wy;
      let r = col[a00] * w00 + col[a01] * w01 + col[a10] * w10 + col[a11] * w11;
      let g = col[a00 + 1] * w00 + col[a01 + 1] * w01 + col[a10 + 1] * w10 + col[a11 + 1] * w11;
      let b = col[a00 + 2] * w00 + col[a01 + 2] * w01 + col[a10 + 2] * w10 + col[a11 + 2] * w11;
      const ti = r0 + xa;
      if (clouds > 0) {
        let uc = L.u0[i] + offc; uc -= Math.floor(uc);
        const fc = uc * TW - 0.5 + TW, ca0 = (fc | 0) % TW, ca1 = (ca0 + 1) % TW, wc = fc - (fc | 0);
        const ca = ((cl[r0 + ca0] * (1 - wc) + cl[r0 + ca1] * wc) * (1 - wy) + (cl[r1 + ca0] * (1 - wc) + cl[r1 + ca1] * wc) * wy) / 255 * clouds;
        r += (248 - r) * ca; g += (250 - g) * ca; b += (255 - b) * ca;
      }
      const ndl = L.nx[i] * Lx + L.ny[i] * Ly + L.nz[i] * Lz;
      const k = sstep(-0.14, 0.32, ndl), sh = 0.035 + 0.965 * k * (0.5 + 0.5 * Math.max(0, ndl));
      r *= sh; g *= sh; b *= sh;
      if (atmo > 0) { const a = atmo * Math.pow(1 - L.nz[i], 2.2) * (0.15 + 0.85 * k); r += (at[0] - r) * a; g += (at[1] - g) * a; b += (at[2] - b) * a; }
      const e = em[ti];
      if (e) { const ee = (e / 255) * (P.kind === 'lava' ? 1 : lights * Math.max(0, 1 - k * 1.6)); r += ec[0] * ee; g += ec[1] * ee; b += ec[2] * ee; }
      const o = L.idx[i] * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = L.cov[i] * 255;
    }
    sc.x.putImageData(sc.img, 0, 0);
    ctx.drawImage(sc.c, 0, 0, S, S, -R, -R, R * 2, R * 2);
  }
  function ringTex(col, inner, seed) {
    return tex(['rg', col, inner.toFixed(2), seed].join('|'), () => {
      const S = 1024, c = mkCanvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data, C0 = hex2rgb(col);
      const prof = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) {
        const r = i / 1023;
        if (r < inner) continue;
        const k = (r - inner) / (1 - inner);
        prof[i] = (0.35 + 0.65 * fbm(k * 18, 0.5, seed + 11, 3)) * sstep(0, 0.06, k) * (1 - sstep(0.9, 1, k)) * (k > 0.55 && k < 0.6 ? 0.15 : 1);
      }
      for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
        const r = Math.hypot(px - S / 2 + 0.5, py - S / 2 + 0.5) / (S / 2);
        if (r >= 1 || r < inner) continue;
        const fr = r * 1023, i0 = fr | 0, a = prof[i0] + (prof[Math.min(1023, i0 + 1)] - prof[i0]) * (fr - i0), o = (py * S + px) * 4, br = 0.75 + 0.5 * a;
        d[o] = C0[0] * br; d[o + 1] = C0[1] * br; d[o + 2] = C0[2] * br; d[o + 3] = a * 235;
      }
      x.putImageData(im, 0, 0);
      return c;
    });
  }

  /* ---------- остальные текстуры ---------- */
  function nebulaTex(P, lo) {
    const S = lo ? 128 : 256;
    return tex(['nb', P.c1, P.c2, P.c3, P.seed, P.density.toFixed(2), P.swirl.toFixed(2), S].join('|'), () => {
      const c = mkCanvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data;
      const A = hex2rgb(P.c1), Bc = hex2rgb(P.c2), Cc = hex2rgb(P.c3), s = (P.seed | 0) * 31 + 5;
      for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
        const X = (px / S) * 2 - 1, Y = (py / S) * 2 - 1, r = Math.hypot(X, Y);
        if (r >= 1) continue;
        const q = fbm(X * 1.6 + 5, Y * 1.6, s, 4), q2 = fbm(X * 1.6, Y * 1.6 + 3, s + 1, 4);
        const n = fbm(X * 2.2 + q * P.swirl * 3, Y * 2.2 + q2 * P.swirl * 3, s + 2, 5);
        const mask = 1 - sstep(0.3, 1, r + (q - 0.5) * 0.3);
        const dens = Math.pow(clamp((n - 0.32) * 2.4, 0, 1), 1.4) * mask * P.density;
        if (dens <= 0.002) continue;
        const m = sstep(0.3, 0.72, q), h = sstep(0.62, 0.86, n) * 0.85;
        let r0 = lerp(A[0], Bc[0], m), g0 = lerp(A[1], Bc[1], m), b0 = lerp(A[2], Bc[2], m);
        r0 = lerp(r0, Cc[0], h); g0 = lerp(g0, Cc[1], h); b0 = lerp(b0, Cc[2], h);
        const o = (py * S + px) * 4;
        d[o] = r0; d[o + 1] = g0; d[o + 2] = b0; d[o + 3] = clamp(dens, 0, 1) * 255;
      }
      x.putImageData(im, 0, 0);
      return c;
    });
  }
  function galaxyTex(P) {
    return tex(['gx', P.c1, P.c2, P.c3, P.arms, P.twist.toFixed(2), P.seed].join('|'), () => {
      const S = 384, acc = new Float32Array(S * S * 3), r = RNG(P.seed * 17 + 9);
      const A = hex2rgb(P.c1), Bc = hex2rgb(P.c2), Cc = hex2rgb(P.c3), arms = Math.max(1, Math.round(P.arms));
      const add = (x, y, c, k) => {
        const px = ((x * 0.5 + 0.5) * S) | 0, py = ((y * 0.5 + 0.5) * S) | 0;
        if (px < 0 || py < 0 || px >= S || py >= S) return;
        const o = (py * S + px) * 3; acc[o] += c[0] * k; acc[o + 1] += c[1] * k; acc[o + 2] += c[2] * k;
      };
      for (let i = 0; i < 14000; i++) {
        const arm = i % arms, rr = Math.pow(r(), 1.7) * 0.95;
        let a = (arm / arms) * TAU + rr * P.twist * TAU + (r() - 0.5) * (0.55 - rr * 0.25);
        const sc = (r() - 0.5) * 0.06 * (1 - rr);
        const x = Math.cos(a) * (rr + sc), y = Math.sin(a) * (rr + sc);
        const knot = r() < 0.04;
        const c = knot ? Cc : [lerp(A[0], Bc[0], sstep(0, 0.5, rr)), lerp(A[1], Bc[1], sstep(0, 0.5, rr)), lerp(A[2], Bc[2], sstep(0, 0.5, rr))];
        add(x, y, c, knot ? 0.05 : 0.022);
      }
      for (let i = 0; i < 3000; i++) { const a = r() * TAU, rr = Math.pow(r(), 2) * 0.9; add(Math.cos(a) * rr, Math.sin(a) * rr, Bc, 0.008); }
      const c = mkCanvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data;
      for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
        const X = (px / S) * 2 - 1, Y = (py / S) * 2 - 1, rr = X * X + Y * Y, core = Math.exp(-rr / 0.012) * 2.2 + Math.exp(-rr / 0.06) * 0.5;
        const o3 = (py * S + px) * 3, o = (py * S + px) * 4;
        const R0 = 1 - Math.exp(-(acc[o3] / 255 + (A[0] / 255) * core) * 2.2);
        const G0 = 1 - Math.exp(-(acc[o3 + 1] / 255 + (A[1] / 255) * core) * 2.2);
        const B0 = 1 - Math.exp(-(acc[o3 + 2] / 255 + (A[2] / 255) * core) * 2.2);
        const a = Math.max(R0, G0, B0);
        if (a < 0.004) continue;
        d[o] = (R0 / a) * 255; d[o + 1] = (G0 / a) * 255; d[o + 2] = (B0 / a) * 255; d[o + 3] = a * 255;
      }
      x.putImageData(im, 0, 0);
      return c;
    });
  }
  function diskTex(P) {
    const ri = clamp(1.45 / P.disk, 0.05, 0.9);
    return tex(['bh', P.c1, P.c2, ri.toFixed(3), P.seed].join('|'), () => {
      const S = 512, c = mkCanvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data;
      const A = hex2rgb(P.c1), Bc = hex2rgb(P.c2), s = (P.seed | 0) + 77;
      for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
        const X = (px + 0.5) / S * 2 - 1, Y = (py + 0.5) / S * 2 - 1, r = Math.hypot(X, Y);
        if (r >= 1 || r < ri) continue;
        const k = (r - ri) / (1 - ri), ang = Math.atan2(Y, X) / TAU + 0.5;
        const st = fbm(ang * 24, r * 9, s, 4, 24), al = sstep(0, 0.05, k) * (1 - sstep(0.35, 1, k)) * (0.45 + 0.75 * st);
        const m = Math.pow(sstep(0, 1, k), 0.6), o = (py * S + px) * 4, br = 0.7 + 0.6 * st;
        d[o] = lerp(A[0], Bc[0], m) * br; d[o + 1] = lerp(A[1], Bc[1], m) * br; d[o + 2] = lerp(A[2], Bc[2], m) * br; d[o + 3] = clamp(al, 0, 1) * 255;
      }
      x.putImageData(im, 0, 0);
      return c;
    });
  }
  function granTex(seed) {
    return tex('gr' + seed, () => {
      const S = 128, c = mkCanvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data;
      for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
        const n = fbm(px / 9, py / 9, seed + 3, 4), o = (py * S + px) * 4, v = 120 + n * 135;
        d[o] = v; d[o + 1] = v * 0.92; d[o + 2] = v * 0.8; d[o + 3] = 255;
      }
      x.putImageData(im, 0, 0); return c;
    });
  }
  function rockSprite(seed, i, col) {
    return tex(['rk', seed, i, col].join('|'), () => {
      const S = 96, c = mkCanvas(S, S), x = c.getContext('2d'), r = RNG(seed * 97 + i * 13 + 1), n = 9 + ((r() * 5) | 0);
      x.translate(S / 2, S / 2);
      x.beginPath();
      for (let k = 0; k < n; k++) { const a = (k / n) * TAU, rr = S * 0.5 * (0.68 + r() * 0.3); k ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      x.closePath();
      const g = x.createRadialGradient(-S * 0.18, -S * 0.2, 2, 0, 0, S * 0.55);
      g.addColorStop(0, lighten(col, 0.35)); g.addColorStop(0.55, col); g.addColorStop(1, darken(col, 0.7));
      x.fillStyle = g; x.fill(); x.save(); x.clip();
      for (let k = 0; k < 6; k++) {
        const cx = (r() - 0.5) * S * 0.6, cy = (r() - 0.5) * S * 0.6, cr = S * (0.04 + r() * 0.09);
        x.fillStyle = rgba(darken(col, 0.6), 0.55); x.beginPath(); x.arc(cx, cy, cr, 0, TAU); x.fill();
        x.strokeStyle = rgba(lighten(col, 0.5), 0.35); x.lineWidth = 1.2; x.beginPath(); x.arc(cx + 1, cy + 1, cr, Math.PI * 0.9, Math.PI * 1.7); x.stroke();
      }
      const sh = x.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
      sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.55)');
      x.fillStyle = sh; x.fillRect(-S / 2, -S / 2, S, S);
      x.restore();
      return c;
    });
  }
  function grainTex() {
    return tex('grain', () => {
      const S = 160, c = mkCanvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data, r = RNG(42);
      for (let i = 0; i < S * S; i++) { const v = (r() * 255) | 0; d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
      x.putImageData(im, 0, 0); return c;
    });
  }

  /* ---------- корабли ---------- */
  const SHIPS = [['fighter', 'Истребитель'], ['shuttle', 'Шаттл'], ['cruiser', 'Крейсер'], ['ufo', 'Тарелка'], ['rocket', 'Ракета'], ['station', 'Станция'], ['satellite', 'Спутник']];
  const SHIP_BOX = { fighter: [0.52, 0.5], shuttle: [0.52, 0.38], cruiser: [0.52, 0.2], ufo: [0.52, 0.22], rocket: [0.47, 0.26], station: [0.5, 0.66], satellite: [0.52, 0.24] };
  function drawShip(ctx, P, t) {
    const L = P.size, c1 = P.c1, c2 = P.c2, fc = P.flame, th = P.thrust;
    ctx.lineJoin = 'round';
    const m = P.model;
    if (m === 'fighter') {
      flame(ctx, -0.47 * L, -0.055 * L, 0.035 * L, th * 0.55 * L, fc, t, 1);
      flame(ctx, -0.47 * L, 0.055 * L, 0.035 * L, th * 0.55 * L, fc, t, 2);
      for (const sg of [-1, 1]) {
        poly(ctx, [[0.1, 0.06 * sg], [-0.2, 0.46 * sg], [-0.36, 0.47 * sg], [-0.3, 0.08 * sg]], L);
        ctx.fillStyle = hullGrad(ctx, L, -0.47, 0.47, darken(c1, 0.15)); ctx.fill();
        poly(ctx, [[-0.16, 0.38 * sg], [-0.33, 0.4 * sg], [-0.32, 0.34 * sg], [-0.13, 0.32 * sg]], L); ctx.fillStyle = c2; ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(0.52 * L, 0); ctx.quadraticCurveTo(0.3 * L, -0.1 * L, 0.05 * L, -0.105 * L); ctx.lineTo(-0.38 * L, -0.105 * L); ctx.lineTo(-0.47 * L, -0.07 * L); ctx.lineTo(-0.47 * L, 0.07 * L); ctx.lineTo(-0.38 * L, 0.105 * L); ctx.lineTo(0.05 * L, 0.105 * L); ctx.quadraticCurveTo(0.3 * L, 0.1 * L, 0.52 * L, 0); ctx.closePath();
      ctx.fillStyle = hullGrad(ctx, L, -0.105, 0.105, c1); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = L * 0.006;
      ctx.beginPath(); ctx.moveTo(-0.1 * L, -0.1 * L); ctx.lineTo(-0.1 * L, 0.1 * L); ctx.moveTo(-0.28 * L, -0.1 * L); ctx.lineTo(-0.28 * L, 0.1 * L); ctx.stroke();
      ctx.fillStyle = c2; ctx.fillRect(-0.36 * L, -0.02 * L, 0.3 * L, 0.04 * L);
      const g = ctx.createLinearGradient(0.1 * L, -0.05 * L, 0.3 * L, 0.05 * L); g.addColorStop(0, '#d6f1ff'); g.addColorStop(0.5, '#3a77b8'); g.addColorStop(1, '#0d1f3d');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0.2 * L, 0, 0.11 * L, 0.045 * L, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(0.23 * L, -0.018 * L, 0.04 * L, 0.01 * L, -0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a2e38'; ctx.fillRect(-0.5 * L, -0.08 * L, 0.04 * L, 0.05 * L); ctx.fillRect(-0.5 * L, 0.03 * L, 0.04 * L, 0.05 * L);
      if (P.lights) { blink(ctx, -0.35 * L, -0.47 * L, L * 0.012, '#ff3b4f', t, 0); blink(ctx, -0.35 * L, 0.47 * L, L * 0.012, '#3bff8a', t, 0.7); }
    } else if (m === 'shuttle') {
      for (const y of [-0.06, 0, 0.06]) flame(ctx, -0.48 * L, y * L, 0.028 * L, th * 0.45 * L, fc, t, y * 9 + 3);
      poly(ctx, [[0.12, 0], [-0.4, -0.37], [-0.49, -0.37], [-0.44, 0], [-0.49, 0.37], [-0.4, 0.37]], L);
      ctx.fillStyle = hullGrad(ctx, L, -0.37, 0.37, darken(c1, 0.08)); ctx.fill();
      poly(ctx, [[-0.33, -0.3], [-0.47, -0.31], [-0.45, -0.26], [-0.3, -0.26]], L); ctx.fillStyle = darken(c2, 0.1); ctx.fill();
      poly(ctx, [[-0.33, 0.3], [-0.47, 0.31], [-0.45, 0.26], [-0.3, 0.26]], L); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.52 * L, 0); ctx.bezierCurveTo(0.52 * L, -0.07 * L, 0.4 * L, -0.11 * L, 0.26 * L, -0.11 * L); ctx.lineTo(-0.46 * L, -0.11 * L); ctx.lineTo(-0.46 * L, 0.11 * L); ctx.lineTo(0.26 * L, 0.11 * L); ctx.bezierCurveTo(0.4 * L, 0.11 * L, 0.52 * L, 0.07 * L, 0.52 * L, 0); ctx.closePath();
      ctx.fillStyle = hullGrad(ctx, L, -0.11, 0.11, c1); ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = darken(c2, 0.05); ctx.fillRect(0.36 * L, -0.2 * L, 0.3 * L, 0.4 * L); ctx.restore();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = L * 0.005; ctx.beginPath(); ctx.moveTo(0.22 * L, 0); ctx.lineTo(-0.35 * L, 0); ctx.moveTo(0.22 * L, -0.07 * L); ctx.lineTo(-0.35 * L, -0.07 * L); ctx.moveTo(0.22 * L, 0.07 * L); ctx.lineTo(-0.35 * L, 0.07 * L); ctx.stroke();
      ctx.fillStyle = '#16243c'; for (let k = 0; k < 4; k++) { rrect(ctx, (0.3 + k * 0.035) * L, -0.05 * L, 0.025 * L, 0.1 * L, 0.006 * L); ctx.fill(); }
      ctx.fillStyle = '#2a2e38'; for (const y of [-0.085, -0.025, 0.035]) ctx.fillRect(-0.49 * L, y * L, 0.035 * L, 0.05 * L);
      if (P.lights) { blink(ctx, -0.46 * L, -0.37 * L, L * 0.01, '#ff3b4f', t, 0.2); blink(ctx, -0.46 * L, 0.37 * L, L * 0.01, '#3bff8a', t, 0.9); }
    } else if (m === 'cruiser') {
      for (const y of [-0.1, 0, 0.1]) flame(ctx, -0.5 * L, y * L, 0.04 * L, th * 0.5 * L, fc, t, y * 7 + 5);
      poly(ctx, [[0.52, 0], [0.32, -0.07], [-0.08, -0.1], [-0.14, -0.17], [-0.44, -0.17], [-0.5, -0.12], [-0.5, 0.12], [-0.44, 0.17], [-0.14, 0.17], [-0.08, 0.1], [0.32, 0.07]], L);
      ctx.fillStyle = hullGrad(ctx, L, -0.17, 0.17, c1); ctx.fill();
      poly(ctx, [[0.42, 0], [0.28, -0.04], [-0.1, -0.06], [-0.42, -0.08], [-0.42, 0.08], [-0.1, 0.06], [0.28, 0.04]], L);
      ctx.fillStyle = rgba(lighten(c1, 0.3), 0.6); ctx.fill();
      ctx.fillStyle = c2; ctx.fillRect(-0.32 * L, -0.05 * L, 0.12 * L, 0.1 * L);
      ctx.fillStyle = '#ffe9a8'; ctx.fillRect(-0.3 * L, -0.012 * L, 0.08 * L, 0.006 * L);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = L * 0.004; ctx.beginPath();
      for (let k = 0; k < 6; k++) { const xx = (0.2 - k * 0.11) * L; ctx.moveTo(xx, -0.12 * L); ctx.lineTo(xx, 0.12 * L); }
      ctx.stroke();
      const rw = RNG(11); ctx.fillStyle = 'rgba(255,233,168,0.85)';
      for (let k = 0; k < 46; k++) { const xx = lerp(0.3, -0.42, rw()), side = rw() < 0.5 ? -1 : 1, yy = side * (0.05 + rw() * 0.09) * (xx > -0.1 ? 0.7 : 1); if (((t * 0.7 + k * 0.37) % 6) < 5.6) ctx.fillRect(xx * L, yy * L, 0.007 * L, 0.005 * L); }
      ctx.fillStyle = '#2a2e38'; for (const y of [-0.13, -0.03, 0.07]) ctx.fillRect(-0.53 * L, y * L, 0.04 * L, 0.06 * L);
      if (P.lights) { blink(ctx, 0.5 * L, 0, L * 0.008, '#ffffff', t, 0.3); blink(ctx, -0.44 * L, -0.17 * L, L * 0.008, '#ff3b4f', t, 0); blink(ctx, -0.44 * L, 0.17 * L, L * 0.008, '#3bff8a', t, 0.7); }
    } else if (m === 'ufo') {
      if (th > 0.01) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(0, 0.05 * L, 0, 0.95 * L); g.addColorStop(0, rgba(fc, 0.55 * Math.min(1, th))); g.addColorStop(1, rgba(fc, 0));
        ctx.fillStyle = g; poly(ctx, [[-0.12, 0.06], [0.12, 0.06], [0.42, 0.95], [-0.42, 0.95]], L); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = darken(c1, 0.45); ctx.beginPath(); ctx.ellipse(0, 0.035 * L, 0.42 * L, 0.11 * L, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = hullGrad(ctx, L, -0.1, 0.1, c1); ctx.beginPath(); ctx.ellipse(0, 0, 0.52 * L, 0.1 * L, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(lighten(c1, 0.6), 0.6); ctx.lineWidth = L * 0.006; ctx.beginPath(); ctx.ellipse(0, -0.01 * L, 0.46 * L, 0.07 * L, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI + 0.17, xx = Math.cos(a) * 0.43 * L, yy = Math.sin(a) * 0.065 * L + 0.02 * L;
        const on = (((t * 5) | 0) + k) % 3 === 0;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, xx, yy, L * (on ? 0.04 : 0.02), on ? c2 : darken(c2, 0.4), on ? 1 : 0.6); ctx.restore();
      }
      const g = ctx.createRadialGradient(-0.06 * L, -0.14 * L, 0, 0, -0.06 * L, 0.22 * L);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, rgba(lighten(c2, 0.4), 0.9)); g.addColorStop(1, rgba(darken(c2, 0.5), 0.9));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -0.05 * L, 0.2 * L, 0.17 * L, 0, Math.PI, TAU); ctx.closePath(); ctx.fill();
    } else if (m === 'rocket') {
      flame(ctx, -0.43 * L, 0, 0.07 * L, th * 0.7 * L, fc, t, 4);
      for (const sg of [-1, 1]) { poly(ctx, [[-0.18, 0.1 * sg], [-0.43, 0.25 * sg], [-0.43, 0.1 * sg]], L); ctx.fillStyle = hullGrad(ctx, L, -0.25, 0.25, c2); ctx.fill(); }
      ctx.beginPath(); ctx.moveTo(0.47 * L, 0); ctx.quadraticCurveTo(0.4 * L, -0.1 * L, 0.24 * L, -0.105 * L); ctx.lineTo(-0.36 * L, -0.105 * L); ctx.lineTo(-0.36 * L, 0.105 * L); ctx.lineTo(0.24 * L, 0.105 * L); ctx.quadraticCurveTo(0.4 * L, 0.1 * L, 0.47 * L, 0); ctx.closePath();
      ctx.fillStyle = hullGrad(ctx, L, -0.105, 0.105, c1); ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = hullGrad(ctx, L, -0.105, 0.105, c2); ctx.fillRect(0.26 * L, -0.2 * L, 0.3 * L, 0.4 * L); ctx.fillRect(-0.2 * L, -0.2 * L, 0.04 * L, 0.4 * L); ctx.restore();
      ctx.fillStyle = darken(c2, 0.3); ctx.beginPath(); ctx.arc(0.1 * L, 0, 0.055 * L, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(0.085 * L, -0.015 * L, 0, 0.1 * L, 0, 0.042 * L); g.addColorStop(0, '#e6f6ff'); g.addColorStop(1, '#245b96');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0.1 * L, 0, 0.042 * L, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a2e38'; poly(ctx, [[-0.36, -0.07], [-0.44, -0.09], [-0.44, 0.09], [-0.36, 0.07]], L); ctx.fill();
    } else if (m === 'station') {
      ctx.fillStyle = '#1b2f6b'; ctx.strokeStyle = '#5c7fd6'; ctx.lineWidth = L * 0.004;
      for (const sg of [-1, 1]) {
        ctx.fillStyle = '#9aa3b5'; ctx.fillRect(-0.012 * L, sg > 0 ? 0.08 * L : -0.48 * L, 0.024 * L, 0.4 * L);
        for (const xo of [-0.11, 0.03]) { ctx.fillStyle = '#1b2f6b'; ctx.fillRect(xo * L, sg > 0 ? 0.5 * L : -0.66 * L, 0.08 * L, 0.16 * L); ctx.strokeRect(xo * L, sg > 0 ? 0.5 * L : -0.66 * L, 0.08 * L, 0.16 * L); }
      }
      ctx.strokeStyle = darken(c1, 0.35); ctx.lineWidth = 0.022 * L;
      for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.08 * L, Math.sin(a) * 0.08 * L); ctx.lineTo(Math.cos(a) * 0.36 * L, Math.sin(a) * 0.36 * L); ctx.stroke(); }
      ctx.lineWidth = 0.09 * L; ctx.strokeStyle = darken(c1, 0.3); ctx.beginPath(); ctx.arc(0, 0, 0.4 * L, 0, TAU); ctx.stroke();
      ctx.lineWidth = 0.06 * L; ctx.strokeStyle = c1; ctx.beginPath(); ctx.arc(0, 0, 0.405 * L, 0, TAU); ctx.stroke();
      ctx.lineWidth = 0.012 * L; ctx.strokeStyle = lighten(c1, 0.5); ctx.beginPath(); ctx.arc(0, 0, 0.385 * L, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = L * 0.005;
      for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.36 * L, Math.sin(a) * 0.36 * L); ctx.lineTo(Math.cos(a) * 0.445 * L, Math.sin(a) * 0.445 * L); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,233,168,0.9)';
      for (let k = 0; k < 32; k++) { const a = (k / 32) * TAU + 0.1; ctx.fillRect(Math.cos(a) * 0.405 * L - 0.004 * L, Math.sin(a) * 0.405 * L - 0.004 * L, 0.008 * L, 0.008 * L); }
      const g = ctx.createRadialGradient(-0.03 * L, -0.03 * L, 0, 0, 0, 0.1 * L); g.addColorStop(0, lighten(c1, 0.5)); g.addColorStop(1, darken(c1, 0.4));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 0.1 * L, 0, TAU); ctx.fill();
      ctx.strokeStyle = c2; ctx.lineWidth = 0.015 * L; ctx.beginPath(); ctx.arc(0, 0, 0.07 * L, 0, TAU); ctx.stroke();
      if (P.lights) for (let k = 0; k < 4; k++) blink(ctx, Math.cos(k * Math.PI / 2) * 0.45 * L, Math.sin(k * Math.PI / 2) * 0.45 * L, L * 0.01, k % 2 ? '#ff3b4f' : '#3bff8a', t, k * 0.35);
    } else {
      ctx.strokeStyle = '#9aa3b5'; ctx.lineWidth = 0.012 * L; ctx.beginPath(); ctx.moveTo(-0.2 * L, 0); ctx.lineTo(0.2 * L, 0); ctx.moveTo(0, -0.13 * L); ctx.lineTo(0, -0.24 * L); ctx.stroke();
      for (const x0 of [-0.52, 0.2]) {
        ctx.fillStyle = '#1b2f6b'; ctx.fillRect(x0 * L, -0.085 * L, 0.32 * L, 0.17 * L);
        ctx.strokeStyle = '#5c7fd6'; ctx.lineWidth = L * 0.004; ctx.beginPath();
        for (let k = 1; k < 6; k++) { ctx.moveTo((x0 + k * 0.064) * L, -0.085 * L); ctx.lineTo((x0 + k * 0.064) * L, 0.085 * L); }
        ctx.moveTo(x0 * L, 0); ctx.lineTo((x0 + 0.32) * L, 0); ctx.stroke(); ctx.strokeRect(x0 * L, -0.085 * L, 0.32 * L, 0.17 * L);
        ctx.fillStyle = 'rgba(160,200,255,0.18)'; ctx.fillRect(x0 * L, -0.085 * L, 0.32 * L, 0.05 * L);
      }
      const g = ctx.createLinearGradient(-0.13 * L, -0.13 * L, 0.13 * L, 0.13 * L); g.addColorStop(0, lighten(c2, 0.5)); g.addColorStop(0.5, c2); g.addColorStop(1, darken(c2, 0.5));
      ctx.fillStyle = g; rrect(ctx, -0.13 * L, -0.13 * L, 0.26 * L, 0.26 * L, 0.02 * L); ctx.fill();
      ctx.strokeStyle = rgba(darken(c2, 0.6), 0.5); ctx.lineWidth = L * 0.004; ctx.beginPath(); ctx.moveTo(-0.1 * L, -0.05 * L); ctx.lineTo(0.06 * L, 0.02 * L); ctx.lineTo(-0.02 * L, 0.1 * L); ctx.stroke();
      ctx.fillStyle = c1; ctx.beginPath(); ctx.ellipse(0, -0.25 * L, 0.08 * L, 0.03 * L, 0, 0, TAU); ctx.fill();
      if (P.lights) blink(ctx, 0, -0.27 * L, L * 0.01, '#ff3b4f', t, 0);
    }
  }

  function drawAstro(ctx, P, t) {
    const L = P.size, c1 = P.c1, dk = darken(c1, 0.35), wave = Math.sin(t * 3.2) * 25 * P.wave;
    const limb = (x, y, ang, len, w) => { ctx.save(); ctx.translate(x * L, y * L); ctx.rotate(ang * D2R); ctx.fillStyle = hullGrad(ctx, L, -w / 2, w / 2, c1); rrect(ctx, -w / 2 * L, 0, w * L, len * L, w / 2 * L); ctx.fill(); ctx.fillStyle = dk; ctx.fillRect(-w / 2 * L, (len - 0.05) * L, w * L, 0.05 * L); ctx.restore(); };
    ctx.fillStyle = hullGrad(ctx, L, -0.2, 0.2, darken(c1, 0.2)); rrect(ctx, -0.27 * L, -0.24 * L, 0.24 * L, 0.36 * L, 0.05 * L); ctx.fill();
    limb(-0.07, 0.12, 14, 0.36, 0.13); limb(0.07, 0.12, -10, 0.36, 0.13);
    limb(-0.12, -0.18, 30 - wave * 0.3, 0.3, 0.1);
    ctx.fillStyle = hullGrad(ctx, L, -0.24, 0.2, c1); rrect(ctx, -0.16 * L, -0.24 * L, 0.32 * L, 0.42 * L, 0.09 * L); ctx.fill();
    ctx.fillStyle = darken(c1, 0.15); rrect(ctx, -0.08 * L, -0.12 * L, 0.16 * L, 0.11 * L, 0.02 * L); ctx.fill();
    ['#ff5c8a', '#8fd3ff', '#ffd166'].forEach((c, i) => { ctx.fillStyle = i === 0 ? P.c3 : c; ctx.beginPath(); ctx.arc((-0.045 + i * 0.045) * L, -0.065 * L, 0.014 * L, 0, TAU); ctx.fill(); });
    limb(0.12, -0.18, -140 + wave, 0.3, 0.1);
    ctx.fillStyle = hullGrad(ctx, L, -0.5, -0.12, c1); ctx.beginPath(); ctx.arc(0, -0.33 * L, 0.17 * L, 0, TAU); ctx.fill();
    const g = ctx.createLinearGradient(-0.1 * L, -0.42 * L, 0.12 * L, -0.24 * L); g.addColorStop(0, lighten(P.c2, 0.55)); g.addColorStop(0.45, P.c2); g.addColorStop(1, darken(P.c2, 0.65));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0.02 * L, -0.33 * L, 0.12 * L, 0.095 * L, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(-0.03 * L, -0.37 * L, 0.04 * L, 0.016 * L, -0.5, 0, TAU); ctx.fill();
  }

  /* ---------- текст ---------- */
  function textLines(P) { return String(P.text == null ? '' : P.text).split('\n'); }
  function measureText(P) {
    MC.font = fontCss(P.font, P.size);
    const sp = P.spacing * P.size, lines = textLines(P);
    let w = 0;
    for (const ln of lines) w = Math.max(w, lineW(ln, sp));
    return [w, lines.length * P.size * 1.18];
  }
  function lineW(ln, sp) { if (!sp) return MC.measureText(ln).width; let w = 0; for (const ch of ln) w += MC.measureText(ch).width + sp; return Math.max(0, w - sp); }
  function drawText(ctx, P, env) {
    ctx.font = fontCss(P.font, P.size); MC.font = ctx.font;
    ctx.textBaseline = 'middle';
    const lines = textLines(P), lh = P.size * 1.18, sp = P.spacing * P.size;
    const total = lines.reduce((a, l) => a + [...l].length, 0);
    let shown = P.reveal >= 1 ? Infinity : P.reveal * total;
    const widths = lines.map(l => lineW(l, sp)), maxW = Math.max(1, ...widths);
    let fill = P.color;
    if (P.style === 'metal') {
      const g = ctx.createLinearGradient(0, -lh * lines.length / 2, 0, lh * lines.length / 2);
      g.addColorStop(0, lighten(P.color, 0.75)); g.addColorStop(0.48, P.color); g.addColorStop(0.52, darken(P.color, 0.35)); g.addColorStop(1, lighten(P.color, 0.35));
      fill = g;
    }
    const pass = (glow) => {
      let left = shown;
      lines.forEach((ln, i) => {
        const y = (i - (lines.length - 1) / 2) * lh, w = widths[i];
        let x = P.align === 'left' ? -maxW / 2 : P.align === 'right' ? maxW / 2 - w : -w / 2;
        const chars = [...ln];
        const paint = (s, xx, a) => {
          ctx.globalAlpha = a;
          if (P.style === 'outline') { ctx.lineWidth = P.size * 0.05; ctx.strokeStyle = fill; ctx.strokeText(s, xx, y); }
          else { ctx.fillStyle = fill; ctx.fillText(s, xx, y); }
        };
        const base = ctx.globalAlpha;
        if (!sp && left >= chars.length) { ctx.textAlign = 'left'; paint(ln, x, base); left -= chars.length; ctx.globalAlpha = base; return; }
        ctx.textAlign = 'left';
        for (const ch of chars) {
          if (left <= 0) break;
          const a = Math.min(1, left);
          paint(ch, x, base * a);
          x += MC.measureText(ch).width + sp; left -= 1;
        }
        ctx.globalAlpha = base;
      });
    };
    if (P.glow > 0) {
      ctx.save(); ctx.shadowColor = P.glowColor; ctx.shadowBlur = P.glow * P.size * 0.55 * env.ps; pass(true);
      if (P.glow > 0.5) pass(true);
      ctx.restore();
    }
    pass(false);
  }
  function wrapLines(P) {
    MC.font = fontCss(P.font, P.size);
    const out = [];
    for (const para of String(P.text || '').split('\n')) {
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
    const travel = Hc + F * 2.2;
    const base = ctx.globalAlpha;
    for (let i = 0; i < lines.length; i++) {
      const p = P.scroll * travel - (i + 1) * lh;
      if (p < -lh * 1.5) continue;
      const s = F / (F + Math.max(0, p) * (0.6 + P.tilt)); const y = Bt - (Bt + Ht) * (1 - s) - (p < 0 ? p : 0);
      if (s < 0.06) continue;
      ctx.save(); ctx.translate(0, y); ctx.scale(s, s * (1 - 0.45 * P.tilt)); ctx.globalAlpha = base * sstep(0.06, 0.25, s) * (p < 0 ? clamp(1 + p / lh, 0, 1) : 1);
      ctx.fillText(lines[i], 0, 0); ctx.restore();
    }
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
      const pr = s.pr;
      if (!pr) { ctx.lineWidth = w; strokesPath(ctx, s.p, n); ctx.stroke(); }
      else {
        for (let i = 1; i < n; i++) { ctx.lineWidth = w * (0.25 + s.p[i * 3 + 2] * 1.1); ctx.beginPath(); ctx.moveTo(s.p[i * 3 - 3], s.p[i * 3 - 2]); ctx.lineTo(s.p[i * 3], s.p[i * 3 + 1]); ctx.stroke(); }
      }
    }
    ctx.globalAlpha = base;
  }
  function strokesBox(o, t) {
    const f = frameAt(o, t); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    if (f) for (const s of f.s) for (let i = 0; i < s.p.length; i += 3) { x0 = Math.min(x0, s.p[i]); y0 = Math.min(y0, s.p[i + 1]); x1 = Math.max(x1, s.p[i]); y1 = Math.max(y1, s.p[i + 1]); }
    if (x0 > x1) return [-60, -60, 60, 60];
    return [x0 - 10, y0 - 10, x1 + 10, y1 + 10];
  }

  /* ---------- взрывы ---------- */
  function drawBoom(ctx, P, t, env) {
    const age = t - P.start, life = Math.max(0.1, P.life), p = age / life, Sz = P.size;
    if (age < 0) return;
    const r = RNG(P.seed * 31 + 7);
    ctx.globalCompositeOperation = 'lighter';
    const base = ctx.globalAlpha;
    if (P.kind === 'flash') {
      if (p > 1) return;
      const a = Math.pow(1 - p, 2);
      glowDot(ctx, 0, 0, Sz * (0.4 + p * 0.8), P.c1, a);
      ctx.save(); ctx.scale(6, 0.06); glowDot(ctx, 0, 0, Sz * 0.7, P.c3, a * 0.9); ctx.restore();
      ctx.save(); ctx.scale(0.08, 2.2); glowDot(ctx, 0, 0, Sz * 0.5, P.c3, a * 0.5); ctx.restore();
      return;
    }
    const nova = P.kind === 'nova';
    if (p < 0.3) {
      const a = 1 - p / 0.3;
      glowDot(ctx, 0, 0, Sz * (nova ? 1.6 : 0.9) * (0.3 + p * 3), '#ffffff', a);
      if (nova) { ctx.save(); ctx.scale(7, 0.05); glowDot(ctx, 0, 0, Sz * 0.9, P.c1, a); ctx.restore(); ctx.save(); ctx.scale(0.05, 7); glowDot(ctx, 0, 0, Sz * 0.9, P.c1, a * 0.8); ctx.restore(); }
    }
    if (p < 1.4) {
      const n = nova ? 18 : 14;
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, d = r() * 0.35 * Sz, rr = Sz * (0.15 + r() * 0.25);
        const k = EASE.out(clamp(p, 0, 1));
        const x = Math.cos(a) * d * (0.5 + k * 1.5), y = Math.sin(a) * d * (0.5 + k * 1.5), rad = rr * (0.4 + k * 1.6);
        const al = Math.pow(clamp(1 - p / 1.4, 0, 1), 1.5);
        const col = p < 0.35 ? mixHex(P.c1, P.c2, p / 0.35) : mixHex(P.c2, '#55223a', clamp((p - 0.35) / 0.8, 0, 1));
        ctx.globalAlpha = base; glowDot(ctx, x, y, rad, col, al * 0.75);
      }
    }
    if (P.debris > 0 && p < 1.6) {
      ctx.lineCap = 'round';
      for (let i = 0; i < P.debris; i++) {
        const a = r() * TAU, sp = 0.6 + r() * 1.4, k = EASE.out(clamp(p / 1.6, 0, 1));
        const d = Sz * sp * k * 1.3, x = Math.cos(a) * d, y = Math.sin(a) * d, tail = Sz * 0.08 * sp * (1 - k);
        ctx.strokeStyle = rgba(i % 3 ? P.c2 : P.c1, clamp(1 - p / 1.6, 0, 1));
        ctx.lineWidth = Sz * 0.012 * (1 + r());
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * tail, y - Math.sin(a) * tail); ctx.stroke();
      }
    }
    if (P.shock > 0) {
      const sp = clamp(p / (nova ? 1.6 : 1.1), 0, 1), R = Sz * (nova ? 2.4 : 1.6) * EASE.out(sp);
      if (sp < 1 && R > 1) {
        const tilt = nova ? 0.32 : 1;
        ctx.save(); ctx.scale(1, tilt);
        for (const [w, a] of [[0.12, 0.18], [0.05, 0.4], [0.015, 0.9]]) { ctx.strokeStyle = rgba(P.c3, a * (1 - sp) * P.shock); ctx.lineWidth = Sz * w * (1 - sp * 0.6); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke(); }
        ctx.restore();
      }
    }
    if (nova && p > 0.5) {
      const k = clamp((p - 0.5) / 2, 0, 1), fade = clamp(1 - (p - 2) / 4, 0, 1);
      ctx.save(); ctx.rotate(P.seed);
      for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(i * 1.1); ctx.scale(1, 0.55); glowDot(ctx, Sz * 0.1 * i, 0, Sz * (0.6 + k * 0.9), i === 1 ? P.c3 : P.c2, 0.35 * fade * Math.min(1, k * 3)); ctx.restore(); }
      ctx.restore();
      glowDot(ctx, 0, 0, Sz * 0.12, '#ffffff', 0.9 * fade);
    }
  }

  /* ---------- типы объектов ---------- */
  const TYPES = {
    stars: {
      l: 'Звёздное небо', bg: true,
      props: [N('density', 'Густота', 0, 3, 0.05, 1), N('size', 'Размер звёзд', 0.2, 3, 0.05, 1), N('twinkle', 'Мерцание', 0, 1, 0.01, 0.5),
        N('driftX', 'Полёт по X', -2000, 2000, 1, 0, { u: '/с', rate: 1 }), N('driftY', 'Полёт по Y', -2000, 2000, 1, 0, { u: '/с', rate: 1 }),
        N('near', 'Ближний слой', 0.5, 10, 0.1, 1.5), N('far', 'Дальний слой', 2, 80, 0.5, 30), N('seed', 'Вариант', 1, 99, 1, 1, { a: false }), N('opacity', 'Видимость', 0, 1, 0.01, 1, { pct: true })],
      draw(ctx, o, P, t, env) {
        const { cw, ch, cx, cy, s } = env.view, cam = env.cam;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'lighter';
        const layers = 4, cr = Math.cos(cam.rot * D2R), sr = Math.sin(cam.rot * D2R), TS = 800, per = Math.round(6 + 30 * P.density), seed = P.seed | 0;
        const base = ctx.globalAlpha;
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
          const sizeK = P.size * s * Math.sqrt(z) * (1.35 - L * 0.22), dim = 1 - L * 0.16;
          let cnt = 0;
          for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
            if ((cnt++ % stride) !== 0) continue;
            const r = RNG((Math.imul(tx, 73856093) ^ Math.imul(ty, 19349663) ^ Math.imul(L + 1, 83492791) ^ Math.imul(seed, 2654435761)) >>> 1);
            for (let i = 0; i < per; i++) {
              const wx = (tx + r()) * TS, wy = (ty + r()) * TS, mag = r(), col = r(), ph = r() * TAU, sp = 1 + r() * 3;
              const qx = (wx - ox) * z, qy = (wy - oy) * z;
              const px = cx + (qx * cr + qy * sr) * s, py = cy + (-qx * sr + qy * cr) * s;
              if (px < -8 || py < -8 || px > cw + 8 || py > ch + 8) continue;
              let br = (0.3 + 0.7 * mag) * dim * (1 - P.twinkle * 0.55 * (0.5 + 0.5 * Math.sin(t * sp + ph)));
              const sz = (0.5 + Math.pow(mag, 8) * 3.4) * sizeK, ci = col < 0.12 ? 0 : col < 0.3 ? 1 : col < 0.72 ? 2 : col < 0.9 ? 3 : 4;
              ctx.globalAlpha = base * clamp(br, 0, 1);
              if (sz < 1.1) { ctx.fillStyle = STAR_COLS[ci]; const w = Math.max(0.7, sz * 1.25); ctx.fillRect(px - w / 2, py - w / 2, w, w); }
              else { const sp2 = mag > 0.985 && L < 2; const k = sp2 ? 7 : 3.2; ctx.drawImage(starSprite(ci, sp2), px - sz * k, py - sz * k, sz * k * 2, sz * k * 2); }
            }
          }
        }
      },
    },
    nebula: {
      l: 'Туманность',
      props: [N('size', 'Размер', 100, 4000, 10, 900), C('c1', 'Цвет 1', '#3b2a8c'), C('c2', 'Цвет 2', '#c2417a'), C('c3', 'Свечение', '#59d4ff'),
        N('density', 'Плотность', 0.1, 1.6, 0.01, 0.9, { a: false }), N('swirl', 'Завихрения', 0, 1.5, 0.01, 0.7, { a: false }), N('flow', 'Дыхание', 0, 1, 0.01, 0.4), N('seed', 'Вариант', 1, 99, 1, 3, { a: false })],
      box: P => [-P.size * 0.8, -P.size * 0.8, P.size * 0.8, P.size * 0.8],
      draw(ctx, o, P, t, env) {
        const T = nebulaTex(P, env.fast), Sz = P.size;
        ctx.globalCompositeOperation = 'screen';
        const base = ctx.globalAlpha;
        ctx.globalAlpha = base * (1 - 0.45 * P.flow);
        ctx.drawImage(T, -Sz, -Sz, Sz * 2, Sz * 2);
        if (P.flow > 0) { ctx.save(); ctx.rotate(Math.sin(t * 0.21) * 0.06 * P.flow); const k = 1.05 + 0.03 * Math.sin(t * 0.33); ctx.scale(k, k); ctx.globalAlpha = base * 0.5 * P.flow; ctx.drawImage(T, -Sz, -Sz, Sz * 2, Sz * 2); ctx.restore(); }
      },
    },
    galaxy: {
      l: 'Галактика',
      props: [N('size', 'Размер', 40, 3000, 5, 380), C('c1', 'Ядро', '#ffe7c2'), C('c2', 'Рукава', '#7aa8ff'), C('c3', 'Звёздные облака', '#ff7ab6'),
        N('arms', 'Рукава', 1, 6, 1, 2, { a: false }), N('twist', 'Закрутка', 0.2, 2.5, 0.05, 1.1, { a: false }), N('tilt', 'Наклон', 0.08, 1, 0.01, 0.5), N('turn', 'Скорость кружения', -60, 60, 0.5, 4, { u: '°/с', rate: 1 }), N('seed', 'Вариант', 1, 99, 1, 2, { a: false })],
      box: P => [-P.size, -P.size * P.tilt, P.size, P.size * P.tilt],
      draw(ctx, o, P, t) {
        const T = galaxyTex(P); ctx.globalCompositeOperation = 'lighter'; ctx.scale(1, P.tilt); ctx.rotate(P.i_turn * D2R); ctx.drawImage(T, -P.size, -P.size, P.size * 2, P.size * 2);
      },
    },
    star: {
      l: 'Звезда',
      props: [N('radius', 'Радиус', 5, 800, 1, 90), C('color', 'Цвет', '#ffcf7a'), N('corona', 'Корона', 0, 4, 0.05, 1.2), N('rays', 'Лучи', 0, 1.5, 0.01, 0.5), N('pulse', 'Пульсация', 0, 1, 0.01, 0.3), N('spots', 'Поверхность', 0, 1, 0.01, 0.6), N('seed', 'Вариант', 1, 99, 1, 1, { a: false })],
      box: P => [-P.radius * 1.15, -P.radius * 1.15, P.radius * 1.15, P.radius * 1.15],
      draw(ctx, o, P, t) {
        const R = P.radius * (1 + 0.035 * P.pulse * Math.sin(t * 2.6)), col = P.color;
        ctx.globalCompositeOperation = 'lighter';
        let g = ctx.createRadialGradient(0, 0, R * 0.7, 0, 0, R * (1.6 + 2.6 * P.corona));
        g.addColorStop(0, rgba(col, 0.9)); g.addColorStop(0.18, rgba(col, 0.35)); g.addColorStop(0.5, rgba(col, 0.08)); g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * (1.6 + 2.6 * P.corona), 0, TAU); ctx.fill();
        if (P.rays > 0) {
          const r = RNG(P.seed + 5);
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU + r() * 0.3 + t * 0.03 * (i % 2 ? 1 : -1), len = R * (1.4 + P.rays * 4.5) * (0.5 + r() * 0.6) * (1 + 0.08 * Math.sin(t * 1.7 + i)), w = R * (0.05 + r() * 0.06);
            ctx.save(); ctx.rotate(a);
            const lg = ctx.createLinearGradient(R * 0.6, 0, len, 0); lg.addColorStop(0, rgba(col, 0.55 * Math.min(1, P.rays))); lg.addColorStop(1, rgba(col, 0));
            ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(R * 0.6, -w); ctx.lineTo(len, 0); ctx.lineTo(R * 0.6, w); ctx.closePath(); ctx.fill(); ctx.restore();
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        g = ctx.createRadialGradient(-R * 0.15, -R * 0.15, 0, 0, 0, R);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, lighten(col, 0.55)); g.addColorStop(0.9, col); g.addColorStop(1, darken(col, 0.12));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        if (P.spots > 0) {
          ctx.save(); ctx.clip(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha *= 0.42 * P.spots; ctx.rotate(t * 0.05); ctx.drawImage(granTex(P.seed | 0), -R * 1.2, -R * 1.2, R * 2.4, R * 2.4); ctx.restore();
        }
        ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, 0, 0, R * 1.25, lighten(col, 0.3), 0.35);
      },
    },
    planet: {
      l: 'Планета',
      props: [N('radius', 'Радиус', 8, 1500, 1, 220), S('kind', 'Тип', KINDS, 'terra'), C('c1', 'Цвет 1', '#1f5fa8', { a: false }), C('c2', 'Цвет 2', '#3f8a4a', { a: false }), C('c3', 'Цвет 3', '#c8b27a', { a: false }),
        N('spin2', 'Вращение поверхности', -90, 90, 0.5, 8, { u: '°/с', rate: 1 }), N('light', 'Откуда свет', -180, 180, 1, -135, { u: '°' }), N('shadow', 'Тень', 0, 1.6, 0.01, 0.8),
        N('atmo', 'Атмосфера', 0, 1, 0.01, 0.5), C('atmoColor', 'Цвет атмосферы', '#7cc4ff'), N('clouds', 'Облака', 0, 1, 0.01, 0.6),
        B('rings', 'Кольца', false), C('ringColor', 'Цвет колец', '#e3cfa6'), N('ringSize', 'Размер колец', 1.3, 3.5, 0.01, 2.1), N('ringTilt', 'Наклон колец', 0.03, 1, 0.01, 0.3), N('seed', 'Вариант', 1, 99, 1, 4, { a: false })],
      box: P => { const R = P.radius; if (!P.rings) return [-R, -R, R, R]; const Ro = R * P.ringSize; return [-Ro, -Math.max(R, Ro * P.ringTilt), Ro, Math.max(R, Ro * P.ringTilt)]; },
      draw(ctx, o, P, t, env) {
        const R = P.radius, Ro = R * P.ringSize, rt = ringTex(P.ringColor, 1.18 / P.ringSize, P.seed | 0);
        /* кольцо целиком позади, затем только та часть, что идёт перед диском планеты: так нет шва посередине */
        const ring = (front) => { ctx.save(); if (front) { ctx.beginPath(); ctx.rect(-R * 1.01, 0, R * 2.02, R * 1.01); ctx.clip(); ctx.beginPath(); ctx.arc(0, 0, R * 0.999, 0, TAU); ctx.clip(); } ctx.scale(1, P.ringTilt); ctx.drawImage(rt, -Ro, -Ro, Ro * 2, Ro * 2); ctx.restore(); };
        if (P.rings) ring(false);
        if (P.atmo > 0) {
          const la = (P.light - P.rot - P.i_spin) * D2R, sh = Math.min(1, P.shadow), gx = Math.cos(la) * R * 0.12 * sh, gy = Math.sin(la) * R * 0.12 * sh;
          const g = ctx.createRadialGradient(gx, gy, R * 0.92, gx, gy, R * (1.1 + 0.22 * P.atmo));
          g.addColorStop(0, rgba(P.atmoColor, 0.7 * P.atmo)); g.addColorStop(1, rgba(P.atmoColor, 0));
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, R * (1.1 + 0.22 * P.atmo), 0, TAU); ctx.fill(); ctx.restore();
        }
        drawSphere(ctx, P, t, env);
        if (P.rings) ring(true);
      },
    },
    blackhole: {
      l: 'Чёрная дыра',
      props: [N('radius', 'Радиус', 8, 800, 1, 110), C('c1', 'Горячий край', '#fff1c9'), C('c2', 'Внешний диск', '#ff6a1a'), N('disk', 'Размер диска', 2, 9, 0.1, 5, { a: false }),
        N('tilt', 'Наклон диска', 0.03, 0.9, 0.01, 0.22), N('turn', 'Скорость диска', -360, 360, 1, 40, { u: '°/с', rate: 1 }), N('lens', 'Искривление света', 0, 1.5, 0.01, 1), N('glow', 'Свечение', 0, 1.5, 0.01, 0.7), N('seed', 'Вариант', 1, 99, 1, 1, { a: false })],
      box: P => { const R = P.radius; return [-R * P.disk, -Math.max(R * 1.6, R * P.disk * P.tilt), R * P.disk, Math.max(R * 1.6, R * P.disk * P.tilt)]; },
      draw(ctx, o, P, t) {
        const R = P.radius, D = R * P.disk, T = diskTex(P), ang = P.i_turn * D2R;
        ctx.globalCompositeOperation = 'lighter';
        if (P.glow > 0) glowDot(ctx, 0, 0, D * 1.2, P.c2, 0.28 * P.glow);
        const half = (front) => { ctx.save(); ctx.beginPath(); ctx.rect(-D * 1.2, front ? 0 : -D * 1.2, D * 2.4, D * 1.2); ctx.clip(); ctx.scale(1, P.tilt); ctx.rotate(ang); ctx.drawImage(T, -D, -D, D * 2, D * 2); ctx.restore(); };
        half(false);
        if (P.lens > 0) {
          ctx.lineCap = 'round';
          for (const [w, a] of [[0.55, 0.1], [0.25, 0.3], [0.08, 0.85]]) {
            ctx.lineWidth = R * w * Math.min(1, P.lens);
            ctx.strokeStyle = rgba(P.c1, a * Math.min(1, P.lens)); ctx.beginPath(); ctx.ellipse(0, 0, R * 1.4, R * (1.2 + 0.15 * P.lens), 0, Math.PI, TAU); ctx.stroke();
            ctx.strokeStyle = rgba(P.c2, a * 0.55 * Math.min(1, P.lens)); ctx.beginPath(); ctx.ellipse(0, 0, R * 1.32, R * 1.12, 0, 0, Math.PI); ctx.stroke();
          }
        }
        ctx.strokeStyle = 'rgba(255,248,230,0.85)'; ctx.lineWidth = R * 0.035; ctx.beginPath(); ctx.arc(0, 0, R * 1.04, 0, TAU); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'lighter'; half(true);
      },
    },
    comet: {
      l: 'Комета',
      props: [N('size', 'Ядро', 3, 120, 1, 18), N('tail', 'Длина хвоста', 50, 3000, 10, 600), C('c1', 'Ядро', '#e9fbff'), C('c2', 'Ионный хвост', '#5fb8ff'), C('c3', 'Пылевой хвост', '#ffe2a8'),
        B('auto', 'Хвост против движения', true), N('tailAngle', 'Угол хвоста', -180, 180, 1, 160, { u: '°' })],
      box: P => [-P.size * 2.5, -P.size * 2.5, P.size * 2.5, P.size * 2.5],
      draw(ctx, o, P, t, env) {
        let a = P.tailAngle * D2R;
        if (P.auto && env.vel) { const v = env.vel; if (Math.hypot(v[0], v[1]) > 0.5) a = Math.atan2(-v[1], -v[0]) - (P.rot + P.i_spin) * D2R; }
        const Lt = P.tail, s = P.size;
        ctx.save(); ctx.rotate(a); ctx.globalCompositeOperation = 'lighter';
        let g = ctx.createLinearGradient(0, 0, Lt, 0); g.addColorStop(0, rgba(P.c3, 0.55)); g.addColorStop(1, rgba(P.c3, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(Lt * 0.5, -s * 2, Lt * 0.95, Lt * 0.16); ctx.quadraticCurveTo(Lt * 0.45, s * 3, 0, s); ctx.closePath(); ctx.fill();
        g = ctx.createLinearGradient(0, 0, Lt * 1.15, 0); g.addColorStop(0, rgba(P.c2, 0.85)); g.addColorStop(0.4, rgba(P.c2, 0.3)); g.addColorStop(1, rgba(P.c2, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -s * 0.6); ctx.lineTo(Lt * 1.15, -s * 0.15); ctx.lineTo(Lt * 1.15, s * 0.15); ctx.lineTo(0, s * 0.6); ctx.closePath(); ctx.fill();
        const r = RNG(5);
        for (let i = 0; i < 24; i++) { const k = ((r() + t * (0.15 + r() * 0.2)) % 1), x = k * Lt, y = (r() - 0.5) * s * 2 * (1 + k * 3) + k * k * Lt * 0.12; glowDot(ctx, x, y, s * 0.5, P.c3, 0.5 * (1 - k)); }
        ctx.restore();
        ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, 0, 0, s * 4, P.c2, 0.45); glowDot(ctx, 0, 0, s * 1.6, P.c1, 1);
      },
    },
    rocks: {
      l: 'Астероиды',
      props: [N('count', 'Сколько', 1, 120, 1, 18, { a: false }), N('spread', 'Разброс', 0, 3000, 5, 600), N('flat', 'Сплюснутость', 0.05, 1, 0.01, 0.45), N('size', 'Размер', 4, 400, 1, 34),
        N('drift', 'Течение', -1500, 1500, 1, 30, { u: '/с', rate: 1 }), N('tumble', 'Кувырки', 0, 360, 1, 40, { u: '°/с', rate: 1 }), C('color', 'Цвет камня', '#8a7f74', { a: false }), N('seed', 'Вариант', 1, 99, 1, 2, { a: false })],
      box: P => [-(P.spread + P.size), -(P.spread * P.flat + P.size), P.spread + P.size, P.spread * P.flat + P.size],
      draw(ctx, o, P, t) {
        const r = RNG(P.seed * 7 + 1), n = Math.round(P.count), sp = P.spread;
        for (let i = 0; i < n; i++) {
          const a = r() * TAU, rr = Math.sqrt(r()), sz = P.size * (0.35 + 1.1 * Math.pow(r(), 2.2)), tb = (r() - 0.5) * 2 * P.tumble, ph = r() * 360, dv = 0.55 + 0.9 * r(), kz = 0.65 + 0.35 * r();
          let x = Math.cos(a) * rr * sp + P.i_drift * dv, y = Math.sin(a) * rr * sp * P.flat;
          if (sp > 0) x = ((((x + sp) % (2 * sp)) + 2 * sp) % (2 * sp)) - sp;
          else x = P.i_drift * dv;
          ctx.save(); ctx.translate(x, y); ctx.rotate((ph + (P.tumble ? (tb / P.tumble) * P.i_tumble : 0)) * D2R);
          const k = sz * kz; ctx.drawImage(rockSprite(P.seed, i % 10, P.color), -k, -k, k * 2, k * 2); ctx.restore();
        }
      },
    },
    ship: {
      l: 'Корабль',
      props: [S('model', 'Модель', SHIPS, 'fighter'), N('size', 'Длина', 10, 2000, 1, 180), C('c1', 'Корпус', '#d9dde6'), C('c2', 'Акцент', '#ff5c8a'), C('flame', 'Пламя', '#6fd6ff'), N('thrust', 'Тяга двигателя', 0, 1.6, 0.01, 0.8), B('lights', 'Мигалки', true)],
      box: P => { const b = SHIP_BOX[P.model] || [0.5, 0.3]; return [-b[0] * P.size, -b[1] * P.size, b[0] * P.size, b[1] * P.size]; },
      draw(ctx, o, P, t) { drawShip(ctx, P, t); },
    },
    astro: {
      l: 'Космонавт',
      props: [N('size', 'Рост', 10, 1000, 1, 160), C('c1', 'Скафандр', '#eef1f6'), C('c2', 'Стекло шлема', '#ffb347'), C('c3', 'Нашивка', '#ff5c8a'), N('wave', 'Машет рукой', 0, 1, 0.01, 0.6)],
      box: P => [-P.size * 0.36, -P.size * 0.52, P.size * 0.36, P.size * 0.5],
      draw(ctx, o, P, t) { drawAstro(ctx, P, t); },
    },
    text: {
      l: 'Текст',
      props: [TX('text', 'Текст', 'ГЛУБОКИЙ КОСМОС'), S('font', 'Шрифт', FONTS.map(f => [f[0], f[1]]), 'Unbounded'), N('size', 'Размер', 8, 500, 1, 72), C('color', 'Цвет', '#ffffff'),
        S('style', 'Заливка', [['fill', 'Сплошная'], ['metal', 'Металл'], ['outline', 'Контур']], 'fill'), N('glow', 'Свечение', 0, 1.5, 0.01, 0.5), C('glowColor', 'Цвет свечения', '#8fd3ff'),
        S('align', 'Выравнивание', [['left', 'Слева'], ['center', 'Центр'], ['right', 'Справа']], 'center'), N('spacing', 'Разрядка', -0.1, 1, 0.01, 0.08), N('reveal', 'Печать букв', 0, 1, 0.01, 1, { pct: true })],
      box: P => { const [w, h] = measureText(P); return [-w / 2 - 8, -h / 2, w / 2 + 8, h / 2]; },
      draw(ctx, o, P, t, env) { drawText(ctx, P, env); },
    },
    crawl: {
      l: 'Наклонные титры',
      props: [TX('text', 'Текст', 'Текст титров'), S('font', 'Шрифт', FONTS.map(f => [f[0], f[1]]), 'Exo 2'), N('size', 'Размер', 16, 160, 1, 54), C('color', 'Цвет', '#ffd75e'),
        N('width', 'Ширина', 200, 2400, 10, 900, { a: false }), N('scroll', 'Прокрутка', 0, 1, 0.001, 0, { pct: true }), N('tilt', 'Наклон', 0, 1, 0.01, 0.6)],
      box: P => [-P.width / 2, -420, P.width / 2, 520],
      draw(ctx, o, P) { drawCrawl(ctx, P); },
    },
    boom: {
      l: 'Взрыв',
      props: [S('kind', 'Вид', [['blast', 'Взрыв'], ['nova', 'Сверхновая'], ['flash', 'Вспышка']], 'blast'), N('start', 'Когда', 0, 600, 0.05, 1, { a: false, u: 'с' }), N('life', 'Длительность', 0.2, 8, 0.05, 1.6, { a: false, u: 'с' }),
        N('size', 'Размер', 10, 3000, 5, 260), C('c1', 'Вспышка', '#fff3c9', { a: false }), C('c2', 'Огонь', '#ff7a2a', { a: false }), C('c3', 'Волна', '#7ab8ff', { a: false }),
        N('debris', 'Обломки', 0, 200, 1, 40, { a: false }), N('shock', 'Ударная волна', 0, 1, 0.01, 1, { a: false }), N('seed', 'Вариант', 1, 99, 1, 3, { a: false })],
      box: P => [-P.size, -P.size, P.size, P.size],
      draw(ctx, o, P, t, env) { drawBoom(ctx, P, t, env); },
    },
    warp: {
      l: 'Гиперпрыжок',
      props: [N('power', 'Сила', 0, 1, 0.01, 1), C('color', 'Цвет', '#9fd8ff'), N('density', 'Густота', 0, 1, 0.01, 0.6, { a: false }), N('speed', 'Скорость', 0.1, 4, 0.05, 1.2, { rate: 1 }), N('seed', 'Вариант', 1, 99, 1, 1, { a: false })],
      box: () => [-40, -40, 40, 40],
      draw(ctx, o, P, t, env) {
        if (P.power <= 0.002) return;
        const m = env.m, c = M.ap(m, 0, 0), v = env.view, Rm = Math.hypot(v.FW, v.FH) * v.s * 0.62;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter';
        const r = RNG(P.seed * 13 + 3), n = Math.round(60 + 260 * P.density), base = ctx.globalAlpha;
        ctx.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const a = r() * TAU, ph = r(), sp = 0.5 + r(), w = 0.6 + r() * 1.6, white = r() < 0.35;
          const k = (((ph + P.i_speed * sp * 0.45) % 1) + 1) % 1, rr = Math.pow(k, 2.1) * Rm, len = 4 + rr * 1.5 * P.power;
          const ca = Math.cos(a), sa = Math.sin(a);
          ctx.globalAlpha = base * P.power * Math.min(1, k * 4) * 0.9;
          ctx.strokeStyle = white ? '#ffffff' : P.color; ctx.lineWidth = w * (0.4 + k * 2.2) * v.s * 1.8;
          ctx.beginPath(); ctx.moveTo(c[0] + ca * rr, c[1] + sa * rr); ctx.lineTo(c[0] + ca * (rr + len), c[1] + sa * (rr + len)); ctx.stroke();
        }
        ctx.globalAlpha = base; glowDot(ctx, c[0], c[1], Rm * 0.28, P.color, 0.35 * P.power);
        ctx.globalCompositeOperation = 'source-over';
        const g = ctx.createRadialGradient(c[0], c[1], Rm * 0.2, c[0], c[1], Rm); g.addColorStop(0, rgba(P.color, 0)); g.addColorStop(1, rgba(darken(P.color, 0.6), 0.45 * P.power));
        ctx.fillStyle = g; ctx.fillRect(0, 0, v.cw, v.ch);
      },
    },
    laser: {
      l: 'Лазер',
      props: [S('mode', 'Режим', [['beam', 'Луч'], ['bolts', 'Выстрелы']], 'beam'), N('length', 'Длина', 20, 4000, 5, 700), N('width', 'Толщина', 1, 80, 0.5, 10), C('color', 'Цвет', '#ff3b6b'),
        N('power', 'Мощность', 0, 1.5, 0.01, 1), N('reach', 'Дальность луча', 0, 1, 0.01, 1, { pct: true }), N('rate', 'Выстрелов в секунду', 0.5, 20, 0.5, 4, { a: false }), N('speed', 'Скорость выстрелов', 100, 6000, 10, 1600, { a: false }), N('start', 'Начало стрельбы', 0, 600, 0.05, 0, { a: false, u: 'с' })],
      box: P => [0, -Math.max(20, P.width * 2), P.length, Math.max(20, P.width * 2)],
      draw(ctx, o, P, t) {
        if (P.power <= 0.001) return;
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        const base = ctx.globalAlpha, fl = 1 + 0.12 * Math.sin(t * 70);
        const seg = (x0, x1, w) => {
          for (const [k, a, c] of [[4, 0.12, P.color], [2, 0.35, P.color], [0.6, 1, '#ffffff']]) {
            ctx.globalAlpha = base * a * Math.min(1, P.power); ctx.strokeStyle = c; ctx.lineWidth = w * k * fl;
            ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x1, 0); ctx.stroke();
          }
        };
        if (P.mode === 'beam') { const L = P.length * P.reach; if (L > 0.5) { seg(0, L, P.width * P.power); ctx.globalAlpha = base; glowDot(ctx, 0, 0, P.width * 5, P.color, 0.8 * Math.min(1, P.power)); glowDot(ctx, L, 0, P.width * 3.5, P.color, 0.7 * Math.min(1, P.power)); } }
        else {
          const el = t - P.start; if (el < 0) return;
          const kmax = Math.floor(el * P.rate), kmin = Math.max(0, Math.floor((el - P.length / P.speed) * P.rate) - 1), bl = Math.max(P.width * 6, 30);
          for (let k = kmin; k <= kmax; k++) { const d = (el - k / P.rate) * P.speed; if (d < 0 || d > P.length) continue; seg(Math.max(0, d - bl), d, P.width * P.power); }
          if (el * P.rate - kmax < 0.25) { ctx.globalAlpha = base; glowDot(ctx, 0, 0, P.width * 5, P.color, 0.9); }
        }
      },
    },
    flare: {
      l: 'Блик объектива',
      props: [N('power', 'Яркость', 0, 1.5, 0.01, 0.8), C('color', 'Цвет', '#ffc98a'), N('streak', 'Полоса', 0, 1.5, 0.01, 0.7), N('ghosts', 'Отражения', 0, 1, 0.01, 0.6)],
      box: () => [-40, -40, 40, 40],
      draw(ctx, o, P, t, env) {
        if (P.power <= 0.001) return;
        const v = env.view, src = M.ap(env.m, 0, 0), s = v.s, pw = P.power;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter';
        glowDot(ctx, src[0], src[1], 220 * s * pw, P.color, 0.45 * Math.min(1, pw));
        glowDot(ctx, src[0], src[1], 50 * s * pw, '#ffffff', 0.9);
        if (P.streak > 0) { ctx.save(); ctx.translate(src[0], src[1]); ctx.scale(1, 0.035); glowDot(ctx, 0, 0, 900 * s * P.streak, mixHex(P.color, '#8fd3ff', 0.6), 0.7 * Math.min(1, pw)); ctx.restore(); }
        if (P.ghosts > 0) {
          const dx = v.cx - src[0], dy = v.cy - src[1];
          [[0.45, 18, 0.25], [0.75, 42, 0.12], [1.15, 14, 0.3], [1.4, 70, 0.08], [1.75, 28, 0.16], [2.05, 110, 0.06]].forEach((q, i) => {
            const x = src[0] + dx * q[0], y = src[1] + dy * q[0], rr = q[1] * s * (0.7 + pw * 0.5), col = i % 2 ? '#8fd3ff' : P.color;
            ctx.fillStyle = rgba(col, q[2] * P.ghosts * Math.min(1, pw));
            ctx.beginPath();
            if (i === 1 || i === 3) { for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; k ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
            else ctx.arc(x, y, rr, 0, TAU);
            ctx.fill();
          });
        }
      },
    },
    image: {
      l: 'Картинка',
      props: [B('flip', 'Отразить', false), N('glow', 'Свечение', 0, 1, 0.01, 0), C('glowColor', 'Цвет свечения', '#8fd3ff')],
      box: (P, o) => [-(o.iw || 200) / 2, -(o.ih || 200) / 2, (o.iw || 200) / 2, (o.ih || 200) / 2],
      draw(ctx, o, P, t, env) {
        const img = G.Cosmo.img && G.Cosmo.img(o.asset), w = o.iw || 200, h = o.ih || 200;
        if (P.flip) ctx.scale(-1, 1);
        if (!img) { ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h); return; }
        if (P.glow > 0) { ctx.save(); ctx.shadowColor = P.glowColor; ctx.shadowBlur = P.glow * 60 * env.ps; ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore(); }
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
      },
    },
    draw: {
      l: 'Рисунок',
      props: [N('width', 'Толщина линий', 0.2, 4, 0.05, 1), N('glow', 'Неон', 0, 1.5, 0.01, 0.4), N('reveal', 'Прорисовка', 0, 1, 0.01, 1, { pct: true })],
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
    N('bars', 'Кинополосы', 0, 1, 0.01, 0, { g: 'look', pct: true }), N('vignette', 'Виньетка', 0, 1, 0.01, 0.35, { g: 'look' }), N('grain', 'Плёночное зерно', 0, 1, 0.01, 0.15, { g: 'look' }),
  ];

  const SPECS = {}, SPECMAP = {};
  for (const k in TYPES) {
    const T = TYPES[k];
    T.specs = T.bg ? T.props.concat(TIME_ONLY) : T.props.concat(COMMON);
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
    if (typeof a.v !== 'number') return e < 1 ? a.v : b.v;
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
    ctx.globalAlpha = clamp(P.opacity == null ? 1 : P.opacity, 0, 1) * (alphaMul == null ? 1 : alphaMul);
    ctx.globalCompositeOperation = 'source-over';
    try { if (ctx.globalAlpha > 0.001) T.draw(ctx, o, P, t, env); } catch (e) { if (!drawObj.warned) { drawObj.warned = 1; console.warn('draw', o.type, e); } }
    ctx.restore();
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
      const gt = grainTex(), pat = ctx.createPattern(gt, 'repeat');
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
  function render(ctx, p, t, view) {
    const env = mkEnv(p, t, view); view.t = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const bg = p.bg || { c1: '#03040c', c2: '#0b1030' };
    const g = ctx.createLinearGradient(0, view.cy - (view.FH / 2) * view.s, 0, view.cy + (view.FH / 2) * view.s);
    g.addColorStop(0, bg.c1); g.addColorStop(1, bg.c2); ctx.fillStyle = g; ctx.fillRect(0, 0, view.cw, view.ch);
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
    TYPES, SPECS, SPECMAP, CAM, EASE, EASE_NAMES, FONTS, KINDS, SHIPS, M, fast: false, img: null,
    clamp, lerp, mixHex, rgba, hex2rgb, RNG, val, interp, evalProps, camAt, frameSize, active, render, mkEnv, objM, parentSpace, frameBox, getP, frameAt, specOf, fontCss, measureText,
  };
})(window);
