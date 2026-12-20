/* Starts Jarvis.app and talks to it over a local connection that only it has the key to. */
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';

const run = (cmd, args) => new Promise((ok, no) => execFile(cmd, args, (e, _, err) => (e ? no(new Error(err || e.message)) : ok())));
export class Helper extends EventEmitter {
  constructor(root, dir = 'mac', app = 'Jarvis.app') { super(); this.dir = path.join(root, dir); this.app = path.join(this.dir, app); this.calls = new Map(); this.n = 0; this.sock = null; this.starting = null; }
  async start() {
    if (this.sock) return; if (this.starting) return this.starting;
    return this.starting = (async () => {
      if (!existsSync(path.join(this.app, 'Contents/MacOS/Jarvis'))) await run('/bin/sh', [path.join(this.dir, 'build.sh')]).catch(() => { throw new Error('Jarvis’s Mac helper could not be built. It needs Apple’s command line tools.'); });
      const key = randomUUID(), tmp = await mkdtemp(path.join(os.tmpdir(), 'vesper-')), file = path.join(tmp, 'key'); await writeFile(file, key, { mode: 0o600 });
      const srv = net.createServer();
      try {
        await new Promise((ok, no) => { srv.once('error', no); srv.listen(0, '127.0.0.1', ok); });
        await new Promise((ok, no) => {
          const t = setTimeout(() => no(new Error('Jarvis’s Mac helper did not start.')), 15000);
          srv.on('connection', s => { let buf = '', known = false; s.setEncoding('utf8'); s.on('error', () => {}); s.on('close', () => known && this.lost(s)); s.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { let m; try { m = JSON.parse(buf.slice(0, i)); } catch { return s.destroy(); } buf = buf.slice(i + 1); if (!known) { if (m.hello !== key) return s.destroy(); known = true; clearTimeout(t); this.sock = s; ok(); } else this.heard(m); } }); });
          run('/usr/bin/open', ['-g', '-n', '-a', this.app, '--args', String(srv.address().port), file]).catch(no);
        });
      } finally { srv.close(); await rm(tmp, { recursive: true, force: true }); }
    })().finally(() => { this.starting = null; });
  }
  heard(m) { if (m.event) return this.emit(m.event, m); const c = this.calls.get(m.id); if (!c) return; this.calls.delete(m.id); clearTimeout(c.t); 'error' in m ? c.no(Object.assign(new Error(m.error), { status: 400 })) : c.ok(m.ok); }
  lost(s) { if (this.sock === s) this.sock = null; for (const c of this.calls.values()) { clearTimeout(c.t); c.no(new Error('Jarvis’s Mac helper stopped.')); } this.calls.clear(); this.emit('final', { text: '' }); }
  async ask(cmd, more = {}, wait = 30000) { await this.start(); return new Promise((ok, no) => { const id = ++this.n, t = setTimeout(() => { this.calls.delete(id); no(new Error('Jarvis took too long to answer.')); }, wait); this.calls.set(id, { ok, no, t }); this.sock.write(JSON.stringify({ ...more, id, cmd }) + '\n'); }); }
}
