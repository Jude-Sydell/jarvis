/* Loose talk, made sense of: what kind of thing is being asked, and which items are meant. Plain code, so it is quick and
   does the same thing every time. Only what this cannot settle goes to the Mac's language model. */
import { parse } from './public/parse.js';
const mid = t => new Date(t).setHours(0, 0, 0, 0);

/* Dictation slips and shorthand. */
export const tidy = t => t.replace(/\b(take|check|cross|knock|call) ?off\b/gi, '$1 off').replace(/\btakeoff\b/gi, 'take off').replace(/\bh\.?w\b\.?/gi, 'homework').replace(/\b(tmr|tmrw|tmw|tomorow|tommorow)\b/gi, 'tomorrow').replace(/\b(rn)\b/gi, 'right now').replace(/\bappts?\b/gi, 'appointment').replace(/\s+/g, ' ').trim();
/* "Hey Jarvis, can you please…" says nothing about what is wanted. */
export const lead = t => { let s = t, was; do { was = s; s = s.replace(/^[\s,.!]*(hey|hi|yo|ok|okay|so|um+|uh+|and|also|well|alright|jarvis|vesper|sir|please|actually|oh|like|man|wait|sorry|just|now|then|(can|could|would|will) (you|we|u|i)|do you mind|i (want|need|would like|['’]?d like) you to|go ahead and|i (asked|told) you to|you know how|lets|let['’]s)\b(?!['’])[\s,.!]*/i, ''); } while (s !== was); return s || t; };

export const ASKS = /^(what|whats|what['’]s|whatd|when|whens|when['’]s|where|wheres|who|whos|which|why|how|hows|how['’]s|is|are|am|do|does|did|any|anything|anybody|got any|got anything|have i|will|was|tell me|show me|read me|list|give me)\b/i;
const NOT = /\b(have|has|did|do|am|is|are|was|were)(n['’]?t| not)\b|\bnot (done|finished)\b|\bnever\b|\b(almost|nearly|half) (done|finished)\b/i;
const R = {
  snooze: /\b(snooze|(bug|nag|remind|tell|ask) me (about|again|of)|(deal with|handle|get to|look at|worry about)\b.*\b(later|tomorrow)|\bdo\b.*\blater\b|not (right )?now|put(ting)? .*\boff|hold off)\b/i,
  done: /\b(finished|done|completed?|submitted|turned\b.*\bin|handed\b.*\bin|knocked\b.*\bout|knocked off|took care of|taken care of|handled|check(ed)?\b.*\boff|cross(ed)?\b.*\boff|wrapped\b.*\bup|already (did|read|saw|went)|mark\b.*\b(done|complete|off))\b|^(i|we)( just| already)? did\b/i,
  remove: /\b(remove|delete|cancel(led|ed)?|get rid|getting rid|disregard|ignore|dismiss|erase)\b|^(clear|scrap|scratch|nix|axe|kill|toss|trash|wipe|drop|hide|lose|ditch|skip)\b|\b(take|get|pull|knock|keep|want)\b.*\b(off|out of)\b|\bstop (showing|telling|reminding)\b|\bcalled off\b/i,
  nah: /(\bnot|n['’]?t|\bno longer|\bnever)\b.*\b(going|need|care|want|matters?|happening|doing|interested|important|show|see|wanna|hear)\b|\bforget (about )?(the|that|it|my|this|those)\b|\b(is|are)(n['’]?t| not)\b.*\banymore\b/i,
  add: /\b(add|schedule|create|jot|pencil|book|write down|note( down)?|make (me )?a (note|reminder)|set (up )?a|remember to|remind me to|(don['’]?t|do not) (let me )?forget( to)?|save)\b|^put\b|\bput\b.*\b(on|in) (my|the) (calendar|schedule|list)\b|\bi (need|have|gotta|got) to\b|\bi gotta\b/i,
  move: /\b(move|moved|moving|reschedule|rescheduled|push|pushed|bump|bumped|shift|shifted|switch|switched|change|changed|postpone|postponed|delay|slide|scoot)\b/i,
  remake: /\b(make|do|have|set|is|put)\b.*(\d|noon|\w+day\b|tomorrow)|\binstead\b/i,
  when: /\b(when|whens|what time|what day|what date|how long (until|till|before))\b/i,
  open: /\b(open|pull up|bring up|show me|let me see|look at|details?|more (info|about|on)|info on|about|read me|say|says|said|want|wants|wanted|need from me)\b/i
};
export const MONEY = /\b(stocks?|market|portfolio|watch ?list|investments?)\b/i;

/* What is being asked for. "Weak" ones only count when an item turns up to go with them. */
export function intent(t) {
  const s = lead(t), ask = (ASKS.test(s) && !(/^do\b/i.test(s) && s !== t && parse(clock(s)).at != null)) || /\?$/.test(s), timed = parse(clock(s)).at != null;
  // Wondering, or saying something is not so, is never an instruction.
  if (/^(should|shall|why|who|what (if|happens|would|should|do you|did you)|how (do|can|should|would|does|did|come|hard|long does)|(do|are|did|have|were) you|i (think|wonder|wish|hope|guess|feel|hate|love|like)|if)\b/i.test(s) && !/^how long (until|till|before)/i.test(s) || NOT.test(s) && R.done.test(s) || /^(don['’]?t|do not|never) (remove|delete|cancel|clear|move|change|touch|do|add)\b/i.test(s)) return { act: 'chat' };
  if (!ask) {
    if (/\bput(ting)?\b.*\boff\b/i.test(s) || R.snooze.test(s)) return { act: 'snooze', weak: true };
    if (R.done.test(s) && !NOT.test(s)) return { act: 'done', weak: true };
    if (R.move.test(s)) return { act: 'move' };
    if (R.add.test(s) && !/^(remove|delete|cancel|clear|erase)\b/i.test(s)) return { act: 'add', weak: /\bi (need|have|gotta|got)\b/i.test(s) && !timed };
    if (R.remove.test(s)) return { act: 'remove' };
    if (R.nah.test(s)) return { act: 'remove', weak: true };
    if (nudge(s) && /\b(earlier|later|back|forward|sooner)\b/i.test(s)) return { act: 'move', weak: true };
    if (timed && R.remake.test(s)) return { act: 'move', weak: true, orAdd: true };
    if (timed && !parse(clock(s)).allDay && !/\b(yesterday|last|ago|was|were|went|saw|had|lost|won|ate|did|made)\b/i.test(s) && s.split(' ').length < 13) return { act: 'add', plain: true };
    if (/^(open|pull up|bring up|look at|let me see|more (about|on))\b/i.test(s)) return { act: 'open' };
    return null;
  }
  if (R.when.test(s)) return { act: 'when', weak: true };
  if (R.open.test(s) && !/\bwhat about\b/i.test(s)) return { act: 'open', weak: true };
  return { act: 'list', weak: true };
}

/* ---- which items ---- */
const DULL = new Set(`a an the my me i im ive id it its is are am was were be been that this those these them they their he she his her we us our you your to at on in of off out up for from by with and or but so if then than as not no dont doesnt isnt arent wont cant didnt any some all both every each everything anything something nothing one ones two three four five first second third last next other another same ever still also too well just now right please can could would should will shall may might must do does did doing done have has had having get got gets getting go going goes gone come coming want wants wanted need needs needed like know think let lets make made take took taken put set see look looking show tell told give say says said call called hey hi ok okay yeah yes nah yo sir jarvis vesper um uh actually already anymore again ago later until till before after whenever whichever whatever who whos whom what whats when whens where which why how hows remove delete cancel cancelled canceled rid disregard ignore dismiss clear scrap scratch nix axe kill toss trash erase wipe drop hide lose ditch skip stop forget finish finished complete completed submit submitted turn turned hand handed knock knocked care handle handled check checked cross crossed wrap wrapped mark snooze bug nag remind reminder deal move moved reschedule rescheduled push pushed bump bumped shift switch change changed postpone delay instead back open pull bring details detail info more about read calendar globe schedule list item items thing things stuff event events appointment appointments assignment assignments homework work email emails mail inbox message messages note notes due upcoming future repeat repeats repeating series recurring match matches title titled named mentioned asked today tonight tomorrow yesterday week weeks weekend day days morning afternoon evening night month monday tuesday wednesday thursday friday saturday sunday mon tue tues wed thu thur thurs fri sat sun am pm noon hour hours minute minutes half early earlier important matter matters mean meant old new dad mom guy lady teacher person people free busy plan plans plate left there here really very much apple actual real happening cool thanks thank time date long sent sending him into onto own only been being went around meet meeting class school stay because since thats theres youre were isn wasn`.split(/\s+/));
const fold = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, ''), toks = t => fold(t).match(/[a-z]+|\d+/g) || [];
const ALIKE = [['dentist', 'teeth', 'tooth', 'braces', 'orthodontist', 'ortho'], ['math', 'maths', 'calculus', 'algebra', 'geometry', 'precalc', 'trig'], ['quiz', 'test', 'exam', 'midterm', 'final'], ['essay', 'paper'], ['dinner', 'supper', 'eat'], ['hair', 'haircut', 'barber'], ['bbq', 'barbecue', 'barbeque'], ['environmental', 'apes', 'enviro', 'science', 'ecology'], ['spanish', 'espanol'], ['run', 'jog', 'running', 'jogging'], ['game', 'match'], ['doctor', 'physical', 'checkup'], ['grandma', 'grandmother', 'nana'], ['website', 'site'], ['phone', 'call']];
const kin = new Map(); ALIKE.forEach((g, n) => g.forEach(w => kin.set(w, n)));
const root = w => (w.length > 4 ? w.replace(/(?<=[^s])s$/, '') : w);
/* Letters that differ, with two swapped ones counting once, as in DCGA for DGCA. */
function far(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; }
export function like(a, b, caps) {
  if (a === b) return 1; const ka = kin.get(a) ?? kin.get(root(a)); if (ka != null && ka === (kin.get(b) ?? kin.get(root(b)))) return root(a) === root(b) ? 1 : .8; a = root(a); b = root(b); if (a === b) return 1; if (/\d/.test(a + b)) return 0;
  const s = Math.min(a.length, b.length), l = Math.max(a.length, b.length); if (s >= 3 && (a.startsWith(b) || b.startsWith(a))) return s >= 4 ? .9 : .7;
  const n = far(a, b); if (caps && s >= 3 && l >= 4 && n === 1) return .8; if (a[0] !== b[0]) return l >= 7 && n === 1 ? .7 : 0; if (s >= 5 && n === 1) return .85; if (s === 4 && n === 1 && l === 5) return .7; if (l >= 8 && n === 2) return .75;
  let p = 0; while (p < s && a[p] === b[p]) p++; return p >= 5 && p >= s * .6 ? .7 : 0;
}
export const ALL = /\b(all|both|every|everything|each|series|repeats?|repeating|recurring|whole thing|future ones?|those|these|them)\b/i;
const MANY = /\b(all|both|every|everything|each|series|repeats?|repeating|recurring|whole thing|future|things|ones|those|these|them|two|three)\b/i;
const KIND = t => (/\b(e-?mails?|inbox|messages?)\b/i.test(t) ? 'mail' : /\b(assignments?|homework|school ?work|quiz(zes)?|tests?|exams?)\b/i.test(t) ? 'school' : /\b(events?|appointments?|meetings?|calendar)\b/i.test(t) ? 'event' : /\b(notes?|reminders?)\b/i.test(t) ? 'note' : '');
export const key = i => `${i.kind}|${fold(i.title).replace(/^\s*((re|fwd?|fw)\s*:\s*)+/, '').replace(/[^a-z0-9]+/g, ' ').trim()}`;
export const groups = l => { const m = new Map(); for (const i of l) m.set(key(i), [...(m.get(key(i)) || []), i]); return [...m.values()]; };

/* Every item is scored on how much of what was said it accounts for. Words nobody could place count against it, but only a little. */
export function find(text, items, { day = true } = {}) {
  const said = toks(text.replace(/\b(at|to|by|for|until)? ?\d{1,2}(:\d\d)?\s*(am|pm|o['’]?clock)?\b(?=\s|$|[.,!?])/gi, m => (/:|am|pm|clock|\b(at|to|by|until)\b/i.test(m) ? ' ' : m))).filter(w => !DULL.has(w) && (w.length > 1 || /\d/.test(w))), kind = KIND(text), p = day ? parse(text) : {}, on = p.at != null && /\b(today|tonight|tomorrow|\w+day)\b/i.test(text) ? mid(p.at) : 0;
  const seen = groups(items), score = i => {
    const raw = String(i.title).match(/[\p{L}]+|\d+/gu) || [], T = raw.map(x => [fold(x), /^[A-Z]{3,}$/.test(x)]).filter(x => x[0]), from = toks(i.from), where = toks(i.where), more = toks(i.detail).slice(0, 60), got = said.map(() => 0), hit = new Set();
    said.forEach((w, n) => {
      T.forEach(([x, caps], k) => { const v = DULL.has(x) ? (w === x ? .5 : 0) : like(w, x, caps); if (v > got[n]) got[n] = v; if (v) hit.add(k); if (T[k + 1] && x.length > 2 && like(w, x + T[k + 1][0]) >= .85) { got[n] = 1; hit.add(k).add(k + 1); } const two = said[n + 1] && w + said[n + 1]; if (two && two.length > 5 && like(two, x) >= .85) { got[n] = got[n + 1] = 1; hit.add(k); } });
      for (const x of from) got[n] = Math.max(got[n], .95 * like(w, x)); for (const x of where) if (!DULL.has(x) && x.length > 2) got[n] = Math.max(got[n], .8 * like(w, x)); if (!got[n] && w.length > 4 && more.includes(w)) got[n] = .35;
    });
    return { i, got, part: T.length ? hit.size / T.length : 0 };
  };
  const l = items.map(score), rare = said.map((_, n) => 1 / Math.sqrt(Math.max(1, seen.filter(g => l.some(x => x.i === g[0] && x.got[n] > 0)).length)));
  const known = said.map((_, n) => l.some(x => x.got[n] > 0)), total = said.reduce((s, _, n) => s + (known[n] ? rare[n] : .3), 0);
  for (const x of l) { x.sum = x.got.reduce((s, v, n) => s + v * rare[n], 0); x.n = total ? x.sum / total : 0; if (x.n) x.n += x.part * .08; if (kind && x.n) x.n *= x.i.kind === kind ? 1.1 : .6; if (on && x.n && x.i.at && mid(x.i.at) === on) x.n += .25; }
  const best = Math.max(0, ...l.map(x => x.n)), ok = l.filter(x => x.n > 0).sort((a, b) => b.n - a.n), hits = best >= .4 ? ok.filter(x => x.n >= best - .12).map(x => x.i) : [];
  const plural = said.some(w => /[a-z]{3}s$/.test(w) && hits.length > 1 && toks(hits[0].title).includes(w.slice(0, -1)));
  return { said, kind, on, best, known: known.filter(Boolean).length, hits, maybe: ok.slice(0, 4).map(x => x.i), all: ALL.test(text), many: plural || MANY.test(text) };
}

/* A bare "4" or "4:30" means the half of the day closest to when the thing already is. */
export function clock(t, near) {
  const was = near ? new Date(near).getHours() : 0;
  return t.replace(/\b(to|at|for|until|by|make it|@) ?(\d{1,2})(:[0-5]\d)?(?!\s*(?:[ap]\.?m\b|:|\/|\d|st\b|nd\b|rd\b|th\b|days?|weeks?|hours?|minutes?))/gi, (m, a, h, x) => (near && +h >= 1 && +h <= 12 ? `at ${h}${x || ''}${Math.abs((+h % 12) + 12 - was) <= Math.abs((+h % 12) - was) ? 'pm' : 'am'}` : +h >= 1 && +h <= 12 && x ? `at ${h}${x}${+h >= 8 && +h < 12 ? 'am' : 'pm'}` : m)).replace(near ? /(\s)(\d{1,2})(:[0-5]\d)(?!\s*[ap]\.?m)\b/gi : /$^/, (m, s, h, x) => (+h >= 1 && +h <= 12 ? ` at ${h}${x}${Math.abs((+h % 12) + 12 - was) <= Math.abs((+h % 12) - was) ? 'pm' : 'am'}` : m));
}
/* "back an hour", "half an hour earlier", "30 minutes later", "two days". */
export function nudge(t) {
  const m = t.match(/\b(?:(half) an?|(an?|one|two|three|four|\d+)(?: (and a half))?) (hour|minute|min|day|week)s?\b/i); if (!m) return 0;
  const n = m[1] ? .5 : ({ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 }[m[2].toLowerCase()] ?? +m[2]) + (m[3] ? .5 : 0), u = { h: 36e5, m: 6e4, d: 864e5, w: 6048e5 }[m[4][0].toLowerCase()]; return (/\b(earlier|up|forward|sooner)\b/i.test(t) ? -1 : 1) * n * u;
}
/* "the second one", "the last one", "all of those", "it": things just talked about. */
export function point(t, shown, last) {
  const k = KIND(t), l = k && shown.some(i => i.kind === k) ? shown.filter(i => i.kind === k) : shown, n = /\b(first|top|1st)\b/i.test(t) ? 0 : /\b(second|2nd)\b/i.test(t) ? 1 : /\b(third|3rd)\b/i.test(t) ? 2 : /\b(fourth|4th)\b/i.test(t) ? 3 : /\b(last|bottom) (one|email|event|thing)\b/i.test(t) ? l.length - 1 : -1;
  if (n >= 0) return l[n] ? [l[n]] : []; if (/\b(all|both|those|these|them|everything|two|three|ones)\b/i.test(t) && l.length > 1) return l; if (/\b(it|that|this|one|thing)\b/i.test(t)) { if (last) return [last]; if (l.length === 1) return l; } return [];
}
