/* The first time Jarvis opens: a few short steps, all of them optional, then a small line at the bottom while his brain and voice arrive.
   Only on the Mac. When everything was set up long ago this asks once, adds nothing to the page and never asks again. */
import { address, wearing, clean, BARE, PALETTES, LOOKS } from './look.js';
import { yours } from './help.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const AGAIN = 3000, GONE = 340;

/* How long a download has left, in ms, or 0 while nobody can honestly say: it needs half a minute of a speed that holds. */
export class Gauge {
  constructor() { this.seen = []; }
  add(done, now) { const s = this.seen; if (s.length && done < s.at(-1)[1]) s.length = 0; s.push([now, done]); while (now - s[0][0] > 9e4) s.shift(); }
  left(total) {
    const s = this.seen; if (s.length < 5) return 0; const [t0, d0] = s[0], [t1, d1] = s.at(-1), m = s.find(x => x[0] >= (t0 + t1) / 2); if (t1 - t0 < 27e3 || m === s.at(-1)) return 0;
    const a = (m[1] - d0) / (m[0] - t0), b = (d1 - m[1]) / (t1 - m[0]); return !(a > 0 && b > 0) || Math.abs(a - b) > .35 * Math.max(a, b) ? 0 : Math.max(0, total - d1) / ((d1 - d0) / (t1 - t0));
  }
}
export const howLong = ms => { if (!(ms > 0)) return ''; const m = ms / 6e4, h = Math.round(m / 60); return m < 1.5 ? 'about a minute left' : m < 20 ? `about ${Math.round(m)} minutes left` : m < 57 ? `about ${Math.round(m / 5) * 5} minutes left` : h < 2 ? 'about an hour left' : `about ${h} hours left`; };
export const percent = p => (p.total > 0 ? Math.max(0, Math.min(99, Math.floor(p.done / p.total * 100))) : null); // 100 is for when it is really ready
const size = b => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
const ready = p => !p || p.state === 'ready';

/* The school boxes, for the welcome and for Sources. k starts their ids, so both can be on the page at once. */
const BOXES = { schoology: ['Schoology address', 'What the address bar shows when you’re signed in at school, like https://yourschool.schoology.com'], campus: ['Infinite Campus address', 'Like https://yourdistrict.infinitecampus.org'], district: ['Infinite Campus district code', 'The word after /portal/students/ at sign-in'] };
const boxes = (k, names) => names.map(name => { const [label, hint] = BOXES[name], id = `${k}-${name}`; return `<div><label for="${id}">${label}</label><input id="${id}" name="${name}" maxlength="200" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="${id}-hint ${id}-err"><small id="${id}-hint">${hint}</small><p class="err" id="${id}-err" role="alert"></p></div>`; }).join('');
const fields = k => boxes(k, Object.keys(BOXES));
const typed = f => Object.fromEntries($$('input:not([type=radio])', f).map(i => [i.name, i.value.trim()]));
const wrong = (f, name, text) => { const i = $(`[name=${name}]`, f); $(`#${i.id}-err`, f).textContent = text; text ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); };
const point = (f, name, text) => { wrong(f, name, text); const i = $(`[name=${name}]`, f); i.focus(); i.select(); i.parentElement.scrollIntoView({ block: 'nearest' }); };
/* The Mac says what is wrong in a sentence. It goes beside the box it is about. */
const about = (e, v) => (e.status !== 400 ? '' : /district code/i.test(e.message) ? 'district' : /schoology address/i.test(e.message) ? 'schoology' : /campus address/i.test(e.message) ? 'campus' : ['schoology', 'campus', 'district'].find(k => v[k]) || '');
const ask = async (url = '/api/setup', body) => {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), j = await r.json().catch(() => null);
  if (!r.ok || !j?.brain) throw Object.assign(new Error(j?.error || 'That didn’t save. Try again in a moment.'), { status: r.status }); return j;
}, plain = e => (e.status ? e.message : 'Jarvis isn’t answering. Try again in a moment.');

