/* Works out which photos were asked for: when, what kind, and what is in them. Finding them is done by Jarvis Photos on the Mac. */
const DAY = 864e5, mid = t => new Date(t).setHours(0, 0, 0, 0), MONTHS = 'january february march april may june july august september october november december'.split(' '), DAYS = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ');
const THING = /\b(photos?|images?|pictures?|pics?|selfies?|screenshots?|screen shots?|videos?|camera roll|photo library|snapshots?)\b/i;
export const wants = t => THING.test(t) && !/^\W*(why|should|is|are|who|do you (like|think)|what(['’]?s| is| are) (a|the best)|how (do|to|can|should))\b|\b(take|taking) \w* ?(good |better )?(photos?|pictures?|pics?|selfies?|videos?)\b/i.test(t) && !/\b(remind|take (a|some|more|any)|don['’]?t forget|add|schedule|due|homework|assignment|photography|upload|submit|e-?mail)\b/i.test(t);
const DEL = /\b(delete|remove|get rid( of)?|trash|erase|toss|clean (up|out)|throw (out|away))\b/i, SAVE = /\b(save|export|download|copy|copies|put .* (on|in|to) my (desktop|computer|mac|downloads))\b/i;
export const changes = t => /\b(edit|crop|send|share|text|post|move|rename|rotate)\b/i.test(t);
export const act = t => (/\b(don['’]?t|do not|never|without)\b/i.test(t) ? '' : DEL.test(t) ? 'delete' : SAVE.test(t) ? 'save' : '');
export const bare = t => t.replace(new RegExp(DEL, 'gi'), ' ').replace(/\b(on|in|to|onto) (my |the )?(desktop|computer|mac|downloads|files|folder)\b/gi, ' ').replace(/\b(save|export|download|copy|copies|put|for me)\b/gi, ' ');
/* Tidying up: the same picture twice, or screenshots that have gone stale. Says which of the two, and what was left of the request. */
const TWIN = /\b(duplicat\w*|dupes?|dups?|doubles|(extra|repeat(ed)?|identical|matching) (copies|photos?|images?|pictures?|pics?|screen ?shots?|ones)|repeats|same (photos?|images?|pictures?|pics?|thing) (twice|more than once|multiple times))\b/i, JUNK = /\b(useless|old|older|unneeded|unnecessary|junk|pointless|random|unused|worthless|stupid|dumb|clutter|garbage|trash|i (really )?(don['’]?t|do not|no longer) (need|want|use)( any ?more)?)\b/i, SHOT = /\bscreen ?shots?\b/i, TIDY = /\bclean(ing)?( \w+){0,4} (up|out)\b|\bclean\b|\b(clear|tidy|declutter)\b/i;
export function tidying(t) {
  if (/^\W*(please )?(don['’]?t|do not|never)\b/i.test(t) || /\b(events?|calendar|reminders?|notes?|assignments?|homework|e-?mails?|appointments?|stocks?|chats?|notifications?)\b/i.test(t)) return null;
  const thing = THING.test(t), junk = JUNK.test(t), del = DEL.test(t) || TIDY.test(t), tidy = TIDY.test(t), left = bare(t).replace(new RegExp(TWIN, 'gi'), ' ').replace(new RegExp(JUNK, 'gi'), ' ').replace(new RegExp(TIDY, 'gi'), ' ').replace(/\b(go|look|run) (through|over)\b|\b(check|scan|every|everything|entire|whole|library|gallery|clear|clean|tidy|there|every one|than|also|then|same|both|duplicates?|only|really|stuff|things?)\b/gi, ' '), o = read(left);
  const twins = TWIN.test(t) && (thing || del || /\b(find|any|show|how many|look|check|scan|got|have)\b/i.test(t)), shots = SHOT.test(t) && (tidy || (junk && (del || !/\bold(er)?\b/i.test(t)))), all = !twins && !shots && thing && !SHOT.test(t) && !o.what && (tidy || (junk && del));
  if (!(twins && !shots && SHOT.test(t))) delete o.kind; // "duplicate screenshots" means only those
  return twins || shots || all ? { twins: twins || all, shots: shots || all, o } : null;
}
/* Which of the photos on screen: "the second one", "2 and 5", "the first three", "all of them". Nothing back means it was not clear. */
const NTH = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' '), CARD = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
export function choose(text, l) {
  const t = ` ${text.toLowerCase().replace(/(\d+)(st|nd|rd|th)\b/g, '$1').replace(/[^a-z0-9 ]/g, ' ')} `, n = w => (CARD.indexOf(w) + 1) || +w; let m;
  if (/\b(except|but|besides|other than)\b/.test(t)) return null;
  if ((m = t.match(new RegExp(`\\b(first|last) (\\d+|${CARD.slice(1).join('|')})\\b`)))) { const k = n(m[2]); return k <= l.length ? (m[1] === 'first' ? l.slice(0, k) : l.slice(-k)) : null; }
  const at = new Set(); NTH.forEach((w, i) => { if (new RegExp(`\\b${w}\\b`).test(t)) at.add(i); }); for (const x of t.matchAll(/\b\d+\b/g)) at.add(+x[0] - 1); if (/\blast\b/.test(t)) at.add(l.length - 1);
  if (at.size) return [...at].every(i => i >= 0 && i < l.length) ? [...at].sort((a, b) => a - b).map(i => l[i]) : null;
  if (/\b(all|every|everything|both|these|those|them)\b/.test(t)) return l; return l.length === 1 ? l : null;
}
/* Talking about the photos on screen, rather than describing new ones. */
export const pointing = t => { const o = read(bare(t).replace(new RegExp(`\\b(${NTH.join('|')}|${CARD.join('|')}|last|all|every|everything|both|these|those|them|it|this|that|ones?|but|except|\\d+(st|nd|rd|th))\\b`, 'gi'), ' ')); return !o.what && o.from == null && !o.fav && /\b(it|this|that|these|those|them|ones?|both|all|everything|first|last|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\d+(st|nd|rd|th)?)\b/i.test(t); };
export const vague = o => !o.what && o.from == null && !o.fav && (!o.kind || o.kind === 'photo');
export function read(text, now = Date.now()) {
  let s = ` ${text.toLowerCase().replace(/[’']s\b/g, 's').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ')} `, from = null, to = null, when = ''; const o = {}, d = new Date(now), y = d.getFullYear(), m = d.getMonth();
  const cut = r => { const x = s.match(r); if (x) s = s.replace(r, ' '); return x; }, set = (a, b, w) => { if (from != null) return; from = +a; to = +b; when = w; }; let x;
  if (/\bselfies?\b/.test(s)) o.kind = 'selfie'; else if (/\bscreen ?shots?\b/.test(s)) o.kind = 'screenshot'; else if (/\bvideos?\b/.test(s)) o.kind = 'video'; else if (/\b(photos?|images?|pictures?|pics?)\b/.test(s)) o.kind = 'photo';
  if (cut(/\b(favou?rites?|favou?rited|loved)\b/)) o.fav = true;
  if (cut(/\byesterdays?\b/)) set(mid(now) - DAY / 2 - DAY / 2, mid(now), 'yesterday'); if (cut(/\b(todays?|tonight)\b/)) set(mid(now), now + DAY, 'today');
  if ((x = cut(/\b(\d+|a|one|two|three|four|five|six|couple) (?:of )?(day|week|month|year)s? ago\b/))) { const n = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, couple: 2 }[x[1]] || +x[1], k = x[2], a = new Date(now); if (k === 'day') { a.setDate(a.getDate() - n); set(mid(a), mid(a) + DAY, x[0].trim()); } else if (k === 'week') { a.setDate(a.getDate() - 7 * n); set(mid(a) - 3 * DAY, mid(a) + 4 * DAY, x[0].trim()); } else if (k === 'month') set(new Date(y, m - n, 1), new Date(y, m - n + 1, 1), x[0].trim()); else set(new Date(y - n, 0, 1), new Date(y - n + 1, 0, 1), x[0].trim()); }
  if (cut(/\b(last|this past|over the) weekend\b/)) { const sat = new Date(mid(now)); sat.setDate(sat.getDate() - ((sat.getDay() + 1) % 7 || 7)); if (d.getDay() === 0) sat.setDate(sat.getDate() - 7); set(sat, +sat + 2 * DAY, 'last weekend'); }
  if ((x = cut(/\b(this|last|past) (week|month|year)\b/))) { const l = x[1] !== 'this'; if (x[2] === 'week') { const a = new Date(mid(now)); a.setDate(a.getDate() - a.getDay() - (l ? 7 : 0)); set(a, +a + 7 * DAY, x[0]); } else if (x[2] === 'month') set(new Date(y, m - (l ? 1 : 0), 1), new Date(y, m + (l ? 0 : 1), 1), x[0]); else set(new Date(y - (l ? 1 : 0), 0, 1), new Date(y + (l ? 0 : 1), 0, 1), x[0]); }
  const yr = s.match(/\b(20[0-3]\d|19[89]\d)\b/); const Y = yr ? +yr[1] : null;
  if ((x = cut(new RegExp(`\\b(${MONTHS.join('|')}|${MONTHS.map(n => n.slice(0, 3)).join('|')}|sept)\\b(?: (\\d{1,2})(?:st|nd|rd|th)?\\b)?`))) ) { const k = MONTHS.findIndex(n => n.startsWith(x[1].slice(0, 3))), day = +x[2] || 0, py = Y ?? (new Date(y, k, day || 1) > now ? y - 1 : y); day ? set(new Date(py, k, day), new Date(py, k, day + 1), `${cap(MONTHS[k])} ${day}`) : set(new Date(py, k, 1), new Date(py, k + 1, 1), `${cap(MONTHS[k])}${py === y ? '' : ' ' + py}`); if (Y) cut(/\b\d{4}\b/); }
  if ((x = cut(/\b(last |this |over the )?(spring|summer|fall|autumn|winter)( break)?\b/))) { const k = { spring: 2, summer: 5, fall: 8, autumn: 8, winter: 11 }[x[2]]; let a = Y ?? y; if (Y == null && new Date(a, k, 1) > now) a--; if (Y == null && /last/.test(x[1] || '') && new Date(a, k + 3, 1) > now) a--; set(new Date(a, k, 1), new Date(a, k + 3, 1), `${x[2]} ${a}`); if (Y) cut(/\b\d{4}\b/); }
  if ((x = cut(/\b(last )?(christmas|xmas|halloween|thanksgiving|new years?( eve)?|4th of july|fourth of july|valentines( day)?)\b/))) { const n = x[2], at = q => (/^(chr|xm)/.test(n) ? [new Date(q, 11, 24), new Date(q, 11, 27)] : /^hal/.test(n) ? [new Date(q, 9, 31), new Date(q, 10, 1)] : /^tha/.test(n) ? (() => { const a = new Date(q, 10, 1), t = 1 + ((4 - a.getDay() + 7) % 7) + 21; return [new Date(q, 10, t), new Date(q, 10, t + 1)]; })() : /^new/.test(n) ? [new Date(q, 11, 31), new Date(q + 1, 0, 2)] : /july/.test(n) ? [new Date(q, 6, 4), new Date(q, 6, 5)] : [new Date(q, 1, 14), new Date(q, 1, 15)]); let a = Y ?? y; if (Y == null && at(a)[0] > now) a--; set(...at(a), `${cap(n)} ${a}`); if (Y) cut(/\b\d{4}\b/); }
  if ((x = cut(new RegExp(`\\b(?:last |on |this )?(${DAYS.join('|')})s?\\b`)))) { const k = DAYS.indexOf(x[1]), a = new Date(mid(now)); a.setDate(a.getDate() - ((a.getDay() - k + 7) % 7 || 7)); set(a, +a + DAY, cap(DAYS[k])); }
  if (Y && cut(/\b\d{4}\b/)) set(new Date(Y, 0, 1), new Date(Y + 1, 0, 1), String(Y));
  if (from != null) { o.from = from; o.to = to; o.when = when; }
  const what = s.replace(/\b(photos?|images?|pictures?|pics?|selfies?|screen ?shots?|videos?|camera roll|photo library|snapshots?|show|me|my|find|fetch|grab|get|pull|bring|up|open|see|look|looking|at|through|for|the|a|an|some|any|all|of|from|in|on|with|i|ive|we|took|taken|take|have|had|was|were|are|is|there|that|those|these|this|do|did|does|you|your|can|could|would|please|hey|jarvis|sir|and|to|or|it|its|them|want|wanna|latest|recent|recently|newest|last|past|most|new|old|oldest|few|couple|one|ones|where|when|what|whats|which|how|many|much|got|go|went|back|around|during|near|by|be|access|just|give|display|pls|album|ago|day|time|s)\b/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\b(of|with) (me|myself|us|my (mom|mum|dad|sister|brother|grandma|grandpa|girlfriend|boyfriend|friends? \w+|cousins?|family))\b/i.test(text)) o.who = true;
  if (what) { o.what = what.slice(0, 60); o.place = new RegExp(`\\b(from|in|at|near|around|to)\\b (the |my )?${what.split(' ')[0]}`, 'i').test(text); } o.count = /\bhow many\b/i.test(text); return o;
}
/* The Mac knows about 1,300 things by name. This turns everyday words into those. */
const ALIKE = { beach: 'beach shore sand_dune', sea: 'ocean', puppy: 'dog', doggo: 'dog', kitten: 'cat', kitty: 'cat', sunset: 'sunset_sunrise', sunrise: 'sunset_sunrise', friend: 'people', person: 'people', meal: 'food', dinner: 'food', lunch: 'food', breakfast: 'food', xmas: 'christmas_tree christmas_decoration', christmas: 'christmas_tree christmas_decoration', bike: 'bicycle', plane: 'airplane', paper: 'document', note: 'document handwriting', kid: 'child', car: 'car automobile sportscar', pet: 'dog cat', sky: 'sky blue_sky night_sky', water: 'water water_body', party: 'party birthday_cake', plant: 'plant houseplant', truck: 'truck', homework: 'document handwriting', pool: 'swimming_pool pool' };
const one = w => (w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : /(ch|sh|ss|x)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w === 'puppies' ? 'puppy' : w);
export function tags(what, labels) {
  const have = new Set(labels), q = one(what), known = (ALIKE[what] || ALIKE[q])?.split(' ').filter(l => have.has(l)); if (known?.length) return known;
  const j = what.replace(/ /g, '_'), whole = [j, j.split('_').map(one).join('_')].filter(l => have.has(l)); if (whole.length) return whole;
  return labels.filter(l => l.split('_').includes(q));
}
const cap = t => t.replace(/\b[a-z]/g, c => c.toUpperCase());
/* The sentence that goes with them. */
export function describe(o, r) {
  const n = r.total, thing = { selfie: 'selfie', screenshot: 'screenshot', video: 'video' }[o.kind] || 'photo', ts = `${n.toLocaleString('en-US')} ${o.fav ? 'favorite ' : ''}${o.what && r.by === 'subject' ? o.what.replace(/([^s])s$/, '$1') + ' ' : ''}${thing}${n === 1 ? '' : 's'}`, of = o.what ? (r.by === 'place' ? ` from ${cap(o.what)}` : r.by === 'album' ? ` in your ${cap(o.what)} album` : r.by === 'subject' && n ? '' : ` with ${o.what}`) : '', day = /^(yesterday|today|last|this|past|over)|ago$/.test(o.when || ''), at = o.when ? ` ${day ? 'from' : 'from'} ${o.when}` : '';
  const still = r.looking && r.by === 'subject' ? ` I’m still going through your library, ${r.seen.toLocaleString('en-US')} of ${r.all.toLocaleString('en-US')} so far, so there may be more.` : '';
  if (r.by === 'nothing' && !o.place) return `I can’t match “${o.what}” to your photos, sir. I can’t tell people apart by name, but a thing, a place, an album or a date works.`;
  if (r.by === 'nothing') return `I can’t tell what “${o.what}” looks like, sir. Try a thing, a place, an album or a date.`;
  if (!n) return `I’m not finding any ${o.fav ? 'favorite ' : ''}${thing}s${of}${at}, sir.${still}`;
  return (o.count ? `You’ve got ${ts}${of}${at}, sir.` : n > r.photos.length ? `Found ${ts}${of}${at}, sir. Here are the newest ${r.photos.length}.` : `Here you go, sir. ${ts}${of}${at}.`) + still;
}
