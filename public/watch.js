/* Timers, rain and watched prices: their labels round the globe, and the card each one opens. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cash = (v, c = 'USD') => { try { return v.toLocaleString('en-US', { style: 'currency', currency: c, minimumFractionDigits: v % 1 ? 2 : 0 }); } catch { return String(v); } };
const time = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/* 9:05, or 1:02:05 once there are hours in it. */
export const count = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };
export const timerSub = t => (t.rung ? 'Done' : `${count(t.at - Date.now())} left`);
const waiting = w => (w.target ? `waiting for ${cash(w.target, w.currency)}` : 'waiting for a drop');

export function marks({ timers, prices, rain }, view) {
  const out = timers.map(t => ({ id: t.id, title: t.label || 'Timer', sub: timerSub(t), hot: true, view: () => view.timer(t.id) })), hit = prices.filter(w => w.hit), rest = prices.filter(w => !w.hit);
  if (rain?.next) out.push({ id: 'rain', title: rain.next.title || `${rain.next.what[0].toUpperCase()}${rain.next.what.slice(1)} right now`, sub: rain.next.detail.replace(/\.$/, ''), hot: !rain.next.now && rain.next.at - Date.now() < 3 * 36e5, view: view.rain });
  for (const w of hit) out.push({ id: w.id, title: `${w.name} ${cash(w.price, w.currency)}`, sub: w.symbol ? `You asked about ${cash(w.target, w.currency)}` : `The price you wanted, at ${w.store}`, hot: true, view: () => view.prices() });
  if (rest.length) out.push({ id: 'prices', title: rest.length === 1 ? rest[0].name : `${rest.length} prices watched`, sub: rest.length === 1 ? `${cash(rest[0].price, rest[0].currency)}, ${waiting(rest[0])}` : 'Nothing has dropped yet', view: () => view.prices() });
  return out;
}

export function cards({ fill, card, hide, call, apply, toast, state }) {
  const go = (sel, url, body, after) => card.querySelectorAll(sel).forEach(b => { b.onclick = async () => { b.disabled = true; try { apply(await call(url, body(b))); after?.(b); } catch (e) { b.disabled = false; toast(e.message); } }; });
  const view = {
    timer(id) {
      const t = state().timers.find(x => x.id === id); if (!t) return;
      fill(`<h2 id="cardTitle">${esc(t.label || 'Timer')}</h2><p class="count" role="timer">${t.rung ? 'Done' : count(t.at - Date.now())}</p><p>${t.rung ? `Finished at ${time(t.at)}` : `Ends at ${time(t.at)}`}</p><div class="acts"><button class="solid" data-t="stop">${t.rung ? 'Okay' : 'Stop'}</button><button class="ghost" data-t="more">${t.rung ? '1 more minute' : 'Add a minute'}</button></div>`);
      go('[data-t=stop]', '/api/timer', () => ({ id, stop: true }), hide); go('[data-t=more]', '/api/timer', () => ({ id, more: 60000 }), () => view.timer(id));
    },
    rain() {
      const r = state().rain; if (!r?.next) return;
      fill(`<h2 id="cardTitle">${esc(r.next.title || 'Raining now')}</h2><p>${esc(r.next.detail)}</p><p class="alt">He checks the forecast every twenty minutes and tells you up to an hour and a half before it starts, from 7 AM to 10 PM.</p><div class="acts"><button class="ghost" data-t="off">Stop rain warnings</button></div>`);
      go('[data-t=off]', '/api/rain', () => ({ on: false }), () => { hide(); toast('Rain warnings are off'); });
    },
    prices() {
      const l = [...state().prices].sort((a, b) => !!b.hit - !!a.hit); if (!l.length) return hide();
      fill(`<h2 id="cardTitle">Prices you’re waiting for</h2><ul class="rows watch">${l.map(w => `<li><b>${esc(w.name)}</b><span class="now${w.hit ? ' hit' : ''}">${cash(w.price, w.currency)}</span><small>${w.hit ? `Was ${cash(w.first, w.currency)} when you asked` : w.failed > 3 ? 'The stores aren’t letting him read this one right now' : `${waiting(w)[0].toUpperCase()}${waiting(w).slice(1)}${w.store ? `, lowest at ${esc(w.store)}` : ''}`}</small><span class="two">${/^https:\/\//.test(w.url || '') ? `<a href="${esc(w.url)}" target="_blank" rel="noopener">Open</a>` : ''}<button data-t="stop" data-id="${esc(w.id)}" aria-label="Stop watching ${esc(w.name)}">Stop</button></span></li>`).join('')}</ul><p class="alt">Checked four times a day. Prices are before shipping and tax.</p>`);
      go('[data-t=stop]', '/api/price', b => ({ stop: b.dataset.id }), () => view.prices());
    }
  }; return view;
}
