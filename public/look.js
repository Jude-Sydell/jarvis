/* How Jarvis looks. The first half is plain data and arithmetic, which the Mac's server reads too; nothing in this file touches the page until it is on one.
   The second half applies a look and draws the panel where you choose it. */
export const MODS = ['cmd', 'ctrl', 'option', 'shift'];
export const DEFAULTS = { palette: 'mono', accent: '', globe: 'dots', tabAnim: 'wave', opening: 'spark', motion: 'full', speed: 'normal', lines: 'thin', clock: 'full', size: 'normal', backdrop: 'plain', ground: '', grain: '', threads: '', urgent: '', words: '', quiet: '', time: '', names: '', his: '', mine: '', evening: 'same', glow: 'normal', scale: 'normal', face: 'saira', callme: 'sir', pace: 'normal', replies: 'normal', phrase: 'Hey Jarvis', hotkey: { key: 'Space', mods: ['cmd', 'shift'] }, pilotkey: { key: 'Return', mods: ['cmd', 'shift'] } };

/* accent is for buttons, the line you are pointing at and Jarvis's voice; hot is for updates that cannot wait. */
export const PALETTES = {
  mono: { bg: '#000000', ink: '#ffffff', dim: '#a3a3a3', line: '#ffffff', dots: '#ffffff', accent: '#ffffff', hot: '#ffffff' },
  daylight: { light: true, bg: '#f3f6f8', ink: '#10161b', dim: '#52606c', line: '#2a3a47', dots: '#1a2731', accent: '#0a58b8', hot: '#b03a08' },
  blueprint: { bg: '#0b2c57', ink: '#f1f7ff', dim: '#abc4e4', line: '#bcd6f8', dots: '#cfe3ff', accent: '#ffd95c', hot: '#ffe590' },
  sodium: { bg: '#0b0805', ink: '#ffecd6', dim: '#b89f86', line: '#d99a56', dots: '#ffb765', accent: '#ffa033', hot: '#ffe0ad' },
  darkroom: { bg: '#0d0203', ink: '#ffdeda', dim: '#c08a86', line: '#cf4a41', dots: '#ff5d50', accent: '#ff7468', hot: '#fff3f1' },
  scope: { bg: '#020a06', ink: '#dcf7e6', dim: '#86ad95', line: '#4fb87c', dots: '#6be09a', accent: '#8dffb6', hot: '#f4ffcf' },
  glacier: { bg: '#050b11', ink: '#e8f4fb', dim: '#8ea8b9', line: '#7db3d1', dots: '#a5d6ef', accent: '#63c7f5', hot: '#ffffff' },
  dusk: { bg: '#0b1024', ink: '#f0edf8', dim: '#9ca2c2', line: '#8490c9', dots: '#a6b2ea', accent: '#ffb48c', hot: '#ffc9aa' },
  lichen: { bg: '#10140d', ink: '#ebefdf', dim: '#9fa98e', line: '#93a274', dots: '#b7c597', accent: '#d9e45f', hot: '#f1f6a6' },
  rosewood: { light: true, bg: '#f5e6e8', ink: '#2b1015', dim: '#754a51', line: '#7a3441', dots: '#6e1f2e', accent: '#a11739', hot: '#a11739' },
  chalkboard: { bg: '#17332c', ink: '#f4f6ef', dim: '#a9c0b4', line: '#cfe0d4', dots: '#e6efe6', accent: '#ffc2c9', hot: '#ffe79a' },
  overcast: { bg: '#2a3037', ink: '#f4f6f8', dim: '#b3bcc6', line: '#b9c4cf', dots: '#d9e0e7', accent: '#ffab7d', hot: '#ffc9a6' }
};

