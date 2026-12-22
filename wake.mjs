/* The words that wake him and the pilot mode keys, as the little listener app (mac/ears) needs them. Both are chosen in Look. */
import { DEFAULTS } from './public/look.js';

const JARVIS = 'jarvis|jarvas|jervis|jarvi[sz]e?|javis|jarves', SOUNDS = { jarvis: JARVIS, hey: 'hey|hay|hi', ok: 'ok|okay', okay: 'ok|okay' };
const tidy = p => String(p || '').toLowerCase().replace(/’/g, "'").trim();
export const isDefault = p => tidy(p) === tidy(DEFAULTS.phrase);
/* Speech recognition gets a letter wrong now and then, so a longer word may be off by one, though never in its first letter. */
const word = w => SOUNDS[w] || (w.length < 5 ? w : [w, ...[...w].slice(1).map((_, i) => `${w.slice(0, i + 1)}\\w?${w.slice(i + 2)}`)].join('|'));
/* What to look for in what was heard. His own name is enough by itself; words of your own have to be said in full. */
export const pattern = p => (isDefault(p) ? `\\b(?:${JARVIS})\\b` : `\\b${tidy(p).split(' ').map(w => `(?:${word(w)})`).join("[^a-z0-9]*")}\\b`);
/* "Hey Friday, take over" is "take over" once he is awake. */
export const dropName = (text, p) => (isDefault(p) ? text : String(text ?? '').replace(new RegExp(`^${pattern(p)}[\\s,.!?]+(?=\\S)`, 'i'), ''));

/* macOS's numbers for keys, which go by place on the keyboard. */
const ROWS = { A: 0, S: 1, D: 2, F: 3, H: 4, G: 5, Z: 6, X: 7, C: 8, V: 9, B: 11, Q: 12, W: 13, E: 14, R: 15, Y: 16, T: 17, 1: 18, 2: 19, 3: 20, 4: 21, 6: 22, 5: 23, '=': 24, 9: 25, 7: 26, '-': 27, 8: 28, 0: 29, ']': 30, O: 31, U: 32, '[': 33, I: 34, P: 35, Return: 36, L: 37, J: 38, "'": 39, K: 40, ';': 41, '\\': 42, ',': 43, '/': 44, N: 45, M: 46, '.': 47, Space: 49, '`': 50, F5: 96, F6: 97, F7: 98, F3: 99, F8: 100, F9: 101, F11: 103, F10: 109, F12: 111, F4: 118, F2: 120, F1: 122, Left: 123, Right: 124, Down: 125, Up: 126 }, BITS = { cmd: 256, shift: 512, option: 2048, ctrl: 4096 };
export const keyCode = h => ({ code: ROWS[h.key], mods: h.mods.reduce((n, m) => n | BITS[m], 0) });
const same = (a, b) => a.key === b.key && a.mods.join() === b.mods.join();
/* The tab app always answers to ⌘⇧Return, so the listener only takes keys of your own. */
export const setup = (look, listen) => ({ listen: !!listen, pattern: pattern(look.phrase), hints: [look.phrase, tidy(look.phrase).split(' ').at(-1)], ...(same(look.pilotkey, DEFAULTS.pilotkey) ? {} : { pilot: keyCode(look.pilotkey) }) });
