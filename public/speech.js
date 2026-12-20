/* Turns written replies into something a person would say: "3:30 PM" becomes "three thirty", "$123.28" becomes "a hundred and twenty-three dollars". */
const ONE = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TEN = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
export const words = n => { n = Math.floor(n); if (n < 20) return ONE[n]; if (n < 100) return TEN[n / 10 | 0] + (n % 10 ? '-' + ONE[n % 10] : ''); if (n < 1000) return (n < 200 ? 'a' : ONE[n / 100 | 0]) + ' hundred' + (n % 100 ? ' and ' + words(n % 100) : ''); if (n < 1e6) return words(n / 1000).replace(/^a /, 'one ') + ' thousand' + (n % 1000 ? (n % 1000 < 100 ? ' and ' : ' ') + words(n % 1000).replace(/^a /, 'one ') : ''); return String(n); };
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' }, nth = n => words(n).replace(/[a-z]+$/, w => ORD[w] || w.replace(/y$/, 'ie') + 'th');
const clock = (h, m, half) => { h = +h; m = +m || 0; const part = /a/i.test(half) && h < 12 && h > 4 ? ' in the morning' : h === 12 && !m ? '' : ''; if (!m && h === 12) return /a/i.test(half) ? 'midnight' : 'noon'; return words(h) + (m ? ' ' + (m < 10 ? 'oh ' : '') + words(m) : part ? '' : " o'clock") + part; };
export const spoken = t => t.replace(/[‘’]/g, "'").replace(/\bNVIDIA\b/g, 'Nvidia').replace(/[“”"]/g, '').replace(/…/g, '').replace(/\bvs\.?\s/gi, 'versus ').replace(/ & /g, ' and ').replace(/,? \b(Inc|Corp|Corporation)\b\.?(?= )/g, '')
  .replace(/\b(\d{1,2})(?::(\d\d))?\s?([AP]M)\b/gi, (_, h, m, x) => clock(h, m, x))
  .replace(/\$([\d,]+)(?:\.(\d\d))?/g, (_, d, c) => { d = +d.replace(/,/g, ''); return d >= 20 || !+c ? words(Math.round(d + (+c || 0) / 100)) + ' dollars' : `${words(d)} dollar${d === 1 ? '' : 's'} and ${words(+c)} cents`; })
  .replace(/(\d+)\.(\d+)%/g, (_, a, b) => `${words(+a)} point ${[...b].map(d => ONE[d]).join(' ')} percent`).replace(/(\d+)%/g, (_, a) => words(+a) + ' percent')
  .replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})\b/g, (_, m, d) => `${m} ${nth(+d)}`)
  .replace(/\b(\d+)\.(\d+)\b/g, (_, a, b) => `${words(+a)} point ${words(+b)}`).replace(/\b\d{1,6}\b/g, n => words(+n)).replace(/\s+-\s+|:\s+/g, ', ').replace(/\s+/g, ' ').replace(/ ([,.?!])/g, '$1').trim();
/* Whole thoughts, not single sentences: short ones stay together so the tone carries across. The first is kept short, to start sooner. */
export function breaths(list) {
  const all = list.flatMap(t => t.match(/[^.!?]+(?:[.!?]+(?!\s|$)[^.!?]*)*[.!?]*/g) || []).map(t => t.trim()).filter(t => /\w/.test(t)), out = [];
  for (const t of all) { const i = out.length - 1; if (i >= 0 && (out[i] + t).length < (out[i].length < 24 ? 110 : i ? 80 : 62)) out[i] += ' ' + t; else out.push(t); } return out;
}

/* The ways of ending a conversation. The second group only counts when nothing has been asked, since there it would be the answer. */
const POLITE = '(?:ok|okay|alright|all right|well|no|nope|nah|yeah|yes|cool|great|perfect|awesome|got it|i think|so|and|thanks?|thank you|thanks a lot|thank you so much|for now|for today|please|then|now)';
const BYE = `(?:good ?bye|bye|bye bye|good ?night|see you|see you later|see ya|talk to you later|that s all|thats all|that is all|that ll be all|that will be all|that s it|thats it|that is it|that s everything|that is everything|that s all i need(?:ed)?|that is all i need(?:ed)?|i m done|im done|i am done|we re done|we are done|you can go|dismissed|(?:go|take me|go back|return)(?: back)?(?: to)?(?: the| my)? (?:home|home ?screen|homepage|home page)|stop listening|go to sleep|(?:end|stop|close|exit)(?: the| this)? (?:conversation|chat))`;
const SOFT = '(?:no|nope|nah|no thanks|no thank you|nothing|nothing else|not right now|never ?mind|stop|i m good|im good|all good|all set|i m all set)';
const END = new RegExp(`^(?:${POLITE} )*${BYE}(?: ${POLITE})*$`), ALSO = new RegExp(`^(?:${POLITE} )*${SOFT}(?: ${POLITE})*$`);
export function bye(t, asking) { const s = t.toLowerCase().replace(/[^a-z]+/g, ' ').replace(/\b(hey|jarvis|vesper)\b/g, ' ').replace(/\s+/g, ' ').trim(); return END.test(s) || (!asking && ALSO.test(s)); }
/* Works out when someone has finished talking. Feed it loudness, and words if they are known as they are said. It answers 'start' once, then 'done', or 'silent' if nobody spoke. */
export class Pause {
  constructor(now, { words = false } = {}) { Object.assign(this, { t0: now, last: now, words, floor: .03, loud: 0, on: false, text: '', said: 0, quiet: now }); }
  hear(text, now) { if (!text || text === this.text) return ''; this.text = text; this.said = now; if (this.on) return ''; this.on = true; return 'start'; }
  level(v, now) {
    const dt = Math.min(200, now - this.last); this.last = now; this.floor += (v - this.floor) * Math.min(1, dt * (v < this.floor ? .006 : .0003)); const talking = v > Math.max(.09, this.floor * 2.4); if (talking) this.quiet = now;
    if (!this.words) { this.loud = talking ? this.loud + dt : Math.max(0, this.loud - dt * .5); if (!this.on && this.loud > 180) { this.on = true; return 'start'; } }
    if (!this.on) return now - this.t0 > 9000 && now - this.quiet > 700 || now - this.t0 > 20000 ? 'silent' : '';
    const still = now - this.quiet; return (this.words ? (now - this.said > 1300 && still > 800) || now - this.said > 3500 : still > 1400) || now - this.t0 > 50000 ? 'done' : '';
  }
}