/* Every choice there is, by name, with a line about it. The voice assistant reads this, and so does the panel. */
const say = (name, about) => ({ name, about });
export const LOOKS = {
  palette: {
    mono: say('Mono', 'White on black, the original'), daylight: say('Daylight', 'Light: near-black dots on cool white, blue accent'), blueprint: say('Blueprint', 'Pale lines on drafting blue, yellow accent'), sodium: say('Sodium', 'The orange of street lights on black'), darkroom: say('Darkroom', 'Safelight red on black, easy on the eyes at night'),
    scope: say('Scope', 'Green phosphor on black'), glacier: say('Glacier', 'Cold pale blue on near-black'), dusk: say('Dusk', 'Blue-gray dots on night blue, peach accent'), lichen: say('Lichen', 'Gray-green with a yellow accent'), rosewood: say('Rosewood', 'Light: deep red on pale pink'),
    chalkboard: say('Chalkboard', 'Chalk white on board green, with pink and yellow chalk'), overcast: say('Overcast', 'Soft white on slate gray, orange accent')
  },
  accent: { '"" for the palette’s own, or a color as #rrggbb': say('Accent', 'Buttons, urgent updates and the voice. Made lighter or darker by itself if it would be hard to read') },
  globe: {
    dots: say('Dots', 'A crumpled world of fine dots, the original'), wire: say('Wireframe', 'Triangles that flex like a net'), stars: say('Constellation', 'Bright stars joined into figures'), swirl: say('Swirl', 'Grains streaming in arms from pole to pole'),
    orbits: say('Orbits', 'Tilted rings with lights running round them'), ribbon: say('Ribbon', 'Four bands of fine thread, folding as they turn'), liquid: say('Liquid', 'A drop of oil with slow bands of light')
  },
  tabAnim: { wave: say('Wave', 'One line that ripples with your voice'), dots: say('Dots', 'A row of dots that swell'), pulse: say('Pulse', 'Rings leaving a bright middle'), bars: say('Bars', 'Upright bars, tallest in the middle'), orbit: say('Orbit', 'Lights circling, wider as you speak') },
  opening: {
    spark: say('Spark', 'Dots wind into a point of light that bursts into the globe, the original'), dawn: say('Dawn', 'The globe rises from below, lit along its edge'), trace: say('Trace', 'A light goes round once and draws it'), gather: say('Gather', 'Scattered pieces drift in from all over the screen'), rain: say('Rain', 'Pieces fall and stack up from the bottom'), fade: say('Fade', 'Simply appears, the quickest')
  },
  motion: { full: say('Full', 'Everything moves'), calm: say('Calm', 'Slower and gentler, no bursts'), still: say('Still', 'Nothing moves by itself') },
  speed: { slow: say('Slow', 'Half speed'), normal: say('Normal', 'The original speed'), fast: say('Fast', 'Nearly twice the speed') },
  lines: { thin: say('Thin', 'Fine lines to each update, the original'), dashed: say('Dashed', 'Short dashes'), none: say('None', 'Only the labels and their dots') },
  clock: { full: say('With seconds', 'Hours, minutes and seconds, the original'), short: say('Hours and minutes', 'Larger, without the seconds'), plain: say('Plain', 'Narrower, simpler numbers'), outline: say('Outline', 'Hollow numbers'), dots: say('Dotted', 'Numbers made of separate dots') },
  size: { normal: say('Normal', 'The original size'), large: say('Large', 'Text a little bigger'), larger: say('Larger', 'Text about a third bigger') },
  backdrop: { plain: say('Plain', 'Nothing behind the globe, the original'), stars: say('Stars', 'A few faint stars'), grid: say('Grid', 'A faint square grid'), glow: say('Glow', 'A soft light behind the globe') },
  ground: { '"" for the palette’s own, or a color as #rrggbb': say('Background color', 'Replaces the palette’s background. Deepened or lightened by itself until text is easy to read') },
  grain: { '"" for the palette’s own, or a color as #rrggbb': say('Globe color', 'The globe and the lines to updates') },
  ...Object.fromEntries(Object.entries({ threads: ['Line color', 'The lines from the globe to each update'], urgent: ['Urgent color', 'Updates that cannot wait'], words: ['Main text color', 'Most text'], quiet: ['Small text color', 'Details, hints and buttons without a border'], time: ['Clock color', 'The clock in the middle'], names: ['Update name color', 'The names around the globe'], his: ['Jarvis’s words', 'What Jarvis says in the chat'], mine: ['Your words', 'What you say in the chat'] }).map(([k, v]) => [k, { '"" for the palette’s own, or a color as #rrggbb': say(...v) }])),
  evening: { same: say('Same all day', 'Keeps one palette around the clock') }, // filled in below
  glow: { soft: say('Soft', 'A dimmer globe'), normal: say('Normal', 'The original brightness'), bold: say('Bold', 'A brighter globe') },
  scale: { small: say('Small', 'More room for updates'), normal: say('Normal', 'The original size'), big: say('Big', 'A larger globe') },
  face: { saira: say('Saira', 'The original lettering'), system: say('System', 'The lettering your Mac and iPhone use'), round: say('Rounded', 'Softer, rounded letters'), mono: say('Typewriter', 'Every letter the same width'), serif: say('Book', 'Letters like a printed page') },
  callme: { 'any short name or title, or "" for nothing': say('What Jarvis calls you', 'The original is sir') },
  pace: { slow: say('Slower', 'Takes more time over each word'), normal: say('Normal', 'The original pace'), quick: say('Quicker', 'A little faster'), fast: say('Fast', 'A quarter faster') },
  replies: { brief: say('Brief', 'One short sentence where that will do'), normal: say('Normal', 'Short for quick things, fuller when you ask him to explain'), chatty: say('Chatty', 'More detail and more personality') },
  phrase: { 'the words that wake him, one to four words, letters only': say('Wake phrase', 'The original is Hey Jarvis') },
  hotkey: { '{"key":"Space","mods":["cmd","shift"]}, with at least one of cmd, ctrl or option': say('Shortcut', 'Opens the drop-down tab from any app on the Mac') },
  pilotkey: { 'like hotkey': say('Pilot mode shortcut', 'Starts pilot mode from any app on the Mac') }
};

