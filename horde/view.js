// Прототип «Орда»: экран на WebGL2. Земля — шейдер в перспективе (трава, ручьи, лёд, огонь), персонажи — настоящее 3D (rig.js),
// деревья — кадры, снятые с 3D-моделей (bake3d.py); молнии и цифры — на втором холсте. Правила — в core.js. ?fps — счётчик кадров.
(() => {
  const H = globalThis.Horde, U = globalThis.HordeUI, R3 = globalThis.Rig, $ = (q) => document.querySelector(q), Q = new URLSearchParams(location.search), TALE = Q.has('tale');
  const cv = $('#gl'), fx = $('#fx'), g2 = fx.getContext('2d'), gl = cv.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) { document.body.textContent = 'Браузер не поддерживает WebGL2.'; return; }
  const PITCH = 0.86, GS = 8.8; let SN = Math.sin(PITCH), CS = Math.cos(PITCH); const R16 = Math.PI * 2;
  let maxDpr = 1.75, FD = 1, slowAt = -9, slowN = 0, W = 1, HT = 1, DPR = 1, F = 1, DIST = 17, cam = { x: 0, y: 0, z: 0 }, S = H.create(1), mode = 'menu', shake = 0, slow = 0, flashL = 0, vt = 0;
  const parts = [], bolts = [], nums = [], dead = [], rings = [], flares = [], scorch = []; let pulse = 0, jawK = 0; const flying = [];

  // ---------- программы ----------
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, u }; };
  const ground = prog(`#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`, `#version 300 es
precision highp float; out vec4 o;
uniform vec2 res; uniform vec3 cam; uniform float foc, time, flash, sn, cs; uniform vec2 hero; uniform vec3 tint; uniform vec4 ice[24]; uniform vec4 burn[12]; uniform int ni, nb; uniform vec3 trap; uniform float run;
float h(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 57.); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fb(vec2 p) { return n(p) * .5 + n(p * 2.1 + 7.) * .3 + n(p * 4.3 + 3.) * .2; }
float crack(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 q = vec2(x, y); float d = length(q + vec2(h(i + q), h(i + q + 17.)) - f); if (d < a) { b = a; a = d; } else b = min(b, d); } return b - a; }
void main() {
  vec2 s = (gl_FragCoord.xy * 2. - res) / res.y;
  vec3 d = vec3(s.x / foc, s.y / foc * cs - sn, -s.y / foc * sn - cs);
  vec2 p = cam.xz + d.xz * (-cam.y / min(d.y, -.02));
  float a = fb(p * .22), b = fb(p * 1.3), c = n(p * vec2(15., 6.) + a * 9.) * .6 + n(p * vec2(31., 12.)) * .4;
  vec3 col = mix(vec3(.13, .25, .17), vec3(.25, .38, .19), a) * (.72 + .5 * b);
  col *= .9 + .2 * c;
  float path = smoothstep(.56, .7, fb(p * .11 + 40.)); col = mix(col, vec3(.36, .29, .2) * (.7 + .5 * b), path * .8);
  float v = p.y + 5. * sin(p.x * .07) + 2.5 * sin(p.x * .17 + 1.) + 34.; float r = abs(mod(v, 44.) - 22.) + (b - .5) * .7;
  float cq = length(p); if (trap.x > 0.) { r = 99.; vec3 D = mix(vec3(.3, .22, .15), vec3(.44, .33, .22), b) * (.72 + .45 * c); D *= 1. - .35 * smoothstep(.62, .75, fb(p * .7 + 9.)); col = mix(col, D, smoothstep(13.5, 9.5, cq + (b - .5) * 4.)); }
  if (run > 0.) { // тропа погони: утоптанная земля, колеи и трава по краям
    r = 99.; float tq = p.x - 3.2 * sin(p.y * .045) - 1.7 * sin(p.y * .021 + 1.), e = abs(tq) + (b - .5) * 2.2; vec3 D = mix(vec3(.31, .23, .15), vec3(.47, .36, .23), b) * (.74 + .42 * c); D *= 1. - .22 * smoothstep(.5, .1, abs(abs(tq + (a - .5) * 1.5) - 1.3)); D *= 1. - .3 * smoothstep(.6, .72, fb(p * .6 + 3.)); col = mix(col, D, smoothstep(5., 3.7, e)); }
  float bank = smoothstep(4.3, 3.1, r), w = smoothstep(3.1, 2.8, r);
  col = mix(col, vec3(.3, .25, .19) * (.6 + .6 * b), bank);
  float rip = n(p * vec2(1.2, 3.) + vec2(time * 1.4, 0.)) * .6 + n(p * vec2(2.6, 6.) - vec2(time * -2.1, time * .4)) * .4;
  vec3 water = mix(vec3(.05, .19, .3), vec3(.13, .42, .52), rip) + smoothstep(.68, .8, rip) * .35; water += smoothstep(2.45, 2.95, r) * .22;
  col = mix(col, water, w);
  float ic = 0.; for (int i = 0; i < ni; i++) { float q = length(p - ice[i].xy) + (b - .5) * 1.1; ic = max(ic, smoothstep(ice[i].z, ice[i].z - .5, q) * ice[i].w); }
  if (ic > 0.) { float k = crack(p * 1.1); vec3 I = mix(vec3(.45, .72, .86), vec3(.8, .94, 1.), b) + smoothstep(.07, .0, k) * .3; col = mix(col, I, ic * .86); }
  for (int i = 0; i < nb; i++) { float q = length(p - burn[i].xy), R = burn[i].z;
    if (burn[i].w > 0.) { float e = smoothstep(.16, .0, abs(q - R)) + step(q, R * (1. - burn[i].w)) * .35 + step(q, R) * .12; col = mix(col, vec3(1., .32, .12), min(1., e)); }
    else { float f = smoothstep(R, R * .55, q + (fb(p * 1.5 + vec2(0., time * 1.6)) - .5) * 2.); col = mix(col, vec3(.09, .06, .05), smoothstep(R * 1.1, R * .8, q)); col += f * mix(vec3(.5, 1.1, .1), vec3(1.3, .9, .2), fb(p * 2. - vec2(0., time * 1.2))) * .9; } }
  float L = length((p - hero) * vec2(1., 1.15)); float li = .62 + .85 * exp(-L * L * .009) + flash * .9;
  col *= li; col += tint * .13 * exp(-L * L * .06);
  col = mix(col, vec3(.05, .1, .16), smoothstep(15. + run * 7., 38. + run * 10., L) * .7);
  if (trap.x > 0.) { // круг, до которого достаёт молния: дрожащая кромка, а по земле бегут прожилки, тем ярче, чем полнее заряд
    float w1 = (fb(p * 2.2 + vec2(time * 2.6, -time * 1.9)) - .5) * .95, e = abs(cq - trap.x + w1), e2 = abs(cq - trap.x - w1 * 1.4); vec3 Z = mix(vec3(.2, .42, 1.), vec3(.38, .66, 1.), trap.y);
    col += Z * (.035 / (e + .03) + .014 / (e2 + .03)) * (.55 + .6 * trap.y + trap.z);
    float v1 = smoothstep(.07, .0, crack(p * .62 + vec2(0., fb(p + time * .7) * .5))) * step(cq, trap.x) * smoothstep(.5, .75, fb(p * .5 + time * .9) + trap.y * .22 + trap.z * .4); col += mix(vec3(.12, .3, .95), Z, trap.z * .5) * v1 * (.3 + .4 * trap.y + trap.z);
    col += Z * .05 * smoothstep(trap.x, 0., cq) * (1. + trap.y); }
  o = vec4(col, 1.);
}`);
  const spr = prog(`#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec4 c; layout(location=2) in vec4 m; uniform vec3 cam; uniform vec3 pj; out vec2 uv; out vec4 vc; out vec2 vm; flat out int vt;
void main() { float z = -1.; if (m.w < 1e8) { float s = a.y / pj.x, k = m.w - cam.z, y = k * (pj.y - s * pj.z) / (pj.z + s * pj.y), d = max(1.01, -y * pj.y - k * pj.z); z = (161. / 159. * d - 320. / 159.) / d; } gl_Position = vec4(a.xy, z, 1.); uv = a.zw; vc = c; vm = m.xy; vt = int(m.z + .5); }`, `#version 300 es
precision highp float; uniform float T; in vec2 uv; in vec4 vc; in vec2 vm; flat in int vt; uniform sampler2D t, t1; out vec4 o;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
// языки пламени: форма целиком из шума, картинка не нужна
vec4 flame() { vec2 p = vec2(uv.x * 2. - 1., uv.y); float s = vc.r * 40., n = ns(vec2(p.x * 1.9 + s, p.y * 2.2 - T * 2.4)) * .5 + ns(vec2(p.x * 4.2 + s, p.y * 4.6 - T * 4.2)) * .32 + ns(vec2(p.x * 9. - s, p.y * 9. - T * 6.5)) * .18, sw = (ns(vec2(s, p.y * 1.6 - T * 1.7)) - .5) * 1.1 * p.y;
  float f = (1. - abs(p.x + sw) / mix(.95, .42, p.y)) * .95 + (n - .5) * 2.1 * (.3 + p.y) - p.y * .62; f *= smoothstep(0., .22, p.y) * smoothstep(1., .7, p.y) * smoothstep(1., .75, abs(p.x));
  float a = smoothstep(.05, .5, f); vec3 c = mix(vec3(.85, .13, .02), vec3(1., .55, .06), smoothstep(.12, .5, f)); c = mix(c, vec3(1., .93, .55), smoothstep(.5, .95, f)); return vec4(c * a, a * .7) * vc.a; }
void main() { if (vt == 8) { o = flame(); return; } vec2 dx = dFdx(uv) * .7, dy = dFdy(uv) * .7; vec4 q = vt == 0 ? textureGrad(t, uv, dx, dy) : textureGrad(t1, uv, dx, dy); vec3 c = q.rgb * vc.rgb; float g = dot(q.rgb, vec3(.3, .59, .11));
  if (vm.x > 0.) c = mix(c, vec3(q.a), vm.x); else if (vm.x < 0.) c = mix(c, (vec3(.35, .7, .95) * q.a + g * vec3(.6, .5, .4)), -vm.x);
  o = vec4(c * vc.a, q.a * vc.a * (1. - vm.y)); }`);
  const MAXQ = 6000, buf = new Float32Array(MAXQ * 6 * 12), vao = gl.createVertexArray(), vbo = gl.createBuffer(), empty = gl.createVertexArray(); let nq = 0, QZ = 1e9;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW);
  [[0, 4, 0], [1, 4, 16], [2, 4, 32]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, o); });

  // ---------- атлас: спрайты из файлов и нарисованные кодом деревья, камни, блики ----------
  const AW = 2048, CW = 256, CH = 384, atlas = document.createElement('canvas'); atlas.width = atlas.height = AW; const A = atlas.getContext('2d'), CELL = {}; let nc = 0;
  const cell = (n, draw) => { const i = nc++, x = (i % 8) * CW, y = Math.floor(i / 8) * CH; CELL[n] = [x, y]; A.save(); A.beginPath(); A.rect(x + 2, y + 2, CW - 4, CH - 4); A.clip(); A.translate(x, y); draw(A); A.restore(); };
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  function fern(c) { for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.3, L = 130 - Math.abs(i - 4) * 9; c.save(); c.translate(128, 378); c.rotate(a); c.fillStyle = i % 2 ? '#2c5a3a' : '#3d7446'; for (let j = 1; j < 11; j++) { const x = L * j / 11, w = 17 * (1 - j / 12); c.beginPath(); c.ellipse(x, -w * 0.7, w * 0.36, w, 0.6, 0, 7); c.ellipse(x, w * 0.7, w * 0.36, w, -0.6, 0, 7); c.fill(); } c.restore(); } }
  const glow = (c, stops) => { const g = c.createRadialGradient(128, 192, 0, 128, 192, 122); stops.forEach(([p, s]) => g.addColorStop(p, s)); c.fillStyle = g; c.fillRect(0, 64, 256, 256); };
  const BODY = ['props'], WHO = { grunt: 'orc', runner: 'runner', thrower: 'runner', brute: 'brute', boss: 'shaman' }, TEX = {}; let SH = {};
  const tex = gl.createTexture();
  async function loadArt() {
    const rig = R3.load(gl, prog, ['krista', 'lars', 'orc', 'runner', 'brute', 'shaman']); SH = await (await fetch('sheets.json')).json(); await rig; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    await Promise.all(BODY.map(async (n, i) => { const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error(n)); im.src = n + '3d.webp'; }); SH[n].w = im.width; SH[n].h = im.height; SH[n].t = i + 1; const T = TEX[n] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3); }));
    cell('fern', fern);
    await Promise.all(['chest', 'gem', 'key'].map(async (n) => { const im = new Image(); im.src = 'loot_' + n + '.webp'; await im.decode(); cell('l_' + n, (c) => (n === 'chest' ? c.drawImage(im, 0, 124, 256, 256) : c.drawImage(im, 8, 72, 240, 240))); }));
    cell('mag', (c) => { c.lineWidth = 44; c.strokeStyle = '#e5383b'; c.beginPath(); c.arc(128, 170, 62, Math.PI, 0); c.lineTo(190, 240); c.moveTo(66, 170); c.lineTo(66, 240); c.stroke(); c.strokeStyle = '#eef6fb'; c.beginPath(); c.moveTo(66, 240); c.lineTo(66, 276); c.moveTo(190, 240); c.lineTo(190, 276); c.stroke(); });
    cell('axe', (c) => { c.fillStyle = '#6b4426'; c.fillRect(118, 84, 20, 216); c.fillStyle = '#c9d6df'; c.beginPath(); c.moveTo(130, 96); c.quadraticCurveTo(226, 84, 222, 178); c.quadraticCurveTo(180, 150, 130, 160); c.fill(); });
    cell('bar', (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 384); });
    cell('glow', (c) => glow(c, [[0, '#fff'], [0.25, '#fff9'], [1, '#fff0']])); cell('shadow', (c) => glow(c, [[0, '#000c'], [0.5, '#0008'], [1, '#0000']]));
    cell('ring', (c) => glow(c, [[0, '#fff0'], [0.7, '#fff1'], [0.92, '#fffe'], [1, '#fff0']]));
    cell('gem', (c) => { c.fillStyle = '#35b6ff'; c.beginPath(); c.moveTo(128, 90); c.lineTo(190, 192); c.lineTo(128, 294); c.lineTo(66, 192); c.fill(); c.fillStyle = '#c9f3ff'; c.beginPath(); c.moveTo(128, 90); c.lineTo(128, 200); c.lineTo(66, 192); c.fill(); });
    cell('heart', (c) => { c.fillStyle = '#ff5a62'; c.beginPath(); c.moveTo(128, 280); c.bezierCurveTo(0, 190, 60, 90, 128, 150); c.bezierCurveTo(196, 90, 256, 190, 128, 280); c.fill(); });
    cell('shard', (c) => { c.fillStyle = '#d8f6ff'; c.beginPath(); c.moveTo(128, 80); c.lineTo(158, 200); c.lineTo(128, 304); c.lineTo(98, 200); c.fill(); c.fillStyle = '#6fc9f2'; c.beginPath(); c.moveTo(128, 80); c.lineTo(158, 200); c.lineTo(128, 304); c.fill(); });
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4);
  }

  // ---------- камера и рисование ----------
  function resize() { W = innerWidth; HT = innerHeight; DPR = Math.min(maxDpr, devicePixelRatio || 1, Math.max(1, Math.sqrt(3.2e6 / (W * HT)))); FD = Math.min(DPR, 1.25); for (const [c, d] of [[cv, DPR], [fx, FD]]) { c.width = W * d; c.height = HT * d; } const gk = Math.min(1, DPR, Math.sqrt(9e5 / (W * HT))); GW = Math.round(W * gk); GH = Math.round(HT * gk); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, gFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); F = 2.3; { const a = S.run ? 0.56 : PITCH; SN = Math.sin(a); CS = Math.cos(a); } DIST = S.run ? (W < HT ? 34 : 28) : S.trap ? (W < HT ? 37 : 25) : W < HT ? 30 : 19; gl.viewport(0, 0, cv.width, cv.height); }
  addEventListener('resize', resize);
  const gTex = gl.createTexture(), gFb = gl.createFramebuffer(); let GW = 1, GH = 1;
  const blit = prog(`#version 300 es
out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`, `#version 300 es
precision mediump float; in vec2 uv; uniform sampler2D t; out vec4 o; void main() { o = vec4(texture(t, uv).rgb, 1.); }`);
  /** Мир → экран в координатах −1…1; s — сколько единиц экрана по вертикали занимает метр на этой глубине */
  function pr(x, y, z) { const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = -dy * SN - dz * CS, s = F / Math.max(0.5, d); return { x: dx * s * HT / W, y: (dy * CS - dz * SN) * s, s, d }; }
  function quad(n, x0, y0, x1, y1, c, a = 1, mode = 0, add = 0, flip = false, skew = 0, rot = 0) {
    if (nq >= MAXQ || x1 < -1.3 || x0 > 1.3 || y1 < -1.3 || y0 > 1.4) return;
    const [ax, ay] = CELL[n], sq = ['glow', 'shadow', 'ring', 'gem', 'shard', 'heart', 'l_gem', 'l_key', 'mag', 'axe'].includes(n), e = 3 / AW, u0 = ax / AW + e, u1 = (ax + CW) / AW - e, v0 = (ay + (sq ? 64 : 0)) / AW + e, v1 = (ay + (sq ? 320 : CH)) / AW - e, L = flip ? u1 : u0, R = flip ? u0 : u1;
    let P = [[x0, y0, L, v1], [x1, y0, R, v1], [x1 + skew, y1, R, v0], [x0 + skew, y1, L, v0]];
    if (rot) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = W / HT, C = Math.cos(rot), N = Math.sin(rot); P = P.map(([x, y, u, v]) => { const X = (x - cx) * k, Y = y - cy; return [cx + (X * C - Y * N) / k, cy + X * N + Y * C, u, v]; }); }
    let o = nq++ * 72; for (const i of [0, 1, 2, 0, 2, 3]) { const q = P[i]; buf[o++] = q[0]; buf[o++] = q[1]; buf[o++] = q[2]; buf[o++] = q[3]; buf[o++] = c[0]; buf[o++] = c[1]; buf[o++] = c[2]; buf[o++] = a; buf[o++] = mode; buf[o++] = add; buf[o++] = 0; buf[o++] = QZ; }
  }
  const flat = (n, x, z, r, c, a, add = 0) => { const p = pr(x, 0.02, z), w = r * p.s * HT / W, h = r * p.s * SN; quad(n, p.x - w, p.y - h, p.x + w, p.y + h, c, a, 0, add); };
  const ball = (n, x, y, z, r, c, a, add = 0, rot = 0) => { const p = pr(x, y, z), w = r * p.s * HT / W, h = r * p.s; quad(n, p.x - w, p.y - h, p.x + w, p.y + h, c, a, 0, add, false, 0, rot); };
  function stand(n, x, y, z, size, c, a, mode, flip, sq = 1, lean = 0) { const p = pr(x, y, z), h = size * 1.12 * p.s * sq, w = size * 1.12 * (CW / CH) * p.s / sq * 0.5 * HT / W; quad(n, p.x - w, p.y - h * 0.03, p.x + w, p.y + h * 0.97, c, a, mode, 0, flip, lean * p.s * HT / W); }
  /** Персонаж, снятый с 3D-модели. ang — куда смотрит (0 — на камеру, + вправо); k — доля движения 0…1 */
  function body(n, an, k, x, y, z, size, c, a, mode, ang) {
    if (nq >= MAXQ) return; const s = SH[n], A = s.anims[an], D = s.dirs - 1, o8 = ((Math.round(ang / (Math.PI / D)) % (2 * D)) + 2 * D) % (2 * D), flip = o8 > D, d = flip ? 2 * D - o8 : o8, [X, Y, w, h, ox, oy] = s.rects[A.o + d * A.n + Math.min(A.n - 1, Math.floor(k * A.n))];
    const p = pr(x, y, z), u = s.scale * size * p.s / s.cell, L0 = p.x + ((flip ? s.cell - ox - w : ox) - s.cell / 2) * u * HT / W, R0 = L0 + w * u * HT / W, T0 = p.y + 0.5 * size * Math.cos(s.pitch) * p.s + (s.cell / 2 - oy) * u, B0 = T0 - h * u; if (R0 < -1 || L0 > 1 || T0 < -1 || B0 > 1) return;
    const u0 = X / s.w, u1 = (X + w) / s.w, v0 = Y / s.h, v1 = (Y + h) / s.h, L = flip ? u1 : u0, R = flip ? u0 : u1;
    const P = [[L0, B0, L, v1], [R0, B0, R, v1], [R0, T0, R, v0], [L0, T0, L, v0]]; let q = nq++ * 72;
    for (const j of [0, 1, 2, 0, 2, 3]) { buf.set(P[j], q); buf[q + 4] = c[0]; buf[q + 5] = c[1]; buf[q + 6] = c[2]; buf[q + 7] = a; buf[q + 8] = mode; buf[q + 9] = 0; buf[q + 10] = s.t; buf[q + 11] = QZ; q += 12; }
  }
  /** Полоса на земле: сюда сейчас ударят */
  function strip(x, z, dx, dz, len, w, c, a) { if (nq >= MAXQ) return; const [ax, ay] = CELL.bar, U0 = (ax + 128) / AW, V0 = (ay + 190) / AW, P = [[0, -1], [0, 1], [1, 1], [1, -1]].map(([t, s]) => pr(x + dx * len * t - dz * w * s, 0.03, z + dz * len * t + dx * w * s)); let q = nq++ * 72; for (const j of [0, 1, 2, 0, 2, 3]) { buf.set([P[j].x, P[j].y, U0, V0, c[0], c[1], c[2], a, 0, 0.35, 0, QZ], q); q += 12; } }
  /** Пламя: w и h в метрах, seed — чтобы соседние костры не качались в такт */
  function flame(x, y, z, w, hh, seed, a) { if (nq >= MAXQ) return; const p = pr(x, y, z), X = w * p.s * 0.5 * HT / W, Y = hh * p.s; if (p.x + X < -1 || p.x - X > 1 || p.y > 1 || p.y + Y < -1) return; let q = nq++ * 72; for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { buf.set([p.x + (i * 2 - 1) * X, p.y + j * Y, i, j, seed, 0, 0, a, 0, 0, 8, QZ], q); q += 12; } }
  /** Горящее дерево: чернеет, на стволе и кроне языки пламени, сверху искры и дым по ветру */
  function burning(p, f, al) {
    const g = Math.min(1, f.t * 1.4), e = f.t / H.BURN, c = lit(p.x, p.z).map((q, i) => q * (1 - e * 0.65) * [1.25, 0.85, 0.6][i]), s = p.size, sd = hash(p.x, p.z), pine = p.kind === 'pine', fade = Math.min(1, (H.BURN - f.t) * 1.2 + 0.25);
    body('props', p.kind, 0, p.x, 0, p.z, s, c, al, 0, p.turn * 6.28);
    const F = pine ? [[0, 0, 0.95, 0.7], [-0.17, 0.14, 0.62, 0.62], [0.18, 0.18, 0.6, 0.66], [-0.05, 0.36, 0.55, 0.66], [0.06, 0.55, 0.4, 0.6]] : [[-0.15, 0, 0.7, 0.62], [0.17, 0.02, 0.66, 0.7], [0, 0.22, 0.62, 0.74], [-0.2, 0.4, 0.4, 0.5], [0.2, 0.42, 0.4, 0.52]];
    F.forEach(([x, y, w, hh], i) => flame(p.x + x * s, y * s, p.z + 0.3, w * s * g, hh * s * g * (0.9 + 0.2 * Math.sin(vt * 7 + i * 2 + sd * 9)), (sd + i * 0.23) % 1, 0.95 * fade * Math.max(0.6, al)));
    for (let i = 0; i < 5; i++) { const k = (vt * 0.55 + i / 5 + sd) % 1; ball('glow', p.x + Math.sin(vt * 2 + i * 2.4) * 0.8 + Math.cos(S.wind) * k * 3, s * 0.4 + k * s * 0.9, p.z + 0.4, 0.11 * (1 - k * 0.6), [1, 0.6, 0.15], 1 - k, 1); }
    for (let i = 0; i < 4; i++) { const k = (vt * 0.22 + i / 4 + sd) % 1; ball('shadow', p.x + Math.cos(S.wind) * k * 4 + Math.sin(i * 3 + vt) * 0.3, s * 0.85 + k * 4.5, p.z + Math.sin(S.wind) * k * 2, 0.9 + k * 2, [1, 1, 1], 0.5 * Math.sin(k * 3.14) * g); }
  }
  const LOOK = new WeakMap(), ACT = { krista: { t: 9, a: 0, f: 0 }, lars: { t: 9, a: 0, f: 0 } };
  const swing = (w, a, f = 0) => { const s = ACT[w]; if (s.t > 0.52 || f) { s.t = 0; s.f = f; } if (a !== undefined) s.a = a; };
  const flush = () => { if (!nq) return; gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf, 0, nq * 72); gl.drawArrays(gl.TRIANGLES, 0, nq * 6); nq = 0; };
  const arms = (e) => (e.type === 'grunt' ? ['club', 'axe', 'cleaver'][Math.floor(hash(e.id, 3) * 3)] : { runner: 'dagger', thrower: 'hatchet', brute: 'hammer', boss: 'staff' }[e.type]);
  const DIE = 0.9, SKIN = { grunt: [1, 1, 1], runner: [1.08, 1.08, 1.05], thrower: [1.15, 0.72, 1.3], brute: [1.1, 1.05, 1.05], boss: [1.1, 1.15, 1.05] };
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const lit = (x, z) => { const h = S.hero, d = (x - h.x) ** 2 + ((z - h.z) * 1.15) ** 2, l = 0.68 + 0.42 * Math.exp(-d * 0.009) + flashL * 0.7; return [l * 0.97, l, l * 1.06]; };

  function useSpr() { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(spr.p); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, TEX.props); gl.uniform1i(spr.u.t1, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(spr.u.t, 0); gl.uniform1f(spr.u.T, vt % 500); gl.uniform3f(spr.u.cam, cam.x, cam.y, cam.z); gl.uniform3f(spr.u.pj, F, SN, CS); }
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), toward = (a, b, k) => a + (b - a) * Math.min(1, k), turn = (d) => { d %= R16; return d > Math.PI ? d - R16 : d < -Math.PI ? d + R16 : d; };
  /** Шаг, поворот и удар персонажа: s — LOOK, want — куда повернуться, если стоит */
  function gait(e, name, size, want, dt) {
    let l = LOOK.get(e); if (!l) LOOK.set(e, l = { x: e.x, z: e.z, a: want ?? 0, ph: Math.random(), v: 0, mv: 0, rw: 0, at: -1, aw: 1, tw: 0, br: Math.random() * 9, both: 0 }); const dx = e.x - l.x, dz = e.z - l.z, d = Math.hypot(dx, dz); l.x = e.x; l.z = e.z; if (dt <= 0) return l;
    const C = R3.M[name].C; l.v = toward(l.v, d > 1 ? 0 : d / dt, dt * 10); const u = l.v / size; l.mv = toward(l.mv, clamp((l.v - 0.25) / 0.7, 0, 1), dt * 9); l.rw = toward(l.rw, clamp((u - 0.6) / 0.45, 0, 1), dt * 7);
    if (l.v > 0.25) l.ph = (l.ph + dt * clamp(l.v / ((C.walk.stride + (C.run.stride - C.walk.stride) * l.rw) * size), 0.75, 2.4)) % 1; l.br += dt;
    const t = want ?? (l.v > 0.6 && d < 1 && d > 1e-4 ? Math.atan2(dx, dz) : l.a); l.a += turn(t - l.a) * Math.min(1, dt * 11); return l; }
  function draw(dt) {
    vt += dt; const h = S.hero; shake = Math.max(0, shake - dt * 2.4); flashL = Math.max(0, flashL - dt * 4);
    const k = Math.min(1, dt * (S.run ? 14 : 7)), tx = S.run ? H.track(h.z + 3) + S.run.u * 0.4 : h.x, tz = S.run ? h.z + 1.2 : h.z; cam.tx = (cam.tx ?? tx) + (tx - (cam.tx ?? tx)) * k; cam.tz = (cam.tz ?? tz) + (tz - (cam.tz ?? tz)) * k;
    const q = shake * shake * 0.5; cam.x = cam.tx + (Math.random() - 0.5) * q; cam.y = 1 + DIST * SN; cam.z = cam.tz + DIST * CS + (Math.random() - 0.5) * q;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, gFb); gl.viewport(0, 0, GW, GH); gl.useProgram(ground.p); gl.bindVertexArray(empty); const u = ground.u, tc = S.act === 'krista' ? [0.3, 0.75, 1] : [1, 0.8, 0.3];
    gl.uniform2f(u.res, GW, GH); gl.uniform3f(u.cam, cam.x, cam.y, cam.z); gl.uniform1f(u.foc, F); gl.uniform1f(u.time, vt); gl.uniform1f(u.flash, flashL); gl.uniform1f(u.sn, SN); gl.uniform1f(u.cs, CS); gl.uniform2f(u.hero, h.x, h.z); gl.uniform3fv(u.tint, tc);
    const ice = new Float32Array(96), burn = new Float32Array(48); S.ice.slice(-24).forEach((i, j) => ice.set([i.x, i.z, i.r * Math.min(1, (i.max - i.life) * 6 + 0.2), Math.min(1, i.life)], j * 4)); const B = S.burn.slice(-12); B.forEach((b, j) => burn.set([b.x, b.z, b.r, Math.max(0, b.warn / 1.2)], j * 4));
    gl.uniform4fv(u.ice, ice); gl.uniform4fv(u.burn, burn); pulse = Math.max(0, pulse - dt * 2.2); gl.uniform3f(u.trap, S.trap ? H.TRAP.R : 0, S.trap ? S.trap.charge : 0, pulse); gl.uniform1f(u.run, S.run ? 1 : 0); gl.uniform1i(u.ni, Math.min(24, S.ice.length)); gl.uniform1i(u.nb, B.length); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(blit.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gTex); gl.uniform1i(blit.u.t, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);

    QZ = 1e9; R3.begin();
    for (const w in ACT) ACT[w].t += dt;
    const list = [], one = [1, 1, 1], late0 = [];
    const far = S.run ? 38 : 26; for (let i = Math.floor((h.x - far) / 5); i <= (h.x + far) / 5; i++) for (let j = Math.floor((h.z - far) / 5); j <= (h.z + (S.run ? 20 : 16)) / 5; j++) {
      const p = H.prop(i, j); if (!p) continue; const st = S.trees.get(p.k);
      if (st && st.gone) { list.push([p.z, 0, { ...p, kind: 'snag', size: 1.5 }, 1]); continue; }
      if (st && st.burnt) { flat('shadow', p.x, p.z, 2.6, one, 1); flat('shadow', p.x, p.z, 1.5, one, 0.9); const em = Math.max(0, 1 - (S.t - st.at) / 14); if (em) flat('glow', p.x, p.z, 1.6 + Math.sin(vt * 5 + p.x) * 0.15, [1, 0.35, 0.05], 0.6 * em, 1); list.push([p.z, 5, p, em]); continue; }
      if (st && st.on) { const g = Math.min(1, st.t * 2) * (1 + Math.sin(vt * 11 + p.x) * 0.07); flat('glow', p.x, p.z, 6.2 * g, [1, 0.42, 0.08], 0.5, 1); flat('glow', p.x, p.z, 3 * g, [1, 0.6, 0.15], 0.6, 1); }
      const tall = p.size > 4.2, hide = tall && p.z > h.z - 0.5 && p.z < h.z + 9 && Math.abs(p.x - h.x) < 4.5;
      list.push([p.z, 0, p, hide ? 0.35 : 1]); flat('shadow', p.x + (tall ? 0.5 : 0), p.z, p.size * (tall ? 0.3 : p.kind === 'rock' ? 0.5 : 0.36), one, hide ? 0.35 : 0.85);
    }
    for (const l of S.lanes) { const k = 1 - l.t / l.max; strip(l.x, l.z, l.dx, l.dz, l.len, l.w, [1, 0.25, 0.12], 0.22 + 0.1 * Math.sin(vt * 30)); strip(l.x, l.z, l.dx, l.dz, l.len * k, l.w, [1, 0.35, 0.15], 0.4); }
    for (const q of S.chests) { const y = Math.max(0, 1 - q.t * 2) ** 2 * 3; flat('glow', q.x, q.z, 2.6 + Math.sin(vt * 4) * 0.3, [1, 0.75, 0.25], 0.75, 1); flat('shadow', q.x, q.z, 1.1, one, 0.8); list.push([q.z, 4, q, y]); }
    if (S.van) caravan(dt); if (!S.run) fly(dt);
    for (const e of S.E) { list.push([e.z, 1, e]); flat('shadow', e.x, e.z, e.size * 0.34, one, 0.75); if (e.type === 'boss' || e.type === 'brute') flat('ring', e.x, e.z, e.size * 0.36, e.type === 'boss' ? [0.6, 1, 0.2] : [1, 0.4, 0.25], 0.6, 0.6); }
    for (const e of dead) list.push([e.z, 2, e]);
    const tw = [['krista', S.act === 'krista' ? h : S.mate], ['lars', S.act === 'lars' ? h : S.mate]];
    for (const [w, p] of tw) { list.push([p.z, 3, w, p]); flat('shadow', p.x, p.z, 0.95, one, 0.8); if (w === S.act) flat('ring', p.x, p.z, 1.15, w === 'krista' ? [0.5, 0.9, 1] : [1, 0.85, 0.4], 0.85, 1); }
    for (const g of S.gems) { if (g.w > 0) { const k = Math.min(1, (g.w0 - g.w) / 0.75), x = g.ox + (g.x - g.ox) * k, z = g.oz + (g.z - g.oz) * k, y = 0.75 + Math.sin(k * 3.14) * 3.4; ball('glow', x, y, z, 1, g.em ? [0.2, 1, 0.3] : [1, 0.3, 0.3], 0.7, 1); ball(g.em ? 'l_gem' : 'heart', x, y, z, 0.62, one, 1); continue; } if (g.em || g.mag) { ball('glow', g.x, 0.7, g.z, 1, g.em ? [0.2, 1, 0.3] : [1, 0.4, 0.4], 0.6, 1); ball(g.em ? 'l_gem' : 'mag', g.x, 0.75 + Math.sin(vt * 4 + g.x) * 0.12, g.z, 0.62, one, 1); continue; } ball('glow', g.x, 0.35, g.z, 0.5, g.heal ? [1, 0.3, 0.3] : [0.2, 0.6, 1], 0.4, 1); ball(g.heal ? 'heart' : 'gem', g.x, 0.42 + Math.sin(vt * 4 + g.x) * 0.08, g.z, g.v > 1 ? 0.5 : g.heal ? 0.42 : 0.26, one, 1); }
    if (S.trap) camp(dt, late0); if (S.run) chase(dt, list, late0);
    for (const q of scorch) { q.t += dt; flat('shadow', q.x, q.z, q.r, one, 0.85 * Math.min(1, 2 - 2 * q.t / q.d)); if (q.t < 1.2) flat('glow', q.x, q.z, q.r * 0.6, [0.9, 0.45, 0.15], 0.7 * (1 - q.t / 1.2), 1); } keep(scorch);
    for (const q of flares) { q.t += dt; flat('glow', q.x, q.z, q.r, q.c, 0.8 * (1 - q.t / q.d), 1); } keep(flares);
    for (const r of rings) flat('ring', r.x, r.z, r.r * Math.pow(r.t / r.d, 0.5), r.c, 1 - r.t / r.d, 1);
    useSpr(); flush();
    const ghosts = [], late = [], seen = (x, z) => { const p = pr(x, 1, z); return Math.abs(p.x) < 1.2 && p.y > -1.35 && p.y < 1.25; };
    late.push(...late0); if (S.trap) for (const [a, r, big1] of R3.FIRES) list.push([Math.sin(a) * r + 0.1, 6, Math.cos(a) * r, big1]);
    list.sort((a, b) => a[0] - b[0]);
    for (const it of list) { QZ = it[0];
      if (it[1] === 0) { const p = it[2]; if (p.kind === 'fern') stand('fern', p.x, 0, p.z, p.size, lit(p.x, p.z), 1, 0, false); else if (S.trees.get(p.k)?.on) burning(p, S.trees.get(p.k), it[3]); else body('props', p.kind, 0, p.x, 0, p.z, p.size, lit(p.x, p.z).map((q, i) => q * (p.kind === "pine" ? [0.72, 0.74, 0.66][i] : p.kind === 'snag' ? [1.15, 0.98, 0.72][i] : 0.88)), it[3], 0, p.turn * 6.28); }
      else if (it[1] === 6) { const x = it[2], y = it[3] ? 0.1 : 1.05, w = it[3] ? 1.5 : 0.95, h1 = it[3] ? 2 : 1.35, sd = hash(x, it[0]); flame(x, y, it[0], w, h1 * (0.92 + 0.1 * Math.sin(vt * 8 + sd * 9)), sd, 1); flame(x + 0.1, y, it[0] + 0.05, w * 0.7, h1 * 0.75, (sd + 0.4) % 1, 0.9); }
      else if (it[1] === 5) { const p = it[2], c = lit(p.x, p.z); body('props', 'snag', 0, p.x, 0, p.z, Math.min(3, p.size * 0.5), [c[0] * (0.2 + it[3] * 0.5), c[1] * 0.18, c[2] * 0.18], 1, 0, p.turn * 6.28); }
      else if (it[1] === 7) { // великан
        const R = S.run, g = R.g, l = it[2], c = lit(g.x, g.z).map((q, i) => q * [1.22, 1.12, 1.05][i]), jerk = R.stuck ? Math.sin(vt * 21) * 0.14 : 0; R3.add('brute', l, g.x + jerk, 0, g.z, l.a + jerk, GS, c, 1, R.stuck && R.stuck < 0.1 ? 0.4 : 0, 'hammer');
        if (R.stuck > 0.2) for (let i = 0; i < 5; i++) late.push([g.x + Math.cos(vt * 4 + i * 1.26) * 2, GS * 0.99 + Math.sin(vt * 3 + i) * 0.2, g.z + Math.sin(vt * 4 + i * 1.26) * 1.1, 0.45, [1, 0.9, 0.3], 1]); }
      else if (it[1] === 4) stand('l_chest', it[2].x, it[3], it[2].z, 2.6, one, 1, 0, false);
      else if (it[1] === 1) {
        const e = it[2], fz = e.frozen > 0, name = WHO[e.type], melt = fz && e.frozen < 0.6 ? Math.sin(vt * 50) * 0.05 : 0, road = e.van && e.van === S.van && (e.pull || !S.van.alarm), d = road ? [S.van.dx, S.van.dz] : e.aim || (e.st ? [e.dx, e.dz] : null), l = gait(e, name, e.size, d ? Math.atan2(d[0], d[1]) : Math.atan2(h.x - e.x, h.z - e.z), fz ? 0 : dt), close = !road && Math.hypot(h.x - e.x, h.z - e.z) < e.r + 1.2;
        if (!fz) { const aim = e.st === 'aim' || e.st === 'dash' || e.aim, stun = e.st && !aim; if (aim) l.at = Math.min(0.32, Math.max(0, l.at > 0.32 ? 0 : l.at) + dt * 1.2); else if (stun) l.at = Math.min(0.7, Math.max(l.at, 0.36) + dt * 2); else if (l.at >= 0) { l.at += dt * (e.type === 'brute' ? 1 : 1.5); if (l.at >= 1) l.at = close ? 0 : -1; } else if (close) l.at = 0; if (stun) for (let i = 0; i < 3; i++) late.push([e.x + Math.cos(vt * 5 + i * 2.1) * 0.9, e.size * 0.95, e.z + Math.sin(vt * 5 + i * 2.1) * 0.5, 0.22, [1, 0.9, 0.3], 1]); }
        if (seen(e.x, e.z)) { const id = R3.add(name, l, e.x + melt, 0, e.z, l.a, e.size, lit(e.x, e.z).map((q, i) => q * SKIN[e.type][i]), 1, e.flash > 0 ? 0.4 : fz ? -0.82 : e.chill ? -0.35 : 0, road && e.pull ? null : arms(e)); if (e.type === 'boss') late.push([...R3.hand(id, 'shaman', 0.6), 0.9 + Math.sin(vt * 6) * 0.12, [0.4, 1, 0.15], 0.8]); }
        if (e.wet > 0 && !fz && hash(e.id, Math.floor(vt * 6)) < 0.25) late.push([e.x + hash(e.id, vt) - 0.5, 0.3 + hash(vt, e.id), e.z, 0.1, [0.4, 0.8, 1], 0.9]);
      } else if (it[1] === 2) { const e = it[2], t = e.dt / DIE, l = LOOK.get(e.src) || gait(e, WHO[e.type], e.size, 0, 0), k = Math.min(1, t * 1.9); if (seen(e.x, e.z)) R3.add(WHO[e.type], l, e.x + e.kx * Math.min(1, t * 2), 0, e.z + e.kz * Math.min(1, t * 2), l.a, e.size, lit(e.x, e.z).map((q, i) => q * SKIN[e.type][i]), Math.min(1, (1 - t) * 2.5), e.dt < 0.08 ? 0.4 : 0, arms(e), Math.pow(k, 1.6)); }
      else { const w = it[2], p = it[3], act = w === S.act, hu = act && S.hurtT > 0.2 && !WAIT, s = ACT[w], sz = (act ? 2.75 : 2.55) * (S.run ? 1.2 : 1), T0 = s.f ? 0.8 : 0.52, l = gait(p, w, sz, s.t < T0 && (s.f || p.move < 0.2) ? s.a : undefined, dt);
        l.at = s.t < T0 ? s.t / T0 : -1; l.tw = toward(l.tw, s.t < T0 && !s.f ? clamp(turn(s.a - l.a), -1.2, 1.2) : 0, dt * 14); l.both = toward(l.both, s.f && s.t < T0 * 0.7 ? 1 : 0, dt * 12); const c = lit(p.x, p.z).map((q) => q * (act ? 1.14 : 0.97)), gone = w === 'lars' && l.at > 0.48 && l.at < 0.86;
        const id = R3.add(w, l, p.x, p.y || 0, p.z, l.a, sz, c, 1, hu && Math.sin(vt * 40) > 0 ? 0.45 : 0, w === 'krista' ? 'flail' : gone ? null : 'bolt'); if (id < 0) continue; if (act && S.E.length) ghosts.push({ id, c: w === 'krista' ? [0.6, 0.95, 1.15] : [1.1, 0.95, 0.65], a: 0.2 });
        if (w === 'krista') { for (const q of R3.chains(id, sz, dt, c)) late.push([...q, 0.42, [0.3, 0.75, 1], 0.55]); }
        else { const L = R3.hand(id, 'lars', 0, 1), a = R3.hand(id, 'lars', 0.5), b = R3.hand(id, 'lars', -0.3); late.push([...L, 0.42 + Math.random() * 0.12, [0.35, 0.6, 1], 0.75]); if (!gone) { late.push([...a, 0.5, [0.35, 0.6, 1], 0.6], [...R3.hand(id, 'lars', 0.15), 0.6, [0.3, 0.5, 1], 0.35]); if (dt > 0 && Math.random() < 0.12) bolts.push({ pts: [a, b], t: 0, d: 0.09, w: 0.45 }); } if (dt > 0 && Math.random() < 0.1) bolts.push({ pts: [L, [L[0] + Math.random() - 0.5, L[1] + Math.random() * 0.8 - 0.3, L[2]]], t: 0, d: 0.09, w: 0.4 }); } }
    }
    const ghost = R3.draw(cam, F, W / HT, SN, CS, vt, ghosts); useSpr(); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); flush(); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); if (ghost) { ghost(); useSpr(); } QZ = 1e9;
    for (const [x, y, z, r, c, a] of late) ball('glow', x, y, z, r, c, a, 1);
    for (const s of S.shots) { const a = pr(s.x, 1, s.z), b = pr(s.x + s.vx * 0.05, 1, s.z + s.vz * 0.05), an = Math.atan2(b.y - a.y, (b.x - a.x) * W / HT) - Math.PI / 2; ball('glow', s.x, 1, s.z, 0.75, [0.3, 0.75, 1], 0.7, 1); ball('shard', s.x, 1, s.z, 0.55, one, 1, 0, an); }
    for (const f of S.axes) { flat('shadow', f.x, f.z, 0.5, one, 0.7); ball('axe', f.x, 1.1, f.z, 0.75, one, 1, 0, -vt * 18); }
    for (const f of S.fire) { flat('glow', f.x, f.z, 1.3, [0.4, 0.8, 0.1], 0.6, 1); ball('glow', f.x, 0.9, f.z, 0.95, [0.5, 1, 0.15], 1, 1); ball('glow', f.x, 0.9, f.z, 0.45, one, 1, 1); if (Math.random() < 0.5) puff(f.x, 0.9, f.z, [0.5, 1, 0.1], 1); }
    for (const p of parts) ball(p.n, p.x, p.y, p.z, p.r * (p.n === 'shard' ? 1 : 1 - p.t / p.d), p.c, Math.min(1, 2 - 2 * p.t / p.d), p.n === 'shard' ? 0 : 1, p.rot);
    flush(); draw2(dt);
  }
  // ---------- орочий караван ----------
  const CART = 5, WR = 0.86, GOLD = [1, 0.75, 0.25];
  function caravan(dt) {
    if (!R3.has('shafts')) R3.still('shafts', 'shafts'); const v = S.van, a = Math.atan2(v.dx, v.dz), one = [1, 1, 1], c = lit(v.x, v.z).map((q) => Math.max(0.85, q) * 1.35), go = Math.min(1, v.v / 2), wet = H.inWater(S, v.x, v.z);
    const y = (wet ? -0.18 : 0) + Math.abs(Math.sin(v.roll * 2.3)) * 0.07 * go, tip = Math.sin(v.roll * 1.7) * 0.025 * go, at = (f, r) => [v.x + v.dx * f + v.dz * r, v.z + v.dz * f - v.dx * r];
    for (const f of [-1.5, 0, 1.5]) { const [x, z] = at(f, 0); flat('shadow', x, z, 2.1, one, 0.6); }
    R3.place('cart', v.x, y + 0.8, v.z, a, CART, c, tip); R3.place('shafts', v.x, y, v.z, a, 1, c, tip);
    for (const f of [-1.45, 1.45]) for (const r of [-1, 1]) { const [x, z] = at(f, r * 1.62); R3.place('wheel', x, WR + (wet ? -0.18 : 0), z, r > 0 ? a : a + Math.PI, WR * 2, c, r > 0 ? v.roll / WR : -v.roll / WR); }
    if (v.stop) { const k = 1 + Math.sin(vt * 5) * 0.06; flat('ring', v.x, v.z, 3.5 * k, GOLD, 0.95, 1); flat('glow', v.x, v.z, 4.6 * k, GOLD, 0.6, 1); }
    else for (const e of v.pull) if (e.hp > 0) flat('ring', e.x, e.z, 1.05 + Math.sin(vt * 6) * 0.08, GOLD, 0.95, 1);
    if (dt > 0 && v.v > 0.5 && Math.random() < 0.5) { const [x, z] = at(-1.6, Math.random() < 0.5 ? 1.5 : -1.5); puff(x, 0.1, z, wet ? [0.5, 0.8, 1] : [0.32, 0.26, 0.18], 1, 1.4); }
  }
  /** Телега разлетается: колёса катятся в стороны, доски и монеты летят вверх */
  function wreck(e) {
    shake = 1; flashL = 0.4; big('Караван ваш!', '#ffd76a'); snd('block', 1, 0, 0.6); snd('win', 0.6, 0, 1.2); puff(e.x, 1.2, e.z, [0.55, 0.36, 0.2], 34, 8); puff(e.x, 1.6, e.z, [1, 0.8, 0.25], 40, 9);
    rings.push({ x: e.x, z: e.z, r: 8, c: [1, 0.8, 0.3], t: 0, d: 0.6 }); for (let i = 0; i < 4; i++) { const q = e.a + 0.8 + i * 1.57; flying.push({ n: 'wheel', x: e.x + Math.sin(q), y: 1, z: e.z + Math.cos(q), vx: Math.sin(q) * 6, vy: 6 + Math.random() * 4, vz: Math.cos(q) * 6, a: Math.random() * 6, b: q, w: 9, s: WR * 2, t: 0, d: 1.9 }); }
  }
  /** Обломки в полёте */
  function fly(dt) { for (const q of flying) { q.t += dt; q.vy -= 16 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.35) { q.y = 0.35; q.vy *= -0.35; q.vx *= 0.6; q.vz *= 0.6; q.w *= 0.5; } q.a += q.w * dt; R3.place(q.n, q.x, q.y, q.z, q.b, q.s, lit(q.x, q.z).map((c) => c * 1.2), q.a); } keep(flying); }
  // ---------- погоня: препятствия, великан, глыбы, расщелина ----------
  let gAt = -1, gPh = 0; const CLIFF = [[-4.7, 0, 7.4], [4.8, 0.1, 7.6], [-9.2, -0.8, 8.6], [9.4, -0.6, 8.4], [-14, -1.2, 7.6], [14.2, -1, 7.8], [-19, -0.6, 8], [19, -0.8, 8], [-3.1, 0.9, 2.6], [3.2, 1, 2.8], [-7, 1.6, 3.4], [7.3, 1.7, 3.2]]; // скалы: сдвиг от середины, глубина, размер
  function chase(dt, list, late) {
    if (!R3.has('rlog')) { R3.still('rlog', 'rlog', 9.6); R3.still('rtrunk', 'rlog', 4.4); R3.still('rstump', 'rstump'); R3.still('rboulder', 'rboulder'); }
    const R = S.run, g = R.g, h = S.hero, one = [1, 1, 1], half = Math.PI / 2, L = (x, z, k = 1) => lit(x, z).map((q) => q * k);
    for (const o of R.obs) {
      if (o.z > h.z + 24) continue; const near = !o.hit && o.z > h.z && o.z < h.z + 13;
      if (o.kind === 'log') { flat('shadow', o.x - 2.4, o.z + 0.25, 2.6, one, 0.55); flat('shadow', o.x + 2.4, o.z + 0.25, 2.6, one, 0.55); R3.place('rlog', o.x, 0.4, o.z, half, 1, L(o.x, o.z, 1.25), half); }
      else if (o.kind === 'stump') { flat('shadow', o.x, o.z + 0.1, 0.95, one, 0.8); R3.place('rstump', o.x, 0, o.z, o.turn * 6, 1.05, L(o.x, o.z, 1.25)); }
      else { const s = o.kind === 'rock' ? 2 : 4.6; flat('shadow', o.x, o.z, o.kind === 'rock' ? 1.15 : 1.3, one, 0.85); list.push([o.z, 0, { kind: o.kind, x: o.x, z: o.z, size: s, turn: o.turn }, 1]); }
      // низкое подсвечено голубым: через него прыгают
      if (near && o.low) flat('ring', o.kind === 'log' ? H.track(o.z) + R.u : o.x, o.z - 0.7, 0.8, [0.5, 0.9, 1], 0.55, 1);
    }
    // великан: тяжёлые шаги в такт ногам
    const l = gait(g, 'brute', GS, R.stuck ? 0 : undefined, dt); if (R.stuck) { l.mv = 0; if (gAt < 0) gAt = 0; } if (gAt >= 0) { gAt += dt / 0.95; if (gAt >= 1) gAt = -1; } l.at = gAt; l.aw = 1; list.push([g.z, 7, l]); flat('shadow', g.x, g.z, 3.4, one, 1); flat('glow', g.x, g.z, 5.5, [0.7, 0.12, 0.05], 0.35, 1);
    const st = Math.floor(l.ph * 2); if (dt > 0 && st !== gPh && !R.stuck) { gPh = st; const c = Math.max(0, 1 - (R.gap - 2) / 9); shake = Math.max(shake, 0.28 + c * 0.35); snd('block', 0.35 + c * 0.4, 0.1, 0.42); const x = g.x + (st ? 1.1 : -1.1); rings.push({ x, z: g.z, r: 4, c: [0.5, 0.4, 0.28], t: 0, d: 0.35 }); puff(x, 0.2, g.z + 0.5, [0.4, 0.32, 0.22], 6, 4); }
    // пыль из-под ног близнецов
    if (dt > 0 && !S.done) for (const p of [h, S.mate]) if (!p.y && Math.random() < 0.35) puff(p.x, 0.1, p.z - 0.3, [0.32, 0.26, 0.18], 1, 1.4);
    for (const q of R.rocks) { const e = q.max - q.t, k = Math.max(0, (e - 0.42) / (q.max - 0.42)), near = 1 - q.t / q.max; flat('shadow', q.x, q.z, 0.5 + near * 1.3, one, 0.9); flat('ring', q.x, q.z, 1.75, [1, 0.25, 0.12], 0.55 + 0.35 * Math.sin(vt * 28), 1); flat('glow', q.x, q.z, 1.7 * near, [1, 0.25, 0.1], 0.45, 1);
      if (!q.from && e > 0.42) q.from = [g.x + 2, GS * 0.85, g.z + 1.2]; if (q.from) { const [x, y, z] = q.from; R3.place('rboulder', x + (q.x - x) * k, y + (0.6 - y) * k + Math.sin(k * 3.14) * 4.5, z + (q.z - z) * k, vt * 5, 1.15, L(q.x, q.z, 1.3), vt * 7); } }
    fly(dt);
    if (R.L < h.z + 34) { const x = H.track(R.L); for (const [d, z, s] of CLIFF) list.push([R.L + z, 0, { kind: 'rock', x: x + d, z: R.L + z, size: s, turn: hash(d, s) }, 1]); if (!R.through) flat('glow', x, R.L - 1, 2.6 + Math.sin(vt * 6) * 0.3, [0.4, 0.8, 1], 0.6, 1); }
  }
  // ---------- капкан: лагерь, челюсти, электрический круг, прицел ----------
  function camp(dt, late) {
    if (!R3.has('camp')) { R3.still('camp', 'camp', H.TRAP.gates); R3.still('jaw', 'jaw'); R3.still('trapbase', 'base'); }
    const T0 = S.trap, L = S.act === 'lars' ? S.hero : S.mate, f = 0.8 + flashL * 0.7, c = [f * 0.98, f * 0.96, f * 1.04]; R3.place('camp', 0, 0, 0, 0, 1, c);
    // челюсти сомкнуты и вздрагивают от ударов по замку, на свободе распахиваются
    jawK = toward(jawK, T0.free ? 1 : 0, dt * 16); const sh = T0.stop ? 0 : Math.max(0, T0.tap - 0.7) * 0.6, q = 1.12 * (1 - jawK) + 0.02 - sh - T0.k * 0.14, ct = c.map((v) => v * 1.25); R3.place('trapbase', L.x, 0, L.z + 0.05, 0, 1, ct); R3.place('jaw', L.x, 0.1, L.z + 0.05, 0, 1, ct, q); R3.place('jaw', L.x, 0.1, L.z + 0.05, Math.PI, 1, ct, q); flat('shadow', L.x, L.z + 0.1, 1.5, [1, 1, 1], 0.8);
    for (const [a, r, big1] of R3.FIRES) { const x = Math.cos(a) * r, z = Math.sin(a) * r; flat('glow', x, z, (big1 ? 4.6 : 3) * (1 + Math.sin(vt * 11 + a) * 0.06), [1, 0.45, 0.1], 0.55, 1); }
    // замок светится, пока Криста его ломает
    late.push([L.x + 1.22, 0.3, L.z + 0.4, 0.45 + 0.1 * Math.sin(vt * 8), [0.4, 0.8, 1], 0.35 + T0.k * 0.5]);
    if (dt > 0 && !T0.free) { const n = 0.12 + T0.charge * 0.35; if (Math.random() < n) { const a = Math.random() * 6.283, w = 0.25 + Math.random() * 0.5, R = H.TRAP.R; bolts.push({ pts: [0, 1, 2].map((i) => [S.hero.x + Math.cos(a + w * i / 2) * R, 0.1 + (i === 1 ? Math.random() * 0.7 : 0), S.hero.z + Math.sin(a + w * i / 2) * R]), t: 0, d: 0.16, w: 0.4 + T0.charge * 0.35 }); } }
    if (mode === 'play' && inp.ax !== undefined && (inp.fire || !joyless)) { const on1 = inp.fire ? 1 : 0.55, w = S.act === 'krista' ? [0.55, 0.92, 1] : [1, 0.86, 0.45]; flat('ring', inp.ax, inp.az, 1.15 + Math.sin(vt * 9) * 0.06, w, on1, 1); flat('ring', inp.ax, inp.az, 0.5, w, on1, 1); }
  }
  /** Главная молния: толстый ствол, ветки, искры, подпалина на земле */
  function big1(e) {
    const p0 = e.pts[0]; bolts.push({ pts: e.pts, t: 0, d: 0.24, w: 1.5 }, { pts: e.pts.slice(0, 2), t: 0, d: 0.12, w: 0.8 }); flashL = Math.max(flashL, 0.16); pulse = Math.max(pulse, 0.25);
    e.pts.slice(1).forEach(([x, y, z], i) => { for (let j = 0; j < (i ? 1 : 3); j++) { const a = Math.random() * 6.283, r = 0.8 + Math.random() * 1.3; bolts.push({ pts: [[x, y, z], [x + Math.cos(a) * r, 0.05 + Math.random() * y, z + Math.sin(a) * r]], t: 0, d: 0.15, w: 0.5 }); } puff(x, y, z, [0.65, 0.8, 1], i ? 3 : 7, 4.5); flares.push({ x, z, r: i ? 1.8 : 3.2, c: [0.35, 0.55, 1], t: 0, d: 0.22 }); });
    const [x, , z] = e.pts[1]; if (scorch.length < 40) scorch.push({ x, z, r: 0.7 + Math.random() * 0.5, t: 0, d: 7 }); if (Math.hypot(x - p0[0], z - p0[2]) > 1) shake = Math.max(shake, 0.16);
  }
  // уголок к ближайшему сундуку: ходит по земле вокруг героя, рядом с сундуком гаснет
  const cImg = new Image(); cImg.src = 'loot_chest.webp'; const vImg = new Image(); vImg.src = 'loot_cart.webp'; let cA = null, cO = 0;
  function chestArrow(dt) {
    const h = S.hero, d2 = (q) => (q.x - h.x) ** 2 + (q.z - h.z) ** 2; let q = null; for (const o of S.chests) if (!q || d2(o) < d2(q)) q = o; if (S.van) q = S.van; const im = S.van ? vImg : cImg;
    const r = Math.max(104, Math.min(160, Math.min(W, HT) * 0.28)), k = Math.max(0.8, r / 160), O = px(pr(h.x, 0, h.z)); let near = true;
    if (q) {
      const l = Math.sqrt(d2(q)) || 1, A = px(pr(h.x + (q.x - h.x) / l, 0, h.z + (q.z - h.z) / l)), a = Math.atan2((A[1] - O[1]) / 0.68, A[0] - O[0]), p = pr(q.x, 0, q.z), P = px(p);
      near = p.d > 1 && Math.hypot(P[0] - O[0], (P[1] - O[1]) / 0.68) < r + 62 * k + Math.max(0, -Math.sin(a)) * 80; cA = cA === null || cO < 0.02 ? a : cA + Math.atan2(Math.sin(a - cA), Math.cos(a - cA)) * Math.min(1, dt * 12);
    }
    cO += ((near ? 0 : 1) - cO) * Math.min(1, dt * 9); if (cO < 0.02 || cA === null) return;
    const lift = Math.max(0, -Math.sin(cA)) * 55 /* вверх — дальше, чтобы не закрывать голову и здоровье */, on = (R) => [O[0] + Math.cos(cA) * R, O[1] + Math.sin(cA) * R * 0.68 - lift], w = (S.van ? 42 : 32) * k, z = 16 * k, c = on(r - (36 + 14 * Math.abs(Math.sin(cA))) * k), t = on(r + Math.sin(vt * 6) * 4 * k);
    g2.save(); g2.globalAlpha = cO; if (im.complete && im.naturalWidth) g2.drawImage(im, c[0] - w / 2, c[1] - w / 2, w, w * im.naturalHeight / im.naturalWidth);
    g2.translate(t[0], t[1]); g2.scale(1, 0.72); g2.rotate(cA); g2.beginPath(); g2.moveTo(z, 0); g2.lineTo(-z * 0.75, -z * 0.8); g2.lineTo(-z * 0.35, 0); g2.lineTo(-z * 0.75, z * 0.8); g2.closePath(); g2.lineJoin = 'round'; g2.lineWidth = 3; g2.strokeStyle = '#3a1d00'; g2.stroke(); g2.fillStyle = '#ffe9a0'; g2.fill(); g2.restore();
  }
  // второй холст: молнии и цифры
  const px = (p) => [(p.x + 1) / 2 * W, (1 - p.y) / 2 * HT];
  function draw2(dt) {
    g2.setTransform(FD, 0, 0, FD, 0, 0); g2.clearRect(0, 0, W, HT); g2.globalCompositeOperation = 'lighter'; g2.lineCap = g2.lineJoin = 'round';
    for (const b of bolts) {
      b.t += dt; const a = Math.max(0, 1 - b.t / b.d); if (Math.random() < 0.5 || !b.p) { b.p = []; for (let i = 0; i < b.pts.length - 1; i++) { const A = px(pr(...b.pts[i])), B = px(pr(...b.pts[i + 1])), L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(3, Math.round(L / 16)); for (let j = i ? 1 : 0; j <= n; j++) { const e = j && j < n ? (Math.random() - 0.5) * 17 : 0; b.p.push([A[0] + (B[0] - A[0]) * j / n - (B[1] - A[1]) / (L || 1) * e, A[1] + (B[1] - A[1]) * j / n + (B[0] - A[0]) / (L || 1) * e]); } } }
      for (const [w, c, o] of [[16, '#4a6dff', 0.22], [6, '#9fc0ff', 0.55], [2.2, '#ffffff', 1]]) { g2.globalAlpha = a * o; g2.strokeStyle = c; g2.lineWidth = w * b.w; g2.beginPath(); b.p.forEach((q, i) => (i ? g2.lineTo(q[0], q[1]) : g2.moveTo(q[0], q[1]))); g2.stroke(); }
    }
    g2.globalCompositeOperation = 'source-over'; g2.textAlign = 'center'; g2.lineWidth = 4; g2.strokeStyle = '#061018';
    for (const n of nums) { n.t += dt; const p = px(pr(n.x, n.y + n.t * 2.2, n.z)); g2.globalAlpha = Math.min(1, 2.4 - n.t * 3.4); if (g2.globalAlpha <= 0) continue; g2.font = `800 ${n.s}px "Trebuchet MS", sans-serif`; g2.strokeText(n.n, p[0], p[1]); g2.fillStyle = n.c; g2.fillText(n.n, p[0], p[1]); }
    g2.globalAlpha = 1;
    if (mode === 'play') for (const [o, c] of [...S.fires.map((f) => f.p).sort((a, b) => (a.x - S.hero.x) ** 2 + (a.z - S.hero.z) ** 2 - (b.x - S.hero.x) ** 2 - (b.z - S.hero.z) ** 2).slice(0, 1).map((p) => [p, '#ff9a2e']), ...S.E.filter((e) => e.type === 'brute' || e.type === 'boss').map((e) => [e, e.type === 'boss' || e === S.chief ? '#b7f25a' : '#ff7a5c'])]) {
      const p = pr(o.x, 1, o.z); let x = p.x, y = p.y; if (p.d < 1) { x = -x; y = -1; } if (Math.abs(x) < 0.95 && Math.abs(y) < 0.92) continue; const m = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.78), [X, Y] = px({ x: x / m, y: y / m }), a = Math.atan2(-y * HT, x * W);
      g2.save(); g2.translate(X, Y); g2.rotate(a); const s = 1 + Math.sin(vt * 7) * 0.12; g2.scale(s, s); g2.fillStyle = c; g2.strokeStyle = '#07101a'; g2.lineWidth = 5; g2.beginPath(); g2.moveTo(20, 0); g2.lineTo(-12, -15); g2.lineTo(-5, 0); g2.lineTo(-12, 15); g2.closePath(); g2.stroke(); g2.fill(); g2.restore();
    }
    if (mode === 'play' || mode === 'hold') chestArrow(dt);
    keep(bolts); for (let i = nums.length; i--;) if (nums[i].t > 0.7) nums.splice(i, 1);
  }
  const keep = (a) => { for (let i = a.length; i--;) if (a[i].t >= a[i].d) a.splice(i, 1); };
  function puff(x, y, z, c, n, sp = 1.5, name = 'glow') { for (let i = 0; i < n && parts.length < 900; i++) { const a = Math.random() * 6.28, v = sp * (0.4 + Math.random()); parts.push({ n: name, x, y, z, vx: Math.cos(a) * v, vy: Math.random() * sp * 1.3, vz: Math.sin(a) * v, r: name === 'shard' ? 0.16 + Math.random() * 0.22 : 0.16 + Math.random() * 0.2, c, t: 0, d: 0.35 + Math.random() * 0.35, rot: Math.random() * 6 }); } }
  function tickFx(dt) { for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; p.vy -= 13 * dt; p.rot += dt * 9; } keep(parts); for (const r of rings) r.t += dt; keep(rings); for (const e of dead) e.dt += dt; for (let i = dead.length; i--;) if (dead[i].dt > DIE) dead.splice(i, 1); }

  // ---------- звук ----------
  let AC = null, mute = Q.has('mute'), mus = null, VOL = 1; const SND = {}, LAST = {};
  async function audio() { if (AC) return AC.resume(); AC = new (globalThis.AudioContext || globalThis.webkitAudioContext)(); if (!TALE) mus = new Audio('battle.m4a'); if (mus) { mus.dataset.f = 'battle'; mus.loop = true; mus.playbackRate = 1.06; mus.volume = 0.35; mus.muted = mute; mus.play().catch(() => {}); } for (const n of ['hit', 'ice', 'lightning', 'up', 'lose', 'win', 'enemy', 'heal', 'tap', 'card', 'choice', 'block']) fetch(n + '.mp3').then((r) => r.arrayBuffer()).then((b) => AC.decodeAudioData(b)).then((b) => (SND[n] = b)).catch(() => {}); }
  const track = (f) => { if (!mus || mus.dataset.f === f) return; mus.dataset.f = f; mus.src = f + '.m4a'; mus.playbackRate = 1.06; mus.play().catch(() => {}); };
  function snd(n, v = 0.5, gap = 0.08, rate = 1) { if (!AC || mute || !SND[n] || AC.currentTime - (LAST[n] || -9) < gap) return; LAST[n] = AC.currentTime; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = SND[n]; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12); g.gain.value = v * VOL; s.connect(g).connect(AC.destination); s.start(); }

  // Голоса облачков: записи лежат рядом как v_<ключ>.mp3, список — voices.json. Качаем и раскодируем заранее, до кнопки «Начать», иначе первая реплика боя остаётся немой.
  const VBUF = {}, DEC = new (globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext)(1, 1, 44100); let VOV = 1, onDuck = null, vsrc = null;
  fetch('voices.json').then((r) => r.json()).then((l) => l.forEach((k) => fetch(`v_${k}.mp3`).then((r) => r.arrayBuffer()).then((b) => DEC.decodeAudioData(b)).then((b) => { VBUF[k] = b; }).catch(() => {}))).catch(() => {});
  const ducked = (on) => { if (onDuck) onDuck(on); else if (mus) mus.volume = on ? 0.17 : 0.35; };
  /** Произносит реплику. Возвращает её длину в секундах, 0 — записи нет или звук выключен (тогда облачко живёт по длине текста). */
  function voice(who, text, rate = 1) { const b = VBUF[voiceKey(who, text)]; if (!AC || AC.state !== 'running' || mute || !VOV || !b) return 0; hush(); const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = VOV; s.connect(g).connect(AC.destination); s.onended = () => { if (vsrc && vsrc.s === s) { vsrc = null; ducked(false); } }; vsrc = { s, g, who, text }; ducked(true); s.start(); return b.duration / rate; }
  function hush() { if (!vsrc) return; const { s, g } = vsrc; vsrc = null; g.gain.setTargetAtTime(0, AC.currentTime, 0.03); s.stop(AC.currentTime + 0.15); ducked(false); }

  // ---------- события ядра → картинка ----------
  const big = (t, c = '#fff') => { const b = $('#big'); b.textContent = t; b.style.color = c; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); };
  function on(ev) {
    for (const e of ev) switch (e.t) {
      case 'hit': if ((e.kind !== 'ice' && e.kind !== 'burn') || nums.length < 20) { if (nums.length < 70) nums.push({ x: e.x + (Math.random() - 0.5) * 0.7, y: e.y, z: e.z, n: e.n, t: 0, s: e.kind === 'shatter' ? 25 : e.kind === 'ice' || e.kind === 'burn' ? 14 : 18, c: { burn: '#ffa64d', ice: '#a9e8ff', zap: '#ffe184', shard: '#d9f5ff', shatter: '#fff' }[e.kind] }); } break;
      case 'die': { const a = Math.atan2(e.e.z - S.hero.z, e.e.x - S.hero.x); if (dead.length < 60 && e.kind !== 'shatter') dead.push({ ...e.e, src: e.e, dt: 0, kx: Math.cos(a) * 1.6, kz: Math.sin(a) * 1.6 }); snd('hit', 0.22, 0.07); break; }
      case 'bolt': swing('lars', Math.atan2(e.pts[1][0] - e.pts[0][0], e.pts[1][2] - e.pts[0][2])); if (e.main) { big1(e); snd('hit', 0.2, 0.1, 0.7); snd('lightning', 0.3, 0.2, 1.15); break; } bolts.push({ pts: e.pts, t: 0, d: 0.2, w: 1 }); flashL = Math.max(flashL, 0.12); snd('lightning', 0.16, 0.3, 1.25); break;
      case 'throw': { const s = S.shots[S.shots.length - 1]; if (s) swing('krista', Math.atan2(s.vx, s.vz)); break; }
      case 'arc': bolts.push({ pts: [e.a, e.b], t: 0, d: 0.3, w: 0.8 }); break;
      case 'sky': bolts.push({ pts: [[e.x + 1.5, 13, e.z - 2], [e.x, 0.1, e.z]], t: 0, d: 0.3, w: 1.6 }); puff(e.x, 0.2, e.z, [0.7, 0.8, 1], 5, 3); break;
      case 'thunder': U.bark('twin', 'toLars', 'mate'); swing('lars', 0, 1); flashL = 1; shake = 1; rings.push({ x: e.x, z: e.z, r: 10, c: [1, 0.85, 0.4], t: 0, d: 0.45 }); snd('lightning', 0.75, 0); break;
      case 'burst': { // разряд Ларса по всему кругу
        swing('lars', 0, 1); flashL = 1; shake = 1; slow = 0.14; pulse = 1.4; snd('lightning', 1, 0, 0.85); snd('block', 0.7, 0, 0.5); for (let i = 0; i < 3; i++) rings.push({ x: e.x, z: e.z, r: e.r * (0.8 + i * 0.35), c: [0.45, 0.65, 1], t: 0, d: 0.35 + i * 0.14 });
        for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283 + Math.random() * 0.2, m = e.r * (0.45 + Math.random() * 0.15), b = a + (Math.random() - 0.5) * 0.35, p = (q, r, y) => [e.x + Math.cos(q) * r, y, e.z + Math.sin(q) * r]; bolts.push({ pts: [[e.x, 1.4, e.z], p(b, m, 0.7), p(a, e.r, 0.1)], t: 0, d: 0.38, w: 1.3 }, { pts: [p(a, e.r, 0.1), p(a + 0.35, e.r, 0.3)], t: 0, d: 0.42, w: 0.9 }); puff(...p(a, e.r * 0.9, 0.3), [0.6, 0.8, 1], 4, 5); }
        flares.push({ x: e.x, z: e.z, r: 12, c: [0.35, 0.55, 1], t: 0, d: 0.5 }); break; }
      case 'jump': snd('card', 0.3, 0, 1.3); puff(e.x, 0.1, e.z, [0.4, 0.33, 0.22], 5, 2.5); break;
      case 'land': snd('hit', 0.2, 0.05, 0.7); puff(e.x, 0.1, e.z, [0.4, 0.33, 0.22], 8, 3); break;
      case 'trip': shake = 0.9; snd('enemy', 0.55, 0); snd('block', 0.7, 0, 1); $('#vig').classList.remove('on'); void $('#vig').offsetWidth; $('#vig').classList.add('on'); puff(e.x, 0.6, e.z, [0.75, 0.6, 0.4], 22, 6); U.bark('twin', S.act === 'lars' ? 'tripLars' : 'tripKrista', 'mate'); break;
      case 'fling': gAt = 0; snd('enemy', 0.5, 0.2, 0.55); break;
      case 'boom': shake = Math.max(shake, 0.7); snd('block', 0.9, 0, 0.6); rings.push({ x: e.x, z: e.z, r: 4.5, c: [0.8, 0.6, 0.35], t: 0, d: 0.4 }); puff(e.x, 0.5, e.z, [0.7, 0.55, 0.38], 26, 7); if (scorch.length < 40) scorch.push({ x: e.x, z: e.z, r: 1.8, t: 0, d: 4 }); break;
      case 'smash': if (e.big && flying.length < 16) flying.push({ n: 'rtrunk', x: e.x, y: 2, z: e.z, vx: (Math.random() - 0.5) * 9 + Math.sign(e.x - S.run.g.x) * 5, vy: 8 + Math.random() * 5, vz: 3 + Math.random() * 6, a: Math.random() * 6, b: Math.random() * 6, w: 5 + Math.random() * 6, s: e.tree ? 0.95 : 0.6, t: 0, d: 1.5 }); puff(e.x, 1.2, e.z, [0.6, 0.45, 0.28], e.big ? 12 : 6, 6); if (e.tree) { snd('block', 0.6, 0.12, 0.8); shake = Math.max(shake, 0.4); } break;
      case 'gate': shake = 1; flashL = 0.5; slow = 0.25; snd('block', 1, 0, 0.4); snd('enemy', 0.9, 0, 0.5); big('Застрял!', '#ffe184'); for (let i = 0; i < 6; i++) puff(e.x + (i - 2.5) * 1.4, 2 + Math.random() * 4, e.z, [0.65, 0.58, 0.48], 12, 7); rings.push({ x: e.x, z: e.z, r: 12, c: [0.8, 0.7, 0.5], t: 0, d: 0.6 }); break;
      case 'grab': shake = 1; flashL = 0.4; big('Догнал!', '#ff8f78'); snd('enemy', 1, 0, 0.5); break;
      case 'pry': { const K = S.act === 'krista' ? S.hero : S.mate; if (S.act === 'lars') swing('krista', Math.atan2(e.x + 0.5 - K.x, e.z - K.z)); puff(e.x + 1.22, 0.35, e.z + 0.4, [1, 1, 1], 5, 3, 'shard'); puff(e.x + 1.22, 0.35, e.z + 0.4, [0.5, 0.85, 1], 3, 2); snd('ice', 0.22, 0.3, 1.5); break; }
      case 'notch': big(e.n < 0.5 ? 'Замок треснул' : 'Ещё немного!', '#c8f3ff'); shake = Math.max(shake, 0.5); snd('block', 0.7, 0, 1.2); puff(S.hero.x + 1.2, 0.5, S.hero.z + 0.4, [1, 1, 1], 18, 6, 'shard'); U.bark('twin', 'pry', S.act === 'krista' ? 'hero' : 'mate'); break;
      case 'free': swing('lars', 0, 1); big('Капкан сломан!', '#ffe184'); flashL = 1; shake = 1; pulse = 2; snd('lightning', 1, 0, 0.7); snd('ice', 0.9, 0, 0.8); puff(e.x, 0.6, e.z, [1, 1, 1], 40, 11, 'shard'); puff(e.x, 1, e.z, [1, 0.85, 0.4], 30, 9); for (let i = 0; i < 4; i++) rings.push({ x: e.x, z: e.z, r: 6 + i * 4, c: [0.6, 0.8, 1], t: 0, d: 0.5 + i * 0.16 }); for (let i = 0; i < 3; i++) bolts.push({ pts: [[e.x + (i - 1) * 2, 14, e.z - 3], [e.x, 1.6, e.z]], t: 0, d: 0.6, w: 2.2 }); flares.push({ x: e.x, z: e.z, r: 15, c: [0.5, 0.65, 1], t: 0, d: 0.9 }); break;
      case 'nova': if (S.trap) pulse = 1.2; else U.bark('twin', 'toKrista', 'mate'); U.bark('orc', 'ice', S.E.find((q) => q.frozen > 0)); swing('krista', 0, 1); flashL = 0.4; shake = 0.7; rings.push({ x: e.x, z: e.z, r: 6.4, c: [0.5, 0.9, 1], t: 0, d: 0.5 }); puff(e.x, 0.5, e.z, [1, 1, 1], 30, 8, 'shard'); snd('ice', 0.75, 0); break;
      case 'freeze': puff(e.x, 1, e.z, [0.5, 0.9, 1], 3, 2); snd('ice', 0.14, 0.25, 1.4); break;
      case 'shatter': puff(e.x, e.s * 0.4, e.z, [1, 1, 1], 9, 5, 'shard'); puff(e.x, 1, e.z, [0.4, 0.8, 1], 3, 3); if (shake < 0.3) shake += 0.08; snd('ice', 0.35, 0.06, 1.7); break;
      case 'combo': if (e.n >= 7) { big('Раскол ×' + e.n, '#c8f3ff'); if (e.n >= 18 && vt - slowAt > 6) { slow = 0.22; slowAt = vt; } shake = Math.max(shake, Math.min(0.75, 0.3 + e.n * 0.02)); if (e.n >= 12) U.bark('twin', Math.random() < 0.5 ? 'comboLars' : 'comboKrista', S.act === 'lars' ? 'hero' : 'mate'); } break;
      case 'hurt': shake = Math.max(shake, 0.55); $('#vig').classList.remove('on'); void $('#vig').offsetWidth; $('#vig').classList.add('on'); snd('enemy', 0.4, 0.2); if (S.hero.hp < 35) U.bark('twin', S.act === 'lars' ? 'lowLars' : 'lowKrista', 'hero'); break;
      case 'gem': GP = vt - GT < 0.5 ? Math.min(1, GP + 0.035) : 0; GT = vt; snd('tap', 0.2, 0.04, 1.2 + GP); puff(S.hero.x, 1.2, S.hero.z, [0.3, 0.7, 1], 1, 1.2); break;
      case 'em': snd('card', 0.5, 0); nums.push({ x: S.hero.x, y: 2.6, z: S.hero.z, n: '+' + e.n, t: 0, s: 26, c: '#7dff8a' }); break;
      case 'magnet': snd('up', 0.5, 0, 1.4); rings.push({ x: S.hero.x, z: S.hero.z, r: 13, c: [0.4, 0.8, 1], t: 0, d: 0.6 }); break;
      case 'van': big('Орочий караван!', '#ffd76a'); snd('enemy', 0.8, 0, 0.75); snd('card', 0.8, 0, 0.7); setTimeout(() => U.vanBark(Q.has('van')), 900); break;
      case 'vanAlarm': snd('enemy', 0.6, 0, 1.1); U.bark('orc', 'vanOrc', S.E.find((q) => q.pull)); break;
      case 'vanStop': big('Телега стоит!', '#ffd76a'); snd('block', 0.7, 0, 0.8); shake = Math.max(shake, 0.4); U.bark('twin', 'vanStop', 'mate'); break;
      case 'vanLoot': WAIT = { t: 3.5, got: e.got }; CALM = 14; slow = 0.9; wreck(e); break; // крушение и фонтан без окон, потом сундук
      case 'vanGone': U.bark('twin', 'vanGone', 'mate'); break;
      case 'chestNear': U.bark('twin', 'chest', 'mate'); break;
      case 'chest': OPEN = e.got; puff(e.x, 1, e.z, [1, 0.8, 0.3], 24, 5); break;
      case 'ignite': snd('hit', 0.5, 0.2, 0.6); puff(e.x, 1.5, e.z, [1, 0.5, 0.1], 12, 4); U.fireTip(); U.bark('twin', 'ignite', S.act === 'lars' ? 'hero' : 'mate'); break;
      case 'spread': for (let i = 0; i < 8; i++) puff(e.a[0] + (e.b[0] - e.a[0]) * i / 8, 2.4, e.a[1] + (e.b[1] - e.a[1]) * i / 8, [1, 0.55, 0.1], 2, 1.5); break;
      case 'douse': snd('ice', 0.5, 0.1, 0.8); puff(e.x, 1.6, e.z, [0.75, 0.85, 0.9], 20, 4); rings.push({ x: e.x, z: e.z, r: 3.4, c: [0.6, 0.85, 1], t: 0, d: 0.5 }); nums.push({ x: e.x, y: 3, z: e.z, n: 'Дерево спасено', t: 0, s: 19, c: '#a8f5c0' }); U.bark('twin', 'douse', S.act === 'krista' ? 'hero' : 'mate'); break;
      case 'burnt': snd('block', 0.7, 0.1, 0.55); shake = Math.min(1, shake + 0.35); puff(e.x, 1, e.z, [1, 0.45, 0.1], 26, 5); nums.push({ x: e.x, y: 3, z: e.z, n: 'Дерево сгорело', t: 0, s: 19, c: '#ff9b7a' }); U.bark('twin', 'burnt', 'mate'); break;
      case 'streak': big(e.n + ' подряд!', '#ffd76a'); snd('win', 0.35, 0, 1.3); flashL = Math.max(flashL, 0.3); rings.push({ x: S.hero.x, z: S.hero.z, r: 9, c: [1, 0.8, 0.3], t: 0, d: 0.5 }); break;
      case 'wave': big('Волна ' + e.n, '#ffb09a'); snd('enemy', 0.8, 0, 0.6); shake = 0.6; break;
      case 'circle': big('Окружают!', '#ff8f78'); snd('enemy', 0.9, 0, 0.8); shake = 0.8; U.bark('twin', 'circle', 'hero'); break;
      case 'aim': snd('enemy', 0.5, 0.2, 0.7); break;
      case 'dash': shake = Math.min(1, shake + 0.4); break;
      case 'crash': shake = 1; snd('block', 0.9, 0, 0.7); puff(e.x, 1.2, e.z, [0.7, 0.55, 0.35], 14, 5); U.bark('orc', 'crash', S.E.find((q) => q.st === 'stun')); break;
      case 'super': U.used(e.k); shake = 1; flashL = 1; big(H.SUPERS[e.k].name, e.k === 'glacier' ? '#c8f3ff' : '#ffe184'); snd(e.k === 'glacier' ? 'ice' : 'lightning', 1, 0, 0.7); if (e.k === 'glacier') { for (let i = 0; i < 2; i++) rings.push({ x: e.x, z: e.z, r: 10 + i * 8, c: [0.2, 0.4, 0.55], t: 0, d: 0.5 + i * 0.15 }); puff(e.x, 1, e.z, [1, 1, 1], 60, 16, 'shard'); } break;
      case 'heal': snd('heal', 0.5); break;
      case 'horn': big('Идёт вожак', '#ffb09a'); snd('enemy', 0.8, 0, 0.7); setTimeout(() => U.bark('orc', 'brute', S.E.find((q) => q.type === 'brute')), 1800); break;
      case 'chief': big('Командир дозора', '#ffb09a'); shake = 1; snd('enemy', 1, 0, 0.6); setTimeout(() => U.bark('orc', 'brute', S.chief), 1500); break;
      case 'boss': track('finale'); big('Орочий шаман', '#c5ff7a'); shake = 1; snd('enemy', 1, 0, 0.55); break;
      case 'flee': shake = 1; flashL = 0.5; snd('enemy', 0.8, 0, 0.7); big('Шаман уходит в дым', '#c5ff7a'); for (let i = 0; i < 5; i++) puff(e.x + (Math.random() - 0.5) * 2, 0.6 + i * 0.7, e.z, [0.45, 0.5, 0.42], 16, 4); break;
      case 'breath': nums.push({ x: e.x, y: 5.6, z: e.z, n: 'Вдох!', t: 0, s: 30, c: '#c8f3ff' }); rings.push({ x: e.x, z: e.z, r: 4, c: [0.5, 0.9, 1], t: 0, d: 1.1 }); U.bark('twin', 'breath', S.act === 'krista' ? 'hero' : 'mate'); break;
      case 'cast': if (S.tale) U.bark('orc', 'shaman', S.boss); rings.push({ x: e.x, z: e.z, r: 3, c: [0.6, 1, 0.2], t: 0, d: 0.35 }); break;
      case 'level': snd('up', 0.6); break;
      case 'done': setTimeout(end, S.done === 'win' ? 1100 : 700); slow = 0.7; snd(S.done, 0.8, 0); break;
    }
  }
  let WAIT = null, OPEN = null, HOLD = 0, CALM = 0, /* HOLD — пауза между окнами, CALM — сколько ещё после каравана держать эти паузы */ GP = 0, GT = 0, orcT = 9;
  const setMode = (m) => { mode = m; if (m === 'pause' || m === 'end' || m === 'menu') hush(); document.body.classList.toggle('fight', m !== 'menu'); };
  function start(sup, boost, tale) { S = H.create((Date.now() & 0xffffff) + 1, tale); S.sup = sup; if (Q.has('van') && !tale) S.vanT = 3; if (boost) H.boost(S); cam.tx = cam.tz = undefined; OPEN = WAIT = null; HOLD = CALM = 0; for (const a of [parts, bolts, nums, dead, rings, flares, scorch, flying]) a.length = 0; gAt = -1; jawK = pulse = 0; inp.fire = false; inp.ax = inp.az = undefined; ptr = null; resize(); inp.swap = inp.sup = false; U.clear(); track('battle'); setMode('play'); if (boost) U.say('Усиление работает: три улучшения и дальний магнит'); }
  // «Песнь» открывает эту страницу во фрейме с ?tale и ждёт HORDE_TALE: start({ sfx, done(side, итог), ...правила tale из core.js })
  const tale = { ready: false, failed: false, start(o) { VOL = o.sfx ?? 1; VOV = o.voice ?? 1; onDuck = o.duck || null; U.tale({ fire: !!o.fire, scene: o.scene, done: (side, s) => o.done(side, { kills: s.kills, best: s.best, time: s.t, forest: Math.round(H.forest(s) * 100), way: s.run ? Math.round(s.run.k * 100) : 0 }) }); audio(); const { done, sfx, voice: _v, duck: _d, ...rules } = o; start(null, false, rules); U.clear(0); focus(); /* в сюжете первые фразы назначены по времени, паузу в начале не держим */ if (o.scene === 'run') { big('Беги!', '#ff8f78'); U.runTip(); setTimeout(() => U.bark('orc', 'giant', 'giant'), 2600); setTimeout(() => U.bark('twin', S.act === 'lars' ? 'runLars' : 'runKrista', 'mate'), 5200); }
    if (o.scene === 'trap') { U.trapTip(); setTimeout(() => U.bark('twin', S.act === 'lars' ? 'trapLars' : 'trapKrista', 'hero'), 700); setTimeout(() => U.bark('orc', 'trapOrc', S.E[0]), 3200); } if (o.fire) { if (o.duo) big('Вместе!', '#c8f3ff'); setTimeout(() => U.bark('twin', 'after', 'mate'), 1500); } } };
  function end() { if (S.done === 'win') U.result(S); else if (S.done) U.lose(S); }
  const pause = () => mode === 'play' && U.pause();
  /** Где над головой повесить облачко: hero, mate или конкретный орк */
  function head(w, gone) { if (w === 'giant') { if (!S.run) return null; const q = px(pr(S.run.g.x, GS * 0.98, S.run.g.z)); return [Math.max(130, Math.min(W - 130, q[0])), Math.max(HT * 0.24, q[1])]; } const o = w === 'hero' ? S.hero : w === 'mate' ? S.mate : w; if (!o || (w === o && !gone && !S.E.includes(o))) return null; const p = pr(o.x, w === o ? o.size : 2.7, o.z); if (Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.9) return null; const q = px(p); return [Math.max(130, Math.min(W - 130, q[0])), q[1] - 8]; }
  U.init({ voice, busy: () => !!vsrc || mode !== 'play', get S() { return S; }, mode: setMode, start, snd, audio, head, after: () => { on(S.ev); S.ev = []; } });

  // ---------- управление ----------
  const keys = new Set(), inp = { x: 0, z: 0, swap: false, sup: false }, doSwap = () => { if (mode === 'tut') { U.taught(); setMode('play'); } if (mode === 'play') inp.swap = true; }; let joy = null, ptr = null; const joyless = matchMedia('(pointer: coarse)').matches; // на телефоне прицел виден, только пока палец на экране
  /** Точка земли под пальцем или мышью: сюда бьёт близнец у капкана (на высоте груди, чтобы попадать в самого орка) */
  function aimAt(e) { const X = (e.clientX / W * 2 - 1) * W / HT / F, Y = (1 - e.clientY / HT * 2) / F, k = (1 - cam.y) / Math.min(-0.05, Y * CS - SN); inp.ax = cam.x + X * k; inp.az = cam.z + (-Y * SN - CS) * k; }
  addEventListener('keydown', (e) => { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && mode === 'play') e.preventDefault(); if (e.repeat) return; keys.add(e.code);
    if (e.code === 'Space' && mode === 'tut') { e.preventDefault(); return doSwap(); }
    if (mode === 'play') { if (e.code === 'Space' || (S.run && (e.code === 'ArrowUp' || e.code === 'KeyW'))) inp.swap = true; if (e.code === 'KeyE') inp.sup = true; if (e.code === 'Escape' || e.code === 'KeyP') pause(); } else if (mode === 'cards' && /^Digit[123]$/.test(e.code)) U.pick(+e.code[5] - 1); else if (mode === 'pause' && e.code === 'Escape') U.resume();
    if (e.code === 'KeyM') { mute = !mute; if (mute) hush(); if (mus) mus.muted = mute; } });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (!Q.has('bot')) pause(); }); document.addEventListener('visibilitychange', () => document.hidden && !Q.has('bot') && pause());
  $('#swap').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); doSwap(); });
  $('#sup').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (mode === 'play') inp.sup = true; }); $('#pause').onclick = (e) => { e.currentTarget.blur(); pause(); };
  cv.addEventListener('pointerdown', (e) => { if (mode !== 'play') return; if (S.trap) { ptr = e.pointerId; return aimAt(e); } joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; const j = $('#joy'); j.style.cssText = `display:block;left:${e.clientX - 55}px;top:${e.clientY - 55}px`; });
  addEventListener('pointermove', (e) => { if (S.trap && (ptr === null ? e.pointerType === 'mouse' : e.pointerId === ptr)) aimAt(e); if (!joy || e.pointerId !== joy.id) return; let dx = (e.clientX - joy.x) / 50, dy = (e.clientY - joy.y) / 50; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy.dx = dx; joy.dy = dy; if (S.run) { if (dy < -0.75 && !joy.up) { joy.up = true; inp.swap = true; } else if (dy > -0.35) joy.up = false; } $('#joy i').style.transform = `translate(${dx * 40}px,${dy * 40}px)`; });
  const up = (e) => { if (e.pointerId === ptr) ptr = null; if (joy && e.pointerId === joy.id) { joy = null; $('#joy').style.display = 'none'; $('#joy i').style.transform = ''; } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  function read() { const k = (...a) => a.some((c) => keys.has(c)); inp.x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0); inp.z = (k('KeyS', 'ArrowDown') ? 1 : 0) - (k('KeyW', 'ArrowUp') ? 1 : 0); if (joy) { inp.x = joy.dx; inp.z = joy.dy; }
    if (!S.trap) return; inp.fire = ptr !== null; const l = Math.hypot(inp.x, inp.z); if (!l) return;
    // клавиши: бьём ближайшего орка в этой стороне
    const h = S.hero, a = Math.atan2(inp.z, inp.x); let t = null, m = H.TRAP.R + 0.5; for (const e of S.E) { const d = Math.hypot(e.x - h.x, e.z - h.z), q = Math.atan2(e.z - h.z, e.x - h.x) - a; if (d < m && Math.cos(q) > 0.8) { m = d; t = e; } } inp.ax = t ? t.x : h.x + inp.x / l * 5; inp.az = t ? t.z : h.z + inp.z / l * 5; inp.fire = true; }

  let last = 0; const FP = Q.has('fps') ? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'fps' })) : null, FT = []; if (FP) FP.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;font:700 14px monospace;color:#fff;background:#000a;padding:4px 8px;border-radius:6px;pointer-events:none';
  const meter = (raw) => { FT.push(raw * 1000); if (FT.length < 90) return; const s = [...FT].sort((a, b) => a - b), m = FT.reduce((a, b) => a + b) / FT.length; FT.length = 0; FP.textContent = Math.round(1000 / m) + ' к/с · худший кадр ' + Math.round(s[88]) + ' мс · чёткость ' + DPR.toFixed(2) + ' · орков ' + S.E.length; };
  function frame(ts) {
    requestAnimationFrame(frame); const raw = (ts - last) / 1000 || 0, dt = Math.min(0.05, raw); last = ts; if (FP && raw) meter(raw);
    // медленная видеокарта: снижаем чёткость, а не скорость
    if (mode === 'play' && raw < 0.06 && document.hasFocus()) { slowN = raw > 0.021 ? slowN + 1 : Math.max(0, slowN - 0.5); if (slowN > 90 && maxDpr > 0.75) { maxDpr = Math.max(0.75, Math.min(maxDpr, devicePixelRatio || 1) - 0.35); slowN = 0; resize(); } }
    if (mode === 'play') {
      read(); slow = Math.max(0, slow - dt); const run = dt * (slow > 0 ? 0.25 : 1), n = Math.max(1, Math.ceil(run / (1 / 60) - 0.05));
      CALM -= dt; HOLD -= dt; if (WAIT) WAIT.t -= dt; const quiet = () => (WAIT ? WAIT.t > 0 : HOLD > 0), rest = () => { if (CALM > 0) HOLD = 4; };
      for (let i = 0; i < n && run > 0; i++) { on(H.step(S, inp, run / n)); inp.swap = inp.sup = false; if (S.done) break; if (quiet()) continue; if (WAIT) { const g = WAIT.got; WAIT = null; rest(); U.chest(g); break; } if (OPEN) { const g = OPEN; OPEN = null; rest(); U.chest(g); break; } if (S.pending > 0) { rest(); U.level(S); break; } if (U.tutor(S)) break; }
      if ((orcT -= dt) <= 0) { orcT = 7 + Math.random() * 6; if (S.run && !S.run.through) U.bark('orc', 'giant', 'giant'); const near = S.E.filter((e) => e.type !== 'boss' && !e.frozen && (e.x - S.hero.x) ** 2 + (e.z - S.hero.z) ** 2 < 90); if (near.length) U.bark('orc', 'orc', near[Math.floor(Math.random() * near.length)]); }
    }
    if (mode === 'play' || mode === 'menu') tickFx(dt);
    draw(mode === 'play' || mode === 'menu' ? dt : 0); U.hud(S, mode === 'play' ? dt : 0);
  }
  globalThis.HORDE_DEBUG = { get speaking() { return vsrc && vsrc.who + ': ' + vsrc.text; }, VBUF, draw, tickFx, look: LOOK, act: ACT, gait, zoom(d, f = 2.3) { DIST = d; F = f; }, get S() { return S; }, get mode() { return mode; }, get dpr() { return DPR; }, on, inp, U, setMode, /** Сколько миллисекунд занимает кадр вместе с видеокартой: node не нужен, работает и в свёрнутом окне */ bench(n = 30) { const b = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { draw(0.001); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); } return +((performance.now() - t) / n).toFixed(2); } };
  resize(); if (TALE) globalThis.HORDE_TALE = tale; loadArt().then(() => { if (TALE) { U.hide(); tale.ready = true; } else if (Q.has('bot')) U.menu(); else U.intro(); requestAnimationFrame(frame); }).catch((e) => { tale.failed = true; document.body.textContent = 'Не загрузилась графика: ' + e.message; throw e; });
})();
