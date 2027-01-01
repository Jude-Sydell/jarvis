/* A conversation in the drop-down tab: the shortcut opens it, he listens until you stop, answers out loud, and works on
   whatever is on screen when that is what you asked for. Stop, Escape or the shortcut again ends all of it at once. */
import { Pause, breaths } from './public/speech.js';

const END = /^(no|nope|nothing|that'?s (all|it)|thanks?|thank you|i'?m good|all good|stop|bye)\b.{0,24}$/i;
const UNPILOT = /^(?:please |ok(?:ay)? )?(?:exit|leave|end|quit|cancel|turn off|switch off|get out of|come out of|stop) (?:the )?(?:pilot(?: mode)?|auto ?-?pilot)\b|^i'?ll take (?:it )?(?:from here|over|it back)\b|^(?:give|hand) (?:it|me) back\b/i;
/* "Hey Jarvis, take over" is the one way in. A task can follow after a comma, "and" or "then" ("take over and rename these files"), but "take over the meeting notes" is an ordinary request. */
const PILOT = /^(?:(?:hey |ok(?:ay)? )?jarvis[,.!]? +)?(?:(?:please|can you|could you|now) +)?take over\b(.*)$/i;
/* The task that came with it, '' for none, or null when it isn't a request to take over. */
export function pilotAsk(text) {
  const m = PILOT.exec(String(text).trim()); if (!m) return null; const rest = m[1];
  if (/^[\s.!?,]*$/.test(rest)) return ''; if (!/^\s*[,.:;!-]|^\s+(?:and|then|now)\b/i.test(rest)) return null;
  return rest.replace(/^[\s,.:;!-]*(?:(?:and|then|now|please)\b[\s,]*)*/i, '').replace(/[.!?\s]+$/, '').trim();
}
/* "What's on my screen?" and the like: he only looks and answers. */
export function screenAsk(text) {
  const t = String(text).trim(); if (t.length > 90 || /\b(?:open|click|press|type|send|reply|fill|close|delete|buy|search|write|scroll|go to)\b/i.test(t)) return false;
  return /\bwhat(?:'?s| is) (?:on|up on) (?:my |the |this )?screen\b|\bwhat am i (?:looking at|seeing)\b|\b(?:read|describe)(?: me)? (?:my|the|this|what'?s on (?:my|the)) screen\b|\bwhat (?:does|did) (?:this|that|it) say\b|\bwhat'?s (?:this|that) say\b/i.test(t);
}
const LOOK = 'Look at the screen and answer in two or three short spoken sentences. Only look: do not click, press or type anything.';