for (const [k, v] of Object.entries(LOOKS.palette)) LOOKS.evening[k] = say(v.name, `${v.name} from 7 at night to 7 in the morning`);
/* Not part of a saved look: these are about you and your Mac, not about how Jarvis looks. */
export const KEPT_APART = ['phrase', 'hotkey', 'pilotkey', 'size', 'callme', 'pace', 'replies'];
export const outfit = l => Object.fromEntries(Object.entries(clean(l)).filter(([k]) => !KEPT_APART.includes(k)));
const hue = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '');
/* Colors of your own, all of them optional. */
export const OWN = ['accent', 'ground', 'grain', 'threads', 'urgent', 'words', 'quiet', 'time', 'names', 'his', 'mine'], BARE = Object.fromEntries(OWN.map(k => [k, '']));
/* One to four words of plain letters, long enough that he does not wake at every other word. '' if it will not do. */
export const cleanPhrase = v => { const t = typeof v === 'string' ? v.replace(/’/g, "'").replace(/\s+/g, ' ').trim() : ''; return /^[a-z][a-z']*(?: [a-z][a-z']*){0,3}$/i.test(t) && t.length <= 30 && t.replace(/[^a-z]/gi, '').length >= 4 ? t : ''; };
const FREE = { ...Object.fromEntries(OWN.map(k => [k, hue])), phrase: v => cleanPhrase(v) || DEFAULTS.phrase, hotkey: v => cleanHotkey(v), pilotkey: v => cleanHotkey(v, DEFAULTS.pilotkey), callme: v => (typeof v === 'string' && /^[\p{L}\p{M}'’ .-]{0,20}$/u.test(v.trim()) ? v.trim() : DEFAULTS.callme) };
/* The look worn at this hour: the evening palette takes over from your own colors at night. */
export const atHour = (l, h = new Date().getHours()) => (l.evening === 'same' || (h >= 7 && h < 19) ? l : { ...l, ...BARE, palette: l.evening });

/* Keys are named as printed: Space, A to Z, 0 to 9, F1 to F12, Return, Up, Down, Left, Right, and the marks below. */
const KEY = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Space|Return|Up|Down|Left|Right|[-=[\]\\;',./`])$/;
const keyName = k => { if (typeof k !== 'string') return ''; const s = k === ' ' ? 'Space' : k.length < 4 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1).toLowerCase(), n = { UP: 'Up', Enter: 'Return' }[s] || s; return KEY.test(n) ? n : ''; };
export const sameKeys = (a, b) => a.key === b.key && a.mods.join() === b.mods.join();
export const cleanHotkey = (h, or = DEFAULTS.hotkey) => { const key = keyName(h?.key), mods = MODS.filter(m => Array.isArray(h?.mods) && h.mods.includes(m)); return key && mods.some(m => m !== 'shift') ? { key, mods } : { key: or.key, mods: [...or.mods] }; };
/* Whatever comes in, a whole and valid look comes out. */
export function clean(o) {
  const from = o && typeof o === 'object' ? o : {}, out = {};
  for (const k of Object.keys(DEFAULTS)) { const v = Object.hasOwn(from, k) ? from[k] : undefined; out[k] = FREE[k] ? FREE[k](v) : typeof v === 'string' && Object.hasOwn(LOOKS[k], v) ? v : DEFAULTS[k]; }
  // The two shortcuts can never be the same keys, and ⌘⇧Return always starts pilot mode.
  if (sameKeys(out.hotkey, DEFAULTS.pilotkey)) out.hotkey = cleanHotkey(); if (sameKeys(out.hotkey, out.pilotkey)) out.pilotkey = cleanHotkey(null, DEFAULTS.pilotkey);
  return out;
}

export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
const lum = h => { const [r, g, b] = rgb(h).map(v => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/* The same colour, taken only as far towards white or black as it must go to be read on this ground. */
export const readable = (c, bg, least = 4.6) => { const to = contrast('#ffffff', bg) > contrast('#000000', bg) ? '#ffffff' : '#000000'; let k = 0, v = c; while (contrast(v, bg) < least && k < 1) v = mix(c, to, k = Math.min(1, k + .02)); return v; };
/* The ground at its brightest behind text: the backdrop and the fields may lift it a little. */
export const GLOW = .07;
export function colours(look) {
  const l = clean(look); let p = PALETTES[l.palette];
  if (l.ground) { const ink = contrast('#ffffff', l.ground) >= contrast('#000000', l.ground) ? '#ffffff' : '#000000', away = ink === '#ffffff' ? '#000000' : '#ffffff'; let bg = l.ground, k = 0; while (contrast(ink, mix(bg, ink, GLOW)) < 11 && k < 1) bg = mix(l.ground, away, k = Math.min(1, k + .02)); const lit = mix(bg, ink, GLOW); p = { light: ink === '#000000', bg, ink, dim: readable(mix(ink, bg, .36), lit), line: mix(ink, bg, .15), dots: mix(ink, bg, .1), accent: ink, hot: ink }; }
  const top = mix(p.bg, p.ink, GLOW); if (l.grain) { const c = readable(l.grain, top, 3); p = { ...p, dots: c, line: c, ...(l.ground ? { accent: readable(l.grain, top) } : {}) }; }
  const accent = l.accent ? readable(l.accent, top) : p.accent;
  const own = (k, or, least) => (l[k] ? readable(l[k], top, least) : or), ink = own('words', p.ink), dim = own('quiet', p.dim);
  return { light: false, ...p, accent, ink, dim, line: own('threads', p.line, 3), hot: own('urgent', l.accent ? accent : p.hot), time: own('time', ink, 3), names: own('names', ink), his: own('his', ink), mine: own('mine', dim), top };
}
const plain = l => l.palette === 'mono' && !l.ground && !l.grain;
/* What the page's own colours become. Mono with its own accent needs none: style.css already says them. */
export function variables(look) {
  const l = clean(look), c = colours(l), a = k => `rgba(${rgb(c.ink).join()},${k})`, m = (k, least = 4.6) => { const v = mix(c.ink, c.bg, k); return l.words && least ? readable(v, c.top, least) : v; }, more = Object.fromEntries(['time', 'names', 'his', 'mine'].filter(k => l[k]).map(k => ['--' + k, c[k]])); if (l.urgent) more['--hot'] = c.hot;
  if (plain(l) && !l.words && !l.quiet) return { ...(l.accent ? { '--accent': c.accent, '--hot': c.hot, '--fill': c.accent, '--fill2': readable(mix(c.accent, c.ink, .25), c.bg), '--fill3': mix(c.accent, c.bg, .45) } : {}), ...more };
  return { '--thumb': m(.6, 0), '--edge4': a(.5), '--line2': a(.16), '--rule2': m(.42, 3), '--t0': m(.12), '--bg': c.bg, '--ink': c.ink, '--soft': c.dim, '--faint': c.dim, '--t1': m(.12), '--t2': m(.18), '--t3': m(.21), '--t4': m(.24), '--well': mix(c.bg, c.ink, .05), '--rule': m(.46, 3), '--base': m(.5, 3), '--axis': m(.78, 0), '--line': a(.18), '--edge': a(.4), '--edge2': a(.35), '--edge3': a(.3), '--accent': c.accent, '--hot': c.hot, '--fill': c.accent, '--on': c.bg, '--fill2': readable(mix(c.accent, c.ink, .25), c.bg), '--fill3': mix(c.accent, c.bg, .45), ...more };
}
/* For the drop-down tab, which is black whatever the palette. */
export const accentOf = look => readable(colours(look).accent, '#000000', 6);

/* His lines are written with "sir" in them. This puts in whatever you would rather be called. */
export function address(text, who = now.callme) { const t = String(text ?? ''); return who === 'sir' ? t : who ? t.replace(/(^|[\s,])sir\b/g, (_, a) => a + who) : t.replace(/,?\s+sir\b/g, ''); }

/* ---- on the page ---- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const box = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} } }, KEPT = 'jarvis-look', UNSENT = 'jarvis-look-unsent';
let now = DEFAULTS, worn = []; const WELLS = { ground: 'Background', grain: 'Globe', threads: 'Lines', accent: 'Accent', urgent: 'Urgent' }, TEXTS = { words: 'Main text', quiet: 'Small text', time: 'Clock', names: 'Update names', his: 'What Jarvis says', mine: 'What you say' };
/* The look being worn, for other parts of the page. */
export const wearing = () => now;
const paintOf = l => { l = atHour(l); const c = colours(l); return { mono: plain(l), own: !!(l.words || l.quiet), ...Object.fromEntries(['bg', 'ink', 'dim', 'line', 'dots', 'accent', 'hot', 'time'].map(k => [k, rgb(c[k])])) }; };
function dressPage(l) {
  now = l; const w = atHour(l), h = document.documentElement, s = h.style, v = variables(w); if (l.face !== 'saira') v['--face'] = { system: 'system-ui', round: 'ui-rounded', mono: 'ui-monospace,Menlo', serif: 'ui-serif,Georgia' }[l.face]; if (l.size !== 'normal') v['--z'] = { large: 1.15, larger: 1.3 }[l.size]; for (const k of worn) if (!(k in v)) s.removeProperty(k); worn = Object.keys(v); for (const k of worn) s.setProperty(k, v[k]);
  const c = colours(w); s.colorScheme = c.light ? 'light' : ''; h.dataset.motion = l.motion; h.dataset.clock = l.clock; $('meta[name=theme-color]')?.setAttribute('content', c.bg);
}
/* index.html loads this file ahead of the first paint, so the page never shows in the wrong colors. */
if (typeof document !== 'undefined') dressPage(clean(box.get(KEPT)));

/* The drop-down tab's animations, as the Mac app draws them too. t is in seconds, level 0 to 1, colour [r, g, b]. */
export function tabFrame(g, kind, w, h, t, level, colour) {
  const ink = o => `rgba(${colour},${Math.max(0, Math.min(1, o))})`, cx = w / 2, cy = h / 2, u = Math.min(h / 40, w / 108); g.clearRect(0, 0, w, h); g.lineCap = 'round';
  const dot = (x, y, r, o) => { g.fillStyle = ink(o); g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); };
  if (kind === 'wave') for (const [k, o, sp] of [[1, 1, 5.2], [.6, .4, -3.7], [.35, .22, 2.6]]) { g.strokeStyle = ink(o); g.lineWidth = 1.6 * u; g.beginPath(); const L = Math.min(w * .42, 58 * u); for (let i = 0; i <= 60; i++) { const x = i / 30 - 1, e = (1 - x * x) ** 2, y = Math.sin(x * 8.5 + t * sp) * e * h * (.03 + .33 * level * k); i ? g.lineTo(cx + x * L, cy + y) : g.moveTo(cx + x * L, cy + y); } g.stroke(); }
  if (kind === 'dots') for (let i = -3; i <= 3; i++) { const b = .5 + .5 * Math.sin(t * 5 - i * .9), r = (1.7 + (.5 + level * 4.2) * b * (1 - Math.abs(i) * .16)) * u; dot(cx + i * 12 * u, cy, r, .4 + .6 * b * (.4 + level)); }
  if (kind === 'pulse') { for (let i = 0; i < 3; i++) { const p = (t * .55 + i / 3) % 1; g.strokeStyle = ink((1 - p) ** 1.5 * (.25 + level * .75)); g.lineWidth = 1.3 * u; g.beginPath(); g.arc(cx, cy, (4 + p * (7 + 8 * level)) * u, 0, 6.3); g.stroke(); } dot(cx, cy, (3.2 + level * 2.6) * u, 1); }
  if (kind === 'bars') for (let i = -4; i <= 4; i++) { const e = 1 - Math.abs(i) * .17, y = (2 + (1.5 + level * 12) * e * (.45 + .55 * Math.abs(Math.sin(t * 4.3 + i * 1.7)))) * u; g.strokeStyle = ink(.55 + .45 * e); g.lineWidth = 3 * u; g.beginPath(); g.moveTo(cx + i * 7 * u, cy - y); g.lineTo(cx + i * 7 * u, cy + y); g.stroke(); }
  if (kind === 'orbit') { for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) { const a = t * (2.1 + level) + k * 2.094 - i * .13, R = (7 + level * 5) * u; dot(cx + Math.cos(a) * R * 1.7, cy + Math.sin(a) * R * .62, (2.4 - i * .16) * u, (1 - i / 12) ** 1.6); } dot(cx, cy, (1.8 + level * 2) * u, .9); }
}
const speech = t => Math.max(0, .5 + .32 * Math.sin(t * 3.1) + .28 * Math.sin(t * 7.3 + 1) * Math.sin(t * 1.1)) * (Math.sin(t * .9) > -.75 ? 1 : .15); // a made-up voice for the previews
const symbols = { cmd: '⌘', ctrl: '⌃', option: '⌥', shift: '⇧' }, spoken = { cmd: 'Command', ctrl: 'Control', option: 'Option', shift: 'Shift' };
const CODES = { Space: 'Space', Enter: 'Return', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: '\'', Comma: ',', Period: '.', Slash: '/', Backquote: '`' }, keyOf = c => CODES[c] || /^(?:Key|Digit)(.)$/.exec(c)?.[1] || (/^F\d+$/.test(c) ? keyName(c) : '');

/* Each shortcut: [its name, what it does, the keys it starts with]. */
const KEYS = { hotkey: ['Shortcut for the tab', 'Drops Jarvis down from the top of the screen in any app. Click it, then press the new keys.', '⌘ ⇧ Space'], pilotkey: ['Shortcut for pilot mode', 'Hands him the mouse and keyboard in any app. Click it, then press the new keys.', '⌘ ⇧ Return'] };

/* One dock for the panel: beside the globe on a wide window, under it on a phone. Every change lands at once on the real page behind. */
export function mountLook({ root, globe, dock, play, mac, opening, again }) {
  const button = $('#look'), P = document.createElement('section'); P.id = 'looks'; P.hidden = true; P.setAttribute('role', 'dialog'); P.setAttribute('aria-modal', 'true'); P.setAttribute('aria-labelledby', 'looksTitle'); document.body.append(P);
  let shown = false, raf = 0, back = null, undo = null, timer = 0, looks = null, recording = false, tab = 'color', brush = null, stale = true, playing = 0;
  const still = () => globe.quiet, wear = l => { dressPage(l); globe.wear(l, paintOf(l)); stale = true; };

  /* ---- keeping it: here at once, and on the Mac a moment later ---- */
  const send = async () => { timer = 0; try { const r = await fetch('/api/look', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(now) }); if (r.ok || r.status === 404) box.set(UNSENT, null); } catch {} };
  const set = part => { undo = null; put(clean({ ...now, ...part })); }, put = l => { wear(l); again(); box.set(KEPT, l); box.set(UNSENT, 1); clearTimeout(timer); timer = setTimeout(send, 300); if (shown) mark(); };
  const fetchLook = async () => { if (timer) return; if (box.get(UNSENT)) return send(); try { const r = await fetch('/api/look'); if (!r.ok) return; const l = clean(await r.json()); if (timer || JSON.stringify(l) === JSON.stringify(now)) return; box.set(KEPT, l); wear(l); again(); if (shown) mark(); } catch {} };
  let hour = new Date().getHours(); setInterval(() => { const h = new Date().getHours(); if (h === hour) return; hour = h; if (now.evening !== 'same') { wear(now); if (shown) mark(); } }, 30000);
  const savedLooks = async body => { try { const r = await fetch('/api/looks', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); if (!r.ok) throw 0; looks = await r.json(); if (shown && tab === 'saved') page(tab); return true; } catch { const p = $('#savedNote', P); if (p) p.textContent = 'Your Mac can’t be reached right now.'; } };

  /* ---- what is in it ---- */
  const tiles = (key, name, pic, cls = '') => `<fieldset class="${cls}"><legend>${name}</legend><div class="tiles">${Object.entries(LOOKS[key]).map(([k, v]) => `<label title="${v.about}"><input type="radio" name="look-${key}" data-key="${key}" value="${k}">${pic(k, v)}<span>${v.name}</span></label>`).join('')}</div><p class="about" data-about="${key}"></p></fieldset>`;
  const row = (key, name) => `<fieldset class="pick"><legend>${name}</legend><div>${Object.entries(LOOKS[key]).map(([k, v]) => `<label title="${v.about}"><input type="radio" name="look-${key}" data-key="${key}" value="${k}"><span>${v.name}</span></label>`).join('')}</div></fieldset>`;
  const wells = (all, name, act, key) => `<fieldset class="accent"><legend>${name}</legend><div class="wells">${Object.entries(all).map(([k, n]) => `<label class="well"><input type="color" data-well="${k}" aria-label="${n} color"><span>${n}</span></label>`).join('')}</div><div><button type="button" class="ghost" data-do="${act}">Use the palette’s</button></div><p class="about" data-about="${key}"></p></fieldset>`;
  const pic = key => k => `<canvas data-pic="${key}" data-of="${k}" aria-hidden="true"></canvas>`;
  const PAGES = {
    color: ['Color', () => tiles('palette', 'Palette', pic('palette')) + wells(WELLS, 'Your own colors', 'own', 'accent') + row('evening', 'After dark, 7 PM to 7 AM') + row('backdrop', 'Background')],
    globe: ['Globe', () => tiles('globe', 'Style', pic('globe')) + row('scale', 'Size') + row('glow', 'Brightness') + row('speed', 'Speed') + row('motion', 'Motion') + row('lines', 'Lines to updates') + `<fieldset class="pick"><legend>Opening</legend><div>${Object.entries(LOOKS.opening).map(([k, v]) => `<label title="${v.about}"><input type="radio" name="look-opening" data-key="opening" value="${k}"><span>${v.name}</span></label>`).join('')}</div><p class="about" data-about="opening"></p><button type="button" class="ghost" data-do="play">Play it</button></fieldset>`],
    text: ['Text', () => tiles('clock', 'Clock', k => `<i class="num" data-num="${k}" aria-hidden="true"></i>`, 'wide') + wells(TEXTS, 'Text colors', 'owntext', 'words') + row('face', 'Lettering') + row('size', 'Text size')],
    tab: ['Tab', () => `<div class="drop" aria-hidden="true"><canvas data-pic="tab"></canvas></div>` + tiles('tabAnim', 'While Jarvis listens', pic('tabAnim'), 'black') + (mac() ? Object.entries(KEYS).map(([k, [n, , d]]) => `<fieldset class="keys" data-keys="${k}"><legend>${n}</legend><div><button type="button" class="ghost" data-do="record" data-for="${k}"></button><button type="button" class="ghost" data-do="nokeys" data-for="${k}">Use ${d}</button></div><p class="about" role="status"></p></fieldset>`).join('') : '')],
    jarvis: ['Jarvis', () => (mac() ? `<fieldset class="pick"><legend><label for="lookPhrase">Wake phrase</label></legend><input type="text" id="lookPhrase" maxlength="30" placeholder="${DEFAULTS.phrase}" autocomplete="off" spellcheck="false"><div class="quick"><button type="button" class="ghost" data-do="nophrase">Use “${DEFAULTS.phrase}”</button></div><p class="about" id="phraseNote" role="status"></p></fieldset>` : '') + `<fieldset class="pick"><legend><label for="lookCall">What he calls you</label></legend><input type="text" id="lookCall" maxlength="20" placeholder="Nothing" autocomplete="off" spellcheck="false"><div class="quick">${['sir', 'ma’am', 'boss', 'captain', ''].map(n => `<button type="button" class="ghost" data-call="${n}">${n ? n[0].toUpperCase() + n.slice(1) : 'Nothing'}</button>`).join('')}</div><p class="about" id="callNote" role="status"></p></fieldset>` + row('pace', 'How fast he talks') + row('replies', 'How much he says')],
    saved: ['Saved', () => `<fieldset class="saved"><legend>Your looks</legend>${looks?.length ? `<ul>${looks.map((l, i) => `<li><button type="button" class="wearIt" data-use="${i}"><canvas data-pic="saved" data-of="${i}" aria-hidden="true"></canvas><span></span></button><button type="button" class="x" data-drop="${i}">&times;</button></li>`).join('')}</ul>` : `<p class="about">${looks ? 'Nothing saved yet. Set things up how you like them, then save it here.' : 'Loading'}</p>`}<form><input type="text" id="lookName" maxlength="24" placeholder="Name this look" aria-label="Name this look" autocomplete="off"><button class="ghost">Save</button></form><p class="about" id="savedNote" role="status"></p></fieldset><fieldset><legend>Surprise me</legend><button type="button" class="ghost" data-do="shuffle">Mix a new look</button><p class="about">Picks colors, globe, clock and animations at random. Undo is at the bottom.</p></fieldset>`]
  };
  P.innerHTML = `<header><h2 id="looksTitle">Look</h2><button type="button" class="x" data-do="close" aria-label="Close">&times;</button></header><div class="tabs" role="tablist" aria-label="Look">${Object.entries(PAGES).map(([k, [n]]) => `<button type="button" role="tab" id="look-${k}" data-tab="${k}" aria-controls="looksBody">${n}</button>`).join('')}</div><div id="looksBody" role="tabpanel" tabindex="-1"></div><footer><button type="button" class="ghost" data-do="reset"></button></footer>`;
  const body = $('#looksBody', P), page = k => { if (k === 'saved' && tab !== k) savedLooks(); tab = k; $$('[role=tab]', P).forEach(b => { const on = b.dataset.tab === k; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }); body.setAttribute('aria-labelledby', 'look-' + k); body.innerHTML = PAGES[k][1](); if (k === 'saved') (looks || []).forEach((l, i) => { $(`[data-use="${i}"] span`, P).textContent = l.name; $(`[data-drop="${i}"]`, P).setAttribute('aria-label', `Delete ${l.name}`); }); body.scrollTop = 0; recording = false; stale = true; mark(); };
  const about = (key, k) => { const p = $(`[data-about="${key}"]`, P); if (p) p.textContent = key === 'words' ? (Object.keys(TEXTS).some(k => now[k]) ? 'Yours, nudged lighter or darker only where they would be hard to read.' : 'Pick a color for each kind of text.') : key === 'accent' ? (Object.keys(WELLS).some(k => now[k]) ? 'Yours, nudged lighter or darker only where text would be hard to read.' : 'Mix your own. Accent is for buttons, urgent updates and Jarvis’s voice.') : LOOKS[key][k || now[key]].about + '.'; };
  function mark() {
    for (const i of $$('[data-key]', P)) i.checked = now[i.dataset.key] === i.value; for (const p of $$('[data-about]', P)) about(p.dataset.about);
    for (const a of $$('[data-well]', P)) { const k = a.dataset.well; if (a !== document.activeElement || !now[k]) a.value = now[k] || colours(now)[{ ground: 'bg', grain: 'dots', threads: 'line', urgent: 'hot', words: 'ink', quiet: 'dim' }[k] || k]; } for (const [d, all] of [['own', WELLS], ['owntext', TEXTS]]) { const b = $(`[data-do=${d}]`, P); if (b) b.disabled = !Object.keys(all).some(k => now[k]); }
    const who = $('#lookCall', P); if (who) { if (who !== document.activeElement) who.value = now.callme; for (const b of $$('[data-call]', P)) b.setAttribute('aria-pressed', b.dataset.call === now.callme); $('#callNote', P).textContent = address('“On it, sir.”'); } for (const k of Object.keys(KEYS)) if ($(`[data-keys=${k}]`, P) && recording !== k) { showKeys(k, now[k]); if (!$(`[data-keys=${k}] .about`, P).textContent) hint(k, KEYS[k][1]); }
    const ph = $('#lookPhrase', P); if (ph) { if (ph !== document.activeElement) ph.value = now.phrase; $('[data-do=nophrase]', P).disabled = now.phrase === DEFAULTS.phrase; if (!$('#phraseNote', P).textContent) phraseNote(); }
    const pl = $('[data-do=play]', P); if (pl) pl.disabled = still(); const R = $('[data-do=reset]', P); R.textContent = undo ? 'Undo' : 'Reset everything'; R.disabled = !undo && JSON.stringify(now) === JSON.stringify(DEFAULTS); stale = true; draw();
  }

  /* ---- the shortcuts ---- */
  const showKeys = (k, { key, mods }, waiting) => { const b = $(`[data-do=record][data-for=${k}]`, P); b.innerHTML = `${mods.map(m => `<kbd>${symbols[m]}</kbd>`).join('')}${key ? `<kbd>${key === '<' ? '&lt;' : key}</kbd>` : waiting ? '<span>Press the keys</span>' : ''}`; b.setAttribute('aria-pressed', !!waiting); b.setAttribute('aria-label', waiting ? 'Press the new shortcut, or Escape to keep the old one' : `Change it, now ${[...mods.map(m => spoken[m]), key].join(' ')}`); $(`[data-do=nokeys][data-for=${k}]`, P).disabled = sameKeys(now[k], DEFAULTS[k]); };
  const hint = (k, t) => { const p = $(`[data-keys=${k}] .about`, P); if (p) p.textContent = t; };
  const record = (k, on) => { if (recording && recording !== k) record(recording, false); recording = on ? k : false; showKeys(k, on ? { key: '', mods: [] } : now[k], on); hint(k, on ? 'Hold Command, Control or Option and press a key. Escape keeps the old one.' : KEYS[k][1]); };
  function heardKeys(e) {
    const k = recording, say = t => hint(k, t), mods = MODS.filter(m => e[{ cmd: 'metaKey', ctrl: 'ctrlKey', option: 'altKey', shift: 'shiftKey' }[m]]); if (e.type === 'keyup') return showKeys(k, { key: '', mods }, true); if (e.key === 'Escape' || e.key === 'Tab') return record(k, false); if (/^(Meta|Control|Alt|Shift)/.test(e.key)) return showKeys(k, { key: '', mods }, true); const key = keyOf(e.code); if (!key) return say('That key can’t be used. Try a letter, a number or Space.');
    if (!mods.some(m => m !== 'shift')) return say('Add Command, Control or Option to it.'); if (mods.length === 1 && mods[0] === 'cmd') return say(`⌘ ${key} may already do something in your apps. Add Shift, Control or Option.`);
    const next = { key, mods }; if (k === 'hotkey' ? sameKeys(next, now.pilotkey) || sameKeys(next, DEFAULTS.pilotkey) : sameKeys(next, now.hotkey)) return say(k === 'hotkey' ? 'Those keys start pilot mode. Try others.' : 'Those keys open the tab. Try others.');
    recording = false; set({ [k]: next }); say(k === 'pilotkey' && !sameKeys(next, DEFAULTS.pilotkey) ? 'Saved. It works in any app, and ⌘ ⇧ Return still does too.' : 'Saved. It works in any app.');
  }

  /* ---- the words that wake him ---- */
  const phraseNote = t => { const p = $('#phraseNote', P); if (p) p.textContent = t || (now.phrase === DEFAULTS.phrase ? 'What you say to wake him in any app. Two words or more work best.' : `Say “${now.phrase}” to wake him. If he knew your voice, say “learn my voice” again: until then he answers anyone who says it.`); };
  function setPhrase(v) { const p = cleanPhrase(v); if (v.trim() && !p) return phraseNote('One to four words, letters only, and at least four letters in all.'); set({ phrase: p || DEFAULTS.phrase }); $('#lookPhrase', P).value = now.phrase; phraseNote(now.phrase.includes(' ') ? '' : `Say “${now.phrase}” to wake him. With only one word, everyday talk may wake him too.`); }

  /* ---- small pictures, drawn by the same code as the real thing ---- */
  const fit = c => { const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c.getContext('2d'); };
  function sphere(c, name) {
    const g = fit(c), l = colours(typeof name === 'string' ? { palette: name } : name), w = c.width, h = c.height, r = h * .33, cx = w / 2, cy = h / 2, ink = (hex, o) => `rgba(${rgb(hex)},${o})`; g.fillStyle = l.bg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 620; i++) { const y = 1 - 2 * (i + .5) / 620, q = Math.sqrt(1 - y * y), a = i * 2.39996, x = q * Math.cos(a), z = q * Math.sin(a), rim = 1 - Math.abs(z), o = (.10 + .8 * rim * rim) * (z < 0 ? .5 : 1) * (Math.hypot(x, y) < .62 ? .35 : 1); g.fillStyle = ink(l.dots, o); g.beginPath(); g.arc(cx + x * r, cy + y * r, h * .0105, 0, 6.3); g.fill(); }
    for (const [x, y, u, v, k, o] of [[-.8, -.55, -2.0, -.82, 'line', .6], [.82, -.5, 2.0, -.7, 'hot', 1], [.86, .45, 2.0, .62, 'line', .6]]) { g.strokeStyle = g.fillStyle = ink(l[k], o); g.lineWidth = Math.max(1, h * .012); g.beginPath(); g.moveTo(cx + x * r, cy + y * r); g.lineTo(cx + u * r, cy + v * r); g.stroke(); g.beginPath(); g.arc(cx + u * r, cy + v * r, h * .024, 0, 6.3); g.fill(); }
    g.fillStyle = l.ink; g.font = `${h * .115}px Michroma, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('10:42', cx, cy); g.fillStyle = l.accent; g.beginPath(); g.roundRect(cx - h * .09, cy + h * .115, h * .18, h * .045, h * .03); g.fill();
  }
  let world = null; function globeTile(c, style, t, live) {
    if (!world) { world = document.createElement('canvas'); const gl = world.getContext('webgl', { antialias: false, alpha: false }); if (!gl || !globe.gl) return; const n = globe.data.length / 4, few = new Float32Array(5200 * 4); for (let i = 0; i < 5200; i++) { const j = Math.floor(i / 5200 * n) * 4; few.set(globe.data.subarray(j, j + 4), i * 4); } brush = new globe.Brush(gl, few); brush.part = .2; } if (!brush) return;
    const g = fit(c), p = paintOf(now), w = c.width, h = c.height, gl = brush.gl, d = Math.min(devicePixelRatio || 1, 2); if (world.width !== w || world.height !== h) { world.width = w; world.height = h; gl.viewport(0, 0, w, h); } gl.clearColor(p.bg[0] / 255, p.bg[1] / 255, p.bg[2] / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, p.mono ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    brush.globe(style, { R: [w, h], C: [w / 2, h / 2], S: h * .37, T: 20 + (live ? t : 0), K: 0, DP: d * ({ wire: .4, ribbon: .34, stars: .5 }[style] || .72), F: 1, YW: live ? t * .25 : .6, PT: .12, LV: live ? speech(t) * .7 : 0, OP: 0, PH: t * 9 % TAU, WV: 0, BT: 9, EN: 0, D: [0, 0, 0], I: p.dots.map(v => v / 255) }); g.drawImage(world, 0, 0);
  }
  const TAU = Math.PI * 2;
  function draw(at = performance.now()) {
    cancelAnimationFrame(raf); raf = 0; if (!shown || document.hidden) return; const t = still() ? 1.2 : at / 1000, c = rgb(accentOf(atHour(now))), all = stale; stale = false;
    for (const e of $$('canvas[data-pic]', P)) { const k = e.dataset.pic, of = e.dataset.of, l = e.closest('label'), live = l && (l.matches(':hover') || now[k] === of || l.contains(document.activeElement)); if (!e.clientWidth) { stale = true; continue; } if (k === 'palette') { if (all) sphere(e, of); } else if (k === 'saved') { if (all && looks?.[of]) sphere(e, looks[of].look); } else if (k === 'globe') { if (all || (live && !still())) globeTile(e, of, t % 600, live && !still()); } else if (k === 'tabAnim') tabFrame(fit(e), of, e.width, e.height, t, speech(t), c); else if (k === 'tab') tabFrame(fit(e), now.tabAnim, e.width, e.height, t, speech(t), c); }
    for (const e of $$('[data-num]', P)) { const v = new Date().toLocaleTimeString('en-GB').slice(0, e.dataset.num === 'short' ? 5 : 8); if (e.textContent !== v) e.textContent = v; }
    if (!still() || stale) raf = requestAnimationFrame(draw); else if ($('[data-num]', P)) setTimeout(() => { if (shown && !raf && still()) draw(); }, 1000);
  }

  /* ---- opening, closing, and keeping the keyboard inside ---- */
  const seat = now2 => { const wide = innerWidth >= 900; P.classList.toggle('under', !wide); dock(shown && wide ? P.offsetWidth + 16 : 0, shown && !wide ? P.offsetHeight : 0, now2); };
  function open() { if (shown || root.classList.contains('locked')) return; opening(); shown = true; back = document.activeElement; clearTimeout(playing); P.hidden = false; P.style.transform = ''; page(tab); P.classList.toggle('under', innerWidth < 900); void P.offsetWidth; P.classList.add('in'); root.classList.add('looking'); seat(); $('[role=tab][aria-selected=true]', P).focus({ preventScroll: true }); draw(); }
  function close() { if (!shown) return; shown = false; recording = false; undo = null; const had = P.contains(document.activeElement); P.classList.remove('in'); P.style.transform = ''; root.classList.remove('looking'); seat(); playing = setTimeout(() => { P.hidden = true; }, 420); if (had) (back?.isConnected && back !== document.body ? back : button).focus({ preventScroll: true }); }
  const DO = { close, reset() { if (undo) { const l = undo; undo = null; put(l); } else { const was = now; put(clean({})); undo = was; mark(); } }, own: () => set(Object.fromEntries(Object.keys(WELLS).map(k => [k, '']))), owntext: () => set(Object.fromEntries(Object.keys(TEXTS).map(k => [k, '']))), nophrase: () => setPhrase(''), shuffle() { const was = now, any = k => { const all = Object.keys(LOOKS[k]).filter(v => v !== now[k]); return all[Math.floor(Math.random() * all.length)]; }; put(clean({ ...now, ...BARE, evening: 'same', ...Object.fromEntries(['palette', 'globe', 'tabAnim', 'opening', 'clock', 'backdrop', 'lines', 'face'].map(k => [k, any(k)])) })); undo = was; mark(); }, play: () => play(), record: ({ for: k }) => record(k, recording !== k), nokeys: ({ for: k }) => { set({ [k]: DEFAULTS[k] }); hint(k, KEYS[k][1]); } };
  P.addEventListener('click', e => { const b = e.target.closest('[data-do],[data-tab],[data-call],[data-use],[data-drop]'); if (!b) return; const d = b.dataset; if (d.tab) page(d.tab); else if ('call' in d) { set({ callme: d.call }); $('#lookCall', P).value = now.callme; } else if (d.use) { const was = now; put(clean({ ...now, ...BARE, ...looks[d.use].look })); undo = was; mark(); } else if (d.drop) savedLooks({ drop: looks[d.drop].name }); else DO[d.do](d); });
  P.addEventListener('change', e => { if (e.target.id === 'lookPhrase') return setPhrase(e.target.value); const k = e.target.dataset.key; if (!k) return; set({ [k]: e.target.value }); if (k === 'opening' && !still()) play(); });
  P.addEventListener('input', e => { const w = e.target.dataset.well; if (w) set({ [w]: e.target.value }); if (e.target.id === 'lookCall') { const v = e.target.value.trim(); if (clean({ callme: v }).callme === v) set({ callme: v }); else $('#callNote', P).textContent = 'Letters only, please.'; } });
  P.addEventListener('submit', async e => { e.preventDefault(); const n = $('#lookName', P).value.trim(); if (!n) return $('#lookName', P).focus(); if (await savedLooks({ save: n, look: outfit(now) })) $('#savedNote', P).textContent = `Saved as ${n}.`; });
  P.addEventListener('pointerover', e => { const i = $('input[data-key]', e.target.closest('.tiles label') || document.createElement('i')); if (i) about(i.dataset.key, i.value); }); P.addEventListener('pointerout', e => { const i = $('input[data-key]', e.target.closest('.tiles label') || document.createElement('i')); if (i) about(i.dataset.key); });
  const keys = e => {
    if (!shown) return; if (recording) { e.preventDefault(); e.stopImmediatePropagation(); return heardKeys(e); } if (e.type === 'keyup') return P.contains(e.target) ? e.stopPropagation() : undefined;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return close(); }
    if (e.key === 'Tab') { const f = $$('button,input,[tabindex="0"]', P).filter(x => !x.disabled && x.tabIndex >= 0 && x.offsetParent && (x.type !== 'radio' || x.checked)), i = f.indexOf(document.activeElement), to = e.shiftKey ? (i <= 0 ? f.at(-1) : null) : i < 0 || i === f.length - 1 ? f[0] : null; if (to) { e.preventDefault(); to.focus(); } return; }
    if (e.target.role === 'tab' || e.target.getAttribute?.('role') === 'tab') { const all = $$('[role=tab]', P), i = all.indexOf(e.target), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key]; if (n != null) { e.preventDefault(); const b = all[(n + all.length) % all.length]; page(b.dataset.tab); b.focus(); } }
  };
  addEventListener('keydown', keys, true); addEventListener('keyup', keys, true); P.addEventListener('keydown', e => e.stopPropagation());
  root.addEventListener('click', e => { if (shown && !e.defaultPrevented && e.target !== button) close(); }, true);
  /* On a phone the panel can be pulled down by its top edge. It follows the finger, and where the throw would carry it decides. */
  { const head = $('header', P); let d = null; head.addEventListener('pointerdown', e => { if (!P.classList.contains('under') || e.target.closest('button')) return; d = { y: e.clientY, at: 0, v: 0, t: e.timeStamp }; head.setPointerCapture(e.pointerId); P.classList.add('held'); });
    head.addEventListener('pointermove', e => { if (!d) return; const y = e.clientY - d.y, at = y > 0 ? y : y * .25, dt = Math.max(4, e.timeStamp - d.t); d.v += ((at - d.at) / dt - d.v) * .5; d.at = at; d.t = e.timeStamp; P.style.transform = `translateY(${at}px)`; });
    const end = e => { if (!d) return; const far = d.at + (e.timeStamp - d.t > 90 ? 0 : d.v * 160); d = null; P.classList.remove('held'); if (e.type === 'pointerup' && far > P.offsetHeight * .4) close(); else P.style.transform = ''; }; head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end); }
  button.onclick = () => (shown ? close() : open()); addEventListener('jarvis-look', open); addEventListener('jarvis-look-changed', fetchLook); addEventListener('online', fetchLook); addEventListener('resize', () => { if (shown) { stale = true; seat(true); draw(); } }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { fetchLook(); if (shown) draw(); } }); globe.still.addEventListener('change', () => shown && mark());
  document.fonts?.ready.then(() => { stale = true; }); wear(now); fetchLook(); return { open, close, get shown() { return shown; } };
}
