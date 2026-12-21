/* Your school's own sites, as the welcome page or setup.sh saved them in data/config.json. Each school has its own address. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
const file = path.join(process.env.JARVIS_DATA || path.join(import.meta.dirname, 'data'), 'config.json');
export const SCHOOL = (() => { try { return JSON.parse(readFileSync(file, 'utf8')).sites || {}; } catch { return {}; } })();