/* ---- the steps. Every one can be left with Skip, and nothing in them is needed for him to work. ---- */
const LAST = 3, dot = (p, on) => `<label><input type="radio" name="wPalette" value="${p}"${on ? ' checked' : ''}><i style="background:radial-gradient(circle,${PALETTES[p].dots} 0 28%,${PALETTES[p].bg} 32%)"></i><span>${LOOKS.palette[p].name}</span></label>`;
const chips = (k, l) => Object.entries(LOOKS[k]).map(([v, { name }]) => `<label><input type="radio" name="w-${k}" value="${v}"${l[k] === v ? ' checked' : ''}><span>${name}</span></label>`).join('');
const acts = (n, go, skip) => `<p class="err" id="wErr" role="alert"></p><div class="acts"><button class="solid">${go}</button>${skip ? `<button type="button" class="ghost" data-do="${n ? 'next' : 'skip'}">${skip}</button>` : ''}${n ? '<button type="button" class="back" data-do="back">Back</button>' : ''}<span class="of">${n + 1} of ${LAST + 1}</span></div>`;
const STEPS = [
  () => `<h2 id="welcomeTitle"><label for="wName">What should I call you?</label></h2><p id="wAbout">Setup takes about a minute. You can skip any of it, and it all stays on this Mac.</p>
    <input id="wName" name="name" maxlength="60" placeholder="Your name" autocomplete="off" spellcheck="false" aria-describedby="wAbout wName-err"><p class="err" id="wName-err" role="alert"></p>`,
  l => `<h2 id="welcomeTitle" tabindex="-1">How should I look?</h2><p>Pick anything and I change right away. There is much more under Look, bottom right.</p>
    <fieldset class="dots"><legend>Colors</legend><div>${Object.keys(PALETTES).map(p => dot(p, l.palette === p)).join('')}</div></fieldset>
    <fieldset class="chips"><legend>Globe</legend><div>${chips('globe', l)}</div></fieldset><fieldset class="chips"><legend>How much I say</legend><div>${chips('replies', l)}</div></fieldset>`,
  () => `<h2 id="welcomeTitle" tabindex="-1">What do you want to connect?</h2><p>Only what you use. Email, photos and your phone can be added any time in Sources, on the globe.</p>
    <div class="row"><span><b>Calendar</b><small id="wCal" role="status">See your events, and have me add or move them</small></span><button type="button" class="ghost" data-do="calendar">Connect</button></div>
    <details><summary>I use Schoology</summary><div class="fields">${boxes('w', ['schoology'])}</div></details><details><summary>I use Infinite Campus</summary><div class="fields">${boxes('w', ['campus', 'district'])}</div></details>`,
  (l, s, name) => yours(`<h2 id="welcomeTitle" tabindex="-1">${name ? 'You’re set. Here’s how I work.' : 'Here’s how I work.'}</h2>${ready(s.brain) ? '' : '<p>My brain is still downloading, so talking and pilot mode start once it’s here. The bottom of the screen shows how far along it is.</p>'}
    <div class="two"><section><h3>The basics</h3><ul><li><b>Talk:</b> say “Hey Jarvis”, or double-click the globe. Click it once to type.</li><li><b>Let me take over:</b> say “Hey Jarvis, take over” or press <kbd>⌘</kbd><kbd>⇧</kbd><kbd>Return</kbd>, then tell me what to do. I use the mouse and keyboard for you.</li><li><b>From any app:</b> press <kbd>⌘</kbd><kbd>⇧</kbd><kbd>Space</kbd> and ask about what’s on your screen.</li><li><b>Stop me:</b> press <kbd>Esc</kbd> twice, any time. Say “that’s all” to finish.</li></ul></section>
    <section><h3>What your Mac may ask</h3><ul><li><b>Microphone</b> and <b>Speech Recognition:</b> to hear you.</li><li><b>Accessibility:</b> to click and type when I take over.</li><li><b>Screen Recording:</b> to see the window you ask about.</li><li><b>Calendar:</b> only if you connect it.</li></ul></section></div>
    <p>Say yes only to the permissions you want. Everything here is also under Help, bottom left.</p>`, l)
];

/* The same boxes in Sources, for later. The part stays hidden if the Mac has no answer about them. */
export const schoolHtml = open => `<details name="src" id="schoolSrc" hidden${open ? ' open' : ''}><summary>School addresses<small></small></summary><form autocomplete="off" novalidate><p>Only for students whose school uses Schoology or Infinite Campus. Leave empty what you don’t use.</p><div class="fields">${fields('s')}</div><div class="acts"><button class="solid">Save</button></div></form></details>`;
export function schoolCard(el, { toast, seat, saved, focus }) {
  const f = $('form', el), b = $('.solid', f), show = s => { for (const i of $$('input', f)) i.value = s.sites?.[i.name] || ''; $('summary small', el).textContent = s.sites?.schoology || s.sites?.campus ? 'Saved' : 'Not set'; };
  el.ontoggle = seat; f.oninput = e => wrong(f, e.target.name, '');
  f.onsubmit = async e => {
    e.preventDefault(); if (b.disabled) return; const v = typed(f); b.disabled = true; b.textContent = 'Saving'; for (const k in v) wrong(f, k, '');
    try { show(await ask('/api/setup', v)); toast('School addresses saved'); saved(); } catch (x) { const k = about(x, v); if (k) point(f, k, x.message); else toast(plain(x)); } finally { b.disabled = false; b.textContent = 'Save'; if (el.isConnected) seat(); }
  };
  ask().then(s => { show(s); el.hidden = false; if (el.isConnected) { seat(); if (focus) $(`[name=${focus === 'campus' ? 'campus' : 'schoology'}]`, f).focus(); } }).catch(() => {});
}

