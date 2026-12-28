// Прототип «Орда»: окна, кошелёк, сундуки, обучение и реплики. Рисование боя — в view.js, правила — в core.js.
// Изумруды учебные: настоящих платежей здесь нет.
(() => {
  const H = globalThis.Horde, $ = (q) => document.querySelector(q), NAME = { krista: 'Криста', lars: 'Ларс' }, COL = { krista: '#8fe0ff', lars: '#ffd76a', both: '#b9f0c4' };
  const PRICE = { super: 150, boost: 50, key: 60, revive: [40, 80] }, TOUCH = matchMedia('(pointer: coarse)').matches;
  /** Что лежит в ультрасундуке. Шансы показаны игроку до открытия. */
  const ULTRA = [{ p: 0.3, k: 'super', text: 'Суперумение навсегда' }, { p: 0.3, k: 'boost', text: 'Усиление на забег' }, { p: 0.4, k: 'em', n: 80, text: '80 изумрудов' }];
  const { SAY, WHO } = globalThis.HordeBarks;
  const KEY = 'horde.v1', M = Object.assign({ em: 500, keys: 0, own: {}, tried: {}, sup: 'glacier', boosts: 0, pity: 0, tut: 0, free: '', runs: 0, best: 0, stars: [0, 0, 0] }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
  if (!M.forest) { M.forest = 1; M.stars[1] = 0; } // вторая звезда теперь за лес, а не за раскол
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(M)); } catch { /* без хранилища прогресс живёт до закрытия вкладки */ } };
  let TALE = null; // сюжетный забег: { done(side, S) } — итог уходит в «Песнь», меню и магазина нет
  let api = null, useBoost = false, offer = [];
  const over = $('#over'), hide = () => { over.className = ''; over.innerHTML = ''; }, show = (html, cls = '') => { over.className = 'on ' + cls; over.innerHTML = `<div class="box">${html}</div>`; const f = over.querySelector('[autofocus]'); if (f) f.focus({ preventScroll: true }); over.scrollTop = 0; };
  const act = (q, f) => { const b = over.querySelector(q); if (b) b.onclick = f; }, ic = (n, c = '') => `<img class="ic ${c}" src="sk_${n}.webp" alt="">`, em = (n) => `<span class="em"><img src="loot_gem.webp" alt="изумрудов">${n}</span>`;
  const say = (t, s = 2.8) => { const e = $('#toast'); e.textContent = t; e.style.animationDuration = s + 's'; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); };
  const pay = (n) => { if (M.em < n) { say('Не хватает изумрудов'); api.snd('block', 0.5, 0); return false; } M.em -= n; save(); return true; };
  const canUse = (k) => M.own[k] || !M.tried[k];

  /** Первый экран отдельной «Орды»: что можно купить и что даётся даром. Цены берутся из PRICE и ULTRA, чтобы текст не расходился с игрой. */
  function intro() {
    api.mode('menu'); const row = (img, h, t, c) => `<li><img src="${img}.webp" alt=""><div><b>${h}</b><span>${t}</span></div><em>${c}</em></li>`, pc = (u) => Math.round(u.p * 100) + '% — ' + u.text.toLowerCase();
    show(`<h1>Орда</h1><p class="lead">Прототип. Игру можно пройти целиком бесплатно, а изумруды добавляют силы и зрелища.</p>
      <h2>За что здесь платят</h2><ul class="pays">
      ${row('sk_glacier', 'Суперумения', 'Ледник, Грозовой фронт и Вдвоём. Каждое один раз можно взять бесплатно, потом открыть навсегда.', em(PRICE.super))}
      ${row('sk_magnet', 'Усиление на забег', 'Три улучшения сразу и дальний магнит со старта.', em(PRICE.boost))}
      ${row('sk_heal', 'Встать на том же месте', 'После поражения забег продолжается, улучшения остаются. Раз в день бесплатно, не больше двух раз за забег.', PRICE.revive.map(em).join(' '))}
      ${row('loot_key', 'Ключ от ультрасундука', `Внутри: ${ULTRA.map(pc).join(', ')}. Ключ падает и с шамана: шанс 25%, на четвёртую победу без ключа — наверняка.`, em(PRICE.key))}</ul>
      <h2>Что даётся даром</h2><p>500 изумрудов на старте, ещё 30 за победу и понемногу с вожаков и орков. Весь забег, улучшения за уровни и обычные сундуки бесплатны.</p>
      <p class="hint">Изумруды учебные, настоящих платежей нет. Если кончатся, в меню есть кнопка «Вернуть 500».</p>
      <button class="big" type="button" id="go" autofocus>Понятно, играть</button>`, 'menu pay'); act('#go', () => { api.snd('tap', 0.4, 0); menu(); });
  }
  /** Очки забега: орк — 1, победа — 500, каждый процент уцелевшего леса после победы — 5 */
  const score = (S) => { const w = S.done === 'win', f = Math.round(H.forest(S) * 100); return { board: 'horde', score: S.kills + (w ? 500 + f * 5 : 0), paid: !!S.paid, parts: `Орки: ${S.kills}` + (w ? ` · Победа: 500 · Лес: ${f}% × 5` : ' · За победу было бы ещё 500 и очки за лес') }; };
  function board() { show('<h1>Лидеры</h1><p class="lead">Орк — 1 очко, победа — 500, каждый процент уцелевшего леса — 5.</p><div id="lb"></div><button class="big" type="button" id="back" autofocus>Назад</button>', 'menu'); act('#back', menu); HWBoard.show($('#lb'), { board: 'horde' }); }

  function achs() { const [a, b] = HWAch.count('horde'); show(`<h1>Ачивки</h1><p class="lead">Получено: ${a} из ${b}</p><div id="al"></div><button class="big" type="button" id="back" autofocus>Назад</button>`, 'menu'); HWAch.list($('#al'), 'horde'); act('#back', menu); }

  function menu() {
    api.mode('menu');
    show(`<div class="bar">${em(M.em)}<span class="em"><img src="loot_key.webp" alt="ключей">${M.keys}</span></div>
      <h1>Орда</h1><p class="lead">Продержитесь три минуты и одолейте шамана.</p>
      <div class="goals">${['Победить шамана', 'Сберечь половину леса', `Перебить ${H.ARMY} орков`].map((t, i) => `<div class="${M.stars[i] ? 'got' : ''}"><i>★</i>${t}</div>`).join('')}</div>
      <h2>Суперумение на забег</h2><div class="supers">${Object.entries(H.SUPERS).map(([k, d]) => `<button type="button" class="sup ${M.sup === k && canUse(k) ? 'sel' : ''}" data-k="${k}">${ic(k)}<b>${d.name}</b><span>${d.text}</span><em>${M.own[k] ? 'Открыто' : !M.tried[k] ? 'Первый раз бесплатно' : 'Открыть ' + em(PRICE.super)}</em></button>`).join('')}</div>
      <div class="row"><button type="button" id="boost" class="opt ${useBoost ? 'sel' : ''}"><img src="sk_magnet.webp" alt=""><span><b>Усиление</b>Три улучшения сразу и дальний магнит</span><em>${M.boosts ? 'Есть: ' + M.boosts : em(PRICE.boost)}</em></button>
      <button type="button" id="ultra" class="opt"><img src="loot_ultra.webp" alt=""><span><b>Ультрасундук</b>Открывается золотым ключом</span><em>Посмотреть</em></button></div>
      <button class="big" type="button" id="go" autofocus>В бой</button>
      <p class="hint">${TOUCH ? 'Ведите пальцем по экрану, чтобы бежать. Круглая кнопка меняет близнеца.' : 'Бег: WASD или стрелки. Смена близнеца: пробел. Суперумение: E.'}</p>
      <p class="hint">Изумруды учебные, настоящих платежей нет. <button type="button" class="link" id="refill">Вернуть 500</button> <button type="button" class="link" id="again">Повторить обучение</button> <button type="button" class="link" id="lead">Таблица лидеров</button> <button type="button" class="link" id="achs">Ачивки: ${HWAch.count('horde').join(' из ')}</button> <button type="button" class="link" id="pays">За что здесь платят</button></p>`, 'menu');
    over.querySelectorAll('.sup').forEach((b) => (b.onclick = () => { const k = b.dataset.k; if (!canUse(k)) { if (!pay(PRICE.super)) return; M.own[k] = 1; api.snd('win', 0.4, 0); } else api.snd('tap', 0.4, 0); M.sup = k; save(); menu(); }));
    act('#boost', () => { if (!useBoost && !M.boosts && M.em < PRICE.boost) return say('Не хватает изумрудов'); useBoost = !useBoost; api.snd('tap', 0.4, 0); menu(); });
    act('#lead', board); act('#achs', achs); act('#pays', intro); act('#ultra', ultra); act('#refill', () => { M.em = 500; save(); menu(); }); act('#again', () => { M.tut = 0; save(); say('Обучение начнётся в следующем забеге'); });
    act('#go', () => { api.audio(); let b = false; if (useBoost) { if (M.boosts) { M.boosts--; b = true; } else b = pay(PRICE.boost); } useBoost = false; const s = canUse(M.sup) ? M.sup : null; M.runs++; save(); hide(); said.clear(); api.start(s, b); api.S.paid = b || !!(s && M.own[s]); });
  }
  function ultra() {
    show(`<div class="bar">${em(M.em)}<span class="em"><img src="loot_key.webp" alt="ключей">${M.keys}</span></div><h1>Ультрасундук</h1><img class="chest" src="loot_ultra.webp" alt="">
      <div class="odds">${ULTRA.map((u) => `<div><b>${Math.round(u.p * 100)}%</b>${u.text}</div>`).join('')}</div>
      <p>Ключ падает с шамана: шанс 25%, на четвёртую победу подряд без ключа — наверняка.${Object.keys(H.SUPERS).every((k) => M.own[k]) ? ' Все суперумения уже ваши: вместо них будет 150 изумрудов.' : ''}</p>
      <div class="acts">${M.keys ? '<button class="big" type="button" id="open" autofocus>Открыть ключом</button>' : `<button class="big" type="button" id="buy">Купить ключ ${em(PRICE.key)}</button>`}<button class="big quiet" type="button" id="back">Назад</button></div>`, 'menu');
    act('#back', menu); act('#buy', () => { if (pay(PRICE.key)) { M.keys++; save(); api.snd('card', 0.6, 0); ultra(); } });
    act('#open', () => {
      HWAch.grant('horde', 'ultra'); M.keys--; let r = Math.random(), u = ULTRA[ULTRA.length - 1]; for (const x of ULTRA) { if (r < x.p) { u = x; break; } r -= x.p; }
      let img = 'loot_gem.webp', t = u.text; if (u.k === 'super') { const left = Object.keys(H.SUPERS).filter((k) => !M.own[k]); if (left.length) { const k = left[Math.floor(Math.random() * left.length)]; M.own[k] = 1; M.sup = k; img = `sk_${k}.webp`; t = `Суперумение «${H.SUPERS[k].name}»`; } else { M.em += 150; t = '150 изумрудов'; } } else if (u.k === 'boost') { M.boosts++; img = 'sk_magnet.webp'; } else M.em += u.n; save();
      reveal('ultra', [[img, t]], menu, 'Забрать');
    });
  }
  /** Сундук трясётся, распахивается и отдаёт добычу по одной */
  function reveal(kind, items, done, btn = 'Дальше') {
    show(`<div class="rev n${items.length}"><img class="chest c1" src="loot_${kind}.webp" alt=""><img class="chest c2" src="loot_${kind}_open.webp" alt=""><div class="drop">${items.map(([src, t], i) => `<div style="animation-delay:${0.75 + i * 0.22}s"><img src="${src}" alt=""><b>${t}</b></div>`).join('')}</div></div><button class="big late" type="button" id="ok" style="animation-delay:${0.9 + items.length * 0.22}s">${btn}</button>`, 'dark');
    api.snd('card', 0.7, 0); setTimeout(() => api.snd(items.length > 1 ? 'win' : 'up', 0.55, 0), 650); let end = false; act('#ok', () => { if (end) return; end = true; hide(); done(); }); setTimeout(() => $('#ok')?.focus(), 900);
  }
  function chest(got) { api.mode('chest'); reveal('chest', got.map((c) => [`sk_${c}.webp`, H.CARDS[c].name]), () => api.mode('play')); }
  function level(S) {
    api.mode('cards'); offer = H.offer(S);
    show(`<h1 class="mid">Уровень ${S.lv - S.pending + 1}</h1><p class="lead">Выберите улучшение</p><div class="cards">${offer.map((c, i) => { const d = H.CARDS[c], n = S.up[c] || 0; return `<button class="card" type="button" data-i="${i}" style="--c:${COL[d.who]};animation-delay:${i * 0.07}s">${ic(c)}<small>${NAME[d.who] || 'Оба близнеца'}</small><b>${d.name}</b><span>${d.text}</span>${d.max < 10 ? `<u>${Array.from({ length: d.max }, (_, j) => `<i class="${j < n ? 'on' : j === n ? 'new' : ''}"></i>`).join('')}</u>` : ''}${TOUCH ? '' : `<kbd>${i + 1}</kbd>`}</button>`; }).join('')}</div>`, 'dark');
    over.querySelectorAll('.card').forEach((b) => (b.onclick = () => pick(+b.dataset.i)));
  }
  function pick(i) { if (!offer[i]) return; H.take(api.S, offer[i]); offer = []; api.snd('choice', 0.6, 0); hide(); api.mode('play'); }
  function pause() { api.mode('pause'); show('<h1 class="mid">Пауза</h1><div class="acts"><button class="big" type="button" id="go" autofocus>Продолжить</button><button class="big quiet" type="button" id="out">' + (TALE ? 'Отступить' : 'Выйти в меню') + '</button></div>'); act('#go', resume); act('#out', TALE ? () => { hide(); api.mode('end'); TALE.done('lose', api.S); } : menu); }
  function resume() { hide(); api.mode('play'); }
  function lose(S) {
    if (TALE) { api.mode('end'); return TALE.done('lose', S); }
    api.mode('end'); if (S.revived >= 2) return result(S);
    const day = new Date().toISOString().slice(0, 10), free = M.free !== day, cost = PRICE.revive[S.revived], left = S.boss ? `До победы над шаманом осталось ${Math.ceil(S.boss.hp / S.boss.max * 100)}% его здоровья` : `До шамана осталось ${Math.ceil(H.BOSS_AT - S.t)} с`;
    show(`<div class="bar">${em(M.em)}</div><h1 class="mid">Близнецы упали</h1><p class="lead">${left}.</p><p>Можно встать на том же месте: лёд отбросит орков, все улучшения останутся.</p><div class="acts"><button class="big" type="button" id="rev">${free ? 'Встать бесплатно (раз в день)' : 'Встать за ' + em(cost)}</button><button class="big quiet" type="button" id="no">Закончить забег</button></div>`, 'dark');
    act('#rev', () => { if (free) { M.free = day; save(); } else { if (!pay(cost)) return; S.paid = true; } hide(); H.revive(S); api.after(); api.mode('play'); }); act('#no', () => result(S));
  }
  const trees = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? ' дерево' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? ' дерева' : ' деревьев');
  const forestLine = (f, n) => (f >= 0.8 ? 'Лес почти не пострадал.' : f >= 0.5 ? 'Лес обгорел, но устоял.' : 'От леса остались угли. Теперь шаману поверят, что поджигатели — вы.') + (n ? ` Криста потушила ${trees(n)}.` : '');
  function result(S) {
    if (TALE) { api.mode('end'); return TALE.done('win', S); }
    api.mode('end'); const w = S.done === 'win', st = H.stars(S), gain = S.em + (w ? 30 : 0); let key = false; if (w) { key = M.pity >= 3 || Math.random() < 0.25; M.pity = key ? 0 : M.pity + 1; if (key) M.keys++; }
    M.em += gain; M.best = Math.max(M.best, S.kills); st.forEach((s, i) => { if (s) M.stars[i] = 1; }); save(); S.em = 0;
    show(`<h1 class="mid">${w ? 'Шаман повержен' : 'Орда взяла верх'}</h1><div class="stars">${st.map((s, i) => `<i class="${s ? 'on' : ''}" style="animation-delay:${0.3 + i * 0.35}s">★</i>`).join('')}</div>
      <div class="sum"><div><b data-n="${S.kills}">0</b>орков из ${H.ARMY}</div><div><b data-n="${Math.round(H.forest(S) * 100)}" data-u="%">0</b>леса уцелело</div><div><b data-n="${S.best}">0</b>лучший раскол</div><div><b data-n="${gain}">0</b>изумрудов</div></div>
      ${key ? '<div class="key"><img src="loot_key.webp" alt="">Выпал золотой ключ от ультрасундука</div>' : ''}
      ${w ? `<p>${forestLine(H.forest(S), S.saved)}</p>` : ''}
      ${!st[2] && w ? `<p>Чтобы перебить всю армию, не хватило ${H.ARMY - S.kills} орков.</p>` : ''}
      <div class="acts"><button class="big" type="button" id="go" autofocus>${key ? 'Забрать' : 'Ещё забег'}</button></div><div id="lb"></div>`, 'dark'); HWBoard.show($('#lb'), score(S)); $('#toast').classList.remove('on');
    const f = H.forest(S), won = { win: w, free: w && !S.paid && !S.revived, forest: w && f >= 0.8, douse: S.saved >= 5, combo: S.best >= 30, thousand: S.kills >= 1000, army: S.kills >= H.ARMY }; for (const k in won) if (won[k]) HWAch.grant('horde', k);
    over.querySelectorAll('[data-n]').forEach((b) => { const n = +b.dataset.n, t0 = performance.now(), f = () => { const k = Math.min(1, (performance.now() - t0) / 1100); b.textContent = Math.round(n * (1 - (1 - k) ** 3)) + (b.dataset.u || ''); if (k < 1 && b.isConnected) requestAnimationFrame(f); }; f(); });
    act('#go', key ? ultra : menu);
  }

  // ---------- экран боя ----------
  const old = new Map(), set = (q, k, v) => { const id = q + k; if (old.get(id) === v) return; old.set(id, v); const e = $(q); if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (k[0] === '.') e.classList.toggle(k.slice(1), v); else e.style.setProperty(k, v); };
  // Кольцо удара целиком, картинкой: лёд — кристаллы, молния — три кадра разряда. Сколько видно, решает маска в ui.css (--p)
  const ring = (kind, seed) => {
    let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, P = (a, R) => `${(100 + Math.sin(a) * R).toFixed(1)} ${(100 - Math.cos(a) * R).toFixed(1)}`, T = Math.PI * 2, band = (c, w, R = 85) => `<circle cx="100" cy="100" r="${R}" stroke="${c}" stroke-width="${w}"/>`; let g = '';
    if (kind === 'ice') {
      g = band('#2f8fd8', 17) + band('#8fe3ff', 11) + band('#eafcff', 2.5, 89);
      for (let a = 0.03; a < T - 0.03; a += 0.1 + rnd() * 0.07) { const w = 0.045 + rnd() * 0.04, h = 94 + rnd() * rnd() * 19, t = a + (rnd() - 0.5) * 0.08; g += `<path d="M${P(a - w, 80)}L${P(a - w * 0.9, 90)}L${P(t, h)}L${P(a + w, 89)}L${P(a + w * 0.7, 79)}Z" fill="${rnd() < 0.5 ? '#bff1ff' : '#6ccdf7'}" stroke="#1f6fb4" stroke-width="1.1"/><path d="M${P(a - w * 0.5, 82)}L${P(t, h - 1)}L${P(a, 82)}Z" fill="#fff" fill-opacity=".75"/>`; }
    } else {
      g = band('#7a3c00', 17) + band('#c9791a', 11);
      const bolt = (amp, layers) => { let p = ''; for (let a = 0; a < T - 0.05; a += 0.075 + rnd() * 0.05) p += (p ? 'L' : 'M') + P(a, 85 + (rnd() - 0.5) * amp); return layers.map(([c, w, o]) => `<path d="${p}Z" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round"/>`).join(''); };
      g += bolt(19, [['#ffd34a', 8, 0.35], ['#fff6c8', 2.8, 1]]) + bolt(15, [['#ffe27a', 1.6, 1]]);
      for (let a = 0.2 + rnd() * 0.3; a < T - 0.1; a += 0.42 + rnd() * 0.35) { const s = 0.05 + rnd() * 0.05; g += `<path d="M${P(a, 89)}L${P(a + s, 97)}L${P(a + s * 0.4, 100)}L${P(a + s * 1.8, 109)}" stroke="#ffe27a" stroke-width="2.2" stroke-linejoin="round"/>`; }
    }
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 240 240" fill="none">${g}</svg>`)}")`;
  };
  { const e = $('#swap').style; e.setProperty('--ice1', ring('ice', 7)); [7, 91, 523].forEach((n, i) => e.setProperty(`--b${i + 1}`, ring('bolt', n))); }
  /** Круглая кнопка: сколько накоплено (0…1), чьё кольцо, картинка и подпись */
  const round = (k, who, img, pic, label) => { set('#swap', '--p', (k * 100).toFixed(1)); set('#swap', '.ready', k >= 1); set('#swap', '.ice', who === 'krista'); set('#swap', '.bolt', who === 'lars'); set('#swap', '.pic', pic); set('#swap', '--c', COL[who]); set('#swap i', 'background-image', `url(${img}.webp)`); set('#swap b', 'text', label); };
  // здоровье здоровяков — над ними; под верхней плашкой полоса прячется. У главаря своя полоса сверху
  const foes = (S) => { const box = $('#foes'), l = S.E.filter((e) => e.type === 'brute' && e !== S.chief && e.hp > 0); while (box.children.length < l.length) box.append(Object.assign(document.createElement('div'), { innerHTML: '<i></i>' }));
    [...box.children].forEach((d, i) => { const e = l[i], p = e && api.head(e), on = !!p && !(p[1] < 84 && Math.abs(p[0] - innerWidth / 2) < 240); d.classList.toggle('on', on); if (on) { d.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; d.firstChild.style.width = Math.max(0, e.hp / e.max * 100).toFixed(0) + '%'; } }); };
  let idle = 0, seen = '', was = {};
  function hud(S, dt) {
    const b = S.boss || S.chief, left = Math.max(0, (S.tale ? S.tale.time : H.BOSS_AT) - S.t), t = Math.ceil(b ? S.t : left), o = S.act === 'krista' ? 'lars' : 'krista', hp = S.hero.hp / S.hero.max, busy = S.done || !dt;
    set('#time', 'text', b ? (S.tale && !S.tale.fire ? 'Командир дозора' : 'Бой с шаманом') : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`); set('#time', '.boss', !!b); set('#wave', 'text', b ? '' : S.tale ? (S.tale.fire ? 'Близко шаман' : 'Продержитесь') : '');
    set('#lv', 'text', `Ур. ${S.lv}`); set('#xp i', 'width', (S.xp / S.need * 100).toFixed(1) + '%');
    set('#kills b', 'text', S.kills); set('#ems', 'text', S.em); { const f = Math.round(H.forest(S) * 100), n = S.fires.length; set('#forest b', 'text', f + '%'); set('#forest small', 'text', n ? `горит ${n}` : 'лес'); set('#forest', '.low', f < 50); set('#forest', '.fire', n > 0 && f >= 50); }
    { const p = S.run ? null : api.head('hero'); if (p) $('#hh').style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; set('#hh', '.on', !!p); set('#hh', '.low', hp < 0.35); set('#hh i', 'width', (hp * 100).toFixed(1) + '%'); } foes(S);
    set('#bossbar', 'display', b ? 'block' : 'none'); if (b) set('#bossbar i', 'width', Math.max(0, b.hp / b.max * 100).toFixed(1) + '%');
    if (!S.trap && !S.run) round(1 - Math.min(1, S.swapT / H.SWAP_CD), o, o, false, '');
    set('#sup', 'display', S.sup || S.frontT > 0 || S.pairT > 0 ? 'block' : 'none'); if (S.sup || S.pairT > 0) set('#sup', 'background-image', `url(sk_${S.sup || 'pair'}.webp)`); set('#sup', '.run', !S.sup); if (S.frontT > 0 || S.pairT > 0) set('#sup', '--p', Math.round(100 - (S.frontT / 10 + S.pairT / 12) * 100)); else set('#sup', '--p', 0);
    // умения, которые срабатывают сами: ряд слева сверху, новое подпрыгивает
    const key = JSON.stringify(S.up); if (seen !== key) { const o0 = was; seen = key; was = { ...S.up }; $('#fan').innerHTML = ['krista', 'lars', 'both'].flatMap((w) => Object.keys(H.CARDS).filter((k) => H.CARDS[k].who === w && k !== 'heal' && S.up[k])).map((k) => `<div class="${S.up[k] > (o0[k] || 0) ? 'new' : ''}"><img src="sk_${k}.webp" alt="${H.CARDS[k].name}"><em>${S.up[k]}</em></div>`).join(''); }
    const near = S.E.reduce((n, e) => n + (!e.frozen && (e.x - S.hero.x) ** 2 + (e.z - S.hero.z) ** 2 < 30 ? 1 : 0), 0); set('#press', 'opacity', (Math.min(0.75, near / 34) * 0.8 + (hp < 0.35 ? 0.35 : 0)).toFixed(2)); set('#press', '.low', hp < 0.35);
    if (S.trap) { // капкан: полоса — замок, круглая кнопка — разряд по всему кругу
      const T0 = S.trap, L = S.act === 'lars', k = Math.round(T0.k * 100); set('#time', 'text', 'Капкан'); set('#time', '.boss', true); set('#wave', 'text', T0.stop ? 'Кристу сбили! Отгоните орков' : `Криста ломает замок: ${k}%`); set('#bossbar', 'display', 'block'); set('#bossbar i', 'width', (T0.k * 100).toFixed(1) + '%'); set('#xp i', 'width', (T0.charge * 100).toFixed(0) + '%');
      round(T0.charge, S.act, `sk_${L ? 'storm' : 'frost'}`, true, L ? 'Разряд' : 'Мороз'); set('#nudge', 'text', 'Разряд готов!');
      if (!busy) idle = T0.charge >= 1 ? idle + dt : 0; set('#nudge', '.on', idle > 1.2); if (T0.charge >= 1 && !M.trapTip) { M.trapTip = 1; save(); say(TOUCH ? 'Разряд готов. Нажмите круглую кнопку, и он ударит по всему кругу.' : 'Разряд готов. Нажмите пробел, и он ударит по всему кругу.', 5); }
      return bubbles(dt);
    }
    if (S.run) { // погоня: полоса — путь до расщелины, круглая кнопка — прыжок, края экрана краснеют, когда великан близко
      const R = S.run, d = Math.max(0, Math.round(R.gap - H.RUN.grab)), hot = 1 - Math.min(1, (R.gap - H.RUN.grab) / (H.RUN.gap - H.RUN.grab)); set('#time', 'text', 'Погоня'); set('#time', '.boss', true); set('#wave', 'text', R.stuck ? 'Он застрял!' : R.through ? 'Пролезли!' : hot > 0.7 ? 'Он дышит в спину!' : hot > 0.35 ? 'Он близко!' : `До расщелины ${Math.max(0, Math.round(R.L - S.hero.z))} м`); set('#bossbar', 'display', 'block'); set('#bossbar i', 'width', (R.k * 100).toFixed(1) + '%');
      set('#press', 'opacity', R.through ? '0' : (hot * 0.95).toFixed(2)); set('#press', '.low', hot > 0.7 && !R.through); round(0, S.act, 'sk_speed', true, 'Прыжок'); set('#nudge', '.on', false); return bubbles(dt);
    }
    set('#nudge', 'text', 'Пора сменить близнеца');
    if (!busy) { idle = S.swapT > 0 ? 0 : idle + dt; } set('#nudge', '.on', idle > 14 && (M.tut > 1 || !!TALE));
    bubbles(dt);
  }
  // ---------- обучение: игра замирает и ждёт кнопку ----------
  const trapTip = () => say(TOUCH ? 'Держите палец там, куда бить.' : 'Наведите мышь и держите кнопку. Или бейте стрелками.', 5);
  const runTip = () => say(TOUCH ? 'Ведите палец влево и вправо. Вверх — прыжок.' : 'Влево и вправо — стрелки или A и D. Пробел — прыжок через брёвна и пни.', 5);
  function tutor(S) {
    if (S.trap || S.run) return false;
    if (S.tale ? M.tale?.[S.act] : M.tut > 1) return false; if (S.swapT > 0 || S.done) return false; const n = S.E.filter((e) => (e.x - S.hero.x) ** 2 + (e.z - S.hero.z) ** 2 < 81), key = TOUCH ? 'Нажмите на светящийся портрет.' : 'Нажмите пробел.';
    if (S.tale) {
      if (S.act === 'krista' && n.filter((e) => e.frozen > 0.5).length >= (S.t > 12 ? 2 : 3)) { teach('Орки застыли. Пусть выйдет Ларс: он расколет лёд, и осколки ранят остальных.', key); return true; }
      if (S.act === 'lars' && n.length >= 8) { teach('Толпа подошла вплотную. Пусть выйдет Криста: она заморозит всех вокруг.', key); return true; }
      return false;
    }
    if (M.tut === 0 && S.act === 'krista' && n.filter((e) => e.frozen > 0.5).length >= (S.t > 12 ? 2 : 3)) { teach('Орки застыли. Пусть выйдет Ларс: он расколет лёд, и осколки ранят остальных.', key); return true; }
    if (M.tut === 1 && S.act === 'lars' && n.length >= 8) { teach('Толпа подошла вплотную. Верните Кристу: она заморозит всех вокруг.', key); return true; }
    return false;
  }
  function teach(t, k) { api.mode('tut'); $('#teach').innerHTML = `<p>${t}</p><b>${k}</b>`; document.body.classList.add('tut'); }
  function taught() { document.body.classList.remove('tut'); if (TALE) { M.tale = { ...M.tale, [api.S.act]: 1 }; if (M.tale.krista && M.tale.lars) { M.tut = Math.max(M.tut, 2); say('Криста морозит, Ларс раскалывает. Дальше сами!'); } return save(); } M.tut++; save(); if (M.tut === 2) say('Криста морозит, Ларс раскалывает. Дальше сами!'); }
  // ---------- реплики ----------
  const said = new Set(), B = { twin: { t: 0, cd: 4, el: $('#b1') }, orc: { t: 0, cd: 3, el: $('#b2') } };
  // Говорит кто-то один: если голос занят, новая реплика ждёт до 2,5 секунды и пропадает. Облачко близнеца закреплено за ним, даже если во время фразы они поменялись.
  let hold = null;
  const at = (w) => (w === 'krista' || w === 'lars' ? (w === api.S.act ? 'hero' : 'mate') : w);
  function bark(slot, kind, who) {
    const b = B[slot]; if (b.cd > 0 || b.t > 0) return;
    if (api.busy()) { hold ??= { slot, kind, who, t: 2.5 }; return; }
    const sp = WHO[kind], twin = slot === 'twin', name = !twin ? sp : sp !== 'both' ? sp : (who === 'hero') === (api.S.act === 'krista') ? 'Krista' : 'Lars'; if (twin) who = name.toLowerCase();
    if (!api.head(at(who))) return; // говорящего не видно или его уже нет
    const l = SAY[kind].filter((s) => !said.has(s) && !(TALE && s.startsWith('ОТДАЙ'))); if (!l.length) return;
    const s = l[Math.floor(Math.random() * l.length)], sec = api.voice(name, s, kind === 'giant' ? 0.82 : 1); said.add(s); b.el.textContent = s; b.voiced = sec > 0; b.t = b.voiced ? sec + 0.35 : 1.5 + s.length * 0.045; b.cd = Math.max(b.t + 2, twin ? 8 : 6); b.who = who; return true;
  }
  /** Самый первый караван игрока всегда встречает Ларс: ждёт, пока освободится голос, и говорит без очереди */
  let first = 0;
  const vanBark = (again) => { if (M.van && !again) return bark('twin', 'van', 'mate'); first = 8; };
  function bubbles(dt) {
    if (first > 0) { first -= dt; if (!api.S.van) first = 0; else if (B.twin.t <= 0 && !api.busy()) { B.twin.cd = 0; if (bark('twin', 'vanFirst', 'lars')) { first = 0; M.van = 1; save(); } } }
    for (const b of Object.values(B)) {
      b.cd -= dt; let p = null;
      if (b.t > 0) { b.t -= dt; p = api.head(at(b.who), b.voiced); if (p && at(b.who) === 'hero' && !api.S.run) p[1] -= 20; if (p) b.el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; else if (!b.voiced) b.t = 0; }
      b.el.classList.toggle('on', b.t > 0 && !!p);
    }
    if (hold && (hold.t -= dt) <= 0) hold = null; else if (hold && !api.busy()) { const h = hold; hold = null; bark(h.slot, h.kind, h.who); }
  }
  const fireTip = () => { if (M.fireTip) return; M.fireTip = 1; save(); say('Молния подожгла сухое дерево. Подойдите к нему Кристой, и она потушит огонь.', 6); };
  globalThis.HordeUI = { vanBark, fireTip, trapTip, runTip, tale: (t) => { TALE = t; document.body.classList.toggle('trapm', t.scene === 'trap'); document.body.classList.toggle('runm', t.scene === 'run'); document.body.classList.toggle('calm', !t.fire); said.clear(); document.body.classList.add('tale'); hide(); }, init: (a) => { api = a; }, used: (k) => { if (!M.own[k]) { M.tried[k] = 1; save(); } }, M, menu, intro, level, pick, pause, resume, lose, result, chest, hud, tutor, taught, bark, say, hide, clear: (cd = 3) => { for (const b of Object.values(B)) { b.t = 0; b.cd = cd; } hold = null; idle = 0; } };
})();
