/* Finds the browser that opens the school sign-in windows. It looks each time it is needed, so a browser added while Jarvis is running counts,
   and it looks past the main Applications folder: many people keep Chrome in their own one, or run it from wherever it was unpacked. */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/* Any of these can open the window, best known first. */
export const BROWSERS = [['Google Chrome', 'com.google.Chrome'], ['Microsoft Edge', 'com.microsoft.edgemac'], ['Brave Browser', 'com.brave.Browser'], ['Chromium', 'org.chromium.Chromium'], ['Vivaldi', 'com.vivaldi.Vivaldi'], ['Google Chrome Beta', 'com.google.Chrome.beta'], ['Google Chrome Canary', 'com.google.Chrome.canary']];
export const NONE = 'I couldn’t find Google Chrome, Microsoft Edge or Brave on this Mac. If you have one, open it, leave it open and try again. Safari and Firefox can’t be used for this.';
const run = (cmd, args) => new Promise(ok => execFile(cmd, args, { timeout: 5000, maxBuffer: 4e6 }, (e, out) => ok(String(out || '').split('\n').map(l => l.trim()).filter(Boolean))));

export async function findBrowser({ has = existsSync, home = homedir(), ask = run, own = process.env.CHROME_PATH } = {}) {
  if (own && has(own)) return own; const inside = (app, name) => path.join(app, 'Contents/MacOS', name);
  for (const [name] of BROWSERS) for (const dir of ['/Applications', path.join(home, 'Applications')]) { const p = inside(path.join(dir, `${name}.app`), name); if (has(p)) return p; }
  const open = await ask('/bin/ps', ['-axww', '-o', 'comm=']); // one that is open right now
  for (const [name] of BROWSERS) { const p = open.find(l => l.endsWith(`/Contents/MacOS/${name}`) && has(l)); if (p) return p; }
  const found = await Promise.all(BROWSERS.map(([name, id]) => ask('/usr/bin/mdfind', [`kMDItemCFBundleIdentifier == "${id}"`]).then(l => l.filter(a => a.endsWith('.app') && !/\/(\.Trash|Library)\//.test(a)).map(a => inside(a, name)).find(has))));
  return found.find(Boolean) || '';
}
