/* Ачивки «Песни» и «Орды»: хранятся в браузере игрока, всплывают сверху, список открывается из меню. */
const HWAch = (() => {
  const A = {
    song: {
      chase: ['Ушли от великана', 'Добежать до расщелины в «Погоне»', 'Outran the giant', 'Reach the crevice in The Chase'],
      patrol: ['Дозор разбит', 'Победить командира дозора', 'Patrol broken', 'Defeat the patrol commander'],
      trap: ['Ларс на свободе', 'Продержаться, пока Криста ломает замок капкана', 'Lars is free', 'Hold out while Krista breaks the trap'],
      quiet: ['Без тревоги', 'Устроить засаду, не дать орку поднять тревогу и освободить Ларса', 'No alarm', 'Set the ambush, keep the orc quiet and free Lars'],
      shaman: ['Шаман отступил', 'Победить в «Горящем лесу»', 'The shaman fled', 'Win Burning Forest'],
      forest: ['Лес спасён', 'Сберечь 80% леса и победить шамана', 'Forest saved', 'Save 80% of the forest and beat the shaman'],
      first: ['С первого раза', 'Выиграть с первой попытки все четыре боя за одно прохождение', 'First try', 'Win all four battles on the first try in one run'],
      both: ['Обе стороны истории', 'Пройти первую главу и за Ларса, и за Кристу', 'Both sides', 'Finish chapter one as Lars and as Krista'],
    },
    horde: {
      win: ['Шаман повержен', 'Победить шамана', 'Shaman down', 'Defeat the shaman'],
      free: ['Без изумрудов', 'Победить без платных усилений и без второго шанса', 'No emeralds', 'Win with no paid boosts and no revive'],
      forest: ['Лес спасён', 'Победить и сберечь 80% леса', 'Forest saved', 'Win with 80% of the forest standing'],
      douse: ['Пожарная команда', 'Потушить пять деревьев за забег', 'Fire crew', 'Put out five trees in one run'],
      combo: ['Большой раскол', 'Расколоть 30 замороженных орков одним ударом', 'Big shatter', 'Shatter 30 frozen orcs in one hit'],
      thousand: ['Тысяча орков', 'Победить 1000 орков за забег', 'A thousand orcs', 'Defeat 1000 orcs in one run'],
      army: ['Вся армия', 'Перебить 2850 орков за забег', 'The whole army', 'Defeat all 2850 orcs in one run'],
      ultra: ['Ультрасундук', 'Открыть ультрасундук', 'Ultra chest', 'Open the ultra chest'],
    },
  };
  const KEY = 'hwa.ach', load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, q = []; let busy = false;
  const css = `.hwa-t{position:fixed;left:50%;top:14px;z-index:9999;transform:translate(-50%,-140%);transition:transform .35s;display:flex;gap:12px;align-items:center;padding:12px 20px;border-radius:14px;background:#111c3c;border:2px solid #f2c95e;color:#fff;box-shadow:0 8px 30px #000a;max-width:92vw;pointer-events:none;text-align:left}.hwa-t.on{transform:translate(-50%,0)}.hwa-t i{font-style:normal;font-size:28px;color:#f2c95e}.hwa-t small{display:block;opacity:.85;font-size:13px}.hwa-t b{font-size:17px}
.hwa-l{list-style:none;margin:12px auto;padding:0;max-width:560px;text-align:left}.hwa-l li{display:grid;grid-template-columns:36px 1fr;gap:10px;align-items:center;padding:9px 14px;margin:5px 0;border-radius:10px;background:#ffffff12;color:#c3cce4}.hwa-l i{font-style:normal;font-size:24px;color:#56628a;text-align:center}.hwa-l li.on{background:#f2c95e24;color:#fff}.hwa-l li.on i{color:#f2c95e}.hwa-l span{display:block;font-size:14px}.hwa-l b{font-size:16px}
@media (prefers-reduced-motion:reduce){.hwa-t{transition:none}}`;
  const style = () => { if (document.getElementById('hwacss')) return; const s = document.createElement('style'); s.id = 'hwacss'; s.textContent = css; document.head.append(s); };
  function next() { if (busy || !q.length) return; busy = true; style(); const { a, en } = q.shift(), e = document.createElement('div'); e.className = 'hwa-t'; e.setAttribute('role', 'status'); e.innerHTML = `<i>★</i><div><small>${en ? 'Achievement' : 'Ачивка'}</small><b>${a[en ? 2 : 0]}</b><small>${a[en ? 3 : 1]}</small></div>`; document.body.append(e); setTimeout(() => e.classList.add('on'), 30); setTimeout(() => e.classList.remove('on'), 3000); setTimeout(() => { e.remove(); busy = false; next(); }, 3400); }
  /** Выдать ачивку; повторно не всплывает */
  function grant(game, id, en) { const m = load(), k = game + '.' + id; if (!A[game]?.[id] || m[k]) return; m[k] = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* без хранилища ачивка просто всплывёт ещё раз */ } q.push({ a: A[game][id], en }); next(); }
  const count = (game) => { const m = load(); return [Object.keys(A[game]).filter((id) => m[game + '.' + id]).length, Object.keys(A[game]).length]; };
  function list(el, game, en) { style(); const m = load(); el.innerHTML = `<ul class="hwa-l">${Object.entries(A[game]).map(([id, a]) => { const on = m[game + '.' + id]; return `<li class="${on ? 'on' : ''}"><i>${on ? '★' : '☆'}</i><div><b>${a[en ? 2 : 0]}</b><span>${a[en ? 3 : 1]}</span></div></li>`; }).join('')}</ul>`; }
  return { grant, count, list };
})();
globalThis.HWAch = HWAch;
