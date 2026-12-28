// Прототип «Орда»: ядро без DOM — один и тот же код играет в браузере и в прогоне ботов (game/horde/sim.mjs).
// Правила мира: холод копится и замораживает; мокрый замерзает сразу; молния бьёт мокрых вдвое и проходит по воде;
// молния раскалывает замороженного, осколки ранят соседей и раскалывают других замороженных; лёд гасит огонь.
(function (root) {
  'use strict';
  const T = {
    grunt: { hp: 11, sp: 2.3, r: 0.55, dmg: 9, size: 2.5, xp: 1, spr: 'grunt' },
    runner: { hp: 7, sp: 3.9, r: 0.45, dmg: 7, size: 2.0, xp: 1, spr: 'rager' },
    thrower: { hp: 10, sp: 2.4, r: 0.45, dmg: 4, size: 2.15, xp: 2, spr: 'rager' },
    brute: { hp: 110, sp: 1.8, r: 0.95, dmg: 16, size: 4.0, xp: 8, spr: 'rager' },
    boss: { hp: 1000, sp: 1.6, r: 1.2, dmg: 20, size: 5.2, xp: 0, spr: 'shaman' },
  };
  const BOSS_AT = 180, SWAP_CD = 3.5, MAXE = 340, ARMY = 2850, COMBO = 30, BURN = 9;
  // Сложность одним местом. Первая минута спокойная, дальше растёт напор, а не живучесть: убивать орков должно быть приятно.
  // late — насколько близок конец забега: 0 до первой минуты, 1 к выходу шамана. HORDE_TUNE подменяет числа в прогоне ботов.
  const HARD = Object.assign({ hp: 0.2, dmg: 0.6, speed: 0.22, crowd: 0.35, brute: 7, circle: 12, boss: 1300, guard: 170, guardT: 0.2, forest: 16, spread: 0.85 }, root.HORDE_TUNE), FOREST = HARD.forest;
  // Караван: редкий гость, не больше одного за забег. chance — в какой доле забегов выезжает, from…to — в какую секунду.
  const VAN = Object.assign({ chance: 0.35, from: 45, to: 140, speed: 2.5, em: 15, guards: 6, L: 2.5, W: 1.6 }, root.HORDE_VAN);
  const late = (S) => Math.max(0, Math.min(1, (S.t - 60) / 120));
  const CARDS = {
    shards: { who: 'krista', max: 4, name: 'Ещё осколок', text: 'Криста бросает на один ледяной осколок больше.' },
    frost: { who: 'krista', max: 3, name: 'Крепкий мороз', text: 'Орки остаются во льду на секунду дольше.' },
    trail: { who: 'krista', max: 2, name: 'Ледяной след', text: 'За Кристой замерзает земля. Орки на льду вязнут.' },
    chain: { who: 'lars', max: 4, name: 'Длинная цепь', text: 'Молния Ларса перескакивает ещё на двух орков.' },
    storm: { who: 'lars', max: 3, name: 'Гроза', text: 'Молнии сами бьют с неба по толпе.' },
    volt: { who: 'lars', max: 4, name: 'Тяжёлый разряд', text: 'Удары Ларса сильнее на треть.' },
    burst: { who: 'both', max: 3, name: 'Острые осколки', text: 'Расколотый орк ранит соседей сильнее и дальше.' },
    twin: { who: 'both', max: 3, name: 'Плечом к плечу', text: 'Второй близнец атакует чаще.' },
    speed: { who: 'both', max: 3, name: 'Лёгкий шаг', text: 'Близнецы бегают быстрее.' },
    heal: { who: 'both', max: 99, name: 'Перевести дух', text: 'Вернуть 40 здоровья.' },
  };
  /** Суперумения: кнопка E, одно за забег */
  const SUPERS = {
    glacier: { name: 'Ледник', text: 'Стена льда проходит через всё поле и замораживает каждого орка.' },
    front: { name: 'Грозовой фронт', text: 'Десять секунд молнии бьют по всему полю.' },
    pair: { name: 'Вдвоём', text: 'Двенадцать секунд оба близнеца бьют в полную силу, а смена почти не перезаряжается.' },
  };
  function rng(a) { a = (a >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /** Расстояние до середины ближайшего ручья со знаком; вода — где модуль меньше 3. Та же формула — в шейдере земли. */
  let CLEAR = 0; // радиус поляны лагеря: внутри ни деревьев, ни ручья (сцена с капканом)
  let RUNW = false; // сцена погони: тропа вместо ручьёв
  /** Середина тропы на дальности z. Та же формула — в шейдере земли */
  const track = (z) => 3.2 * Math.sin(z * 0.045) + 1.7 * Math.sin(z * 0.021 + 1);
  function river(x, z) { if (CLEAR || RUNW) return 99; const v = z + 5 * Math.sin(x * 0.07) + 2.5 * Math.sin(x * 0.17 + 1) + 34; return v - Math.floor(v / 44) * 44 - 22; }
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, PROPS = new Map();
  /** Что растёт в клетке 5×5 м: одно и то же для правил и для картинки. r — радиус, сквозь который нельзя пройти */
  function prop(i, j) {
    const k = i * 100003 + j; if (PROPS.has(k)) return PROPS.get(k);
    const r = hash(i, j) * (RUNW ? 0.62 : 1), x = i * 5 + hash(j, i) * 4, z = j * 5 + hash(i + 9, j) * 4; let p = null;
    if (r <= 0.4 && Math.abs(river(x, z)) >= 4.4 && x * x + z * z > Math.max(14, CLEAR * CLEAR) && (!RUNW || Math.abs(x - track(z)) > 5.3)) {
      const kind = r < 0.145 ? 'pine' : r < 0.2 ? 'snag' : r < 0.26 ? 'rock' : 'fern', size = { pine: 6.6, snag: 5.4, rock: 1.7, fern: 1.9 }[kind] * (0.85 + hash(i, j + 5) * 0.3);
      p = { k, kind, x, z, size, turn: hash(i + 3, j + 7), r: { pine: 0.11, snag: 0.1, rock: 0.55, fern: 0 }[kind] * size };
    }
    if (PROPS.size > 20000) PROPS.clear(); PROPS.set(k, p); return p;
  }
  /** Выталкивает из деревьев и камней и подкручивает вбок, чтобы толпа обтекала их, а не упиралась */
  function collide(S, o, r, side) {
    let hit = false;
    const ci = Math.floor(o.x / 5), cj = Math.floor(o.z / 5);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const p = prop(i, j); if (!p || !p.r || S.trees.get(p.k)?.burnt) continue;
      const dx = o.x - p.x, dz = o.z - p.z, R = p.r + r, q = dx * dx + dz * dz; if (q >= R * R || q < 1e-6) continue;
      const d = Math.sqrt(q), f = (R - d) / d; o.x += dx * f - dz / d * side; o.z += dz * f + dx / d * side; hit = true;
    }
    return hit;
  }
  const onIce = (S, x, z) => S.ice.some((i) => (i.x - x) ** 2 + (i.z - z) ** 2 < i.r * i.r);
  const inWater = (S, x, z) => Math.abs(river(x, z)) < 3 && !onIce(S, x, z);

  /** Сюжетный забег: короче, без изумрудов; в конце выходит главный враг, победа — когда у него кончилось здоровье.
   *  tale: { time — секунда его выхода, who — кто начинает, chief — его здоровье, ease — множитель урона по близнецам }.
   *  fire: лес уже горит, а главный враг — шаман; он не гибнет, а уходит в дым. Решения из сюжета: blaze — деревьев горит больше,
   *  first — шаман ранен и не сразу колдует, together — второй близнец бьёт чаще, duo — 12 секунд оба бьют в полную силу,
   *  scene: 'run' — погоня, time — сколько секунд до расщелины (см. runStep),
   *  scene: 'trap' — Ларс в капкане посреди лагеря, time — сколько секунд ломают замок (см. trapStep).
   *  song — после каждого заклинания шаман вдыхает и получает двойной урон, strong — у ведущего уже есть улучшение. */
  function create(seed = 1, tale = null) {
    { const c = tale?.scene === 'trap' ? 15 : 0, w = tale?.scene === 'run'; if (c !== CLEAR || w !== RUNW) { CLEAR = c; RUNW = w; PROPS.clear(); } }
    const S = { rnd: rng(seed), t: 0, hero: { x: 0, z: 0, hp: 100, max: 100, face: 1, move: 0 }, mate: { x: -1.6, z: 0.8, face: 1, move: 0 }, act: 'krista', swapT: 0, hurtT: 0,
      E: [], shots: [], fire: [], gems: [], ice: [], burn: [], up: {}, lv: 1, xp: 0, need: 6, kills: 0, shatters: 0, best: 0, spawnT: 0, bruteT: 45, atk: { krista: 0.3, lars: 0.6 }, stormT: 2, trailT: 0,
      chests: [], axes: [], lanes: [], chestT: 14, circleT: 38, wave: 1, streak: 0, streakT: 0, em: 0, sup: null, frontT: 0, pairT: 0, tickT: 0, mag: 3.6, revived: 0, van: null, vanT: Infinity, vans: 0, trees: new Map(), fires: [], burnt: 0, saved: 0, wind: 0.6, boss: null, pending: 0, done: null, ev: [], id: 1, tale: null, chief: null };
    if (!tale && S.rnd() < VAN.chance) S.vanT = VAN.from + S.rnd() * (VAN.to - VAN.from);
    if (tale) { S.tale = { time: 60, who: 'krista', chief: 520, ease: 0.6, ...tale }; S.act = S.tale.who; S.need = 4; S.bruteT = S.circleT = Infinity; S.chestT = 20; S.ringAt = S.tale.time * 0.6; if (S.tale.fire) setScene(S); if (S.tale.scene === 'trap') setTrap(S); if (S.tale.scene === 'run') setRun(S); }
    return S;
  }
  // ---------- погоня ----------
  // Близнецы бегут по тропе от великана. Препятствия стоят рядами, в каждом ряду есть проход; поперечные стволы и пни перепрыгивают.
  // Споткнулся — великан ближе; бежишь чисто — отрываешься. Добежал до расщелины — он в ней застрял, победа. Догнал — поражение.
  const RUN = Object.assign({ w: 3.7, v0: 8.4, v1: 10.6, side: 8, gap: 8.6, grab: 2.2, back: 0.3, trip: 0.52, slow: 0.72, step0: 13, step1: 9, fill: 0.28, more: 0.3, rock0: 5.2, rock1: 3.1 }, (root.HORDE_TUNE || {}).run);
  const OBS = { snag: { r: 0.42, low: 0 }, rock: { r: 0.62, low: 0 }, stump: { r: 0.5, low: 1 }, log: { r: 99, low: 1 } };
  function setRun(S) {
    S.run = { L: S.tale.time * (RUN.v0 + RUN.v1) / 2, k: 0, u: 0, gap: RUN.gap, slow: 0, buf: 0, vy: 0, mu: 1.6, mvy: 0, safe: 2, row: 0, next: 17, obs: [], rocks: [], rockT: 6, hits: 0, through: false, stuck: 0, g: { x: track(-RUN.gap), z: -RUN.gap } };
    Object.assign(S.hero, { x: track(0), z: 0, y: 0, move: 1 }); Object.assign(S.mate, { x: track(-0.9) + 1.6, z: -0.9, y: 0, move: 1 }); S.chestT = S.bruteT = S.circleT = Infinity; S.ringAt = 0;
  }
  function row(S) {
    const R = S.run, z = R.next, add = (kind, u) => R.obs.push({ kind, u, x: track(z) + u, z, ...OBS[kind], turn: S.rnd() }); R.row++; R.next += RUN.step0 + (RUN.step1 - RUN.step0) * R.k;
    if (R.row % 4 === 3 || (R.k > 0.45 && S.rnd() < 0.12)) return add('log', 0);
    R.safe = Math.max(0, Math.min(4, R.safe + Math.floor(S.rnd() * 3) - 1)); let n = 0;
    for (let i = 0; i < 5; i++) { if (i === R.safe || S.rnd() > RUN.fill + RUN.more * R.k) continue; const q = S.rnd(); add(q < 0.36 ? 'snag' : q < 0.7 ? 'rock' : 'stump', (i - 2) * 1.7); n++; }
    if (!n) add('rock', (R.safe > 2 ? R.safe - 3 : R.safe - 1) * 1.7);
  }
  function trip(S, x, z) { if (S.hurtT > 0) return; const R = S.run; S.hurtT = 1; R.slow = RUN.slow; R.hits++; S.ev.push({ t: 'trip', x, z }); }
  function runStep(S, inp, dt) {
    const R = S.run, h = S.hero, m = S.mate, g = R.g, v = RUN.v0 + (RUN.v1 - RUN.v0) * R.k, sp = v * (R.slow > 0 ? RUN.trip : 1), end = R.L - h.z;
    R.slow = Math.max(0, R.slow - dt); h.z += sp * dt * (R.stuck ? Math.max(0, 1 - R.stuck * 2.2) : 1); R.k = Math.min(1, h.z / R.L); while (R.next < h.z + 55 && R.next < R.L - 13) row(S);
    const w = end < 15 ? Math.max(0.55, RUN.w * Math.max(0, end - 2) / 13) : RUN.w; R.u = Math.max(-w, Math.min(w, R.u + inp.x * RUN.side * dt)); h.x = track(h.z) + R.u;
    // прыжок: нажатие чуть раньше приземления не пропадает
    R.buf = inp.swap ? 0.15 : Math.max(0, R.buf - dt); if (R.buf > 0 && !h.y) { R.buf = 0; R.vy = 6.7; h.y = 0.01; S.ev.push({ t: 'jump', x: h.x, z: h.z }); }
    if (h.y) { R.vy -= 20 * dt; h.y += R.vy * dt; if (h.y <= 0) { h.y = 0; S.ev.push({ t: 'land', x: h.x, z: h.z }); } }
    for (const o of R.obs) { if (o.hit || Math.abs(h.z - o.z) > 0.5 || Math.abs(R.u - o.u) > o.r + 0.28 || (o.low && h.y > 0.45)) continue; o.hit = true; trip(S, h.x, o.z); }
    // второй близнец сам находит проход рядом с ведущим
    m.z += (h.z - 0.9 - m.z) * Math.min(1, dt * 6); const free = (u) => Math.abs(u) <= Math.max(w, 0.6) + 0.5 && !R.obs.some((o) => !o.low && o.z > m.z - 0.4 && o.z < m.z + 7 && Math.abs(o.u - u) < o.r + 0.5);
    const want = [1.6, -1.6, 2.6, -2.6, 0.7, -0.7].map((d) => R.u + d).filter(free).sort((a, b) => Math.abs(a - R.mu) - Math.abs(b - R.mu))[0] ?? R.u; R.mu += Math.max(-9 * dt, Math.min(9 * dt, want - R.mu)); m.x = track(m.z) + R.mu;
    if (!m.y && R.obs.some((o) => o.low && o.z > m.z && o.z < m.z + 1.9 && Math.abs(o.u - R.mu) < o.r + 0.5)) { R.mvy = 6.7; m.y = 0.01; } if (m.y) { R.mvy -= 20 * dt; m.y = Math.max(0, m.y + R.mvy * dt); }
    // великан
    if (!R.through) { R.gap = Math.min(RUN.gap, R.gap + (sp - v) * dt + (R.slow ? 0 : RUN.back * dt)); if (S.t < 9) R.gap = Math.max(R.gap, 4.5); g.z = h.z - R.gap; if (end <= 0) R.through = true; if (R.gap <= RUN.grab) { S.done = 'lose'; S.ev.push({ t: 'grab', x: h.x, z: h.z }, { t: 'done' }); return; } }
    else if (!R.stuck) { g.z = Math.min(R.L - 1.1, g.z + v * 1.15 * dt); if (g.z >= R.L - 1.11) { R.stuck = 0.001; S.ev.push({ t: 'gate', x: g.x, z: R.L }); } }
    else if ((R.stuck += dt) > 2.3) { S.done = 'win'; S.ev.push({ t: 'done' }); return; }
    if (!R.stuck) g.x += (track(g.z) + R.u * 0.45 - g.x) * Math.min(1, dt * 3);
    if (!R.through && (R.rockT -= dt) <= 0 && end > 28) { R.rockT = RUN.rock0 + (RUN.rock1 - RUN.rock0) * R.k; const t = 1.3, z = h.z + v * t; R.rocks.push({ u: R.u, x: track(z) + R.u, z, t, max: t }); S.ev.push({ t: 'fling' }); }
    for (const q of R.rocks) if ((q.t -= dt) <= 0) { S.ev.push({ t: 'boom', x: q.x, z: q.z }); if (Math.abs(q.z - h.z) < 1.25 && Math.abs(q.u - R.u) < 1.15) trip(S, q.x, q.z); } R.rocks = R.rocks.filter((q) => q.t > 0);
    // всё, что великан задел, разлетается
    R.obs = R.obs.filter((o) => { if (o.z > g.z + 1.4) return true; S.ev.push({ t: 'smash', x: o.x, z: o.z, big: o.kind !== 'stump' }); return false; });
    const ci = Math.floor(g.x / 5), cj = Math.floor(g.z / 5); if (!R.stuck) for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 1; j <= cj; j++) { const p = prop(i, j); if (!p || p.size < 4 || S.trees.get(p.k) || p.z > g.z + 1 || Math.abs(p.x - g.x) > 7) continue; S.trees.set(p.k, { gone: true }); S.ev.push({ t: 'smash', x: p.x, z: p.z, big: true, tree: true }); }
  }
  // ---------- капкан ----------
  // Ларс сидит в капкане посреди лагеря и не может сойти с места. Орки лезут в четыре пролома частокола. Ведущий бьёт туда, куда показал игрок,
  // убитые копят разряд по всему кругу, а Криста тем временем ломает замок. Замок сломан — победа.
  const TRAP = Object.assign({ R: 7.4, gates: [-1.95, -0.35, 1.2, 2.85], rate: 0.27, dmg: 13, need: 14, hold: 0.9, gap: 2.1, crowd: 3.2, grow: 5.5 }, (root.HORDE_TUNE || {}).trap);
  function setTrap(S) {
    S.trap = { k: 0, stop: 0, charge: 0, free: false, spawnT: 1.2, big: 0.5, gate: -1, tap: 0.5 }; S.ringAt = 0; S.chestT = S.bruteT = S.circleT = Infinity;
    const L = { x: 0, z: 0 }, K = { x: 1.35, z: 0.55 }, [h, m] = S.act === 'lars' ? [L, K] : [K, L]; Object.assign(S.hero, h); Object.assign(S.mate, m); S.atk.krista = S.atk.lars = 0.4;
  }
  /** Молния Ларса: бьёт ближайшего к точке прицела орка внутри круга и перескакивает на соседей; мимо — уходит в землю */
  function strike(S, x, z) {
    const h = S.hero, d = Math.hypot(x - h.x, z - h.z) || 1, k = Math.min(1, TRAP.R / d); x = h.x + (x - h.x) * k; z = h.z + (z - h.z) * k;
    let cur = near(S, x, z, 1.9, 99).find((e) => Math.hypot(e.x - h.x, e.z - h.z) < TRAP.R + e.r); const pts = [[h.x, 1.6, h.z]], seen = new Set(), hits = [];
    if (!cur) { S.ev.push({ t: 'bolt', pts: [...pts, [x, 0.05, z]], ground: true, main: true }); return; }
    for (let j = 0; cur && j < 4; j++) { seen.add(cur); hits.push(cur); pts.push([cur.x, cur.size * 0.5, cur.z]); cur = near(S, cur.x, cur.z, 2.6, 1, seen)[0]; }
    S.ev.push({ t: 'bolt', pts, main: true }); hits.forEach((e, i) => zap(S, e, TRAP.dmg * Math.pow(0.7, i)));
  }
  function fan(S, x, z) {
    const h = S.hero, a = Math.atan2(z - h.z, x - h.x); for (let i = -1; i < 2; i++) S.shots.push({ x: h.x, z: h.z, vx: Math.cos(a + i * 0.17) * 17, vz: Math.sin(a + i * 0.17) * 17, life: 0.5, pierce: 3, hit: new Set() });
    S.ev.push({ t: 'throw', x: h.x, z: h.z });
  }
  /** Разряд по всему кругу: у Ларса — молнии, у Кристы — мороз */
  function burst(S) {
    const T0 = S.trap, h = S.hero; if (T0.charge < 1 || S.done) return false; T0.charge = 0; const all = near(S, h.x, h.z, TRAP.R + 0.6, 400); S.hurtT = Math.max(S.hurtT, 0.9);
    if (S.act === 'lars') { S.ev.push({ t: 'burst', x: h.x, z: h.z, r: TRAP.R }); all.forEach((e) => zap(S, e, 60)); }
    else { S.ev.push({ t: 'nova', x: h.x, z: h.z, r: TRAP.R }); addIce(S, h.x, h.z, TRAP.R - 0.5, 5); all.forEach((e) => { hurt(S, e, 6, 'ice'); if (e.hp > 0) freeze(S, e, 4.5); }); }
    T0.charge = 0; return true; // убитые самим разрядом новый не копят
  }
  function trapStep(S, inp, dt) {
    const T0 = S.trap, h = S.hero, L = S.act === 'lars' ? h : S.mate, p = T0.k; if (inp.swap) burst(S);
    T0.stop = Math.max(0, T0.stop - dt); if (!T0.stop) T0.k = Math.min(1, T0.k + dt / S.tale.time);
    if ((T0.tap -= dt) <= 0) { T0.tap = T0.stop ? 0.4 : 0.85; if (!T0.stop) S.ev.push({ t: 'pry', x: L.x, z: L.z }); }
    for (const q of [0.33, 0.66]) if (p < q && T0.k >= q) S.ev.push({ t: 'notch', n: q });
    S.atk[S.act] = Math.max(0, S.atk[S.act] - dt);
    if (inp.fire && S.atk[S.act] <= 0) { if (S.act === 'lars') { S.atk.lars = TRAP.rate; strike(S, inp.ax, inp.az); } else { S.atk.krista = 0.4; fan(S, inp.ax, inp.az); } }
    // за Кристу Ларс отстреливается сам, но реже
    if (S.act === 'krista' && (S.atk.lars -= dt) <= 0) S.atk.lars = chain(S, L.x, L.z) ? 0.85 : 0.15;
    if (T0.k >= 1) { // замок сломан: всё накопленное уходит одним ударом
      T0.free = true; S.ev.push({ t: 'free', x: L.x, z: L.z }); for (const e of S.E) { S.ev.push({ t: 'sky', x: e.x, z: e.z }); hurt(S, e, 9999, 'zap'); } S.E = []; S.done = 'win'; S.ev.push({ t: 'done' }); return;
    }
    if ((T0.spawnT -= dt) <= 0) {
      const G = TRAP.gates; let g; do g = Math.floor(S.rnd() * G.length); while (g === T0.gate); T0.gate = g; T0.spawnT = TRAP.gap * (1 - 0.35 * T0.k);
      const n = Math.round(TRAP.crowd + TRAP.grow * T0.k), type = T0.k > 0.2 && S.rnd() < 0.35 ? 'runner' : 'grunt', put = (t, a, d) => { const e = spawn(S, t); e.x = Math.cos(a) * d; e.z = Math.sin(a) * d; return e; };
      for (let i = 0; i < n; i++) put(type, G[g] + (S.rnd() - 0.5) * 0.16, 15 + i * 0.5);
      if (T0.k > T0.big) { T0.big += 0.3; const e = put('brute', G[(g + 2) % 4], 16); e.hp = e.max = 150; e.stT = Infinity; S.ev.push({ t: 'horn' }); }
    }
    // частокол: через него идут только в проломы
    for (const e of S.E) { const r = Math.hypot(e.x, e.z); if (r < 10.4 || r > 13.6) continue; const a = Math.atan2(e.z, e.x); let b = 9; for (const g of TRAP.gates) { const d = Math.atan2(Math.sin(a - g), Math.cos(a - g)); if (Math.abs(d) < Math.abs(b)) b = d; } if (Math.abs(b) > 0.15) { const q = a - b + Math.sign(b) * 0.15; e.x = Math.cos(q) * r; e.z = Math.sin(q) * r; } }
  }
  function setScene(S) {
    const T0 = S.tale, dry = []; S.bruteT = T0.time * 0.45;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const p = prop(i, j), d = p ? Math.hypot(p.x, p.z) : 0; if (p && d > 5 && d < 17 && (p.kind === 'snag' || p.kind === 'pine')) dry.push(p); }
    for (let n = 3 + (T0.blaze || 0); n > 0 && dry.length; n--) light(S, dry.splice(Math.floor(S.rnd() * dry.length), 1)[0]);
    S.ev = []; if (T0.together) S.up.twin = 1; if (T0.duo) S.pairT = 12; if (T0.strong) S.up[T0.who === 'krista' ? 'shards' : 'volt'] = 1;
  }
  const lvl = (S, k) => S.up[k] || 0;
  // ---------- горящий лес ----------
  // Молния поджигает сухие деревья, огонь идёт по ветру на соседние. Лёд тушит всё, что задел. Сгоревшее дерево больше не преграда.
  const canBurn = (S, p) => { if (!p || (p.kind !== 'snag' && p.kind !== 'pine')) return false; const s = S.trees.get(p.k); return !s || s.wet < S.t; };
  function light(S, p) { const f = { p, t: 0, hit: 0.3, sp: 3 + S.rnd() * 2, on: true }; S.trees.set(p.k, f); S.fires.push(f); S.ev.push({ t: 'ignite', x: p.x, z: p.z, s: p.size }); }
  /** any — загорается любое дерево, иначе сухое, а ёлка только от удара почти в ствол */
  function ignite(S, x, z, r, any) {
    if ((S.tale && !S.tale.fire) || S.fires.length >= 14) return; const ci = Math.floor(x / 5), cj = Math.floor(z / 5);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const p = prop(i, j); if (!canBurn(S, p)) continue; const dry = any || p.kind === 'snag', q = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (q < (dry ? r : r * 0.4) ** 2 && (dry || S.rnd() < 0.2)) light(S, p);
    }
  }
  function douse(S, f) {
    if (!f.on) return; f.on = false; S.saved++; const { x, z, k, size } = f.p; S.trees.set(k, { wet: S.t + 10 }); S.gems.push({ x: x + 0.9, z: z + 0.9, v: 2, a: 0 }); S.ev.push({ t: 'douse', x, z, s: size });
    for (const e of S.E) if ((e.x - x) ** 2 + (e.z - z) ** 2 < 12) e.wet = Math.max(e.wet, 3); // пар: мокрые замерзают сразу
  }
  const douseNear = (S, x, z, r) => { for (const f of S.fires) if ((f.p.x - x) ** 2 + (f.p.z - z) ** 2 < (r + f.p.r) ** 2) douse(S, f); };
  function forestStep(S, dt) {
    const h = S.hero; S.wind += dt * 0.03;
    for (const f of S.fires.slice()) {
      if (!f.on) continue; const p = f.p, d = Math.hypot(p.x - h.x, p.z - h.z); f.t += dt;
      if (d > 30) { f.on = false; S.trees.delete(p.k); continue; } // далеко за экраном огонь гаснет сам и в счёт не идёт
      if (d < p.r + 2.2 && S.act === 'krista') { douse(S, f); continue; }
      if (d < p.r + 1.1) hitHero(S, 6);
      if ((f.hit -= dt) <= 0) { f.hit = 0.5; for (const e of S.E) if (e.hp > 0 && (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < (2.6 + e.r) ** 2) hurt(S, e, 4 + S.t / 20, 'burn'); }
      if ((f.sp -= dt) <= 0 && S.fires.length < 14) {
        f.sp = 3.5; let best = null, bd = 81; const ci = Math.floor(p.x / 5), cj = Math.floor(p.z / 5);
        for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) { const o = prop(i, j); if (o === p || !canBurn(S, o)) continue; const dx = o.x - p.x, dz = o.z - p.z, q = dx * dx + dz * dz; if (q < bd && (dx * Math.cos(S.wind) + dz * Math.sin(S.wind)) > 0.2 * Math.sqrt(q)) { bd = q; best = o; } }
        if (best && S.rnd() < HARD.spread) { light(S, best); S.ev.push({ t: 'spread', a: [p.x, p.z], b: [best.x, best.z] }); }
      }
      if (f.t > BURN) { f.on = false; S.trees.set(p.k, { burnt: true, at: S.t }); S.burnt++; S.ev.push({ t: 'burnt', x: p.x, z: p.z, s: p.size }); }
    }
    S.fires = S.fires.filter((f) => f.on);
  }
  /** Доля уцелевшего леса, 0…1 */
  const forest = (S) => Math.max(0, 1 - S.burnt / (S.tale?.forest || FOREST));
  function spawn(S, type, a = S.rnd() * 6.283, d = 17 + S.rnd() * 4) {
    const D = T[type], k = type === 'boss' ? HARD.boss / D.hp : (0.8 + S.t / 58) * (1 + HARD.hp * late(S));
    const e = { id: S.id++, type, x: S.hero.x + Math.cos(a) * d, z: S.hero.z + Math.sin(a) * d * 0.85, hp: D.hp * k, max: D.hp * k, r: D.r, size: D.size * (type === 'boss' ? 1 : 0.92 + S.rnd() * 0.16), sp: D.sp * (0.9 + S.rnd() * 0.2),
      chill: 0, frozen: 0, wet: 0, flash: 0, vx: 0, vz: 0, kx: 0, kz: 0, face: 1, ph: S.rnd() * 6.28, castT: 3, ringT: 6, aimT: 1.2 + S.rnd() * 2, st: '', stT: type === 'brute' ? 2.5 : 0 };
    S.E.push(e); return e;
  }
  /** Караван: телегу тянут двое. Заморозил тягача — встала, перебил обоих — осталась на месте, добычу можно забрать. Не успел — уехала. */
  function vanStart(S) {
    const h = S.hero; let best = null;
    for (let i = 0; i < 90; i++) { // из случайных дорог мимо героя берём ту, где меньше деревьев и воды
      const a = S.rnd() * 6.283, dx = Math.sin(a), dz = Math.cos(a), side = (S.rnd() < 0.5 ? -1 : 1) * (5 + S.rnd() * 2.5), x = h.x + dz * side - dx * 25, z = h.z - dx * side - dz * 25; let cost = 0;
      for (let q = 0; q < 54; q += 1.5) { const o = { x: x + dx * q, z: z + dz * q }; if (Math.abs(river(o.x, o.z)) < 3.4) cost += 0.4; if (collide(S, o, VAN.W + 0.4, 0)) cost += 4; }
      if (!best || cost < best.cost) best = { x, z, dx, dz, cost };
    }
    const v = S.van = { ...best, v: VAN.speed, roll: 0, t: 0, alarm: false, stop: false, pull: [] };
    const join = (f, r, pull) => { const e = spawn(S, 'grunt'); Object.assign(e, { van: v, f, s: r, pull, x: v.x + v.dx * f + v.dz * r, z: v.z + v.dz * f - v.dx * r }); if (pull) { e.hp = e.max *= 4; v.pull.push(e); } };
    join(3.9, -0.75, true); join(3.9, 0.75, true);
    [[1.6, -3], [1.6, 3], [-1.4, -3.1], [-1.4, 3.1], [-4.2, -1], [-4.2, 1]].slice(0, VAN.guards).forEach(([f, r]) => join(f, r, false));
    S.ev.push({ t: 'van', x: v.x, z: v.z });
  }
  /** Выталкивает из телеги; возвращает, насколько близко к её борту */
  function vanPush(v, o, r) {
    const x = o.x - v.x, z = o.z - v.z, f = x * v.dx + z * v.dz, s = x * v.dz - z * v.dx, a = VAN.L + r - Math.abs(f), b = VAN.W + r - Math.abs(s);
    if (a > 0 && b > 0) { const k = a < b ? [Math.sign(f) * a, 0] : [0, (Math.sign(s) || 1) * b]; o.x += v.dx * k[0] + v.dz * k[1]; o.z += v.dz * k[0] - v.dx * k[1]; }
    return Math.max(-a, -b);
  }
  function vanStep(S, dt) {
    if (!S.van) { if (S.t >= S.vanT && !S.boss) { S.vanT = Infinity; vanStart(S); } return; }
    const v = S.van, h = S.hero, P = v.pull.filter((e) => e.hp > 0), go = !P.length || P.some((e) => e.frozen > 0) ? 0 : VAN.speed * (P.length > 1 ? 1 : 0.55) * (v.alarm ? 1.2 : 1);
    v.t += dt; v.v += (go - v.v) * Math.min(1, dt * (go ? 2 : 6)); v.x += v.dx * v.v * dt; v.z += v.dz * v.v * dt; v.roll += v.v * dt; if (v.v > 0.1) collide(S, v, VAN.W, 0);
    const d = Math.hypot(v.x - h.x, v.z - h.z);
    if (!v.alarm && (d < 8 || S.E.some((e) => e.van === v && e.hp < e.max))) { v.alarm = true; S.ev.push({ t: 'vanAlarm' }); }
    if (v.stop) v.rest += dt; if (!P.length && !v.stop) { v.stop = true; v.rest = 0; S.ev.push({ t: 'vanStop', x: v.x, z: v.z }); }
    const gap = vanPush(v, h, 0.45); vanPush(v, S.mate, 0.4); for (const e of S.E) if (!e.pull) vanPush(v, e, e.r * 0.8);
    if (v.stop && v.rest > 0.7 && gap < 0.35) {
      S.van = null; S.vans++; const put = (o, i, n) => { const a = i / n * 6.283 + S.rnd(), r = 1.2 + S.rnd() * 1.8; S.gems.push({ x: v.x + Math.cos(a) * r, z: v.z + Math.sin(a) * r, ox: v.x, oz: v.z, w: 1.3 + i * 0.09, w0: 1.3 + i * 0.09, v: 0, a: 0, ...o }); };
      // добыча — фонтан изумрудов и одно улучшение из сундука; опыта нет, чтобы следом не сыпались окна уровней
      for (let i = 0; i < VAN.em; i++) put({ em: 1 }, i, VAN.em); put({ heal: 25 }, 0, 1); S.hurtT = Math.max(S.hurtT, 3.5);
      S.ev.push({ t: 'vanLoot', x: v.x, z: v.z, a: Math.atan2(v.dx, v.dz), got: openChest(S, 1) });
    } else if (d > 36) { S.van = null; if (!v.stop) S.ev.push({ t: 'vanGone' }); }
  }
  function near(S, x, z, range, n = 1, skip) {
    const o = [];
    for (const e of S.E) { if (e.hp <= 0 || (skip && skip.has(e))) continue; const d = (e.x - x) ** 2 + (e.z - z) ** 2; if (d < (range + e.r) ** 2) o.push([d, e]); }
    // шаман в пределах досягаемости — всегда первая цель, иначе свита закрывает его от всех ударов
    return o.sort((a, b) => (b[1].type === 'boss' || b[1] === S.chief) - (a[1].type === 'boss' || a[1] === S.chief) || a[0] - b[0]).slice(0, n).map((v) => v[1]);
  }
  function freeze(S, e, s) {
    if (e.type === 'boss') { e.chill = Math.min(3, e.chill + 1); e.slow = 1.2; return; }
    if (!e.frozen) S.ev.push({ t: 'freeze', x: e.x, z: e.z });
    e.frozen = Math.max(e.frozen, e.type === 'brute' ? s * 0.6 : s); e.chill = 0;
  }
  const frz = (S) => 2.6 + lvl(S, 'frost');
  function hurt(S, e, n, kind) {
    if (e.hp <= 0) return;
    if (e.open > 0) n *= 2; // шаман вдыхает: песня слабее
    e.hp -= n; e.flash = 0.12;
    S.ev.push({ t: 'hit', x: e.x, z: e.z, y: e.size, n: Math.round(n), kind });
    if (e.hp > 0) return;
    if (S.trap) S.trap.charge = Math.min(1, S.trap.charge + (e.type === 'brute' ? 5 : 1) / TRAP.need);
    S.kills++; S.ev.push(S.tale && e.type === 'boss' ? { t: 'flee', x: e.x, z: e.z } : { t: 'die', e, kind }); S.streak++; S.streakT = 2.4; S.swapT = Math.max(0, S.swapT - 0.015);
    if (S.streak % 100 === 0 || S.streak === 50) S.ev.push({ t: 'streak', n: S.streak });
    if (e.type === 'boss' || e === S.chief) { S.done = 'win'; S.ev.push({ t: 'done' }); return; }
    if (S.trap) return; // забег короткий: ни опыта, ни добычи
    S.gems.push({ x: e.x, z: e.z, v: T[e.type].xp, a: 0 });
    if (e.type === 'brute') { S.chests.push({ x: e.x, z: e.z, t: 0 }); S.gems.push({ x: e.x + 0.8, z: e.z, v: 0, heal: 18, a: 0 }); if (!S.tale) S.gems.push({ x: e.x - 0.8, z: e.z, v: 0, em: 5, a: 0 }); }
    else { const q = S.rnd(); if (q < 0.006 && !S.tale) S.gems.push({ x: e.x + 0.5, z: e.z, v: 0, em: 1, a: 0 }); else if (q < 0.0095) S.gems.push({ x: e.x + 0.5, z: e.z, v: 0, mag: true, a: 0 }); else if (q < 0.013) S.gems.push({ x: e.x + 0.5, z: e.z, v: 0, heal: 12, a: 0 }); }
  }
  /** Раскол: цепная реакция по соседним замороженным */
  function shatter(S, first, dmg) {
    const q = [first], seen = new Set(q), R = 2.7 + 0.5 * lvl(S, 'burst'), side = 13 * (1 + 0.45 * lvl(S, 'burst')) * (1 + S.t / 200);
    let n = 0;
    while (q.length && n < 80) {
      const e = q.shift(); n++; e.frozen = 0;
      S.ev.push({ t: 'shatter', x: e.x, z: e.z, s: e.size });
      hurt(S, e, dmg * 3, 'shatter');
      for (const o of S.E) {
        if (o === e || o.hp <= 0 || (o.x - e.x) ** 2 + (o.z - e.z) ** 2 > (R + o.r) ** 2) continue;
        if (o.frozen > 0) { if (!seen.has(o)) { seen.add(o); q.push(o); } } else hurt(S, o, o.type === 'boss' ? side * 0.3 : side, 'shard'); // иначе один большой раскол мгновенно убивает шамана
      }
    }
    S.shatters += n; S.best = Math.max(S.best, n);
    if (n >= 8) S.swapT = Math.max(0, S.swapT - Math.min(1.6, n * 0.06));
    if (n >= 5) S.ev.push({ t: 'combo', n, x: first.x, z: first.z });
  }
  function zap(S, e, dmg) {
    if (e.hp <= 0) return;
    ignite(S, e.x, e.z, 2.4);
    if (e.frozen > 0) return shatter(S, e, dmg);
    if (e.wet > 0) {
      hurt(S, e, dmg * 2, 'zap');
      let k = 0;
      for (const o of S.E) { if (o === e || o.hp <= 0 || !(o.wet > 0) || (o.x - e.x) ** 2 + (o.z - e.z) ** 2 > 42 || k++ > 14) continue; hurt(S, o, dmg, 'zap'); S.ev.push({ t: 'arc', a: [e.x, 0.15, e.z], b: [o.x, 0.15, o.z] }); }
    } else hurt(S, e, dmg, 'zap');
  }
  const larsDmg = (S) => 10 * (1 + 0.33 * lvl(S, 'volt'));
  function chain(S, x, z) {
    let jumps = 3 + 2 * lvl(S, 'chain'); const seen = new Set(); let cur = near(S, x, z, 9.5)[0];
    if (!cur) return false;
    const pts = [[x, 1.5, z]], hits = [];
    while (cur && jumps-- >= 0) { seen.add(cur); hits.push(cur); pts.push([cur.x, cur.size * 0.5, cur.z]); cur = near(S, cur.x, cur.z, 4.6, 1, seen)[0]; }
    S.ev.push({ t: 'bolt', pts });
    hits.forEach((e, i) => zap(S, e, larsDmg(S) * Math.pow(0.93, i)));
    return true;
  }
  function shards(S, x, z) {
    const n = 2 + lvl(S, 'shards'), tg = near(S, x, z, 11.5, n);
    if (!tg.length) return false;
    for (let i = 0; i < n; i++) {
      const e = tg[i % tg.length], a = Math.atan2(e.z - z, e.x - x) + (i >= tg.length ? (i - tg.length + 1) * 0.16 * (i % 2 ? 1 : -1) : 0);
      S.shots.push({ x, z, vx: Math.cos(a) * 15, vz: Math.sin(a) * 15, life: 0.95, pierce: 2, hit: new Set() });
    }
    S.ev.push({ t: 'throw', x, z });
    return true;
  }
  function addIce(S, x, z, r, life) { S.ice.push({ x, z, r, life, max: life }); if (S.ice.length > 24) S.ice.shift(); S.burn = S.burn.filter((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (r + b.r * 0.5) ** 2); douseNear(S, x, z, r); }
  function swap(S) {
    if (S.swapT > 0 || S.done) return false;
    const h = S.hero, m = S.mate;
    S.act = S.act === 'krista' ? 'lars' : 'krista'; S.swapT = S.pairT > 0 ? 0.7 : SWAP_CD;
    [h.x, m.x] = [m.x, h.x]; [h.z, m.z] = [m.z, h.z]; S.hurtT = Math.max(S.hurtT, 0.7);
    if (S.act === 'krista') {
      S.ev.push({ t: 'nova', x: h.x, z: h.z, r: 6 }); addIce(S, h.x, h.z, 5.4, 6);
      for (const e of near(S, h.x, h.z, 6, 400)) { hurt(S, e, 5, 'ice'); if (e.hp > 0) freeze(S, e, 4.6 + lvl(S, 'frost')); }
    } else {
      const all = near(S, h.x, h.z, 10, 400), pick = all.filter((e) => e.frozen > 0 || e.wet > 0).concat(all.filter((e) => !e.frozen && !e.wet).slice(0, 7));
      S.ev.push({ t: 'thunder', x: h.x, z: h.z });
      pick.forEach((e, i) => { if (e.hp <= 0) return; if (i < 14) S.ev.push({ t: 'sky', x: e.x, z: e.z }); zap(S, e, larsDmg(S) * 1.5); });
    }
    return true;
  }
  const random = (S, a) => a[Math.floor(S.rnd() * a.length)];
  /** Сундук из забега: одно, три или пять улучшений сразу */
  function openChest(S, only) {
    const q = S.rnd(), n = only || (q < 0.05 ? 5 : q < 0.24 ? 3 : 1), got = [];
    for (let i = 0; i < n; i++) { const k = Object.keys(CARDS).filter((c) => c !== 'heal' && lvl(S, c) < CARDS[c].max), c = k.length ? random(S, k) : 'heal'; if (c === 'heal') S.hero.hp = Math.min(S.hero.max, S.hero.hp + 40); else S.up[c] = lvl(S, c) + 1; got.push(c); }
    return got;
  }
  /** Усиление на забег: три улучшения и дальний магнит со старта */
  function boost(S) { S.mag = 6; const got = []; for (let i = 0; i < 3; i++) { const c = random(S, Object.keys(CARDS).filter((k) => k !== 'heal' && lvl(S, k) < CARDS[k].max)); S.up[c] = lvl(S, c) + 1; got.push(c); } return got; }
  function useSuper(S) {
    const k = S.sup, h = S.hero; if (!k || S.done) return false; S.sup = null; S.ev.push({ t: 'super', k, x: h.x, z: h.z });
    if (k === 'glacier') { for (const e of near(S, h.x, h.z, 26, 999)) { hurt(S, e, 8, 'ice'); if (e.hp > 0) freeze(S, e, 6); } addIce(S, h.x, h.z, 7, 8); for (let i = 0; i < 8; i++) addIce(S, h.x + Math.cos(i * 0.785) * 10, h.z + Math.sin(i * 0.785) * 8, 5.5, 7); S.swapT = 0; }
    else if (k === 'front') S.frontT = 10; else { S.pairT = 12; S.swapT = 0; }
    return true;
  }
  /** Продолжить с того же места: взрыв льда, больше половины здоровья, две с половиной секунды неуязвимости */
  function revive(S) {
    const h = S.hero; S.done = null; S.revived++; h.hp = 60; S.hurtT = 2.5; S.swapT = 0; S.fire = []; S.axes = []; S.lanes = []; S.burn = [];
    S.ev.push({ t: 'nova', x: h.x, z: h.z, r: 9 }); addIce(S, h.x, h.z, 7, 7);
    for (const e of near(S, h.x, h.z, 10, 999)) freeze(S, e, 5);
  }
  const stars = (S) => [S.done === 'win', S.done === 'win' && forest(S) >= 0.5, S.kills >= ARMY];
  function hitHero(S, n) {
    if (S.hurtT > 0 || S.done) return;
    const h = S.hero; n = Math.round(n * (S.tale ? S.tale.ease : 1 + HARD.dmg * late(S))); h.hp -= n; S.hurtT = 0.5; if (S.trap) S.trap.stop = TRAP.hold; S.ev.push({ t: 'hurt', n });
    if (h.hp <= 0) { h.hp = 0; S.done = 'lose'; S.ev.push({ t: 'done' }); }
  }
  /** Три карточки на выбор: только те, что ещё растут */
  function offer(S) {
    const k = Object.keys(CARDS).filter((c) => c !== 'heal' && lvl(S, c) < CARDS[c].max), out = [];
    while (out.length < 3 && k.length) out.push(k.splice(Math.floor(S.rnd() * k.length), 1)[0]);
    if (S.hero.hp < 45 || out.length < 3) out[Math.min(2, out.length)] = 'heal';
    return out;
  }
  function take(S, c) { if (c === 'heal') S.hero.hp = Math.min(S.hero.max, S.hero.hp + 40); else S.up[c] = lvl(S, c) + 1; S.pending--; }

  function step(S, inp, dt) {
    S.ev = [];
    if (S.done) return S.ev;
    S.t += dt; S.swapT = Math.max(0, S.swapT - dt); S.hurtT = Math.max(0, S.hurtT - dt);
    const h = S.hero, m = S.mate;
    if (S.run) { runStep(S, inp, dt); return S.ev; }
    if (S.trap) { trapStep(S, inp, dt); if (S.done) return S.ev; if ((S.streakT -= dt) <= 0) S.streak = 0; } else {
    // бег
    let l =Math.hypot(inp.x, inp.z); const k = l > 1 ? 1 / l : 1; l = Math.min(1, l);
    const sp = 5.1 * (1 + 0.1 * lvl(S, 'speed')) ;
    h.x += inp.x * k * sp * dt; h.z += inp.z * k * sp * dt; h.move = l; if (Math.abs(inp.x) > 0.1) h.face = Math.sign(inp.x);
    const mx = h.x - h.face * 1.7 - m.x, mz = h.z + 0.7 - m.z, md = Math.hypot(mx, mz), ms = Math.min(1, md / 1.5) * sp * 1.15;
    if (md > 0.15) { m.x += mx / md * ms * dt; m.z += mz / md * ms * dt; } m.move = Math.min(1, md); m.face = h.face;
    collide(S, h, 0.45, 0); collide(S, m, 0.4, 0.03);
    if (inp.swap) swap(S);
    if (inp.sup) useSuper(S);
    if ((S.streakT -= dt) <= 0) S.streak = 0;
    S.pairT = Math.max(0, S.pairT - dt);
    if (S.frontT > 0) { S.frontT -= dt; if ((S.tickT -= dt) <= 0) { S.tickT = 0.1; const p = near(S, h.x, h.z, 15, 200); if (p.length) { const e = random(S, p); S.ev.push({ t: 'sky', x: e.x, z: e.z }); zap(S, e, larsDmg(S) * 1.8); } } }
    // атаки: ведущий бьёт в полную силу, второй помогает
    for (const who of ['krista', 'lars']) {
      const p = who === S.act ? h : m, rate = who === S.act || S.pairT > 0 ? 1 : 0.38 + 0.2 * lvl(S, 'twin');
      S.atk[who] -= dt * rate;
      if (S.atk[who] <= 0) S.atk[who] = (who === 'krista' ? shards(S, p.x, p.z) : chain(S, p.x, p.z)) ? (who === 'krista' ? 0.72 : 0.95) : 0.12;
    }
    if (lvl(S, 'storm') && (S.stormT -= dt) <= 0) {
      S.stormT = 2.6 / lvl(S, 'storm'); const c = near(S, h.x, h.z, 12, 60);
      if (c.length) { const e = c[Math.floor(S.rnd() * c.length)]; S.ev.push({ t: 'sky', x: e.x, z: e.z }); zap(S, e, larsDmg(S) * 1.6); }
    }
    if (lvl(S, 'trail') && S.act === 'krista' && h.move > 0.3 && (S.trailT -= dt) <= 0) { S.trailT = 0.42; addIce(S, h.x, h.z, 1 + 0.5 * lvl(S, 'trail'), 3.2); }
    }
    // осколки
    for (const s of S.shots) {
      s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt; douseNear(S, s.x, s.z, 0.7);
      for (const e of S.E) {
        if (e.hp <= 0 || s.hit.has(e) || (e.x - s.x) ** 2 + (e.z - s.z) ** 2 > (e.r + 0.45) ** 2) continue;
        s.hit.add(e); hurt(S, e, 6, 'ice');
        if (e.hp > 0 && !e.frozen) { e.chill += 1; if (e.wet > 0 || e.chill >= 2) freeze(S, e, frz(S)); }
        if (inWater(S, e.x, e.z)) addIce(S, e.x, e.z, 1.9, 5);
        if (--s.pierce <= 0) { s.life = 0; break; }
      }
    }
    S.shots = S.shots.filter((s) => s.life > 0);
    // орда
    if (S.trap) { /* орков зовёт trapStep */ } else if (!S.boss) {
      if ((S.spawnT -= dt) <= 0) {
        // идут ватагами с одной стороны: толпу интереснее заморозить целиком
        const n = 4 + Math.floor(S.t / 25), a = S.rnd() * 6.283, r = S.rnd(), type = S.t > 50 && r < 0.13 && (!S.tale || S.tale.fire) ? 'thrower' : S.t > 25 && r < 0.38 ? 'runner' : 'grunt'; S.spawnT = n / ((3.6 + S.t * 0.09) * (1 + HARD.crowd * late(S)));
        for (let i = 0; i < (type === 'thrower' ? Math.min(5, 2 + S.t / 60) : n) && S.E.length < MAXE; i++) spawn(S, type, a + (S.rnd() - 0.5) * 0.55);
      }
      if ((S.bruteT -= dt) <= 0) { S.bruteT = 24 - HARD.brute * late(S); const a = S.rnd() * 6.28; spawn(S, 'brute', a); if (S.t > 120) spawn(S, 'brute', a + 2.4); for (let i = 0; i < 8; i++) spawn(S, 'grunt', a + (S.rnd() - 0.5) * 0.7); S.ev.push({ t: 'horn' }); }
      // окружение: кольцо с одной щелью
      if ((S.circleT -= dt) <= 0) { S.circleT = S.tale ? Infinity : 40 - HARD.circle * late(S); const n = Math.round(24 + S.t / 5), gap = S.rnd() * 6.283; for (let i = 0; i < n; i++) spawn(S, i % 6 === 5 ? 'runner' : 'grunt', gap + 0.55 + (6.283 - 1.1) * i / (n - 1), 12.5); S.ev.push({ t: 'circle', a: gap }); }
      if (S.tale) {
        if (S.ringAt && S.t >= S.ringAt) { S.ringAt = 0; S.circleT = 0; }
        if (S.tale.fire && S.t >= S.tale.time) {
          const c = S.boss = S.chief = spawn(S, 'boss', -1.57, 13); c.max = S.tale.chief; c.hp = c.max * (S.tale.first ? 0.85 : 1); if (S.tale.first) c.castT = 6; S.ev.push({ t: 'boss' });
          for (let i = 0; i < 2; i++) ignite(S, h.x + (S.rnd() - 0.5) * 18, h.z - 3 - S.rnd() * 9, 4, true);
        } else if (!S.chief && S.t >= S.tale.time) { const a = S.rnd() * 6.283, c = S.chief = spawn(S, 'brute', a, 13); c.hp = c.max = S.tale.chief; c.size *= 1.25; for (let i = 0; i < 8; i++) spawn(S, 'grunt', a + (S.rnd() - 0.5) * 0.7); S.ev.push({ t: 'chief' }); }
      } else if (S.t >= S.wave * 60 && S.t < BOSS_AT - 5) { S.wave++; S.ev.push({ t: 'wave', n: S.wave }); }
      if (!S.tale && S.t >= BOSS_AT) { S.boss = spawn(S, 'boss', -1.57, 13); S.ev.push({ t: 'boss' }); for (let i = 0; i < 3; i++) ignite(S, h.x + (S.rnd() - 0.5) * 18, h.z - 3 - S.rnd() * 9, 4, true); }
    } else if ((S.spawnT -= dt) <= 0) { S.spawnT = HARD.guardT; if (S.E.length < HARD.guard) { const r = S.rnd(); spawn(S, r < 0.08 ? 'thrower' : r < 0.36 ? 'runner' : 'grunt'); } }
    if ((S.chestT -= dt) <= 0 && S.chests.length < 2) { S.chestT = 48; for (let i = 0; i < 12; i++) { const a = S.rnd() * 6.283, x = h.x + Math.cos(a) * 14, z = h.z + Math.sin(a) * 12; if (inWater(S, x, z) || collide(S, { x, z }, 1.2, 0)) continue; S.chests.push({ x, z, t: 0 }); S.ev.push({ t: 'chestNear' }); break; } }
    for (const q of S.chests) { q.t += dt; if (q.t > 0.5 && (q.x - h.x) ** 2 + (q.z - h.z) ** 2 < 1.9) { q.got = true; S.ev.push({ t: 'chest', x: q.x, z: q.z, got: openChest(S) }); } }
    S.chests = S.chests.filter((q) => !q.got);
    vanStep(S, dt);
    const grid = new Map(), key = (x, z) => Math.floor(x / 1.3) * 4099 + Math.floor(z / 1.3);
    for (const e of S.E) { const c = key(e.x, e.z), g = grid.get(c); if (g) g.push(e); else grid.set(c, [e]); }
    for (const e of S.E) {
      e.flash = Math.max(0, e.flash - dt); e.wet = Math.max(0, e.wet - dt); if (e.slow > 0) e.slow -= dt;
      if (inWater(S, e.x, e.z)) e.wet = 2.5;
      if (e.frozen > 0) { e.frozen = Math.max(0, e.frozen - dt); continue; }
      const dx = h.x - e.x, dz = h.z - e.z, d = Math.hypot(dx, dz) || 1;
      if (e.van) {
        const v = e.van;
        if (v === S.van && (e.pull || !v.alarm)) { e.vx = v.dx * v.v; e.vz = v.dz * v.v; e.x = v.x + v.dx * e.f + v.dz * e.s; e.z = v.z + v.dz * e.f - v.dx * e.s; if (d < e.r + 0.75) hitHero(S, T[e.type].dmg); continue; }
        e.van = null; e.pull = false;
      }
      if (d > 30 && e.type !== 'boss' && e !== S.chief) { const a = S.rnd() * 6.28; e.x = h.x + Math.cos(a) * 18; e.z = h.z + Math.sin(a) * 16; continue; }
      // вожак: замах, рывок по отмеченной полосе; врезался в дерево — оглушён
      if (e.type === 'brute') {
        e.stT -= dt;
        if (e.st === 'aim') { if (e.stT <= 0) { e.st = 'dash'; e.stT = 0.8; S.ev.push({ t: 'dash', x: e.x, z: e.z }); } continue; }
        if (e.st === 'dash') {
          e.x += e.dx * 14.5 * dt; e.z += e.dz * 14.5 * dt; if (d < e.r + 0.9) hitHero(S, 22);
          if (collide(S, e, e.r * 0.6, 0)) { e.st = 'stun'; e.stT = 2.6; S.ev.push({ t: 'crash', x: e.x, z: e.z }); hurt(S, e, 30, 'shard'); } else if (e.stT <= 0) { e.st = ''; e.stT = 5; }
          continue;
        }
        if (e.st === 'stun') { if (e.stT <= 0) { e.st = ''; e.stT = 4; } continue; }
        if (e.stT <= 0 && d < 11 && d > 2.5) { e.st = 'aim'; e.stT = 0.95; e.dx = dx / d; e.dz = dz / d; S.lanes.push({ x: e.x, z: e.z, dx: e.dx, dz: e.dz, len: 12, w: 1.5, t: 0.95, max: 0.95, e }); S.ev.push({ t: 'aim', x: e.x, z: e.z }); continue; }
      }
      // метатель держит расстояние и бросает топор по отмеченной линии
      if (e.type === 'thrower' && d < 9) {
        e.aimT -= dt;
        if (e.aim) { if (e.aimT <= 0) { S.axes.push({ x: e.x, z: e.z, vx: e.aim[0] * 10.5, vz: e.aim[1] * 10.5, life: 1.5 }); e.aim = null; e.aimT = 3.2 + S.rnd(); } continue; }
        if (e.aimT <= 0) { e.aim = [dx / d, dz / d]; e.aimT = 0.75; S.lanes.push({ x: e.x, z: e.z, dx: dx / d, dz: dz / d, len: 13, w: 0.35, t: 0.75, max: 0.75, e }); continue; }
        if (d < 6.5) { e.vx = e.vz = 0; continue; }
      }
      const ice = onIce(S, e.x, e.z), v = (1 + S.t / 900 + HARD.speed * late(S)) * e.sp * (e.wet > 0 ? 0.75 : 1) * (ice ? 0.5 : 1) * (e.chill ? 0.75 : 1) * (e.slow > 0 ? 0.55 : 1), g = ice ? 2 : 9;
      e.vx += (dx / d * v - e.vx) * Math.min(1, g * dt); e.vz += (dz / d * v - e.vz) * Math.min(1, g * dt);
      const cx = Math.floor(e.x / 1.3), cz = Math.floor(e.z / 1.3); let px = 0, pz = 0;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const q = grid.get((cx + i) * 4099 + cz + j); if (q) for (const o of q) { if (o === e) continue; const ax = e.x - o.x, az = e.z - o.z, r = e.r + o.r, w = ax * ax + az * az; if (w < r * r && w > 1e-5) { const s = Math.sqrt(w), f = (r - s) / s * (o.r > e.r ? 0.8 : 0.4); px += ax * f; pz += az * f; } } }
      const stop = d < e.r + 0.55 ? 0 : 1;
      e.x += e.vx * dt * stop + Math.max(-0.12, Math.min(0.12, px * 0.5)); e.z += e.vz * dt * stop + Math.max(-0.12, Math.min(0.12, pz * 0.5));
      collide(S, e, e.r * 0.7, (e.id % 2 ? 1 : -1) * e.sp * dt * 0.8);
      if (Math.abs(dx) > 0.3) e.face = Math.sign(dx);
      if (d < e.r + 0.75) hitHero(S, T[e.type].dmg);
      if (e.type === 'boss') {
        e.open = Math.max(0, (e.open || 0) - dt);
        if ((e.castT -= dt) <= 0) { if (S.tale?.song) { e.open = 1.2; S.ev.push({ t: 'breath', x: e.x, z: e.z }); } const rage = e.hp < e.max / 2; e.castT = rage ? 2.1 : 2.9; const a = Math.atan2(dz, dx), n = rage ? 7 : 5; for (let i = 0; i < n; i++) { const q = a + (i - (n - 1) / 2) * 0.24; S.fire.push({ x: e.x, z: e.z, vx: Math.cos(q) * 6.4, vz: Math.sin(q) * 6.4, life: 3.2 }); } S.ev.push({ t: 'cast', x: e.x, z: e.z }); }
        if ((e.ringT -= dt) <= 0) { e.ringT = 5; for (let i = 0; i < 3; i++) S.burn.push({ x: h.x + (i ? (S.rnd() - 0.5) * 9 : 0), z: h.z + (i ? (S.rnd() - 0.5) * 9 : 0), r: 2.2, warn: 1.2, life: 5 }); }
      }
    }
    S.E = S.E.filter((e) => e.hp > 0);
    for (const l of S.lanes) { l.t -= dt; if (l.e.hp <= 0 || l.e.frozen > 0) { l.t = 0; l.e.st = ''; l.e.stT = 3; l.e.aim = null; } } S.lanes = S.lanes.filter((l) => l.t > 0);
    for (const f of S.axes) { f.x += f.vx * dt; f.z += f.vz * dt; f.life -= dt; if ((f.x - h.x) ** 2 + (f.z - h.z) ** 2 < 0.5) { f.life = 0; hitHero(S, 10); } }
    S.axes = S.axes.filter((f) => f.life > 0);
    for (const f of S.fire) { f.x += f.vx * dt; f.z += f.vz * dt; f.life -= dt; if (S.rnd() < dt * 5) ignite(S, f.x, f.z, 1.5, true); if ((f.x - h.x) ** 2 + (f.z - h.z) ** 2 < 0.55) { f.life = 0; hitHero(S, 13); } }
    S.fire = S.fire.filter((f) => f.life > 0);
    for (const b of S.burn) { if (b.warn > 0) b.warn -= dt; else { b.life -= dt; if ((b.x - h.x) ** 2 + (b.z - h.z) ** 2 < (b.r * 0.85) ** 2) hitHero(S, 9); } }
    S.burn = S.burn.filter((b) => b.life > 0);
    forestStep(S, dt);
    for (const i of S.ice) i.life -= dt; S.ice = S.ice.filter((i) => i.life > 0);
    for (const g of S.gems) {
      if (g.w > 0) { g.w -= dt; continue; } // ещё в воздухе
      const dx = h.x - g.x, dz = h.z - g.z, d = Math.hypot(dx, dz) || 1; if (d < S.mag || g.a) { g.a = Math.min(20, g.a + 34 * dt); g.x += dx / d * g.a * dt; g.z += dz / d * g.a * dt; }
      if (d < 0.7) { g.got = true; if (g.heal) { h.hp = Math.min(h.max, h.hp + g.heal); S.ev.push({ t: 'heal', n: g.heal }); } else if (g.em) { S.em += g.em; S.ev.push({ t: 'em', n: g.em }); } else if (g.mag) { for (const o of S.gems) o.a = Math.max(o.a, 5); S.ev.push({ t: 'magnet' }); } else { S.xp += g.v; S.ev.push({ t: 'gem' }); } }
    }
    S.gems = S.gems.filter((g) => !g.got); if (S.gems.length > 260) S.gems.splice(0, S.gems.length - 260);
    while (S.xp >= S.need) { S.xp -= S.need; S.lv++; S.need = Math.round(5 + S.lv * 4 + S.lv * S.lv * 0.6); S.pending++; S.ev.push({ t: 'level' }); }
    return S.ev;
  }
  root.Horde = { VAN, inWater, RUN, track, TRAP, T, CARDS, SUPERS, BOSS_AT, SWAP_CD, ARMY, COMBO, FOREST, BURN, forest, create, step, offer, take, river, spawn, prop, boost, revive, stars };
})(globalThis);
