/* Every chat with Jarvis, kept on this Mac so an old one can be picked up again after the screen has been cleared. */
const DAY = 864e5, mid = t => new Date(t).setHours(0, 0, 0, 0), KEEP = 600;
const DULL = new Set('a an the my me i im ive id you your youre we our us he she they it its is are am was were be been being that this those these to at on in of for from by with and or but so if then than as do does did done doing have has had can could would will should shall may might must not no yes yeah nah ok okay hey hi hello yo sir jarvis please just really very much some any all one thing things stuff something anything nothing what whats which who when where why how about tell told say said says talk talked talking mention mentioned ask asked remember recall know think thought want wanted need like get got go going went back circle return earlier before again last previous time times other day days week night morning today yesterday tonight conversation conversations chat chats discuss discussed topic idea ago still more there here up out off into over make made let lets good great right well also too now later was monday tuesday wednesday thursday friday saturday sunday'.split(' '));
const stem = w => (w.length > 4 ? w.replace(/(ing|ies|es|ed|s)$/, '') : w);
export const keys = t => [...new Set((String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').match(/[a-z]+|\d+/g) || []).filter(w => w.length > 2 && !DULL.has(w)).map(stem))];
/* "what were we saying about…", as opposed to "remember to buy milk". */
export const BACK = /\b(we (were )?(talk(ed|ing)|spoke|discuss(ed|ing)|chatt(ed|ing)|said|saying)|(did|were) we (talk|discuss|chat|say|speak)\w*|(you|i) (said|told|mentioned|asked|suggested|recommended|were saying)|did (i|you) (ever |already )?(say|tell|mention|ask|suggest|recommend)|(do|don['’]?t) you remember|remember (when|what|how|my|our|the|that)\b.*|circle back|(go|going|get|getting|come|coming) back to|back to (what|the|that|our|my)|pick up where|where (were|did) we|(last|previous|other|old|earlier|past) (chats?|conversations?)|last time|(thing|one|idea|book|movie|show|game|project|song|stuff|problem|question) (from|i told you about|you told me about|we))\b/i;
const ABOUT = /^(so |hey |ok |okay |and |jarvis |wait )*(what|whatd|which|show me|list|pull up|open|bring up|go to|can you show me|see|where)\b.*\b((did|do|have|were) we (talk|discuss|chat|speak|say)\w*|(my|our|the) ?(last|previous|old|earlier|past|recent)? ?(chats?|conversations?)( history)?|chat history|last time|left off|leave off)\b/i;

export class Past {
  /* db: { chats: [{ at, lines: [[who, text, at]] }] } */
  constructor(db, save) { Object.assign(this, { db, save }); db.chats ||= []; }
  add(chat, who, text) {
    text = String(text || '').trim().slice(0, 600); if (!text) return; const now = Date.now();
    if (!chat.lines.length) { chat.at = now; this.db.chats.push(chat); if (this.db.chats.length > KEEP) this.db.chats.splice(0, this.db.chats.length - KEEP); }
    chat.lines.push([who, text, now]); this.save().catch(() => {});
  }
  async clear() { this.db.chats.length = 0; await this.save(); }
  /* Which day they mean, if they named one. */
  span(text, now = Date.now()) {
    const t = text.toLowerCase(), d = mid(now), names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    if (/\b(yesterday|last night)\b/.test(t)) return [mid(d - DAY / 2), d, 'yesterday']; if (/\b(today|this morning|this afternoon|tonight)\b/.test(t)) return [d, d + 2 * DAY, 'today']; if (/\b(this|last|past) week\b/.test(t)) return [mid(d - 7.5 * DAY), d + 2 * DAY, 'in the last week'];
    const w = names.findIndex(n => t.includes(n)); if (w >= 0) { const back = (new Date(now).getDay() - w + 7) % 7 || 7, a = mid(d - back * DAY + DAY / 2); return [a, mid(a + 1.5 * DAY), `on ${names[w][0].toUpperCase() + names[w].slice(1)}`]; }
    return null;
  }
  lists(text) { return ABOUT.test(text) && !keys(text.replace(/\b(show|pull|bring|open|list|history|see|old|past|recent|leave|left)\b/gi, '')).length; }
  /* The exchanges that best fit what was just said. A word that turns up in few chats says more than a common one. */
  find(text, not, max = 3) {
    const k = keys(text), range = this.span(text), chats = this.db.chats.filter(c => c !== not && c.lines.length), n = chats.length; if (!n || !k.length) return [];
    const bags = chats.map(c => new Set(c.lines.flatMap(l => keys(l[1])))), worth = Object.fromEntries(k.map(w => [w, Math.log(1 + n / (1 + bags.filter(b => b.has(w)).length)) + .3])), out = [];
    chats.forEach((c, i) => {
      if (range && (c.at < range[0] || c.at >= range[1])) return; const hits = k.filter(w => bags[i].has(w)); if (!hits.length) return;
      let at = 0, best = -1; c.lines.forEach((l, j) => { const b = keys(l[1]), s = hits.reduce((a, w) => a + (b.includes(w) ? worth[w] : 0), 0) + (l[0] === 'User' ? .1 : 0); if (s > best) { best = s; at = j; } });
      const a = Math.max(0, at - (c.lines[at][0] === 'User' ? 0 : 1)); out.push({ chat: c, lines: c.lines.slice(a, a + 6), part: hits.length / k.length, score: hits.reduce((s, w) => s + worth[w], 0) + .4 * Math.exp((c.at - Date.now()) / (14 * DAY)) });
    });
    return out.sort((a, b) => b.score - a.score).slice(0, max);
  }
  last(not, range) { const l = this.db.chats.filter(c => c !== not && c.lines.length && (!range || (c.at >= range[0] && c.at < range[1]))); return l; }
}
