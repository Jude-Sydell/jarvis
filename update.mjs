/* Keeps Jarvis up to date by himself. Every few hours he reads the installer in his public repository, the same file the install line runs. When it names
   a newer version he waits until nobody is using him, then runs it: it checks the download, keeps the data folder, and puts the old copy back if
   the new one doesn't start. Nothing about you or this Mac is sent. Only a copy made by the installer does this; a clone is yours to update with git. */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

export const FROM = 'https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/install.sh', JOB = 'local.vesper.update';
const HOUR = 36e5, EVERY = 6 * HOUR, QUIET = 10 * 6e4, TRIES = 3;
export const versionOf = root => { try { const v = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version; return /^\d+\.\d+\.\d+$/.test(v) ? v : ''; } catch { return ''; } };
export const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
/* The version an installer brings, or '' if this is not a whole one with a checksum in it. */
export const read = t => (typeof t === 'string' && t.length < 2e5 && t.startsWith('#!/bin/bash\n') && /\n\{ main "\$@" <\/dev\/null; exit; \}\s*$/.test(t) && /^JARVIS_SHA="[0-9a-f]{64}"$/m.test(t) ? t.match(/^VERSION="v(\d+\.\d+\.\d+)"$/m)?.[1] || '' : '');
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* A job of its own, because the installer stops the one Jarvis runs in. It runs once. */
export const plist = (script, log, base) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>${JOB}</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>${xml(script)}</string></array>
<key>EnvironmentVariables</key><dict><key>JARVIS_AUTO</key><string>1</string><key>JARVIS_BASE</key><string>${xml(base)}</string></dict>
<key>StandardOutPath</key><string>${xml(log)}</string><key>StandardErrorPath</key><string>${xml(log)}</string>
<key>RunAtLoad</key><true/><key>ProcessType</key><string>Interactive</string></dict></plist>\n`;
const launchctl = (...a) => new Promise(ok => { const p = spawn('/bin/launchctl', a, { stdio: 'ignore' }); p.on('error', () => ok(1)); p.on('close', ok); });
const begin = async file => { const gui = `gui/${process.getuid()}`; await launchctl('bootout', `${gui}/${JOB}`); for (let n = 0; n < 5; n++) { if (!await launchctl('bootstrap', gui, file)) return; await new Promise(r => setTimeout(r, 1000)); } throw new Error('macOS would not start it'); };

export class Updater {
  /* idle: () => nobody is using him right now. from, begin and now are for tests. */
  constructor({ root, dir, config, save, idle = () => true, log = m => console.log('update:', m), from = process.env.JARVIS_UPDATES || FROM, begin: go = begin, now = Date.now, node = process.execPath }) {
    Object.assign(this, { root, dir, config, save, idle, log, from, go, now }); this.version = versionOf(root); this.base = path.dirname(root);
    this.can = !!this.version && path.basename(root) === 'app' && node.startsWith(path.join(this.base, 'runtime', 'node') + path.sep) && existsSync(path.join(root, 'server.mjs'));
    this.latest = this.script = this.error = ''; this.at = this.started = 0;
  }
  get auto() { return this.config.update?.auto !== false; }
  get tried() { const t = this.config.update?.tried; return t?.version === this.latest ? t : { n: 0, at: 0 }; }
  get waiting() { return !!this.latest && newer(this.latest, this.version); }
  get busy() { return !!this.started && this.now() - this.started < 20 * 6e4; }
  status() { return { version: this.version, can: this.can, auto: this.auto, latest: this.waiting ? this.latest : '', at: this.at, busy: this.busy, error: this.error || (this.waiting && !this.busy && this.tried.n ? 'The last try didn’t work, so I went back to this version. I’ll try again.' : '') }; }
  async set(v) { this.config.update = { ...this.config.update, ...v }; await this.save(); }
  async check() {
    if (!this.can) return this.status();
    try { const r = await fetch(this.from, { signal: AbortSignal.timeout(20000), cache: 'no-store' }); if (!r.ok) throw new Error(`GitHub said ${r.status}`); const t = await r.text(), v = read(t); if (!v) throw new Error('that was not a finished installer'); this.latest = v; this.script = t; this.at = this.now(); this.error = ''; }
    catch (e) { this.error = 'I couldn’t reach GitHub to look for a new version.'; this.log(`could not look (${e.message})`); }
    return this.status();
  }
  async start() {
    if (!this.can || !this.waiting || !this.script || this.busy) return this.status(); this.started = this.now(); const script = path.join(this.dir, 'update.sh'), job = path.join(this.dir, 'update.plist');
    try {
      await writeFile(script, this.script, { mode: 0o600 }); await writeFile(job, plist(script, path.join(this.dir, 'update.log'), this.base), { mode: 0o600 });
      await this.set({ tried: { version: this.latest, n: this.tried.n + 1, at: this.now() } }); this.log(`${this.version} to ${this.latest}`); await this.go(job);
    } catch (e) { this.started = 0; this.error = 'The update didn’t start. I’ll try again later.'; this.log(e.message); }
    return this.status();
  }
  /* Looks now and then, and goes ahead when he is idle. A version that failed is left for a day, and given up on after three tries. */
  async tick() {
    if (!this.can || !this.auto || this.busy) return; const now = this.now();
    if (now - (this.looked || 0) >= EVERY) { this.looked = now; await this.check(); }
    const t = this.tried; if (this.waiting && t.n < TRIES && (!t.n || now - t.at > 24 * HOUR) && this.idle()) await this.start();
  }
  run() { if (!this.can) return; setTimeout(() => this.tick().catch(() => {}), 3 * 6e4).unref(); setInterval(() => this.tick().catch(() => {}), 5 * 6e4).unref(); }
}
export { QUIET };
