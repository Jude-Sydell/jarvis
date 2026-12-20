/* Answers about marking period grades, worked out in plain code so a number is never made up. */
const SAME = [[/\bapush\b|\b(ap )?us ?h(istory)?\b|\bu\.?s\.? history\b/g, 'history'], [/\bapes\b|\b(enviro|environment)\b/g, 'environmental'], [/\b(comp(uter)? ?sci(ence)?|cs|csa|coding|programming|java)\b/g, 'computer science'], [/\b(pre ?-?calc(ulus)?|calc(ulus)?|math|maths)\b/g, 'precalculus'], [/\bchem\b/g, 'chemistry'], [/\b(english|lit|ela)\b/g, 'literature'], [/\b(photo|photos)\b/g, 'photography'], [/\bspan\b/g, 'spanish']];
const DULL = new Set('ap honors cp i ii iii iv v a b the of and in class course'.split(' ')), words = t => (t.toLowerCase().match(/[a-z]+/g) || []).filter(w => !DULL.has(w));
const widen = t => SAME.reduce((s, [r, w]) => s.replace(r, w), t.toLowerCase());
export const termName = t => String(t || '').replace(/^(m|mp|q)\s?(\d)$/i, 'marking period $2').replace(/^marking period/i, 'marking period');
export const num = c => c.percent ?? (Number.isFinite(parseFloat(c.grade)) ? parseFloat(c.grade) : null);
const was = c => (c.was ? c.was.percent ?? (Number.isFinite(parseFloat(c.was.grade)) ? parseFloat(c.was.grade) : null) : null);
export const show = c => (c.grade && !/^\d/.test(c.grade) && c.percent != null ? `${c.grade}, ${c.percent}%` : c.grade ? (/^\d+(\.\d+)?$/.test(c.grade) ? c.grade + '%' : c.grade) : c.percent + '%');
export const change = c => { const a = was(c), b = num(c); return a == null || b == null || a === b ? '' : `${b > a ? 'up' : 'down'} from ${a}`; };
const an = t => (/^(8|11(\D|$)|18(\D|$)|[AF])/.test(t) ? 'an' : 'a'), join = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`), said = c => show(c).replace('%', '');
export const LOW = 70;
export function classes(text, g) {
  const w = new Set(words(widen(text))), hit = g.courses.map(c => { const n = words(widen(c.name)); return { c, n: n.filter(x => w.has(x)).length / Math.max(1, n.length), any: n.some(x => w.has(x)) }; }).filter(x => x.any), top = Math.max(0, ...hit.map(x => x.n)); return hit.filter(x => x.n === top).map(x => x.c);
}
const CLEAR = /\b(grades?|gpa|report card|infinite campus|marking period|averages?)\b/i, SOFT = /\b(how am i doing|how['’]?s it going|how are things|doing|what (do|did) i (have|got|get)|what['’]?s my|am i (passing|failing)|passing|failing)\b/i;
export const wants = (t, g) => !/^(please )?(add|remind|note|schedule|put|create|move|delete|remove)\b/i.test(t) && !/\bgrade (level|school|\d)|\b\d+(st|nd|rd|th) grade|\bupgrade/i.test(t) && (CLEAR.test(t) || /\bam i (passing|failing)\b/i.test(t) || (!!g && SOFT.test(t) && /\b(in|with)\b/i.test(t) && !/\b(due|homework|test|quiz|calendar|today|tomorrow)\b/i.test(t) && classes(t, g).length > 0));

export function answer(text, s) {
  if (!s.signedIn && !s.grades) return { say: 'I can’t see your grades yet, sir. Sign in to Infinite Campus under Sources on your Mac.' }; const g = s.grades;
  if (!g?.courses.length) return { say: s.error || 'No marking period grades are posted yet, sir.' };
  const old = s.error ? ' That’s from my last good look, since Infinite Campus needs you to check the sign-in.' : '', l = g.courses.filter(c => num(c) != null).sort((a, b) => num(a) - num(b)), T = termName(g.term), one = c => ({ say: `You’ve got ${an(said(c))} ${said(c)} in ${c.name}, sir${change(c) ? `, ${change(c)}` : ''}.${old}` });
  const named = classes(text.replace(/\bgrades?\b/gi, ''), g); if (named.length === 1) return one(named[0]);
  const rows = (c, say) => ({ say: say + old, lines: c.map(x => x.name), rows: c.map(x => [x.name, show(x) + (change(x) ? `, ${change(x)}` : '')]), speech: [say.replace(/:$/, '.'), ...c.map(x => `${x.name}, ${said(x)}.`)] });
  if (named.length > 1) return rows(named, 'Here you go, sir:');
  if (/\b(lowest|worst|weakest|bad)\b/i.test(text) && l.length) return { say: `Lowest is ${l[0].name}, sir, at ${said(l[0])}.${old}` };
  if (/\b(highest|best|strongest)\b/i.test(text) && l.length) return { say: `Best one’s ${l.at(-1).name}, sir, at ${said(l.at(-1))}. Nice.${old}` };
  if (/\b(passing|failing|fail|trouble)\b/i.test(text) && l.length) { const low = l.filter(c => num(c) < LOW), up = l.filter(c => num(c) >= LOW); return { say: (low.length ? `${join(low.map(c => `${c.name} is at ${said(c)}`))}, so that’s where I’d look, sir.${up.length ? ` Everything else is ${said(up[0])} or better.` : ''}` : `You’re good, sir. Nothing’s under ${LOW}. Lowest is ${l[0].name} at ${said(l[0])}.`) + old }; }
  if (/\b(chang|new|moved|went (up|down)|drop)/i.test(text)) { const m = g.courses.filter(change); return m.length ? rows(m, 'Here’s what moved this past week, sir:') : { say: `Nothing’s moved that I’ve seen, sir.${old}` }; }
  const other = /\b(gpa|semester|finals?|exams?|overall)\b/i.test(text) ? 'I only track marking period grades, sir. ' : '';
  return rows([...g.courses].sort((a, b) => (num(b) ?? -1) - (num(a) ?? -1)), `${other}Your ${T} grades${other ? '' : ', sir'}:`);
}
/* For the rundown: what moved since yesterday, and anything low. */
export function brief(s, now = Date.now(), since = 0) {
  const g = s?.grades; if (!g?.courses.length || s.error) return []; const m = g.courses.filter(c => change(c) && c.was.at > (since || now - 864e5)), out = m.slice(0, 3).map(c => `${c.name} went ${change(c).split(' ')[0]} to ${said(c)}, from ${was(c)}.`); if (since) return out;
  const low = g.courses.filter(c => num(c) != null && num(c) < LOW && !m.includes(c)), l = g.courses.map(num).filter(v => v != null); if (low.length) out.push(`${join(low.map(c => `${c.name} is at ${said(c)}`))} this marking period${l.length > low.length ? ', and everything else is ' + Math.min(...l.filter(v => v >= LOW)) + ' or better' : ''}.`); else if (!m.length && l.length) out.push(`Grades look good: every class is at ${Math.min(...l)} or better this marking period.`);
  return out;
}
