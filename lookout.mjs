/* What Jarvis keeps an eye on by himself: timers, rain on the way, and prices you are waiting for. */
import { randomUUID } from 'node:crypto';
const S = 1000, M = 60 * S, H = 60 * M, D = 24 * H;
const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, cap = s => s && s[0].toUpperCase() + s.slice(1);
const join = l => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/* ---- timers ---- */
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
const NUM = `(?:\\d+(?:\\.\\d+)?|(?:${Object.keys(TENS).join('|')})(?:[- ](?:${ONES.slice(1, 10).join('|')}))?|${ONES.slice(1).sort((a, b) => b.length - a.length).join('|')}|an?|another|half an?)`;
const PIECE = `(${NUM})(?: more)?[ -]?(hours?|hrs?|minutes?|mins?|seconds?|secs?)( and a half)?(?! ago)\\b`, LENGTH = new RegExp(`\\b${PIECE}(?:,? (?:and )?${PIECE})?(?:,? (?:and )?${PIECE})?`, 'i');
const number = w => { w = w.toLowerCase(); if (/^\d/.test(w)) return +w; if (/^half/.test(w)) return .5; if (/^an/.test(w) || w === 'a') return 1; const [a, b] = w.split(/[- ]/); return a in TENS ? TENS[a] + Math.max(0, ONES.indexOf(b)) : ONES.indexOf(a); };
/* "an hour and a half", "ten minutes", "1 hour 20 minutes": { ms, rest }, where rest is what was said around it. */
export function length(text) {
  const m = LENGTH.exec(text); if (!m) return null; let ms = 0;
  for (let i = 1; i < 10; i += 3) if (m[i]) ms += (number(m[i]) + (m[i + 2] ? .5 : 0)) * (/^h/i.test(m[i + 1]) ? H : /^m/i.test(m[i + 1]) ? M : S);
  return { ms: Math.round(ms), before: text.slice(0, m.index), after: text.slice(m.index + m[0].length), rest: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim() };
}
export const spoken = ms => {
  const s = Math.max(0, Math.round(ms / S)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
  return join([h && plural(h, 'hour'), m && plural(m, 'minute'), r && !h && plural(r, 'second')].filter(Boolean)) || 'no time';
};
const NOT = /\b(and|then|also|tell|what|how|why|when|if|is|are|was|were|will|does|do|did|can|should|work|works|remind|a|an)\b/i;
const label = s => { const t = s.replace(/^(?:(?:for|to|called|named|on|the|my|some|our)\b\s*)+/i, '').trim(); return !t || t.split(' ').length > 5 || NOT.test(t) ? null : t; };
/* Plain timer requests are settled here, with no wait for the AI. Anything with more in it goes to him. */
export function hear(text, timers = []) {
  const t = String(text).trim().replace(/[.!?]+$/, '').replace(/^(?:(?:hey|ok|okay|so|and|jarvis|please|now|can you|could you|will you|would you|i need|i want)[, ]+)+/i, '').replace(/[, ]+(?:please|jarvis|sir|thanks|thank you|now)\b/gi, '').replace(/[’]/g, "'").replace(/\s+/g, ' ');
  const on = timers.length > 0, which = w => (w ? label(w.replace(/\btimers?\b/i, '').trim()) || '' : ''); let m;
  if ((m = /^(?:stop|cancel|end|turn off|kill|clear|delete|remove|dismiss|silence|quit)(?: (?:the|my|that|all|both|every|of|those|this))*((?: [\w']+){0,4}?)? (timers?|alarms?)$/i.exec(t)) && (on || /timer/i.test(t))) return { act: 'stop', which: which(m[1]), all: /\b(all|both|every|timers)\b/i.test(t) };
  if (timers.some(x => x.rung) && /^(?:stop|stop it|dismiss|turn it off|got it|quiet)$/i.test(t)) return { act: 'stop', which: '', rung: true };
  if (/^(?:how (?:long|much (?:longer|time)|many minutes)\b.*\b(?:left|remaining|to go|timers?)(?: (?:on|for|of) [\w' ]+)?|(?:check|show|what's|what is|how's|how is)(?: me)?(?: on)?(?: the| my)?(?: [\w']+){0,3}? timers?(?: at)?|time left.*)$/i.test(t) && (on || /\btimer/i.test(t)) && !/\b(school|class|until|till|due|event|meeting)\b/i.test(t)) { const w = ((/\b(?:on|for|of) (?:(?:the|my) )?([\w' ]+?)$/i.exec(t) || /\b(?:the|my) ([\w']+) timer\b/i.exec(t) || [])[1] || '').replace(/^(?:the|my)\b|\btimers?\b/gi, '').trim(); if (!w || /\btimer/i.test(t) || timers.some(x => names(x, w))) return { act: 'left', which: w }; }
  const l = length(t); if (!l || l.ms < S || l.ms > D) return null; const r = l.rest.replace(/[,:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (on && ((m = /^(?:add|give me|give it|put|i need)?(?: another)?(?: more)?(?: (?:to|on|for|onto) (.+?))?$/i.exec(r)) && (/^(add|give|put)/i.test(t) || /\b(more|another|extra)\b/i.test(t)) && !/^(?:add|put).*\b(calendar|list|schedule)\b/i.test(t))) { const w = which(m[1]); if (!w || timers.some(x => names(x, w)) || /timer/i.test(t)) return { act: 'more', ms: l.ms, which: w }; }
  if ((m = /^(?:set|start|make|create|give me|put on|run|begin|do)?(?: me| up)*(?: ?\b(?:another|an?|the|my|new)\b)*(?: ?([\w' ]+?))?\s?\btimer\b\s*(.*)$/i.exec(r))) {
    const a = m[1]?.trim() ? label(m[1].trim()) : '', b = m[2] ? label(m[2].replace(/^(?:for )+/i, 'for ')) : ''; if (a === null || (b === null && !/^(?:for|to|on|called|named)$/i.test(m[2]))) return null; return { act: 'set', ms: l.ms, label: a || b || '' };
  }
  if ((m = /^(?:set|start|give me|put)?\s*(?:for (?:the|my|our) ([\w' ]+)|on the clock)$/i.exec(r)) && !/^for\b/i.test(t)) { const a = m[1] ? label(m[1]) : ''; if (a !== null && !/\b(walk|drive|meeting|call|class|trip|flight)\b/i.test(a)) return { act: 'set', ms: l.ms, label: a }; }
  return null;
}
const names = (x, w) => { const a = x.label.toLowerCase().split(/\W+/).filter(Boolean), b = w.toLowerCase().split(/\W+/).filter(Boolean); return b.length > 0 && b.some(y => a.some(z => z === y || z.replace(/s$/, '') === y.replace(/s$/, ''))); };

/* "Remind me in 20 minutes to call Mom": the sum is done here, since a small AI gets AM and PM wrong. */
export function remindAsk(text) {
  const t = String(text).trim().replace(/[.!?]+$/, '').replace(/^(?:(?:hey|ok|okay|so|and|jarvis|please|can you|could you|will you)[, ]+)+/i, '').replace(/[, ]+(?:please|jarvis|sir|thanks)$/i, ''), l = /^remind me\b/i.test(t) && length(t); if (!l || l.ms < M || l.ms > 7 * D || /\b(?:every|(?:and|then) (?:also )?(?:remind|tell|add|what))\b/i.test(t)) return null;
  const m = /^remind me in (?:about )?$/i.test(l.before) ? /^,? (?:to|about|that) (.+)$/i.exec(l.after) : l.after.trim() ? null : /^remind me (?:to|about|that) (.+?),? in (?:about )?$/i.exec(l.before); return m ? { ms: l.ms, title: cap(m[1].trim()).slice(0, 200) } : null;
}
/* Times are kept as the moment they end, so a restart in the middle changes nothing. */
export class Timers {
  constructor({ list = [], save = () => {}, ring = () => {}, now = Date.now }) { Object.assign(this, { list, ring, now }); this.saved = Promise.resolve(); this.save = () => { this.saved = Promise.resolve(save()).catch(e => console.error('timers:', e.message)); }; this.tick(); }
  get running() { return this.list.filter(t => !t.rung); }
  wake() { if (!this.beat && this.list.length) { this.beat = setInterval(() => this.tick(), 250); this.beat.unref?.(); } }
  tick() {
    const now = this.now(); let moved = false;
    for (const t of this.list) if (!t.rung && t.at <= now) { t.rung = now; moved = true; if (now - t.at < 10 * M) this.ring(t); } // one that ended long ago, while the Mac was off, is only tidied away
    const keep = this.list.filter(t => !t.rung || now - t.at < 10 * M); if (keep.length !== this.list.length) { this.list.splice(0, this.list.length, ...keep); moved = true; }
    if (moved) this.save(); if (!this.list.length) { clearInterval(this.beat); this.beat = null; } else this.wake();
  }
  find(w = '') { return w ? this.list.filter(t => names(t, w)) : [...this.list]; }
  set(ms, text = '', mac = true) {
    if (!(ms >= S && ms <= D)) throw new Error('A timer can be anything from a second to a day.'); if (this.running.length >= 6) throw new Error('That’s six timers already, sir. Stop one first.');
    const t = { id: 'timer-' + randomUUID(), label: cap(String(text).trim().slice(0, 40)), ms, at: this.now() + ms, mac }; this.list.push(t); this.save(); this.wake(); return t;
  }
  more(id, ms) { const t = this.list.find(x => x.id === id); if (!t) return null; if (t.rung) { t.at = this.now() + ms; t.ms = ms; t.rung = 0; } else { t.at += ms; t.ms = Math.max(t.ms, t.at - this.now()); } this.save(); this.wake(); return t; }
  stop(...ids) { const gone = this.list.filter(t => ids.includes(t.id)); this.list.splice(0, this.list.length, ...this.list.filter(t => !ids.includes(t.id))); if (gone.length) this.save(); return gone; }
  back(gone) { for (const t of gone) if (!t.rung && t.at > this.now() && !this.list.some(x => x.id === t.id)) this.list.push(t); this.save(); this.wake(); }
}
export const called = t => (t.label ? `${t.label.toLowerCase()} timer` : `${spoken(t.ms)} timer`);
export const upLine = t => (t.label ? `Time’s up on the ${t.label.toLowerCase()}, sir.` : `Sir, your ${called(t)} is done.`);
/* What he does and says for a request from hear(), or from the AI. It is saved before he answers, so a restart right after loses nothing. */
export async function timerDo(j, a) { const r = timerSay(j, a); await j.app.timers.saved; return r; }
function timerSay(j, a) {
  const T = j.app.timers, left = t => (t.rung ? `your ${called(t)} is done` : `${spoken(t.at - Date.now())} left on ${t.label ? t.label.toLowerCase() : `the ${called(t)}`}`);
  if (a.act === 'set') { const t = T.set(a.ms, a.label, j.app.onMac !== false); return j.undo(`${cap(spoken(t.ms))}${t.label ? ` for the ${t.label.toLowerCase()}` : ''}, starting now.${t.ms < 5 * M ? '' : ` I’ll call you at ${new Date(t.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`}`, async () => { T.stop(t.id); }); }
  if (!T.list.length) return { say: 'There’s no timer running, sir.' }; let l = a.rung ? T.list.filter(t => t.rung) : T.find(a.which); if (!l.length) return { say: `I don’t have a timer for that. There’s ${join(T.list.map(t => `the ${called(t)}`))}.` };
  if (a.act === 'left') return { say: `${cap(join(l.sort((x, y) => x.at - y.at).map(left)))}.` };
  if (a.act === 'more') { const t = l.sort((x, y) => x.at - y.at)[0], r = T.more(t.id, a.ms); return { say: `Added ${spoken(a.ms)}. That’s ${spoken(r.at - Date.now())} to go.`, changed: true }; }
  if (l.length > 1 && !a.all && !a.rung) { const done = l.filter(t => t.rung); if (done.length) l = done; else return { say: `Which one: ${l.map(t => `the ${called(t)}`).join(' or ')}?` }; }
  const gone = T.stop(...l.map(t => t.id)); return j.undo(gone.length > 1 ? 'All of them are off.' : `The ${called(gone[0])} is off.`, async () => T.back(gone));
}

/* ---- rain ---- */
const RAINY = /\b(rain(?:s|ing|y)?|showers?|storms?|snow(?:s|ing)?|wet outside)\b/i;
/* "Warn me before it rains" is a standing request. "Tell me if it is going to rain" is a question about today, and stays one. */
export function rainAsk(text) {
  const t = String(text).replace(/[’]/g, "'"); if (!RAINY.test(t) && !/\brain\b/i.test(t) || t.length > 140) return null;
  if (/\b(?:stop|quit|don't|do not|no more|turn off|disable|cancel)\b.*\b(?:rain|weather|snow)\b.*(?:\b(?:alerts?|warnings?|heads[- ]?ups?|notifications?|updates?)\b)|\b(?:stop|quit|don't|no more)\b.*\b(?:tell|telling|warn|warning|alert|alerting|remind|reminding|notify|notifying)\b.*\b(?:rain|snow)|\b(?:rain|snow) (?:alerts?|warnings?|heads[- ]?ups?|notifications?) off\b/i.test(t)) return { on: false };
  if (/\b(?:tell|warn|alert|notify|ping|text|remind|let|give)\b.{0,30}\b(?:before|when|whenever|any ?time|every ?time|as soon as)\b.{0,25}\b(?:rain|storm|snow|shower)|\b(?:turn on|enable|start|set up|switch on|give me|i want|send me)\b.{0,15}\b(?:rain|snow) (?:alerts?|warnings?|heads[- ]?ups?|notifications?)|^(?:please )?(?:warn|alert) me (?:about|of) (?:the )?(?:rain|snow)|\b(?:rain|snow) (?:alerts?|warnings?|heads[- ]?ups?|notifications?) on\b/i.test(t)) return { on: true };
  return null;
}
/* hours: [{ at, chance, mm, code }], where each one covers the hour that ends at `at`. Returns the next wet spell, or null. */
export function spell(hours, now) {
  const l = hours.filter(h => h.at > now), wet = h => h.chance >= 55 && h.mm >= .2, i = l.findIndex(wet); if (i < 0) return null;
  let e = i; while (l[e + 1] && (wet(l[e + 1]) || (l[e + 1].chance >= 45 && l[e + 1].mm >= .1))) e++; const run = l.slice(i, e + 1), code = Math.max(...run.map(h => h.code || 0)), what = code >= 95 ? 'thunderstorms' : (code >= 71 && code < 78) || code === 85 || code === 86 ? 'snow' : 'rain';
  return { at: l[i].at - H, end: e < l.length - 1 ? l[e].at : 0, chance: Math.max(...run.map(h => h.chance)), what };
}
export class Rain {
  /* app: cfg() -> { on, place } | undefined, forecast(place) -> { hours, wet }, tell(title, body), changed() */
  constructor(app) { Object.assign(this, { app, next: null, told: 0, until: 0, error: '' }); }
  start() { setTimeout(() => this.look().catch(() => {}), 15000).unref(); setInterval(() => this.look().catch(() => {}), 20 * M).unref(); }
  async look(now = Date.now()) {
    const c = this.app.cfg(); if (!c?.on) { this.next = null; return null; }
    let f; try { f = await this.app.forecast(c.place); this.error = ''; } catch (e) { this.error = e.message; if (this.next && (this.next.end || this.next.at + H) < now) this.next = null; return null; } // no answer is tried again in twenty minutes
    const s = spell(f.hours, now), was = JSON.stringify(this.next); this.next = s && s.at - now < 12 * H ? { ...s, now: f.wet } : null; if (JSON.stringify(this.next) !== was) this.app.changed();
    if (f.wet) { this.until = Math.max(this.until, now + 2 * H); return null; } const hour = new Date(now).getHours(); // already falling: you can see that for yourself
    if (!s || s.at - now > 90 * M || now < this.until || hour < 7 || hour >= 22) return null;
    this.until = (s.end || now + 4 * H) + H; await this.app.tell(headline(s, now), detail(s, c.place.name)); return s;
  }
}
export const headline = (s, now = Date.now()) => `${cap(s.what)} ${s.at - now < 12 * M ? 'within the hour' : `around ${clock(s.at)}`}`;
export const detail = (s, town) => `${s.chance}% chance in ${town}${s.end ? `, until about ${clock(s.end)}` : ''}.`;

/* ---- prices ---- */
export const WAITING = /\b(?:tell|let|alert|notify|warn|ping|text|message|remind)\b.{0,20}\b(?:when|whenever|if|once|as soon as)\b.*\b(?:drops?|falls?|dips?|goes (?:down|under|below|above|over|up|on sale)|gets (?:down|under|below|cheaper|above|over)|hits?|reach(?:es)?|is (?:under|below|less than|on sale))\b|\bwatch\b.{0,60}\bprices?\b|\bprices? (?:watch|alerts?|drop alerts?)\b|\bkeep an eye on\b.{0,60}\bprices?\b|\bstop watching\b/i;
const cash = (v, c = 'USD') => { try { return v.toLocaleString('en-US', { style: 'currency', currency: c, minimumFractionDigits: v % 1 ? 2 : 0 }); } catch { return `$${v}`; } };
/* The plain ones about prices he is already watching. */
export function priceAsk(text, P) {
  const t = String(text).trim().replace(/[.!?]+$/, '').replace(/^(?:(?:hey|ok|okay|so|jarvis|please)[, ]+)+/i, '').replace(/[’]/g, "'");
  if (/^(?:(?:what|which) (?:prices?|products?|things?) are you (?:watching|tracking|waiting (?:for|on))|what are you (?:watching|waiting) for(?: me)?|(?:show|list|check)(?: me)?(?: the| my| all)* (?:watched prices|prices you're watching|price (?:watch(?:es)?|alerts?)))(?: for me| right now)?$/i.test(t)) return { action: 'list' };
  const m = /^(?:stop|quit) (?:watching|tracking)(?: the| my)*(?: prices? (?:of|on|for))?(?: the| my)* (.+)$/i.exec(t); if (!m || !P.list.length) return null;
  if (/^(?:prices|everything|all(?: of them| prices)?)$/i.test(m[1])) return { action: 'stop', all: true }; return P.match(m[1]).length ? { action: 'stop', product: m[1] } : null;
}
export class Prices {
  /* app: web, quote(symbol), save(), changed(), tell(title, body, { url, id }) */
  constructor(app, list = []) { Object.assign(this, { app, list, busy: false }); }
  start() { setTimeout(() => this.look().catch(() => {}), 2 * M).unref(); setInterval(() => this.look().catch(e => console.error('prices:', e.message)), 5 * M).unref(); }
  reached(w, price = w.price) { return w.target ? (w.above ? price >= w.target : price <= w.target) : price <= w.first * .95; }
  aim(w) { return w.target ? `${w.above ? 'reaches' : 'drops to'} ${cash(w.target)}` : 'drops'; }
  match(t = '') { const w = String(t).toLowerCase().match(/[a-z\d]{2,}/g) || []; return !w.length ? [] : this.list.filter(x => w.some(y => `${x.name} ${x.symbol || ''}`.toLowerCase().split(/[^a-z\d]+/).includes(y))); }
  /* Starts one. `already` means it is there now, so there is nothing to wait for. */
  async add({ product, symbol, target, above }) {
    if (this.list.length >= 10) throw new Error('I’m already watching ten prices, sir. Stop one first.'); const base = { id: 'price-' + randomUUID(), made: Date.now(), checked: Date.now(), target: target > 0 ? +target : 0, above: !!above && target > 0, failed: 0 };
    let w; if (symbol) { const q = await this.app.quote(symbol).catch(() => null); if (!q) throw new Error(`I can’t find a price for ${symbol}, sir.`); w = { ...base, symbol, name: q.name || symbol, price: q.price, first: q.price, currency: q.currency }; }
    else {
      let r; try { r = await this.app.web.findPrices(product); } catch (e) { throw new Error(/captcha|refused/.test(e.code) ? 'The search site wants a human right now, sir. Try me again in a few minutes.' : 'I couldn’t look that up just now, sir. Try me again in a bit.'); }
      const l = r.offers.filter(o => o.inStock), sure = l.filter(o => !o.from), pages = (sure.length ? sure : l).sort((a, b) => a.price - b.price).slice(0, 4).map(o => ({ store: o.store, url: o.url, price: o.price }));
      if (!pages.length) throw new Error('I couldn’t find a store that lets me read its price, sir. A brand and model usually help.'); w = { ...base, name: product, price: pages[0].price, first: pages[0].price, store: pages[0].store, url: pages[0].url, pages };
    }
    if (w.target && this.reached(w)) return { already: true, w }; this.list.push(w); await this.app.save(); this.app.changed(); return { w };
  }
  async stop(...ids) { const gone = this.list.filter(w => ids.includes(w.id)); this.list.splice(0, this.list.length, ...this.list.filter(w => !ids.includes(w.id))); if (gone.length) { await this.app.save(); this.app.changed(); } return gone; }
  async back(gone) { for (const w of gone) if (!this.list.some(x => x.id === w.id)) this.list.push(w); await this.app.save(); this.app.changed(); }
  /* Stores are asked four times a day, one page after another. Stocks every five minutes, which costs one small request. */
  async look(now = Date.now(), all = false) {
    if (this.busy) return; this.busy = true; let moved = false;
    try { for (const w of [...this.list]) if (all || now - w.checked >= (w.symbol ? 4 * M : 6 * H)) { moved = true; await this.check(w, now); } } finally { this.busy = false; }
    if (moved) { await this.app.save(); this.app.changed(); }
  }
  async read(w) {
    if (w.symbol) { const q = await this.app.quote(w.symbol).catch(() => null); return q && !q.stale ? { price: q.price } : null; }
    let best = null; for (const p of w.pages) { const o = await this.app.web.priceAt(w.name, p.url).catch(() => null); if (!o) continue; p.price = o.price; p.out = !o.inStock; if (o.inStock && o.price >= w.first * .35 && (!best || o.price < best.price)) best = { price: o.price, store: p.store, url: p.url }; } return best; // two thirds off overnight is nearly always a misread page
  }
  async check(w, now = Date.now()) {
    w.checked = now; let b = await this.read(w); if (!b) { w.failed = (w.failed || 0) + 1; return; } w.failed = 0;
    if (this.reached(w, b.price) && !w.hit && !w.symbol) { const again = await this.app.web.priceAt(w.name, b.url).catch(() => null); if (!again?.inStock || Math.abs(again.price - b.price) > .01) return; } // read twice before he says anything
    if (!this.list.includes(w)) return; const was = w.price; Object.assign(w, b);
    if (!this.reached(w)) { if (w.hit && now - w.hit > D) w.hit = 0; return; } if (w.hit) return;
    w.hit = now; const start = w.first; if (!w.target) { w.first = b.price; w.hit = 0; }
    await this.app.tell(`${w.name} ${w.above ? 'is up to' : 'dropped to'} ${cash(b.price, w.currency)}`, w.symbol ? `It was ${cash(was, w.currency)} when I last looked.` : `At ${w.store}. It was ${cash(start)} when you asked me to watch it.`, { url: w.url, id: w.id });
  }
}
/* What he says about prices. */
export async function priceDo(j, a) {
  const P = j.app.prices, rows = l => ({ lines: l.map(w => w.name), rows: l.map(w => [w.name, `${cash(w.price, w.currency)}${w.target ? `, waiting for ${cash(w.target, w.currency)}` : ''}`]) });
  if (a.action === 'list') return P.list.length ? { say: `I’m watching ${P.list.length === 1 ? 'one price' : `${P.list.length} prices`}, sir.`, ...rows(P.list) } : { say: 'I’m not watching any prices, sir.' };
  if (a.action === 'stop') { const said = a.product || a.symbol, l = said ? P.match(said) : P.list; if (!l.length) return { say: P.list.length ? 'I’m not watching that one, sir.' : 'I’m not watching any prices, sir.' }; if (l.length > 1 && !a.all) return { say: 'Which one should I stop, sir?', buttons: l.slice(0, 6).map(w => ({ label: w.name.slice(0, 40), do: j.offer(async () => { const gone = await P.stop(w.id); return j.undo(`Okay, I’ve stopped watching ${w.name}.`, () => P.back(gone)); }) })) }; const gone = await P.stop(...l.map(w => w.id)); return j.undo(`Okay, I’ve stopped watching ${join(gone.map(w => w.name))}.`, () => P.back(gone)); }
  if (!a.product && !a.symbol) return { say: 'Which product, sir? The brand and model help.' };
  let r; try { r = await P.add(a); } catch (e) { return { say: e.message }; } const { w, already } = r, at = w.store ? ` at ${w.store}` : '';
  if (already) return { say: `It’s there already, sir: ${cash(w.price, w.currency)}${at}.` };
  return j.undo(`I’m on it. ${w.symbol ? `${w.name} is at ${cash(w.price, w.currency)} now` : `The lowest I can find is ${cash(w.price)}${at}`}, and I’ll tell you when it ${P.aim(w)}.`, () => P.stop(w.id));
}
