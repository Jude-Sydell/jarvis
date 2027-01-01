/* Decides what is worth interrupting you for, and when. */
import { push, newKeys, checkSub } from './push.mjs';
const M = 6e4, H = 60 * M, D = 24 * H, cut = (s, n = 90) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), day = t => new Date(t).setHours(0, 0, 0, 0);
const span = ms => { const m = Math.max(1, Math.round(ms / M)); return m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? '' : 's'}`; };
const list = l => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const KINDS = { school: true, event: true, mail: true, timer: true, rain: true, price: true };

/* Everything that is due to be sent at this moment. Each alert carries the keys that stop it being sent twice. */
export function dueNow(items, now, { kinds = KINDS, sent = {}, since = 0, checked = () => false } = {}) {
  const out = [], hour = new Date(now).getHours(), tomorrow = new Date(now).setHours(24, 0, 0, 0), real = items.filter(i => i.title), add = (keys, title, body, i, ttl) => { if (keys.some(k => !sent[k])) out.push({ keys, title, body: cut(body, 180), id: i.id, ttl }); };
  if (kinds.school) {
    const school = real.filter(i => i.kind === 'school' && i.at);
    if (hour >= 19 && hour < 22) for (const test of [true, false]) {
      const key = i => `eve:${i.id}:${day(i.at)}`, l = school.filter(i => !!i.test === test && day(i.at) === tomorrow && !sent[key(i)]); if (!l.length) continue;
      const early = !test && l.filter(i => new Date(i.at).getHours() < 12 && !i.allDay); add(l.map(key), l.length === 1 ? (test ? 'Test tomorrow' : 'Due tomorrow') : `${l.length} ${test ? 'tests' : 'things due'} tomorrow`, list(l.map(i => cut(i.title, 60) + (early && early.includes(i) ? ` (${time(i.at)})` : ''))), l[0], (22 - hour) * 3600);
    }
    for (const i of school) if (!i.test && !i.allDay && i.at > now && i.at - now <= 3 * H && hour >= 7) add([`last:${i.id}:${i.at}`], `Due in ${span(i.at - now)}`, i.title + (checked(i.id) ? '. Not turned in yet.' : ''), i, (i.at - now) / 1000);
  }
  if (kinds.event) {
    for (const i of real) {
      if (i.kind === 'event' && !i.allDay && i.at > now && i.at - now <= 30 * M) add([`soon:${i.id}:${i.at}`], `${cut(i.title, 60)} in ${span(i.at - now)}`, [time(i.at), i.where].filter(Boolean).join(', '), i, (i.at - now) / 1000);
      if (i.kind === 'note' && i.at) { const at = i.allDay ? new Date(i.at).setHours(8, 0, 0, 0) : i.at; if (now >= at && now - at < (i.allDay ? 12 * H : 30 * M)) add([`note:${i.id}:${i.at}`], 'Reminder', i.title, i, 3600); }
    }
  }
  if (kinds.mail && hour >= 7 && hour < 22) for (const i of real) if (i.kind === 'mail' && i.unread && i.score >= 7 && i.at > since && now - i.at < 12 * H) add([i.id], `Email from ${cut(i.from || 'someone', 50)}`, i.title, i, 6 * 3600);
  return out;
}

export class Alerts {
  /* app: devices(), kinds(), since(), keys(), site(), state(), checkWork(), notTurnedIn(id), save() */
  constructor(app, sent) { Object.assign(this, { app, sent, busy: false }); }
  start() { setInterval(() => this.look().catch(e => console.error('alerts:', e.message)), M).unref(); setTimeout(() => this.look().catch(() => {}), 8000).unref(); }
  phones() { return this.app.devices().filter(d => d.push); }
  async look(now = Date.now()) {
    if (this.busy || !this.phones().length) return; this.busy = true;
    try {
      const find = async () => dueNow(await this.app.items(), now, { kinds: this.app.kinds(), sent: this.sent.map, since: this.app.since(), checked: this.app.notTurnedIn });
      let due = await find(); if (due.some(a => a.keys.some(k => /^(eve|last):work-/.test(k)))) { await this.app.checkWork(); due = await find(); } // you may have turned it in since the last look
      for (const a of due) if (await this.send(a)) for (const k of a.keys) this.sent.map[k] = now;
      for (const [k, t] of Object.entries(this.sent.map)) if (now - t > 40 * D) delete this.sent.map[k]; if (due.length) await this.sent.save();
    } finally { this.busy = false; }
  }
  /* True once at least one phone has been handed it. Phones that no longer want any are forgotten. */
  async send({ title, body, id = '', keys = [], ttl }, only) {
    let any = false, lost = false;
    for (const d of this.phones()) {
      if (only && d.id !== only) continue;
      try { const r = await push(d.push, { title, body, id, tag: keys[0] || 'jarvis' }, { keys: this.app.keys(), site: this.app.site(), ttl }); if (r.ok) any = true; else if (r.gone) { console.error('alerts: that phone is no longer signed up,', r.status, r.why); d.dead = d.push.endpoint; delete d.push; lost = true; } else console.error('alerts: refused', r.status, r.why); }
      catch (e) { console.error('alerts: not sent,', e.message); }
    }
    if (lost) await this.app.save(); return any;
  }
}
export { newKeys, checkSub };
