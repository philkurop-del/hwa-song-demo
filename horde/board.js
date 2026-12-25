/* Таблица лидеров, общая для «Песни» и «Орды». Работает только на опубликованной версии (/api/scores), локально честно об этом пишет. */
const HWBoard = (() => {
  const T = {
    h: ['Таблица лидеров', 'Leaderboard'], load: ['Загружаем таблицу…', 'Loading…'], off: ['Таблица лидеров работает только в опубликованной версии.', 'The leaderboard only works in the published build.'],
    err: ['Не получилось связаться с таблицей. Попробуйте ещё раз.', 'Could not reach the leaderboard. Try again.'], often: ['Слишком часто. Подождите минуту.', 'Too often. Wait a minute.'], empty: ['Пока никого. Будьте первым!', 'Nobody yet. Be the first!'],
    nick: ['Ваш ник', 'Your nickname'], note: ['Ник увидят все игроки.', 'Everyone will see your nickname.'], send: ['Записать', 'Submit'], again: ['Повторить', 'Retry'], short: ['Ник — от 2 до 16 символов: буквы, цифры, пробел.', 'Nickname: 2 to 16 letters, digits or spaces.'],
    you: ['Ваш результат', 'Your score'], rank: [(r, n) => `Вы на ${r}-м месте из ${n}`, (r, n) => `You are #${r} of ${n}`], best: [(b) => `, ваш лучший результат — ${b}`, (b) => `, your best is ${b}`], paid: ['с платными усилениями', 'with paid boosts'],
  };
  const KEY = 'hwa.nick', esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nick = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const css = `.hwb{margin:16px auto;max-width:520px;text-align:left;font-size:15px}.hwb h3{margin:0 0 8px;font-size:18px;text-align:center;font-weight:inherit}.hwb .sc{text-align:center;margin:0 0 4px}.hwb .sc b{font-size:26px}.hwb small{opacity:.8;display:block;text-align:center}
.hwb form{display:flex;gap:8px;margin:10px 0 4px}.hwb input{flex:1;min-width:0;font:inherit;padding:10px 12px;border-radius:10px;border:1px solid #6b7ba8;background:#0c1428;color:#fff}.hwb form button{font:inherit;padding:10px 18px;border-radius:10px;border:0;background:#f2c95e;color:#2a1c00;cursor:pointer}.hwb form button:disabled{opacity:.6}
.hwb ol{list-style:none;margin:10px 0 0;padding:0}.hwb li{display:grid;grid-template-columns:32px 1fr auto;gap:8px;padding:6px 10px;border-radius:8px}.hwb li:nth-child(odd){background:#ffffff12}.hwb li.me{outline:2px solid #f2c95e}.hwb li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hwb .msg{min-height:20px;margin:6px 0;text-align:center}`;
  /** @param {HTMLElement} el @param {{ board: 'song'|'horde', score?: number, parts?: string, paid?: boolean, en?: boolean }} o score нет — просто таблица */
  function show(el, o) {
    const L = o.en ? 1 : 0, t = (k, ...a) => (typeof T[k][L] === 'function' ? T[k][L](...a) : T[k][L]);
    if (!document.getElementById('hwbcss')) { const s = document.createElement('style'); s.id = 'hwbcss'; s.textContent = css; document.head.append(s); }
    const has = typeof o.score === 'number';
    el.innerHTML = `<section class="hwb">${has ? `<p class="sc">${t('you')}: <b>${o.score}</b></p>${o.parts ? `<small>${esc(o.parts)}</small>` : ''}<form><input maxlength="16" placeholder="${t('nick')}" aria-label="${t('nick')}" autocomplete="off" value="${esc(nick())}"><button>${t('send')}</button></form><small>${t('note')}</small>` : ''}<p class="msg" role="status">${t('load')}</p><h3>${t('h')}</h3><ol></ol></section>`;
    const msg = el.querySelector('.msg'), ol = el.querySelector('ol'), f = el.querySelector('form');
    const draw = (d, me) => { ol.innerHTML = d.top.length ? d.top.map((r, i) => `<li class="${me && r.name.toLowerCase() === me.toLowerCase() ? 'me' : ''}"><b>${i + 1}</b><span>${esc(r.name)}${r.paid ? ` <i title="${t('paid')}" aria-label="${t('paid')}">◆</i>` : ''}</span><b>${r.score}</b></li>`).join('') : ''; if (d.top.some((r) => r.paid)) ol.insertAdjacentHTML('afterend', `<small class="leg">◆ ${t('paid')}</small>`); };
    const call = async (init) => { const r = await fetch((location.hostname.endsWith('.github.io') ? 'https://hwa-song-demo.vercel.app' : '') + '/api/scores/' + (init ? '' : '?board=' + o.board), init); if (!(r.headers.get('content-type') || '').includes('json')) throw Object.assign(new Error('off'), { off: 1 }); const d = await r.json(); if (!r.ok) throw Object.assign(new Error(d.error), { code: r.status }); return d; };
    call().then((d) => { if (!f?.dataset.sent) { draw(d); msg.textContent = d.top.length ? '' : t('empty'); } }).catch((e) => { msg.textContent = t(e.off ? 'off' : 'err'); if (e.off && f) f.querySelector('button').disabled = true; });
    if (f) {
      f.querySelector('input').addEventListener('keydown', (e) => e.stopPropagation()); // игра слушает WASD, пробел и E
      f.onsubmit = async (e) => {
        e.preventDefault(); const b = f.querySelector('button'), name = f.querySelector('input').value.trim(); if (name.length < 2 || !/[\p{L}\p{N}]/u.test(name)) { msg.textContent = t('short'); return; }
        try { localStorage.setItem(KEY, name); } catch { /* без хранилища ник просто не запомнится */ }
        b.disabled = true; msg.textContent = t('load');
        try { const d = await call({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ board: o.board, name, score: o.score, paid: !!o.paid }) }); f.dataset.sent = 1; f.hidden = true; f.style.display = 'none'; el.querySelector('.leg')?.remove(); draw(d, name); msg.textContent = t('rank', d.rank, d.total) + (d.best > o.score ? t('best', d.best) : ''); }
        catch (x) { b.disabled = false; b.textContent = t('again'); msg.textContent = t(x.off ? 'off' : x.code === 429 ? 'often' : x.code === 400 ? 'short' : 'err'); }
      };
    }
  }
  return { show };
})();
globalThis.HWBoard = HWBoard;
