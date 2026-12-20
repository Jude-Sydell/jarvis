/* Who may reach Jarvis from outside this Mac: devices signed in with the password, over a public link made by Tailscale Funnel. */
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { randomBytes, createHash, timingSafeEqual, randomUUID, scrypt as slow } from 'node:crypto';
import { promisify } from 'node:util';

const hash = t => createHash('sha256').update(t).digest('hex'), NAME = '__Host-vesper';
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const PLACES = [process.env.VESPER_TAILSCALE, '/Applications/Tailscale.app/Contents/MacOS/Tailscale', '/opt/homebrew/bin/tailscale', '/usr/local/bin/tailscale'].filter(Boolean);
const scrypt = promisify(slow), stretch = (text, salt) => scrypt(text.normalize('NFKC'), Buffer.from(salt, 'base64'), 32, { N: 1 << 16, r: 8, p: 1, maxmem: 1 << 27 });
const TRIES = 10, REST = 15 * 6e4; // wrong passwords allowed, from everyone together, before signing in rests
const oops = m => Object.assign(new Error(m), { status: 400 });

export class Access {
  constructor({ port, config, save, dropped }) { Object.assign(this, { port, door: port + 1, config, save, dropped, wrong: [], checking: 0, awake: null }); config.devices ||= []; }

  /* The public link leads to its own door, so nothing that comes through it can pass for this Mac, whatever it claims. */
  from(req, outside) {
    const h = req.headers, host = h.host || '', local = [`localhost:${this.port}`, `127.0.0.1:${this.port}`].includes(host), proxied = Object.keys(h).some(k => k === 'forwarded' || k.startsWith('x-forwarded-') || k.startsWith('tailscale-'));
    if (!outside && local && !proxied) return { ok: true, local: true, origin: `http://${host}`, device: { id: 'mac' } };
    if (!outside || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/i.test(host)) return { ok: false };
    const t = (h.cookie || '').split(/;\s*/).find(c => c.startsWith(NAME + '='))?.slice(NAME.length + 1), mine = t && hash(t), device = mine && this.config.devices.find(d => same(d.key, mine));
    return { ok: true, local: false, origin: `https://${host}`, device: device || null };
  }

  async setPassword(text) {
    text = String(text || ''); if (text.length < 12) throw oops('Use at least 12 characters.'); if (text.length > 200) throw oops('That is too long.');
    if (new Set(text.toLowerCase()).size < 6 || /^(password|vesper|jarvis|qwerty|1234567)/i.test(text)) throw oops('That one is easy to guess. Try a few unrelated words.');
    const salt = randomBytes(16).toString('base64'); this.config.password = { salt, key: (await stretch(text, salt)).toString('base64') }; this.wrong = [];
    for (const d of this.config.devices) this.dropped(d.id); this.config.devices = []; await this.save(); // a new password signs every device out
  }
  async signIn(text, agent) {
    const p = this.config.password; if (!p) throw oops('Set a password on your Mac first, under Sources, Phone.');
    this.wrong = this.wrong.filter(t => t > Date.now() - REST);
    if (this.wrong.length + this.checking >= TRIES) throw Object.assign(new Error('Too many wrong passwords. Wait 15 minutes, then try again.'), { status: 429 });
    this.checking++; let ok = false; try { ok = timingSafeEqual(await stretch(String(text || '').slice(0, 200), p.salt), Buffer.from(p.key, 'base64')); if (!ok) this.wrong.push(Date.now()); } finally { this.checking--; }
    if (!ok || p !== this.config.password) throw Object.assign(new Error('That is not the password.'), { status: 403 });
    const token = randomBytes(32).toString('base64url');
    this.config.devices.push({ id: randomUUID(), key: hash(token), name: /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android phone' : /Macintosh/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows computer' : 'Browser', added: Date.now() }); this.config.devices = this.config.devices.slice(-20); await this.save();
    return `${NAME}=${token}; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Strict`;
  }
  async remove(id) { this.config.devices = this.config.devices.filter(d => d.id !== id); await this.save(); this.dropped(id); }

  run(args, wait = 15000, until) {
    const bin = PLACES.find(existsSync); if (!bin) return Promise.resolve({ missing: true, out: '' });
    return new Promise(ok => {
      let seen = ''; const p = execFile(bin, args, { timeout: wait, env: { ...process.env, TAILSCALE_BE_CLI: '1' } }, (e, out, err) => ok({ bad: !!e, out: String(out), all: `${out}\n${err}` }));
      if (until) for (const o of [p.stdout, p.stderr]) o.on('data', d => { seen += d; if (until.test(seen)) p.kill(); }); // it would sit and wait for the approval
    });
  }
  async serving(name) {
    const r = await this.run(['serve', 'status', '--json']); let s; try { s = JSON.parse(r.out || '{}'); } catch { s = {}; }
    const to = s.Web?.[`${name}:443`]?.Handlers?.['/']?.Proxy || ''; return { mine: !!s.AllowFunnel?.[`${name}:443`] && new RegExp(`(localhost|127\\.0\\.0\\.1):${this.door}/?$`).test(to), ours: new RegExp(`:(${this.port}|${this.door})/?$`).test(to), taken: !!s.Web?.[`${name}:443`] || !!s.TCP?.['443'] };
  }
  async look() {
    const r = await this.run(['status', '--json']); if (r.missing) return { step: 'install' };
    let s; try { s = JSON.parse(r.out); } catch { return { step: 'signin' }; }
    const name = (s.Self?.DNSName || '').replace(/\.$/, ''); if (s.BackendState !== 'Running' || !name) return { step: 'signin' };
    const v = await this.serving(name); return { step: v.mine ? 'on' : 'off', name, taken: v.taken && !v.ours };
  }
  async status() {
    const l = await this.look(), on = l.step === 'on'; this.stayAwake(on);
    return { step: l.step, url: on ? `https://${l.name}/` : '', password: !!this.config.password, wrong: this.wrong.filter(t => t > Date.now() - REST).length, devices: this.config.devices.map(({ id, name, added }) => ({ id, name, added })) };
  }
  async turn(on) {
    const l = await this.look(); if (!l.name) return this.status();
    if (!on) { if (l.step === 'on') await this.run(['funnel', '--https=443', 'off']); return this.status(); }
    if (!this.config.password) throw oops('Choose a password first.');
    if (l.taken) throw oops('Tailscale is already sharing something else from this Mac, so I left it alone.');
    const r = await this.run(['funnel', '--bg', String(this.door)], 20000, /https:\/\/login\.tailscale\.com\/\S+\s/), link = r.all?.match(/https:\/\/login\.tailscale\.com\/\S+/)?.[0], s = await this.status();
    if (s.step !== 'on') { if (link) return { ...s, link }; throw oops('Tailscale did not turn on sharing. Open Tailscale, check that it is connected, then try again.'); }
    return s;
  }
  /* A sleeping Mac cannot answer. This holds it awake on power only, and ends with Jarvis. */
  stayAwake(on) {
    if (on && !this.awake && process.platform === 'darwin') { this.awake = spawn('/usr/bin/caffeinate', ['-s', '-w', String(process.pid)], { stdio: 'ignore' }); this.awake.on('error', () => {}); this.awake.on('exit', () => { this.awake = null; }); }
    else if (!on && this.awake) this.awake.kill();
  }
}
