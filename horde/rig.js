// Персонажи «Орды» в настоящем 3D: сетка и кости из export3d.py, движение считается каждый кадр и не зависит от числа кадров в исходной анимации.
// Ноги — из снятых бега и шага, руки ставим сами: куда смотрят плечо и предплечье и куда направлено оружие. Оружие жёстко сидит в кулаке.
(() => {
  const NB = 24, ROW = 16, MAXI = 480, TW = NB * 3 * ROW, TH = Math.ceil(MAXI / ROW);
  const M = {}, WPN = {}; let gl, prg, U = {}, palTex, instBuf, colTex, dyn, dynVao, n = 0, batches = new Map(), lines = [];
  const pal = new Float32Array(TW * TH * 4), inst = new Float32Array(MAXI * 3 * 9);

  // ---------- математика: повороты — кватернионы x y z w ----------
  const V = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const rot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
  const mix = (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -k : k, j = 1 - k, x = a[0] * j + b[0] * s, y = a[1] * j + b[1] * s, z = a[2] * j + b[2] * s, w = a[3] * j + b[3] * s, l = Math.hypot(x, y, z, w) || 1; return [x / l, y / l, z / l, w / l]; };
  const ax = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; }, ID = [0, 0, 0, 1];
  const orth = (p, s) => { const k = dot(p, s), q = [s[0] - p[0] * k, s[1] - p[1] * k, s[2] - p[2] * k]; return Math.hypot(...q) < 0.05 ? V(...cross(p, Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])) : V(...q); };
  /** Поворот, который переводит пару направлений (p, s) в (P, S); p и P совпадают точно, s — насколько выйдет */
  function aim(p, s, P, S) {
    s = orth(p, s); S = orth(P, S); const t = cross(p, s), T = cross(P, S), m = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m.push(P[i] * p[j] + S[i] * s[j] + T[i] * t[j]);
    const tr = m[0] + m[4] + m[8]; let q;
    if (tr > 0) { const k = Math.sqrt(tr + 1) * 2; q = [(m[7] - m[5]) / k, (m[2] - m[6]) / k, (m[3] - m[1]) / k, k / 4]; }
    else if (m[0] > m[4] && m[0] > m[8]) { const k = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [k / 4, (m[1] + m[3]) / k, (m[2] + m[6]) / k, (m[7] - m[5]) / k]; }
    else if (m[4] > m[8]) { const k = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / k, k / 4, (m[5] + m[7]) / k, (m[2] - m[6]) / k]; }
    else { const k = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / k, (m[5] + m[7]) / k, k / 4, (m[3] - m[1]) / k]; }
    return q;
  }

  // ---------- позы рук: u — плечо, f — предплечье, w — куда торчит оружие (в осях груди: x влево от персонажа, y вверх, z вперёд) ----------
  const P = (u, f, w) => ({ u: V(...u), f: V(...f), w: V(...w) });
  const pmix = (a, b, k) => { const q = (x, y) => V(x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k); return { u: q(a.u, b.u), f: q(a.f, b.f), w: q(a.w, b.w) }; };
  // carry — как несёт на бегу, up — замах, hit — удар, end — довёл; lean — наклон корпуса вперёд, twist — разворот плеч в замахе и ударе
  const STYLE = {
    orc: { carry: P([-0.55, -0.8, -0.05], [-0.12, 0.3, 0.9], [-0.3, 0.92, -0.1]), up: P([-0.8, 0.35, -0.2], [0.05, 0.85, -0.25], [0.15, 0.35, -0.9]), hit: P([-0.35, -0.1, 0.9], [0.1, -0.5, 0.85], [0.1, 0.25, 0.95]), end: P([-0.15, -0.65, 0.7], [0.4, -0.6, 0.6], [0.45, -0.45, 0.75]), lean: 0.2, twist: 0.5, pump: 0.75 },
    runner: { carry: P([-0.55, -0.7, -0.4], [-0.25, -0.1, 0.95], [-0.2, 0.75, 0.6]), up: P([-0.85, 0.3, -0.3], [-0.1, 0.8, -0.3], [0.1, 0.5, -0.8]), hit: P([-0.3, 0.1, 0.95], [0.15, -0.35, 0.9], [0.1, 0.3, 0.95]), end: P([0.1, -0.6, 0.75], [0.6, -0.4, 0.6], [0.6, -0.2, 0.7]), lean: 0.38, twist: 0.6, pump: 1 },
    brute: { carry: P([-0.6, -0.72, 0.1], [-0.05, 0.55, 0.8], [-0.35, 0.72, -0.6]), up: P([-0.7, 0.55, 0], [0.1, 0.9, -0.2], [0.15, 0.3, -0.95]), hit: P([-0.3, -0.15, 0.9], [0.15, -0.6, 0.75], [0.1, 0.1, 1]), end: P([-0.2, -0.7, 0.65], [0.25, -0.75, 0.55], [0.2, -0.35, 0.9]), lean: 0.16, twist: 0.45, pump: 0.6 },
    shaman: { carry: P([-0.5, -0.7, 0.35], [-0.1, 0.05, 1], [-0.05, 1, 0.12]), up: P([-0.6, 0.35, 0.5], [0, 0.85, 0.45], [0.05, 0.95, -0.25]), hit: P([-0.35, 0, 0.9], [0.05, 0.05, 1], [0, 0.75, 0.7]), end: P([-0.4, -0.3, 0.8], [0, 0, 1], [0, 0.95, 0.35]), lean: 0.1, twist: 0.25, pump: 0.4 },
    krista: { carry: P([-0.5, -0.82, -0.25], [-0.35, -0.1, 0.92], [-0.45, 0.55, 0.6]), up: P([-0.8, 0.35, -0.35], [-0.15, 0.85, -0.3], [0.1, 0.55, -0.8]), hit: P([-0.3, 0.1, 0.95], [0.15, -0.15, 0.95], [0.1, 0.35, 0.95]), end: P([0, -0.5, 0.8], [0.6, -0.3, 0.65], [0.75, 0, 0.6]), lean: 0.08, twist: 0.65, pump: 0.7 },
    lars: { carry: P([-0.42, -0.88, -0.2], [-0.28, -0.72, 0.62], [-0.05, 0.12, 1]), up: P([-0.85, 0.3, -0.3], [-0.2, 0.9, -0.15], [0.05, 0.12, 1]), hit: P([-0.3, 0.3, 0.9], [0.05, 0.1, 1], [0.05, -0.55, 0.8]), end: P([-0.05, -0.45, 0.85], [0.35, -0.5, 0.75], [0.3, -0.9, 0.3]), lean: 0.06, twist: 0.6, pump: 0.6 },
  };
  const ease = (x) => x * x * (3 - 2 * x), seg = (t, a, b) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));

  // ---------- модель ----------
  async function model(name) {
    const J = await (await fetch(name + '.rig.json')).json(), B = await (await fetch(name + '.rig.bin')).arrayBuffer(), im = new Image(); im.src = name + '.tex.webp'; await im.decode();
    const m = M[name] = { J, name, B: J.bones, id: Object.fromEntries(J.bones.map((b, i) => [b, i])), par: J.parent, rest: J.rest, st: STYLE[name], ni: J.ni, C: {} };
    for (const [k, c] of Object.entries(J.clips)) {
      const f = c.f.map((r) => { const a = Float32Array.from(r); for (let i = 3; i < a.length; i += 4) if (a[i + 3] < 0) for (let j = 0; j < 4; j++) a[i + j] *= -1; return a; });
      let o = 0; if (k !== 'attack') { const q = 3 + m.id.LeftUpLeg * 4; f.forEach((a, i) => { if (a[q] < f[o][q]) o = i; }); } m.C[k] = { n: c.n, f, o, stride: c.stride };
    }
    const g = J.grip, r = J.rest, I = m.id, d = (a, b) => V(...sub(r[I[b]], r[I[a]]));
    m.arm = ['Right', 'Left'].map((s) => ({ s: I[s + 'Shoulder'], a: I[s + 'Arm'], f: I[s + 'ForeArm'], h: I[s + 'Hand'], u0: d(s + 'Arm', s + 'ForeArm'), f0: d(s + 'ForeArm', s + 'Hand'), g: g[s] }));
    m.leg = J.bones.map((b) => /Leg|Foot|Toe|Hips/.test(b)); m.tex = texture(im); m.vao = mesh(new Uint8Array(B, 0, J.nv * 32), J.nv < 65536 ? new Uint16Array(B, J.nv * 32, J.ni) : new Uint32Array(B, J.nv * 32, J.ni)); m.it = J.nv < 65536 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
  }
  function texture(im) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2); return t; }
  function mesh(v, i, mode) {
    const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, mode || gl.STATIC_DRAW); if (mode) dyn = b;
    [[0, 3, gl.FLOAT, false, 0], [1, 2, gl.FLOAT, false, 12], [2, 4, gl.BYTE, true, 20], [4, 4, gl.UNSIGNED_BYTE, true, 28]].forEach(([l, c, t, nz, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, t, nz, 32, o); }); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 32, 24);
    if (i) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); }
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); [[5, 1], [6, 4], [7, 4]].forEach(([l]) => { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }); gl.bindVertexArray(null); return a;
  }
  const at = (o) => { gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 36, o * 36); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 36, o * 36 + 4); gl.vertexAttribPointer(7, 4, gl.FLOAT, false, 36, o * 36 + 20); };

  // ---------- оружие: собираем из простых тел прямо в кулаке; ось Y — рукоять, X — куда смотрят костяшки ----------
  const COL = [['wood', '#6b4426'], ['dark', '#35241a'], ['iron', '#8d98a3'], ['edge', '#d9e2ea'], ['bone', '#e2d3ad'], ['leather', '#8a5a34'], ['red', '#a52a22'], ['stone', '#6d6a66'], ['gold', '#d6a53a'], ['ice', '#9fe2ff', 1], ['ice2', '#e6faff', 1], ['green', '#8dff3a', 1], ['volt', '#8fc4ff', 1], ['white', '#ffffff', 1], ['blood', '#7a1f1a'], ['ice3', '#4fb4ee'], ['bark', '#7d5836'], ['bark2', '#5d3f27'], ['cut', '#c79a62'], ['hide', '#8f6b45'], ['hide2', '#6e4d31'], ['hide3', '#a98558'], ['rope', '#b59a6a'], ['steel', '#5f6b78'], ['rust', '#7c4a2c'], ['moss', '#5d8c37'], ['moss2', '#7fae48']], CI = Object.fromEntries(COL.map((c, i) => [c[0], i]));
  function solid() {
    const T = []; const tri = (a, b, c, col) => T.push([a, b, c, col]), quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
    const o = { T, tri, quad,
      /** Тело вращения вдоль Y: список [высота, радиус] */
      lathe(pts, col, sg = 7, cx = 0, cz = 0) { for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < sg; j++) { const p = ([y, r], k) => [cx + Math.cos(k / sg * 6.2832) * r, y, cz + Math.sin(k / sg * 6.2832) * r]; quad(p(pts[i], j), p(pts[i + 1], j), p(pts[i + 1], j + 1), p(pts[i], j + 1), Array.isArray(col) ? col[i] : col); } return o; },
      spike(b, dir, r, len, col, sg = 5) { const D = V(...dir), s = orth(D, [0.3, 0.9, 0.2]), t = cross(D, s), tip = [b[0] + D[0] * len, b[1] + D[1] * len, b[2] + D[2] * len], p = (k) => { const c = Math.cos(k / sg * 6.2832) * r, q = Math.sin(k / sg * 6.2832) * r; return [b[0] + s[0] * c + t[0] * q, b[1] + s[1] * c + t[1] * q, b[2] + s[2] * c + t[2] * q]; }; for (let j = 0; j < sg; j++) tri(p(j), p(j + 1), tip, col); return o; },
      /** Плоский клинок в плоскости XY: контур, толщина в середине, кромка острая */
      blade(pts, th, col, edge = 'edge') { const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]), inn = pts.map((p) => [c[0] + (p[0] - c[0]) * 0.72, c[1] + (p[1] - c[1]) * 0.8]); for (const s of [1, -1]) for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length, a = [...pts[i], 0], b = [...pts[j], 0], d = [...inn[j], s * th], e = [...inn[i], s * th]; quad(a, b, d, e, edge); tri(e, d, [c[0], c[1], s * th], col); } return o; },
      box(x0, y0, z0, x1, y1, z1, col) { const q = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0]; [[0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0], [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0], [1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1], [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0], [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]].forEach((f) => quad(q(f[0], f[1], f[2]), q(f[3], f[4], f[5]), q(f[6], f[7], f[8]), q(f[9], f[10], f[11]), col)); return o; } };
    return o;
  }
  const hilt = (s, r, dn, up, col = 'leather') => s.lathe([[-dn, 0.001], [-dn, r * 1.35], [-dn + r * 1.5, r * 1.35], [-dn + r * 1.6, r], [up, r]], [col, 'iron', col, col], 7);
  const FORGE = {
    club: (s, r) => { s.lathe([[-0.12, 0.001], [-0.12, r], [0.1, r * 1.05], [0.3, r * 2.3], [0.47, r * 2.7], [0.52, r * 1.9], [0.53, 0.001]], ['dark', 'leather', 'wood', 'wood', 'wood', 'dark'], 8); s.lathe([[0.27, r * 2.35], [0.3, r * 2.55], [0.32, r * 2.55]], 'iron', 8); for (let i = 0; i < 8; i++) { const a = i * 2.4, y = 0.33 + (i % 3) * 0.06; s.spike([Math.cos(a) * r * 2.2, y, Math.sin(a) * r * 2.2], [Math.cos(a), 0.15, Math.sin(a)], r * 0.75, r * 2.6, 'bone'); } },
    axe: (s, r) => { s.lathe([[-0.16, 0.001], [-0.16, r], [0.46, r * 0.9], [0.48, 0.001]], ['dark', 'wood', 'dark'], 7); s.lathe([[0.3, r * 1.4], [0.42, r * 1.4]], 'iron', 7); s.blade([[0, 0.31], [0.1, 0.25], [0.2, 0.2], [0.235, 0.35], [0.2, 0.52], [0.1, 0.44], [0, 0.42]], r * 0.9, 'iron'); s.spike([-r, 0.365, 0], [-1, 0.1, 0], r * 1.2, 0.1, 'iron'); },
    cleaver: (s, r) => { hilt(s, r, 0.09, 0.08); s.box(-r * 2, 0.07, -r * 1.3, r * 3.2, 0.1, r * 1.3, 'dark'); s.blade([[-0.02, 0.1], [0.055, 0.1], [0.1, 0.26], [0.125, 0.45], [0.06, 0.56], [-0.03, 0.5], [-0.035, 0.3]], r * 0.75, 'iron'); },
    dagger: (s, r) => { hilt(s, r, 0.08, 0.07); s.box(-r * 2, 0.06, -r, r * 2.4, 0.085, r, 'iron'); s.blade([[-0.02, 0.085], [0.035, 0.085], [0.06, 0.2], [0.035, 0.32], [-0.035, 0.42], [-0.015, 0.25]], r * 0.6, 'iron'); },
    hatchet: (s, r) => { s.lathe([[-0.1, 0.001], [-0.1, r], [0.32, r * 0.9], [0.33, 0.001]], ['dark', 'wood', 'dark'], 6); s.blade([[0, 0.2], [0.07, 0.17], [0.15, 0.13], [0.17, 0.24], [0.14, 0.36], [0.06, 0.3], [0, 0.3]], r * 0.8, 'iron'); },
    hammer: (s, r) => { s.lathe([[-0.2, 0.001], [-0.2, r * 1.2], [0.5, r * 1.1], [0.52, 0.001]], ['dark', 'wood', 'dark'], 8); s.box(-0.17, 0.34, -0.085, 0.17, 0.54, 0.085, 'stone'); s.box(-0.185, 0.36, -0.095, -0.13, 0.52, 0.095, 'iron'); s.box(0.13, 0.36, -0.095, 0.185, 0.52, 0.095, 'iron'); for (const z of [-0.05, 0.05]) for (const y of [0.4, 0.48]) s.spike([0.18, y, z], [1, 0, 0], r * 0.9, 0.06, 'edge'); s.box(-0.04, 0.33, -0.1, 0.04, 0.55, 0.1, 'red'); },
    staff: (s, r) => { s.lathe([[-0.52, 0.001], [-0.52, r * 0.9], [0.42, r * 0.95], [0.5, r * 1.5], [0.52, 0.001]], ['iron', 'wood', 'dark', 'dark'], 7); s.lathe([[0.36, r * 1.3], [0.42, r * 1.3]], 'red', 7); for (let i = 0; i < 4; i++) { const a = i * 1.5708; s.spike([Math.cos(a) * r, 0.48, Math.sin(a) * r], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], r * 0.7, 0.13, 'bone'); } s.lathe([[0.53, 0.001], [0.555, 0.035], [0.595, 0.045], [0.635, 0.035], [0.66, 0.001]], 'green', 8); },
    flail: (s, r) => { s.lathe([[-0.13, 0.001], [-0.13, r * 1.3], [-0.1, r * 1.3], [-0.095, r], [0.15, r], [0.155, r * 1.4], [0.18, r * 1.4]], ['ice3', 'gold', 'leather', 'leather', 'gold', 'gold'], 7); s.lathe([[0.18, r * 1.5], [0.21, r * 2.3], [0.25, r * 1.8], [0.275, 0.001]], ['ice3', 'ice', 'ice2'], 6); },
    bolt: (s, r) => { const Z = [[-0.42, 0], [-0.24, 0.035], [-0.2, -0.02], [-0.05, 0.006], [0.07, 0], [0.24, 0.035], [0.27, -0.03], [0.62, 0]], R = [0.002, 0.018, 0.02, 0.016, 0.016, 0.026, 0.026, 0.002]; for (let i = 0; i + 1 < Z.length; i++) for (let j = 0; j < 4; j++) { const p = (k, q) => [Z[k][1] + Math.cos(q * 1.5708) * R[k], Z[k][0], Math.sin(q * 1.5708) * R[k] * 0.8]; s.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), i % 2 ? 'white' : 'volt'); } },
  };
  function pack(T, bone, map) {
    const b = new ArrayBuffer(T.length * 3 * 32), f = new Float32Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b); let o = 0;
    for (const [a, c, d, col] of T) { const p = [a, c, d].map(map); let N = V(...cross(sub(p[1], p[0]), sub(p[2], p[0]))); for (const q of p) { f.set(q, o / 4); f[o / 4 + 3] = (CI[col] + 0.5) / 32; f[o / 4 + 4] = 0.5; i8[o + 20] = N[0] * 127; i8[o + 21] = N[1] * 127; i8[o + 22] = N[2] * 127; u8[o + 24] = bone; u8[o + 28] = 255; o += 32; } }
    return u8;
  }
  /** Оружие kind в правой руке модели name; k — во сколько раз крупнее */
  function forge(key, name, kind, k = 1) { const m = M[name], g = m.arm[0].g, s = solid(); FORGE[kind](s, g.r / k); const c = g.c, map = ([x, y, z]) => [0, 1, 2].map((i) => c[i] + (g.d[i] * x + g.a[i] * y + g.n[i] * z) * k), v = pack(s.T, m.arm[0].h, map); WPN[key] = { vao: mesh(v), n: s.T.length * 3, bolt: kind === 'bolt' }; }

  // ---------- неподвижные вещи: лагерь орков и капкан; размеры в метрах, Y — вверх ----------
  const near1 = (a, list) => list.reduce((m, g) => Math.min(m, Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g)))), 9);
  const STILL = {
    /** Лагерь: частокол с проломами gates, шатры, бочки, тотемы */
    camp: (s, gates) => {
      let sd = 5; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647, at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
      for (let a = 0; a < 6.283; a += 0.052) { if (near1(a, gates) < 0.21) continue; const [x, z] = at(a, 12.1 + rn() * 0.2), h = 2 + rn() * 0.6, r = 0.27 + rn() * 0.05, c = rn() < 0.5 ? 'bark' : 'bark2'; s.lathe([[0, r], [h * 0.42, r], [h * 0.42 + 0.01, r * 1.15], [h * 0.42 + 0.14, r * 1.15], [h * 0.42 + 0.15, r * 0.97], [h, r * 0.92], [h + 0.62, 0.001]], [c, 'rope', 'rope', 'rope', c, 'cut'], 6, x, z); }
      for (const g of gates) for (const e of [-0.24, 0.24]) { // столбы у проломов: череп с рогами и красное полотнище
        const [x, z] = at(g + e, 12.1); s.lathe([[0, 0.36], [3.3, 0.28], [3.35, 0.001]], ['bark2', 'cut'], 7, x, z); s.lathe([[3.3, 0.001], [3.36, 0.24], [3.62, 0.3], [3.82, 0.2], [3.9, 0.001]], 'bone', 7, x, z);
        s.spike([x - 0.2, 3.68, z], [-1, 0.75, 0], 0.09, 0.62, 'bone'); s.spike([x + 0.2, 3.68, z], [1, 0.75, 0], 0.09, 0.62, 'bone');
        const w = 0.42, y = 2.9, q = z + 0.38; s.quad([x - w, y, q], [x + w, y, q], [x + w * 0.9, y - 1.3, q + 0.1], [x - w * 0.9, y - 1.3, q + 0.1], 'red'); s.tri([x - w * 0.9, y - 1.3, q + 0.1], [x, y - 1.3, q + 0.1], [x - w * 0.5, y - 1.8, q + 0.05], 'red'); s.tri([x, y - 1.3, q + 0.1], [x + w * 0.9, y - 1.3, q + 0.1], [x + w * 0.5, y - 1.7, q + 0.05], 'red'); s.lathe([[y - 0.75, 0.001], [y - 0.66, 0.12], [y - 0.45, 0.17], [y - 0.32, 0.001]], 'bone', 6, x, q + 0.08);
      }
      const tent = (a, r, k) => { const [x, z] = at(a, r), n = 7, H = 2.7 * k, R = 1.65 * k; for (let i = 0; i < n; i++) { const p = (j, y, q) => [x + Math.cos(j / n * 6.283 + a) * q, y, z + Math.sin(j / n * 6.283 + a) * q], c = ['hide', 'hide3', 'hide2'][i % 3]; s.quad(p(i, 0, R), p(i, H * 0.55, R * 0.52), p(i + 1, H * 0.55, R * 0.52), p(i + 1, 0, R), c); s.quad(p(i, H * 0.55, R * 0.52), p(i, H, R * 0.1), p(i + 1, H, R * 0.1), p(i + 1, H * 0.55, R * 0.52), i % 2 ? 'hide2' : 'hide'); s.spike(p(i, H * 0.96, R * 0.08), [Math.cos(i / n * 6.283), 1.6, Math.sin(i / n * 6.283)], 0.05, 0.75 * k, 'bark2'); }
        const d = [-Math.cos(a), -Math.sin(a)], o = R * 0.97, sx = -d[1] * 0.42 * k, sz = d[0] * 0.42 * k; s.tri([x + d[0] * o + sx, 0.02, z + d[1] * o + sz], [x + d[0] * o - sx, 0.02, z + d[1] * o - sz], [x + d[0] * o * 0.6, H * 0.52, z + d[1] * o * 0.6], 'dark'); };
      tent(-1.15, 9.9, 1.15); tent(0.42, 10, 1); tent(-2.62, 9.9, 1.05); tent(-0.85, 10.6, 0.7);
      const barrel = (x, z, k = 1) => s.lathe([[0, 0.3 * k], [0.18 * k, 0.37 * k], [0.24 * k, 0.385 * k], [0.62 * k, 0.385 * k], [0.68 * k, 0.37 * k], [0.88 * k, 0.3 * k], [0.88 * k, 0.001]], ['bark', 'steel', 'bark', 'steel', 'bark', 'cut'], 9, x, z), crate = (x, z, k) => { s.box(x - k, 0, z - k, x + k, k * 1.7, z + k, 'bark'); for (const e of [-1, 1]) { s.box(x + e * k - 0.05, 0, z + k - 0.02, x + e * k + 0.05, k * 1.74, z + k + 0.05, 'cut'); } s.box(x - k, k * 1.6, z + k - 0.02, x + k, k * 1.75, z + k + 0.05, 'cut'); };
      { const [x, z] = at(0.72, 10); barrel(x, z); barrel(x + 0.85, z - 0.25); barrel(x + 0.3, z + 0.75, 0.85); } { const [x, z] = at(-2.28, 10.3); crate(x, z, 0.45); crate(x + 1.1, z + 0.2, 0.36); } { const [x, z] = at(1.72, 10.6); crate(x, z, 0.4); barrel(x - 1, z + 0.1); }
      for (const a of [-1.5, 3.4]) { const [x, z] = at(a, 9.2); s.lathe([[0, 0.34], [0.9, 0.3], [0.92, 0.42], [1.5, 0.42], [1.52, 0.3], [2.2, 0.34], [2.25, 0.001]], ['bark2', 'red', 'bark', 'bone', 'bark2', 'cut'], 8, x, z); for (const e of [-1, 1]) { s.spike([x + e * 0.3, 1.9, z], [e, 0.55, 0], 0.13, 0.9, 'bone'); s.spike([x + e * 0.15, 1.25, z + 0.38], [e * 0.1, -0.5, 1], 0.06, 0.22, 'bone'); } }
      for (const a of FIRES) { const [x, z] = at(a[0], a[1]); if (a[2]) { for (let i = 0; i < 9; i++) { const q = i / 9 * 6.283; s.lathe([[0, 0.17], [0.16, 0.15], [0.22, 0.001]], 'stone', 6, x + Math.cos(q) * 0.75, z + Math.sin(q) * 0.75); } for (let i = 0; i < 4; i++) s.spike([x + Math.cos(i * 1.57) * 0.6, 0.08, z + Math.sin(i * 1.57) * 0.6], [-Math.cos(i * 1.57), 0.5, -Math.sin(i * 1.57)], 0.11, 0.95, 'dark'); } else { s.lathe([[0, 0.3], [0.08, 0.1], [0.85, 0.09], [0.95, 0.3], [1.2, 0.4], [1.2, 0.001]], ['steel', 'steel', 'steel', 'rust', 'dark'], 8, x, z); } }
    },
    /** Половина челюсти капкана: лежит в плоскости земли, зубья вверх; ось X — петля */
    jaw: (s) => { const n = 9, R = 0.82, p = (i, r, y) => { const a = i / n * 3.1416; return [Math.cos(a) * r, y, Math.sin(a) * r]; }; for (let i = 0; i < n; i++) { const a = [p(i, R - 0.07, 0), p(i, R + 0.07, 0), p(i, R + 0.05, 0.1), p(i, R - 0.05, 0.1)], b = [p(i + 1, R - 0.07, 0), p(i + 1, R + 0.07, 0), p(i + 1, R + 0.05, 0.1), p(i + 1, R - 0.05, 0.1)]; for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; s.quad(a[j], a[k], b[k], b[j], j === 2 ? 'iron' : 'steel'); } } for (let i = 0; i < n; i++) s.spike(p(i + 0.5, R, 0.08), [0, 1, 0], 0.085, i % 2 ? 0.36 : 0.29, i % 3 ? 'edge' : 'iron', 4); },
    /** Погоня: ствол поперёк тропы (стоймя, кладём наклоном), пень, глыба */
    rlog: (s, len) => { const H = len / 2; { const n = Math.round(len * 1.6), pts = [[-H - 0.05, 0.001], [-H, 0.42]], c = ['cut']; for (let i = 1; i < n; i++) { pts.push([-H + len * i / n, 0.4 + 0.07 * Math.sin(i * 2.7) + 0.03 * Math.sin(i * 5.1)]); c.push(['bark', 'bark2', 'bark', 'rust'][(i * 7) % 4]); } pts.push([H, 0.36], [H + 0.04, 0.001]); c.push('bark', 'cut'); s.lathe(pts, c, 10); for (let i = 0; i < n * 2; i++) { const a = i * 2.4, y = -H * 0.93 + len * 0.93 * i / (n * 2), q = 0.32 + (i % 3) * 0.09; s.spike([Math.cos(a) * 0.4, y, Math.sin(a) * 0.4], [Math.cos(a), 0, Math.sin(a)], q, 0.13, i % 2 ? 'moss' : 'moss2', 6); } } for (let i = 0; i < Math.round(len); i++) { const a = i * 2.3, y = -H * 0.85 + i * 0.95; s.spike([Math.cos(a) * 0.36, y, Math.sin(a) * 0.36], [Math.cos(a), 0.5, Math.sin(a)], 0.09, 0.45 + (i % 3) * 0.2, 'bark2'); } },
    rstump: (s) => { s.lathe([[0, 0.62], [0.16, 0.47], [0.62, 0.42], [0.64, 0.36], [0.66, 0.001]], ['bark2', 'bark', 'bark2', 'cut'], 9); for (let i = 0; i < 6; i++) { const a = i * 1.05; s.spike([Math.cos(a) * 0.4, 0.12, Math.sin(a) * 0.4], [Math.cos(a), -0.1, Math.sin(a)], 0.15, 0.6, 'bark'); } for (let i = 0; i < 4; i++) { const a = i * 1.6; s.spike([Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3], [Math.cos(a) * 0.2, 1, 0], 0.08, 0.34, 'cut'); } },
    rboulder: (s) => { s.lathe([[-0.85, 0.001], [-0.72, 0.45], [-0.3, 0.86], [0.12, 0.96], [0.5, 0.72], [0.76, 0.36], [0.85, 0.001]], ['steel', 'stone', 'steel', 'stone', 'moss', 'moss2'], 7); for (let i = 0; i < 7; i++) { const a = i * 2.4, y = -0.4 + (i % 4) * 0.25; s.spike([Math.cos(a) * 0.6, y, Math.sin(a) * 0.6], [Math.cos(a), 0.2 * (i % 3 - 1), Math.sin(a)], 0.45, 0.55, i % 2 ? 'stone' : 'steel', 5); } },
    /** Основание с замком и цепь к вбитому колу */
    base: (s) => { s.box(-1.12, 0, -0.1, 1.12, 0.09, 0.1, 'steel'); s.box(-0.1, 0, -0.75, 0.1, 0.07, 0.75, 'steel'); for (const e of [-1, 1]) { s.box(e * 1 - 0.17, 0, -0.2, e * 1 + 0.17, 0.26, 0.2, 'iron'); s.lathe([[0.26, 0.09], [0.32, 0.06], [0.33, 0.001]], 'rust', 6, e, 0); } s.box(1.02, 0.02, 0.18, 1.42, 0.4, 0.5, 'gold'); s.box(1.16, 0.14, 0.5, 1.28, 0.3, 0.53, 'dark'); for (let i = 0; i < 9; i++) { const k = i / 8, x = -1.2 - k * 1.5, z = 0.1 + k * 0.9 + Math.sin(k * 6) * 0.15; if (i % 2) s.box(x - 0.12, 0.02, z - 0.05, x + 0.12, 0.1, z + 0.05, 'iron'); else s.box(x - 0.09, 0.01, z - 0.08, x + 0.09, 0.07, z + 0.08, 'steel'); } s.lathe([[0, 0.14], [0.55, 0.12], [0.6, 0.2], [0.68, 0.18], [0.7, 0.001]], ['bark', 'steel', 'steel', 'steel'], 7, -2.78, 1.05); },
  };
  /** Дышло и оси орочьей телеги: перёд — к +z, сама телега и колёса — модели из prop3d.py */
  STILL.shafts = (s) => { s.box(-0.1, 0.92, 2.2, 0.1, 1.12, 4.75, 'bark'); s.box(-1.45, 1.02, 4.45, 1.45, 1.2, 4.63, 'bark2'); for (const x of [-1.45, -0.12, 1.33]) s.box(x, 0.98, 4.41, x + 0.14, 1.24, 4.67, 'steel'); for (const z of [-1.45, 1.45]) { s.box(-1.62, 0.72, z - 0.11, 1.62, 0.94, z + 0.11, 'bark2'); } s.box(-0.2, 0.86, 1.4, 0.2, 1.16, 2.4, 'steel'); };
  /** Огни лагеря: угол, расстояние от середины, 1 — костёр, 0 — жаровня */
  const FIRES = [[2.05, 9.6, 1], [-1.62, 10.6, 0], [-0.68, 9.3, 0], [0.86, 9.1, 0], [-3.05, 9.2, 0]];
  /** Вещь с раскраской: prop3d.py → <имя>.mesh.json, .mesh.bin, .tex.webp */
  async function thing(name) {
    const [J, B, im] = await Promise.all([fetch(name + '.mesh.json').then((r) => r.json()), fetch(name + '.mesh.bin').then((r) => r.arrayBuffer()), (async () => { const i = new Image(); i.src = name + '.tex.webp'; await i.decode(); return i; })()]), small = J.nv < 65536;
    WPN[name] = { tex: texture(im), vao: mesh(new Uint8Array(B, 0, J.nv * 32), small ? new Uint16Array(B, J.nv * 32, J.ni) : new Uint32Array(B, J.nv * 32, J.ni)), ni: J.ni, it: small ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT };
  }
  function still(key, kind, arg) { const s = solid(); STILL[kind](s, arg); WPN[key] = { vao: mesh(pack(s.T, 0, (p) => p)), n: s.T.length * 3 }; }
  /** Поставить вещь: a — поворот вокруг вертикали, tilt — наклон вокруг своей оси X */
  function place(key, x, y, z, a, size, tint, tilt = 0) {
    if (n >= MAXI) return; const id = n++, o = (Math.floor(id / ROW) * TW + (id % ROW) * NB * 3) * 4, c = Math.cos(tilt), s = Math.sin(tilt), cy = Math.cos(a), sy = Math.sin(a);
    pal.set([cy * size, -s * sy * size, c * sy * size, x, 0, c * size, s * size, y, -sy * size, -s * cy * size, c * cy * size, z], o); put('w:' + key, [id, ...tint, 1, 0, 0, 1, 0]);
  }

  // ---------- шейдер ----------
  const VS = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec3 p; layout(location=1) in vec2 u; layout(location=2) in vec4 nn; layout(location=3) in uvec4 b; layout(location=4) in vec4 w; layout(location=5) in float base; layout(location=6) in vec4 tint; layout(location=7) in vec4 fxx;
