/* Finds a date and time in ordinary words: "physics test tomorrow 8am". Used by the page and by Jarvis. */
const midnight = t => new Date(t).setHours(0, 0, 0, 0);
export function parse(text) {
  // "at 5" with no am or pm means the likely half of the day: 8 to 11 in the morning, anything else in the afternoon.
  text = text.replace(/\bat (\d{1,2})(?![\d:]|\s?[ap]m\b|\/)/i, (m, h) => (+h >= 1 && +h <= 12 ? `at ${h}${+h >= 8 && +h < 12 ? 'am' : 'pm'}` : m)).replace(/\b(at )?noon\b/i, 'at 12pm');
  let s = ` ${text} `, d = null, hasTime = false, m; const take = re => { m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; }, now = new Date();
  const base = n => { d = new Date(); d.setDate(d.getDate() + n); d.setHours(23, 59, 0, 0); }, days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  // "in an hour", "in 20 minutes", "in two and a half hours"
  if (take(/\s(?:in|after) (?:(half) an?|(an?|one|two|three|four|five|six|ten|\d{1,3})( and a half)?) (hours?|hrs?|minutes?|mins?)(?: from now)?(?=[\s.,!?])/i)) { const n = m[1] ? .5 : ({ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10 }[m[2].toLowerCase()] ?? +m[2]) + (m[3] ? .5 : 0); d = new Date(+now + n * (/^h/i.test(m[4]) ? 36e5 : 6e4)); hasTime = true; }
  else if (take(/\s(?:due |by |on )?(today|tonight)\b/i)) base(0); else if (take(/\s(?:due |by |on )?(tomorrow|tmrw)\b/i)) base(1);
  else if (take(/\s(?:due )?in (\d{1,3}) (day|week)s?\b/i)) base(m[1] * (/w/i.test(m[2]) ? 7 : 1));
  else if (take(/\s(?:due |by |on |for )?(?:next )?(sun|mon|tues|wednes|thurs|fri|satur)day(?=\s)/i) || take(/\s(?:due |by |on |next )(sun|mon|tue|wed|thu|fri|sat)(?:s|rs?)?(?=\s)/i) || take(/\s(sun|mon|tue|wed|thu|fri|sat)(?:s|rs?)?(?=\s+(?:at\s)?\d|\s*$)/i)) { const to = days.indexOf(m[1].slice(0, 3).toLowerCase()), mon = (now.getDay() + 6) % 7; base(/\bnext\b/i.test(m[0]) ? 7 - mon + (to + 6) % 7 : (to - now.getDay() + 7) % 7 || 7); } // "next Thursday" is the one in next week
  else if (take(/\s(?:due |by |on )?(\d{1,2})\/(\d{1,2})(?=\s)/) && m[1] >= 1 && m[1] <= 12 && m[2] >= 1 && m[2] <= 31) { d = new Date(now.getFullYear(), m[1] - 1, +m[2], 23, 59); if (midnight(d) < midnight(now)) d.setFullYear(d.getFullYear() + 1); }
  const t = hasTime ? null : s.match(/\s(?:at |by )?(\d{1,2})(?::([0-5]\d))?\s?(am|pm)(?=\s)/i) || s.match(/\s(?:at |by )?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/i);
  if (t && (!t[3] || (t[1] >= 1 && t[1] <= 12))) { s = s.replace(t[0], ' '); const rolled = !d; if (!d) base(0); d.setHours(t[3] ? t[1] % 12 + (/pm/i.test(t[3]) ? 12 : 0) : +t[1], +(t[2] || 0), 0, 0); if (rolled && d < now) d.setDate(d.getDate() + 1); hasTime = true; }
  const title = s.replace(/\s+/g, ' ').trim() || text.trim(), kind = !d ? 'note' : /\b(quiz|test|exam|essay|homework|hw|lab|project|assignment|worksheet|reading|due|problem set|paper|report|final|midterm)\b/i.test(text) ? 'school' : hasTime ? 'event' : 'note';
  return { title, kind, at: d ? +d : null, allDay: !!d && !hasTime };
}