export function mountWelcome({ root, globe, mac, clear, place, saved, room }) {
  let now = null, page = '', step = 0, el = null, line = null, timer = 0, asking = false, stopped = false, worked = false, sending = false, trying = false, gauge = new Gauge(), eta = '', etaAt = 0, told = '';

  /* ---- asking the Mac ---- */
  const busy = () => !!now && !(ready(now.brain) && ready(now.voice));
  const look = async () => { if (asking || stopped || document.hidden) return; clearTimeout(timer); asking = true; try { take(await ask()); } catch (e) { if (e.status === 404) return stop(); } finally { asking = false; } next(); };
  const next = () => { clearTimeout(timer); if (!stopped && busy()) timer = setTimeout(look, AGAIN); };
  const stop = () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', look); drop(); };
  function take(s) { const b = s.brain; now = s; if (b.state === 'downloading') gauge.add(b.done, performance.now()); else gauge = new Gauge(); draw(); if (!busy()) stopped = true; }

  /* ---- the welcome: the globe sinks out of the way, as it does for a chat ---- */
  function open() {
    if (page) return; dispatchEvent(new Event('jarvis-stop')); clear(); page = 'ask'; root.classList.add('welcoming'); place(); globe.chat = globe.open = true; globe.wake();
    el = document.createElement('section'); el.id = 'welcome'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'welcomeTitle'); root.append(el);
    el.oninput = e => { const { name, value } = e.target; if (e.target.type === 'radio') return wear(name === 'wPalette' ? { palette: value, ...BARE } : { [name.slice(2)]: value }); wrong(el, name, ''); $('#wErr', el).textContent = ''; };
    el.onclick = e => { const b = e.target.closest('[data-do]'), d = b?.dataset.do; if (!d || sending) return; if (d === 'skip') show(LAST); else if (d === 'next') show(step + 1); else if (d === 'back') show(step - 1); else calendar(b); };
    show(0);
  }
  function show(n) {
    step = n; page = n === LAST ? 'note' : 'ask'; el.innerHTML = `<form autocomplete="off" novalidate><div class="body">${STEPS[n](clean(wearing()), now, now.name)}</div>${acts(n, n === LAST ? 'Start' : 'Next', ['Skip setup', 'Skip', 'Skip'][n])}</form>`; el.dataset.step = n;
    $('form', el).onsubmit = e => { e.preventDefault(); go(); };
    for (const d of $$('details', el)) d.ontoggle = () => { if (d.open) $('input', d).focus(); d.scrollIntoView({ block: 'nearest' }); };
    for (const i of $$('.fields input', el)) if (i.value = now.sites?.[i.name] || '') i.closest('details').open = true;
    if (!n) $('#wName', el).value = now.name || ''; $(n ? 'h2' : '#wName', el).focus({ preventScroll: true });
  }
  /* Each step is kept as you leave it. The last one is what marks the welcome as done, so a window closed halfway starts it again. */
  async function go() {
    if (sending) return; const v = typed(el), b = $('.solid', el), say = $('#wErr', el); if (step === 1) return show(2); if (step === LAST) { ask('/api/setup', {}).then(s => { take(s); next(); }).catch(() => {}); return close(); }
    sending = true; b.disabled = true; say.textContent = ''; for (const k in v) wrong(el, k, '');
    try {
      if (v.campus && !v.district && !/\/portal\/\w+\/[\w.-]+/.test(v.campus)) throw Object.assign(new Error('I need the district code too. It is the word after /portal/students/ in the sign-in address, or paste that whole address above.'), { status: 400, at: 'district' });
      const s = await ask('/api/setup', { ...v, more: true }); take(s); next(); if (!step && v.name) await callMe(v.name); saved(); sending = false; show(step + 1);
    } catch (e) { const k = e.at || about(e, v); b.disabled = false; if (k) { const d = $(`[name=${k}]`, el).closest('details'); if (d) d.open = true; point(el, k, e.message); } else { say.textContent = plain(e); b.focus(); } }
    finally { sending = false; }
  }
  /* The name is also what he says instead of "sir". It is kept with the look, where Look can change it, and that has room for a short name only. */
  const callMe = name => { const who = [name, name.split(/\s+/)[0]].find(n => /^[\p{L}\p{M}'’ .-]{1,20}$/u.test(n)); return who ? wear({ callme: who }) : null; };
  const wear = async v => { try { await fetch('/api/look', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) }); saved(); } catch {} };
  async function calendar(b) {
    const say = $('#wCal', el), put = t => { if (say.isConnected) say.textContent = t; }; b.disabled = true; put('Your Mac is asking for permission. Choose Allow Full Access.');
    try { const r = await fetch('/api/mac', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"on":true}' }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'That didn’t work. You can try again in Sources.'), { status: r.status }); put('Connected'); b.textContent = 'Done'; saved(); } catch (e) { put(plain(e)); b.disabled = false; }
  }
  function close() { if (!page) return; page = ''; const old = el; el = null; old.inert = true; old.classList.add('leaving'); setTimeout(() => old.remove(), GONE); root.classList.remove('welcoming'); globe.chat = globe.open = false; globe.pulse(); draw(); $('#core').focus({ preventScroll: true }); }
  const keys = e => { if (!page || e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) page === 'ask' ? show(LAST) : go(); } else if (el.contains(e.target)) e.stopPropagation(); };

  /* ---- the line at the bottom ---- */
  const put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  /* A screen reader hears the start, each quarter, anything that went wrong and the end. Not every percent. */
  const tell = t => { if (t !== told) { told = t; line.after.textContent = t; } };
  function draw() {
    if (page || !now) return; if (!busy()) return worked ? finish() : drop(); worked = true;
    if (!line) {
      const box = document.createElement('div'); box.id = 'setup'; box.tabIndex = -1; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Setting up'); box.innerHTML = '<p class="how"></p><i role="progressbar" aria-valuemin="0" aria-valuemax="100"><b></b></i><p class="err"></p><button type="button">Try again</button>';
      const after = document.createElement('p'); after.className = 'sr'; after.setAttribute('role', 'status'); root.append(box, after); line = { box, after }; $('button', box).onclick = retry; root.classList.add('setting');
    }
    const { box } = line, { brain, voice } = now, on = x => x?.state === 'downloading', bad = [brain, voice].find(x => x?.state === 'error'), left = [brain, voice].filter(x => !ready(x) && x.state !== 'error'), p = left.find(on) || left[0], pc = p && on(p) ? percent(p) : null, bar = $('i', box);
    if (on(brain)) { const t = howLong(gauge.left(brain.total)), at = performance.now(); if (t) { eta = t; etaAt = at; } else if (at - etaAt > 15e3) eta = ''; } else eta = '';
    const mine = p === voice ? 'voice' : 'brain', what = !p ? '' : ready(brain) ? 'My voice is on its way' : on(p) ? `Downloading my ${mine}` : `Getting ready to download my ${mine}`, more = !p || pc == null || ready(brain) ? '' : `, ${pc}% of ${size(p.total)}`;
    put($('.how', box), what + more + (p === brain && eta ? `, ${eta}` : more && p === voice && brain.state === 'waiting' ? '. My brain is next' : '')); $('.how', box).hidden = !p; bar.hidden = pc == null; if (pc != null) { $('b', bar).style.scale = `${Math.min(1, p.done / p.total)} 1`; bar.setAttribute('aria-valuenow', pc); bar.setAttribute('aria-label', `Downloading my ${mine}`); }
    put($('.err', box), bad ? bad.error || `My ${bad === brain ? 'brain' : 'voice'} didn’t download.` : ''); const b = $('button', box); if (!bad && document.activeElement === b) box.focus({ preventScroll: true }); b.hidden = !bad; box.classList.toggle('bad', !!bad);
    tell(bad ? $('.err', box).textContent : what + (pc >= 25 ? `, ${Math.floor(pc / 25) * 25}% done` : '')); room(box.offsetHeight + 22);
  }
  async function retry(e) { const b = e.currentTarget; if (trying) return; trying = true; put(b, 'Trying again'); try { stopped = false; take(await ask('/api/setup/retry', {})); } catch {} finally { trying = false; put(b, 'Try again'); next(); } }
  function finish() { if (!line || line.done) return; line.done = true; const { box } = line, had = box.contains(document.activeElement); $('i', box).hidden = $('.err', box).hidden = $('button', box).hidden = true; $('.how', box).hidden = false; put($('.how', box), address('All set, sir.')); tell(address('All set, sir.')); if (had) $('#core').focus({ preventScroll: true }); const l = line; setTimeout(() => { l.box.classList.add('gone'); setTimeout(drop, 600); }, 4000); }
  function drop() { if (!line) return; line.box.remove(); line.after.remove(); line = null; root.classList.remove('setting'); room(0); }

  /* ---- the first look. Anything but a clear answer means there is nothing to do. ---- */
  if (mac()) {
    addEventListener('keydown', keys, true); addEventListener('jarvis-setup', () => ask().then(s => { now = s; open(); }).catch(() => {})); // Help can start it again
    ask().then(s => { if (s.first) now = s; if (!s.first && ready(s.brain) && ready(s.voice)) return; document.addEventListener('visibilitychange', look); addEventListener('resize', draw); if (s.first) open(); take(s); next(); }).catch(() => {});
  }
  return { get shown() { return !!page; } };
}