export class TabTalk {
  constructor({ tab, helper, mouth, ask, hands, busy, idle = () => {}, log = console.error, hold = 2600, fit = t => t, unname = t => t }) {
    Object.assign(this, { tab, helper, mouth, askJarvis: ask, hands, busy, idle, log, hold, fit, unname }); this.run = 0; this.state = ''; this.waiting = null; this.mic = false;
    tab.on('open', e => this.open(e)); tab.on('close', () => this.on && this.close()); tab.on('stop', () => this.close(true));
    tab.on('answer', e => { const w = this.waiting; this.waiting = null; w?.(e.value === 'yes'); });
    helper.on('level', m => { if (!this.mic) return; this.tab.send('level', { level: m.level }); if (this.pause) this.noted(this.pause.level(m.level, performance.now())); });
    helper.on('heard', m => { if (!this.mic) return; if (m.text) this.show('listen', { text: m.text }); if (this.pause) this.noted(this.pause.hear(m.text, performance.now())); });
    helper.on('final', m => { const f = this.final; this.final = null; f?.(m.text || ''); });
  }
  get on() { return !!this.state; }
  show(state, more = {}) { this.state = state; if (more.text && state !== 'think') { const i = more.text.indexOf('\n\n'), end = i < 0 ? more.text.length : i; more = { ...more, text: this.fit(more.text.slice(0, end)) + more.text.slice(end) }; } this.tab.send('show', { state, ...more }); }
  open(front) { if (this.on && this.state !== 'note') return this.close(); if (this.on) this.close(); if (this.busy()) return this.tab.send('hide'); this.startPilot = !!front?.pilot; this.over = front?.app ? { app: front.app, title: String(front.title || '').slice(0, 90) } : null; this.talk(++this.run).catch(e => this.oops(e)); }
  /* Everything stops here: the microphone, his voice, the task and any question that was waiting. */
  close(stopped) {
    const flew = this.pilot; this.run++; this.state = ''; this.pilot = false; this.kept = null; this.abort?.abort(); this.abort = null; const w = this.waiting; this.waiting = null; w?.(false); const f = this.final; this.final = null; f?.('');
    if (this.mic) { this.mic = false; this.helper.ask('hush').catch(() => {}); } this.mouth.hush(); if (!stopped) this.tab.send('hide'); this.idle(flew); // after a stop the tab says so itself, then goes
  }
  oops(e) { this.log('tab:', e.message); if (!this.on) return; const mine = ++this.run; if (this.mic) { this.mic = false; this.helper.ask('hush').catch(() => {}); } this.show('note', { text: /Jarvis|microphone|permission|access/i.test(e.message) ? e.message : 'Something went wrong on my end, sir. Try that again?' }); void mine; }
  noted(s) { if (s === 'done' || s === 'silent') { this.pause = null; this.mic = false; this.helper.ask('hush').catch(() => this.final?.('')); } }
  async hear(mine, first) {
    const kept = this.kept; this.kept = null; this.show('listen', { text: first ? '' : this.pilot ? `Pilot mode. Anything else, sir?${kept ? `\n\n${kept}` : ''}` : 'Anything else, sir?', level: 0 }); const done = new Promise(ok => (this.final = ok)); this.mic = true;
    try { await this.helper.ask('listen', {}, 120000); } catch (e) { this.mic = false; this.final = null; throw e; }
    if (mine !== this.run) { this.mic = false; this.helper.ask('hush').catch(() => {}); return ''; } this.pause = new Pause(performance.now(), { words: true });
    const t = setTimeout(() => this.final?.(''), 65000); try { return (await done).trim(); } finally { clearTimeout(t); this.mic = false; this.pause = null; }
  }
  /* Pilot mode goes on for longer, but not for ever: the microphone should not stay open all day. */
  async talk(mine) {
    if (this.startPilot) { this.startPilot = false; this.pilot = true; this.hands.prime?.(); if (!await this.say('Taking over, sir. Tell me what to do, and press Escape twice to stop me.', mine)) return; } // ⌘⇧Return, or keys of your own, go straight into pilot mode
    for (let turn = 0; turn < (this.pilot ? 40 : 12) && mine === this.run; turn++) {
      const text = this.unname(await this.hear(mine, !turn)); if (mine !== this.run) return; if (!text || (turn && (END.test(text) || this.pilot && UNPILOT.test(text)))) return this.close();
      const more = await this.turn(text, mine); if (mine !== this.run || !more) return;
    }
    if (mine === this.run) this.close();
  }
  /* One request. A question about the screen only looks; in pilot mode everything else goes straight to the hands, which still ask before anything is sent, submitted or deleted. */
  async turn(text, mine) {
    if (screenAsk(text)) { const more = await this.work(`${text}\n\n${LOOK}`, mine, { look: true }); return this.pilot ? mine === this.run : more; }
    const task = pilotAsk(text);
    if (task !== null) { this.pilot = true; if (!task) this.hands.prime?.(); if (!task) return this.say('Taking over, sir. Tell me what to do, and press Escape twice to stop me.', mine); text = task; }
    if (this.pilot) { await this.work(text, mine); return mine === this.run; }
    this.show('think', { text }); const r = await this.askJarvis(text, this.over); if (mine !== this.run) return false;
    return r.hands ? this.work(r.hands, mine) : this.answer(r, mine);
  }
  async answer(r, mine) {
    const rows = r.rows?.length ? r.rows.map(([a, b]) => (b ? `${a}  ${b}` : a)).join('\n') : '';
    if (r.buttons?.length && r.ask) { const yes = r.buttons[0]; this.saying(r.say, mine); const ok = await this.confirm(r.say, { yes: yes.label, no: 'Never mind' }); if (mine !== this.run) return false; if (!ok) return this.say('Okay, sir. Leaving it.', mine); const x = await r.take(yes.do); return this.say(x.say, mine); }
    if (rows) { this.show('note', { text: `${r.say}\n\n${rows}` }); await this.voice(r.say, mine); return false; }
    return this.say(r.say, mine);
  }
  async say(text, mine) { this.show('speak', { text }); await this.voice(text, mine); return mine === this.run; }
  saying(text, mine) { this.voice(text, mine).catch(() => {}); }
  /* A breath at a time, the next one made while this one plays. If his own voice fails, the Mac's built-in one says it. */
  async voice(text, mine) {
    const parts = breaths([text]); let next = this.mouth.make(parts[0] || text);
    try { for (let i = 0; i < parts.length; i++) { const l = await next; if (mine !== this.run) return; next = parts[i + 1] ? this.mouth.make(parts[i + 1]) : null; next?.catch(() => {}); const t0 = Date.now() + 120, beat = setInterval(() => this.tab.send('level', { level: l.env[Math.max(0, Math.floor((Date.now() - t0) * .03))] || 0 }), 50); try { const r = await this.mouth.play(l.id); if (r.muted) this.show('note', { text: `${text}\n\nYour Mac is muted, so you couldn’t hear me.` }); } finally { clearInterval(beat); } if (mine !== this.run) return; } }
    catch (e) { if (mine !== this.run) return; this.log('voice:', e.message); await this.helper.ask('speak', { text: String(text).slice(0, 900) }).catch(() => {}); await new Promise(ok => setTimeout(ok, Math.min(20000, 900 + text.length * 62))); }
  }
  /* Something he brings up himself, like a timer that is done. Never in the middle of anything else. False if it has to wait. */
  async tell(text, { aloud = false, links, stay = 15000 } = {}) {
    if (this.on || this.busy()) return false; const mine = ++this.run;
    if (aloud) await this.say(text, mine); if (mine !== this.run) return true; this.show('note', { text, ...(links ? { links } : {}) });
    setTimeout(() => { if (mine === this.run && this.state === 'note') this.close(); }, stay).unref?.(); return true;
  }
  /* Only a click on the button counts as yes, never something overheard. */
  confirm(question, { yes = 'Yes', no = 'No' } = {}) { this.waiting?.(false); return new Promise(ok => { let t; const done = v => { clearTimeout(t); if (this.waiting === done) this.waiting = null; ok(v); }; this.waiting = done; this.show('ask', { text: question, yes, no }); t = setTimeout(() => done(false), 120000); }); }
  /* Also started from the dashboard, which is why it can open the tab itself. */
  async start(request) { if (this.on) this.close(); const mine = ++this.run; try { await this.work(request, mine); } catch (e) { this.oops(e); } }
  async work(request, mine, how = {}) {
    this.abort = new AbortController(); this.show('work', { text: this.pilot ? 'Pilot mode' : 'Having a look' }); this.tab.send('resume');
    let r; try { r = await this.hands.run(request, { signal: this.abort.signal, ...how }); } catch (e) { if (mine !== this.run) return false; throw e; } finally { if (mine === this.run) this.abort = null; }
    if (mine !== this.run) return false; const need = /Screen Recording turned on/.test(r.said) ? 'screen' : /Accessibility turned on/.test(r.said) ? 'access' : ''; if (need) this.tab.ask('perms', { ask: need }, 60000).catch(() => {}); // macOS shows its own prompt, which only you can answer
    const links = (r.links || []).map(l => `[${String(l.title || l.url).replace(/[[\]\n]/g, ' ')}](${String(l.url).replace(/[()]/g, c => (c === '(' ? '%28' : '%29'))})`).join('\n'), note = [r.note, r.note?.includes?.('http') ? '' : links].filter(Boolean).join('\n\n');
    if (!note) return this.say(r.said, mine); this.show('note', { text: `${r.said}\n\n${note}`, links: r.links }); await this.voice(r.said, mine);
    if (this.pilot && mine === this.run) this.kept = `${r.said}\n\n${note}`; return false; // in pilot mode he listens on, with the result still on the tab
  }
}
