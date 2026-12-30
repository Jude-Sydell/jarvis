/* The Help button and its panel: how each part of Jarvis works, in a few lines each. It opens and closes like Look, from the other side. */
import { wearing } from './look.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* [title, Mac only, html]. Only what Jarvis really does. */
export const TOPICS = [
  ['Setting up', true, `<p>The first time he opens, Jarvis downloads his voice and then his brain, about 8 GB in all. The line at the bottom shows how far along he is, and you can look around meanwhile. If a download stops, press Try again.</p><p>macOS asks before he uses anything: the microphone for “Hey Jarvis”, your calendar, and Accessibility for pilot mode and the tab. Say yes to the ones you want. To change one later, open System Settings, then Privacy &amp; Security.</p><p><button type="button" data-do="setup">Go through setup again</button></p>`],
  ['Updates', true, `<p>He looks for a new version a few times a day and puts it in by himself while you aren’t using him. Your settings, chats and sign-ins stay as they are, and if a new version doesn’t start, the old one comes back.</p><div id="updates"></div>`],
  ['The globe', false, `<p>Your updates sit around the globe. Each line runs from a dot on the globe out to one update, and the brightest lines lead to what is most urgent. Tap a name to open it.</p><p>Drag the globe to turn it and see more, or use the left and right arrow keys. The big number in the middle is a 24-hour clock, and under it is the most pressing thing right now.</p>`],
  ['Talking to Jarvis', false, `<p>Click the middle of the globe to type to him. Double-click it (double-tap on the phone), or hold Space, to talk out loud.</p><p>After each answer he listens again by himself. Say “that’s all”, “goodbye” or “go home”, or tap the globe, to finish. About 9 seconds of quiet also ends it.</p><p>Try “What is due this week?” or “Add study time tomorrow at 4pm”.</p>`],
  ['“Hey Jarvis”', true, `<p>Say “Hey Jarvis” and he comes up listening, even when you are in another app. Say “turn off the wake word” to stop it. You can pick other words in Look, under Jarvis.</p>`],
  ['The drop-down tab', true, `<p>Press <kbd>⌘</kbd><kbd>⇧</kbd><kbd>Space</kbd> in any app. A small tab drops from the top of the screen and he listens. You can change the keys in Look, under Tab.</p><p>He can see your screen and use apps and websites you are signed in to: “explain this”, “reply to this email”, “find this cheaper”, “open Spotify”.</p><p>Before anything is sent, submitted, posted or deleted, he asks you with a button first. He never pays for anything, types passwords or card numbers, or answers a live quiz or test. Press the keys again, or Escape, to stop.</p>`],
  ['Pilot mode', true, `<p>Say “Hey Jarvis, take over” and he takes the mouse and keyboard. You can add the job straight away: “Hey Jarvis, take over and tidy my desktop”. Or press <kbd>⌘</kbd><kbd>⇧</kbd><kbd>Return</kbd> in any app to start pilot mode without saying anything. You can pick your own keys in Look, under Tab.</p><p>While it is on, everything you say goes straight to his hands, and he keeps listening for the next thing. He still asks before sending, submitting, posting or deleting.</p><p>Say “that’s all”, “give it back” or “I’ll take it from here” to end it.</p>`],
  ['“What’s on my screen?”', true, `<p>Ask “What’s on my screen?” or “What am I looking at?” and he looks and answers out loud in a few sentences. He only looks: nothing gets clicked or typed.</p>`],
  ['Emergency stop', true, `<p>Press <kbd>Esc</kbd> twice quickly, anywhere on the Mac. He stops whatever he is doing at once: his hands, his voice and his listening.</p>`],
  ['Knows your voice', true, `<p>Say “Jarvis, learn my voice”, then say “Hey Jarvis” five times, a second or two apart. After that he only wakes for you, not the TV or anyone else. It is learned and kept on your Mac.</p><p>Say “forget my voice” to let anyone wake him again.</p>`],
  ['Memory and old chats', false, `<p>Tell him things to keep: “remember Maya’s birthday is March 3”. Ask “what do you know about me”, or say “forget that”.</p><p>Each chat starts blank, but he remembers past ones when you bring them up. “Clear my chat history” deletes them.</p>`],
  ['Connecting sources', false, `<p>Open Sources on the globe (on the Mac) to connect things:</p><ul><li><b>Calendar:</b> this Mac’s calendars, so he can add and move events, or a calendar link.</li><li><b>Gmail:</b> he reads your inbox, and may save reply drafts. He never sends them.</li><li><b>Schoology</b> and <b>Infinite Campus:</b> only if your school uses them. Add your school’s address, sign in once, and he follows due dates and grades. If signing in to Schoology doesn’t work, or it asks for a new password, don’t change anything: add your Schoology calendar link instead.</li><li><b>Photos:</b> find, save and tidy photos. He asks before deleting any.</li><li><b>Stocks:</b> open Stocks on the globe to pick what to watch.</li></ul>`],
  ['Notifications', false, `<p>From the home-screen app on your phone, open Notifications on the globe and turn them on. You get school reminders the evening before, a heads-up before events, and important email as it comes in. The Mac has to be on and awake.</p>`],
  ['Jarvis on your iPhone', false, `<p>On the Mac, open Sources, then Phone, and follow the steps. You get a private link with your own password. Scan the code, then in Safari tap Share, Add to Home Screen, and sign in.</p><p>The Mac has to be on with Jarvis running. If it isn’t, the phone shows its last copy and catches up later.</p>`],
  ['Look', false, `<p>The Look button, bottom right, changes the colors of the text, the globe and the background, the clock, the tab, the shortcuts, the words that wake him and what he calls you. You can save looks you like. Or just ask: “make it blue”.</p>`],
  ['Privacy', false, `<p>Jarvis runs on your Mac, and your items, chats, memory and voiceprint are saved only there. The phone just shows what the Mac sends it, behind your password.</p><p>By default the AI that understands you runs on the Mac too, and so does his voice. He goes online for things like your email, calendar, grades, stock prices, websites you ask him to use, and to see if there is a new version of him.</p>`],
];

