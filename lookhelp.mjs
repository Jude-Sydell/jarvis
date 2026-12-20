/* The Look options in one line, for the voice. */
import { LOOKS } from './public/look.js';
export const lookHelp = () => Object.entries(LOOKS).map(([k, v]) => `${k}: ${(Array.isArray(v) ? v.map(x => x.id || x.name || x) : Object.keys(v)).join('|')}`).join('; ');