uniform sampler2D P; uniform vec3 cam; uniform vec4 pj; uniform vec2 cr; out vec2 uv; out vec3 N, L; out vec4 T; flat out vec4 X;
void main() { mat3x4 m = mat3x4(0.); int s = int(base + .5), y = s / ${ROW}, x = (s - y * ${ROW}) * ${NB * 3};
  for (int i = 0; i < 4; i++) { if (w[i] == 0.) continue; int q = x + int(b[i]) * 3; m += mat3x4(texelFetch(P, ivec2(q, y), 0), texelFetch(P, ivec2(q + 1, y), 0), texelFetch(P, ivec2(q + 2, y), 0)) * w[i]; }
  vec3 W = vec4(p, 1.) * m, d = W - cam; N = normalize(vec4(nn.xyz, 0.) * m); L = p; float z = -d.y * cr.x - d.z * cr.y;
  gl_Position = vec4(d.x * pj.x, (d.y * cr.y - d.z * cr.x) * pj.y, z * pj.z + pj.w, z); uv = u; T = tint; X = fxx; }`;
  const FS = `#version 300 es
precision highp float; in vec2 uv; in vec3 N, L; in vec4 T; flat in vec4 X; uniform sampler2D t; uniform vec2 cr; uniform float time; out vec4 o;
void main() { if (T.a < 1. && X.y < .5) { float h = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (h > T.a) discard; }
  vec4 q = texture(t, uv, -.5); vec3 n = normalize(N), vw = vec3(0., cr.x, cr.y); if (dot(n, vw) < 0. && X.z > .5) n = -n; float k = max(0., dot(n, vec3(-.42, .68, .6))), r = pow(1. - max(0., dot(n, vec3(0., cr.x, cr.y))), 3.);
  vec3 c = q.rgb * (vec3(.44, .5, .62) * (.6 + .4 * n.y) + vec3(.9, .84, .72) * (.22 * k + .5 * smoothstep(.1, .55, k))) * T.rgb + r * vec3(.2, .32, .42) * T.rgb * .45;
  if (q.a < .5) c = q.rgb * (1.02 + .18 * sin(time * 23. + L.y * 40.));
  if (X.x > 0.) c = mix(c, vec3(1.), X.x); else if (X.x < 0.) c = mix(c, vec3(.26, .56, .8) + dot(q.rgb, vec3(.3, .59, .11)) * vec3(.6, .5, .4) + r * .5 + .25 * smoothstep(.5, .9, k), -X.x);
  o = X.y > .5 ? vec4(c * T.a, T.a) : vec4(c, 1.); }`;

  async function load(g, prog, names) {
    gl = g; prg = prog(VS, FS); instBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
    palTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, palTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TW, TH, 0, gl.RGBA, gl.FLOAT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const px = new Uint8Array(128); COL.forEach(([, c, e], i) => px.set([1, 3, 5].map((j) => parseInt(c.slice(j, j + 2), 16)).concat(e ? 0 : 255), i * 4));
    colTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, colTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    await Promise.all([...names.map(model), ...['cart', 'wheel'].map(thing)]); dynVao = mesh(new Uint8Array(32 * 3000), null, gl.DYNAMIC_DRAW);
    forge('club', 'orc', 'club', 1.05); forge('axe', 'orc', 'axe', 1.05); forge('cleaver', 'orc', 'cleaver', 1.05); forge('dagger', 'runner', 'dagger', 1.05); forge('hatchet', 'runner', 'hatchet', 1.15); forge('hammer', "brute", "hammer", 0.92); forge('staff', 'shaman', 'staff', 1); forge('flail', 'krista', 'flail', 1); forge('bolt', 'lars', 'bolt', 1);
  }

  // ---------- поза ----------
  const D = Array.from({ length: NB }, () => ID), X = Array.from({ length: NB }, () => [0, 0, 0]), LQ = new Float32Array(3 + NB * 4), TQ = new Float32Array(3 + NB * 4);
  function sample(c, ph, out) { const t = ((ph % 1) + 1) % 1 * c.n + c.o, i = Math.floor(t), k = t - i, a = c.f[i % c.n], b = c.f[(i + 1) % c.n]; for (let j = 0; j < a.length; j++) out[j] = a[j] + (b[j] - a[j]) * k; }
  /** Добавить персонажа. s: ph — фаза шага, mv — насколько идёт (0…1), rw — шаг или бег (0…1), at — момент удара 0…1 или −1, aw — вес удара, tw — разворот плеч к цели, br — дыхание */
  function add(name, s, x, y, z, a, size, tint, alpha, mode, wpn, fall = 0, slot = null) {
    if (n >= MAXI) return -1; const m = M[name], st = m.st, id = m.id, C = m.C, me = n++, mv = s.mv, S0 = C.attack.f[0];
    sample(C.walk, s.ph, LQ); if (s.rw > 0.01) { sample(C.run, s.ph, TQ); for (let j = 0; j < LQ.length; j++) LQ[j] += (TQ[j] - LQ[j]) * s.rw; }
    const at = s.at, aw = s.at >= 0 ? s.aw : 0, up = at < 0 ? 0 : seg(at, 0, 0.32) * (1 - seg(at, 0.36, 0.5)), hit = at < 0 ? 0 : seg(at, 0.36, 0.52) * (1 - seg(at, 0.66, 1)), br = Math.sin(s.br * 2.1);
    const sw = Math.sin(s.ph * 6.2832), hx = LQ[0] * mv + S0[0] * (1 - mv), hy = LQ[1] * mv + S0[1] * (1 - mv) + br * 0.004 * (1 - mv) - hit * aw * 0.03, hz = LQ[2] * mv * 0.5 + S0[2] * (1 - mv);
    const tw = s.tw * aw + (up * 0.55 - hit * 0.7) * st.twist * aw * -1, lean = st.lean * (0.35 + 0.65 * mv * (0.5 + 0.5 * s.rw)) + (hit * 0.42 - up * 0.2) * aw + br * 0.02;
    const cy = Math.cos(a), sy = Math.sin(a);
    for (let k = 0; k < NB; k++) {
      const p = m.par[k], j = 3 + k * 4; let q;
      if (m.leg[k]) { const e = 1 - mv; const b = [LQ[j] * mv + S0[j] * e, LQ[j + 1] * mv + S0[j + 1] * e, LQ[j + 2] * mv + S0[j + 2] * e, LQ[j + 3] * mv + S0[j + 3] * e], l = Math.hypot(...b) || 1; q = [b[0] / l, b[1] / l, b[2] / l, b[3] / l]; }
      else { const w = (/^(Left|Right)Shoulder$/.test(m.B[k]) ? 0.35 : 0.6) * mv; q = mix(ID, [LQ[j], LQ[j + 1], LQ[j + 2], LQ[j + 3]], w); }
      if (k === id.Spine02 || k === id.Spine01 || k === id.Spine) q = mul(mul(ax(0, 1, 0, tw / 3), ax(1, 0, 0, lean / 3)), q);
      else if (k === id.Head) q = mul(ax(1, 0, 0, -lean * 1.15 - 0.1 * mv), q); else if (k === id.neck) q = mul(ax(0, 1, 0, -(tw - s.tw * aw) * 0.6), q);
      if (p < 0) { D[k] = q; X[k] = [m.rest[k][0] + hx, m.rest[k][1] + hy, m.rest[k][2] + hz]; }
      else { D[k] = mul(D[p], q); const o = rot(D[p], sub(m.rest[k], m.rest[p])); X[k] = [X[p][0] + o[0], X[p][1] + o[1], X[p][2] + o[2]]; }
    }
    // руки поверх тела
    const G = D[id.Spine];
    for (let i = 0; i < 2; i++) {
      const A = m.arm[i]; let q;
      if (i === 0) {
        q = st.carry; const sg = sw * mv * 0.16 * st.pump; q = { u: V(q.u[0], q.u[1], q.u[2] + sg * 1.4), f: V(q.f[0], q.f[1] + sg * 0.6, q.f[2]), w: V(q.w[0], q.w[1] + br * 0.03 * (1 - mv), q.w[2] + sg * 0.7) };
        if (aw > 0) { let h = at < 0.36 ? pmix(st.carry, st.up, seg(at, 0, 0.32)) : at < 0.52 ? pmix(st.up, st.hit, seg(at, 0.36, 0.5)) : at < 0.68 ? pmix(st.hit, st.end, seg(at, 0.52, 0.68)) : pmix(st.end, st.carry, seg(at, 0.68, 1)); q = pmix(q, h, aw); }
      } else {
        const p = -sw * mv * st.pump, k = 0.35 + 0.65 * mv; q = { u: V(0.42, -0.85, p * 0.75 - 0.12), f: V(-0.18 * k + 0.1, 0.05 + p * 0.35 - (1 - mv) * 0.55, 0.85), w: V(-0.35, 0.8, 0.25) };
        if (aw > 0) q = pmix(q, { u: V(0.6, -0.5 + up * 0.4, 0.5 * up - hit * 0.7), f: V(0.1, 0.1 + up * 0.3, 0.9 - hit * 0.5), w: V(-0.3, 0.8, 0.2) }, aw * Math.max(up, hit) * 0.85);
        if (s.both) q = pmix(q, { u: V(0.6, 0.55, 0.35), f: V(0.1, 0.95, 0.2), w: V(-0.2, 0.2, 0.9) }, s.both);
      }
      if (fall) q = pmix(q, { u: V(i ? 0.9 : -0.9, 0.2, 0.3), f: V(i ? 0.6 : -0.6, 0.7, 0.2), w: V(i ? 0.5 : -0.5, 0.3, 0.8) }, Math.min(1, fall * 1.4));
      const j = D[A.s], place = (k, p, r) => { D[k] = mul(G, r); const o = rot(D[p], sub(m.rest[k], m.rest[p])); X[k] = [X[p][0] + o[0], X[p][1] + o[1], X[p][2] + o[2]]; };
      place(A.a, A.s, aim(A.u0, [0, 0, 1], q.u, q.f)); place(A.f, A.a, aim(A.f0, A.g.a, q.f, q.w)); place(A.h, A.f, aim(A.g.a, A.g.d, q.w, q.f));
    }
    // в мир: падение на спину, поворот, рост
    const fa = -fall * 1.45, cf = Math.cos(fa), sf = Math.sin(fa), o0 = (Math.floor(me / ROW) * TW + (me % ROW) * NB * 3) * 4;
    for (let k = 0; k < NB; k++) {
      const [qx, qy, qz, qw] = D[k], r = m.rest[k], c = X[k], o = o0 + k * 12;
      const m00 = 1 - 2 * (qy * qy + qz * qz), m01 = 2 * (qx * qy - qz * qw), m02 = 2 * (qx * qz + qy * qw), m10 = 2 * (qx * qy + qz * qw), m11 = 1 - 2 * (qx * qx + qz * qz), m12 = 2 * (qy * qz - qx * qw), m20 = 2 * (qx * qz - qy * qw), m21 = 2 * (qy * qz + qx * qw), m22 = 1 - 2 * (qx * qx + qy * qy);
      const R = [m00, m01, m02, c[0] - m00 * r[0] - m01 * r[1] - m02 * r[2], m10, m11, m12, c[1] - m10 * r[0] - m11 * r[1] - m12 * r[2], m20, m21, m22, c[2] - m20 * r[0] - m21 * r[1] - m22 * r[2]];
      for (let j = 0; j < 4; j++) { const X0 = R[j], y0 = R[4 + j], z0 = R[8 + j], Y1 = y0 * cf - z0 * sf + (j === 3 ? fall * 0.1 : 0), Z1 = y0 * sf + z0 * cf; pal[o + j] = (X0 * cy + Z1 * sy) * size + (j === 3 ? x : 0); pal[o + 4 + j] = Y1 * size + (j === 3 ? y : 0); pal[o + 8 + j] = (Z1 * cy - X0 * sy) * size + (j === 3 ? z : 0); }
    }
    const it = [me, tint[0], tint[1], tint[2], alpha, mode, 0, 0, 0]; put('m:' + name, it); if (wpn) { const g = (tint[0] + tint[1] + tint[2]) / 3; put("w:" + wpn, [me, g, g, g, alpha, mode, 0, 1, 0]); } return me;
  }
  const put = (k, it) => { let b = batches.get(k); if (!b) batches.set(k, b = []); b.push(it); };
  /** Точка на оружии в мире: на сколько ростов от кулака вдоль рукояти; i — рука (0 правая) */
  function hand(me, name, along, i = 0) { const A = M[name].arm[i], g = A.g, p = [0, 1, 2].map((j) => g.c[j] + g.a[j] * along), o = (Math.floor(me / ROW) * TW + (me % ROW) * NB * 3) * 4 + A.h * 12; return [0, 4, 8].map((k) => pal[o + k] * p[0] + pal[o + k + 1] * p[1] + pal[o + k + 2] * p[2] + pal[o + k + 3]); }

  // ---------- цепи Кристы: две верёвки из звеньев с ледяными остриями ----------
  const CH = [0, 1].map((i) => ({ i, p: null })), LN = 8;
  function chains(me, size, dt, vol) {
    const root = hand(me, 'krista', 0.25), len = size * 0.052, T = [];
    for (const c of CH) {
      if (!c.p || Math.hypot(...sub(c.p[0].x, root)) > 4) c.p = Array.from({ length: LN + 1 }, (_, i) => ({ x: [root[0], root[1] - i * len, root[2]], o: [root[0], root[1] - i * len, root[2]] }));
      const h = Math.min(dt, 0.033); if (h > 0) for (let i = 1; i <= LN; i++) { const q = c.p[i], v = sub(q.x, q.o), f = 0.985; q.o = [...q.x]; q.x = [q.x[0] + v[0] * f + (c.i ? 0.12 : -0.12) * h * h * 60, Math.max(0.12, q.x[1] + v[1] * f - 26 * h * h), q.x[2] + v[2] * f]; }
      for (let k = 0; k < 6; k++) { c.p[0].x = [...root]; for (let i = 1; i <= LN; i++) { const a = c.p[i - 1].x, b = c.p[i].x, d = sub(b, a), l = Math.hypot(...d) || 1, e = (l - len) / l, s = i === 1 ? 0 : 0.5; for (let j = 0; j < 3; j++) { a[j] += d[j] * e * s; b[j] -= d[j] * e * (1 - s); } } }
      for (let i = 0; i < LN; i++) { const a = c.p[i].x, b = c.p[i + 1].x, d = V(...sub(b, a)), s = orth(d, i % 2 ? [1, 0, 0.3] : [0, 0.4, 1]), t = cross(d, s), w = size * 0.0135, q = size * 0.006, mid = (r, u) => [0, 1, 2].map((j) => (a[j] + b[j]) / 2 + s[j] * r + t[j] * u), ends = [a, b].map((e, g) => [0, 1, 2].map((j) => e[j] + d[j] * size * 0.006 * (g ? 1 : -1))), R = [mid(w, 0), mid(0, q), mid(-w, 0), mid(0, -q)]; for (let j = 0; j < 4; j++) { T.push([ends[0], R[j], R[(j + 1) % 4], i % 2 ? 'ice' : 'ice3'], [ends[1], R[(j + 1) % 4], R[j], i % 2 ? 'ice' : 'ice3']); } }
      const a = c.p[LN - 1].x, b = c.p[LN].x, d = V(...sub(b, a)), s = orth(d, [0.2, 1, 0.3]), t = cross(d, s), pt = (y, r, k) => [0, 1, 2].map((j) => b[j] + d[j] * y * size + (s[j] * Math.cos(k * 1.2566) + t[j] * Math.sin(k * 1.2566)) * r * size); for (let k = 0; k < 5; k++) { T.push([pt(-0.005, 0, 0), pt(0.03, 0.026, k), pt(0.03, 0.026, k + 1), 'ice3'], [pt(0.03, 0.026, k), pt(0.12, 0, 0), pt(0.03, 0.026, k + 1), k % 2 ? 'ice2' : 'ice']); }
    }
    if (n >= MAXI) return; const id = n++, o = (Math.floor(id / ROW) * TW + (id % ROW) * NB * 3) * 4; pal.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], o); const u8 = pack(T, 0, (p) => p); gl.bindBuffer(gl.ARRAY_BUFFER, dyn); gl.bufferSubData(gl.ARRAY_BUFFER, 0, u8); WPN.chain = { vao: dynVao, n: T.length * 3 }; put('w:chain', [id, ...vol, 1, 0, 0, 1, 0]); return CH.map((c) => c.p[LN].x);
  }

  // ---------- кадр ----------
  const begin = () => { n = 0; batches.clear(); };
  /** Нарисовать всё добавленное. ghost — ещё раз прозрачным силуэтом поверх: чтобы героя было видно в толпе и за деревом */
  function draw(cam, F, asp, SN, CS, time, ghosts) {
    if (!n) return; gl.useProgram(prg.p); const u = prg.u, NR = 1, FR = 160;
    gl.uniform3f(u.cam, cam.x, cam.y, cam.z); gl.uniform4f(u.pj, F / asp, F, (FR + NR) / (FR - NR), -2 * FR * NR / (FR - NR)); gl.uniform2f(u.cr, SN, CS); gl.uniform1f(u.time, time % 100);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, palTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); const rows = Math.ceil(n / ROW); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, rows, gl.RGBA, gl.FLOAT, pal, 0); gl.uniform1i(u.P, 1); gl.uniform1i(u.t, 0); gl.activeTexture(gl.TEXTURE0);
    const job = []; let o = 0; for (const [k, b] of batches) { job.push([k, o, b.length]); for (const it of b) inst.set(it, o++ * 9); }
    const g0 = o; for (const [k, b] of batches) for (const it of b) for (const g of ghosts) if (it[0] === g.id) { inst.set(it, o * 9); inst.set([...g.c, g.a, 0.12, 1], o * 9 + 1); job.push([k, o++, 1, 1]); }
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, o * 9);
    const one = ([k, off, c]) => { const w = k[0] === 'w' ? WPN[k.slice(2)] : M[k.slice(2)]; gl.bindVertexArray(w.vao); at(off); gl.bindTexture(gl.TEXTURE_2D, w.tex || colTex); if (w.ni) gl.drawElementsInstanced(gl.TRIANGLES, w.ni, w.it, 0, c); else gl.drawArraysInstanced(gl.TRIANGLES, 0, w.n, c); };
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); job.filter((j) => !j[3]).forEach(one); return () => {
      const G = job.filter((j) => j[3]); if (!G.length) return; gl.useProgram(prg.p); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, palTex); gl.activeTexture(gl.TEXTURE0); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false); G.forEach(one); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); G.forEach(one); gl.disable(gl.DEPTH_TEST); };
  }
  globalThis.Rig = { load, begin, add, draw, hand, chains, still, place, FIRES, has: (k) => !!WPN[k], M, STYLE, P, get n() { return n; } };
})();