/* The phrase and the keys are named as you have set them. */
const MARKS = { cmd: '⌘', ctrl: '⌃', option: '⌥', shift: '⇧' }, caps = h => [...h.mods.map(m => MARKS[m]), h.key].map(k => `<kbd>${k}</kbd>`).join('');
export const yours = (html, look) => html.replaceAll('Hey Jarvis', look.phrase).replace('<kbd>⌘</kbd><kbd>⇧</kbd><kbd>Space</kbd>', caps(look.hotkey)).replace('<kbd>⌘</kbd><kbd>⇧</kbd><kbd>Return</kbd>', caps(look.pilotkey));

export function mountHelp({ root, dock, mac, opening }) {
  const button = $('#help'), P = document.createElement('section'); P.id = 'helps'; P.hidden = true; P.setAttribute('role', 'dialog'); P.setAttribute('aria-modal', 'true'); P.setAttribute('aria-labelledby', 'helpsTitle'); document.body.append(P);
  let shown = false, back = null, hiding = 0;
  const id = t => 'help-' + t.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  const build = () => {
    const onMac = mac(), list = TOPICS.filter(([, m]) => onMac || !m).map(([t, m, h]) => [yours(t, wearing()), m, yours(h, wearing())]);
    P.innerHTML = `<header><h2 id="helpsTitle">Help</h2><button type="button" class="x" data-do="close" aria-label="Close">&times;</button></header><div class="find"><input type="search" id="helpFind" placeholder="Search help" aria-label="Search help" aria-controls="helpsBody" autocomplete="off" spellcheck="false"></div><div id="helpsBody" tabindex="0" role="region" aria-label="Help topics">${onMac ? '' : '<p class="note">Some things, like the drop-down tab and pilot mode, only work on the Mac.</p>'}${list.map(([t, m, h]) => `<section class="topic" aria-labelledby="${id(t)}"><h3 id="${id(t)}">${t}${m ? ' <small>Mac only</small>' : ''}</h3>${h}</section>`).join('')}<p class="none" role="status"></p></div>`;
  };
  const filter = () => {
    const q = $('#helpFind', P).value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean); let n = 0;
    for (const s of $$('.topic', P)) { const t = s.textContent.toLowerCase().replace(/[’‘]/g, "'"), hit = words.every(w => t.includes(w.replace(/[’‘]/g, "'"))); s.hidden = !hit; n += hit; }
    $('.note', P)?.toggleAttribute('hidden', !!q); $('.none', P).textContent = n ? '' : `Nothing about “${$('#helpFind', P).value.trim()}”. Try another word, or just ask Jarvis.`;
  };

  /* ---- opening, closing, and keeping the keyboard inside. Same as Look, mirrored. ---- */
  const seat = now => { const wide = innerWidth >= 900; P.classList.toggle('under', !wide); if (shown && wide) { clearTimeout(hiding); root.classList.add('helpside'); } dock(shown && wide ? P.offsetWidth + 16 : 0, shown && !wide ? P.offsetHeight : 0, now); };
  function open() { if (shown || root.classList.contains('locked')) return; opening(); shown = true; back = document.activeElement; clearTimeout(hiding); build(); updates(); P.hidden = false; P.style.transform = ''; P.classList.toggle('under', innerWidth < 900); void P.offsetWidth; P.classList.add('in'); root.classList.add('helping'); button.setAttribute('aria-expanded', 'true'); seat(); $('#helpFind', P).focus({ preventScroll: true }); }
  function close(at) { if (!shown) { if (at && hiding) { clearTimeout(hiding); hiding = 0; P.hidden = true; root.classList.remove('helpside'); } return; } shown = false; const had = P.contains(document.activeElement); P.classList.remove('in'); P.style.transform = ''; root.classList.remove('helping'); button.setAttribute('aria-expanded', 'false'); seat(at); const done = () => { hiding = 0; P.hidden = true; root.classList.remove('helpside'); }; if (at) done(); else hiding = setTimeout(done, 460); if (had) (back?.isConnected && back !== document.body ? back : button).focus({ preventScroll: true }); }
  /* The version, and how he updates. A copy built from a clone is updated with git, so it only says which version it is. */
  const updates = async body => {
    const box = $('#updates', P); if (!box) return; let s; try { const r = await fetch('/api/update', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); if (!r.ok) throw 0; s = await r.json(); } catch { box.innerHTML = body ? '<p role="status">Jarvis isn’t answering. If he is updating, he’ll be back in a minute.</p>' : ''; return; }
    const say = s.busy ? `Updating to ${s.latest || 'the new version'}. He’ll be gone for a few seconds.` : s.error || (s.latest ? `Version ${s.latest} is ready.` : s.at ? 'This is the newest version.' : '');
    box.innerHTML = `<p role="status">You have version ${s.version}. ${say}</p>${s.can ? `<label><input type="checkbox"${s.auto ? ' checked' : ''}> Update by himself</label><p><button type="button" data-do="${s.latest ? 'update' : 'check'}"${s.busy ? ' disabled' : ''}>${s.latest ? 'Update now' : 'Check now'}</button></p>` : '<p>This copy was built from a clone. To update it, run git pull and ./setup.sh in its folder.</p>'}`;
  };
  P.addEventListener('click', e => { const b = e.target.closest('[data-do]'), d = b?.dataset.do; if (d === 'close') close(); else if (d === 'setup') { close(true); dispatchEvent(new Event('jarvis-setup')); } else if (d === 'check' || d === 'update') { b.disabled = true; b.textContent = d === 'check' ? 'Checking' : 'Updating'; updates(d === 'check' ? { check: true } : { now: true }); } });
  P.addEventListener('change', e => { if (e.target.closest('#updates')) updates({ auto: e.target.checked }); });
  P.addEventListener('input', e => { if (e.target.id === 'helpFind') filter(); });
  const keys = e => {
    if (!shown) return; if (e.type === 'keyup') return P.contains(e.target) ? e.stopPropagation() : undefined;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return close(); }
    if (e.key === 'Tab') { const f = $$('button,input,[tabindex="0"]', P).filter(x => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement), to = e.shiftKey ? (i <= 0 ? f.at(-1) : null) : i < 0 || i === f.length - 1 ? f[0] : null; if (to) { e.preventDefault(); to.focus(); } }
  };
  addEventListener('keydown', keys, true); addEventListener('keyup', keys, true); P.addEventListener('keydown', e => e.stopPropagation());
  root.addEventListener('click', e => { if (shown && !e.defaultPrevented && e.target !== button) close(); }, true);
  /* On a phone the panel can be pulled down by its top edge, like Look. */
  P.addEventListener('pointerdown', e => { const head = e.target.closest('header'); if (!head || !P.classList.contains('under') || e.target.closest('button')) return; const d = { y: e.clientY, at: 0, v: 0, t: e.timeStamp }; head.setPointerCapture(e.pointerId); P.classList.add('held');
    const move = e => { const y = e.clientY - d.y, at = y > 0 ? y : y * .25, dt = Math.max(4, e.timeStamp - d.t); d.v += ((at - d.at) / dt - d.v) * .5; d.at = at; d.t = e.timeStamp; P.style.transform = `translateY(${at}px)`; };
    const end = e => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', end); head.removeEventListener('pointercancel', end); const far = d.at + (e.timeStamp - d.t > 90 ? 0 : d.v * 160); P.classList.remove('held'); if (e.type === 'pointerup' && far > P.offsetHeight * .4) close(); else P.style.transform = ''; };
    head.addEventListener('pointermove', move); head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end); });
  button.setAttribute('aria-expanded', 'false'); button.onclick = () => (shown ? close() : open()); addEventListener('jarvis-help', open); addEventListener('resize', () => { if (shown) seat(true); });
  return { open, close, get shown() { return shown; } };
}
