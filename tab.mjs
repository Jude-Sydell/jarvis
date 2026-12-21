// The server's end of Jarvis Tab, the little app that drops down from the top of the screen and can see and use the app in front.
// Commands go to it down one stream that stays open; its answers and events come back as ordinary posts.
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

const digest = (s) => createHash('sha256').update(String(s)).digest();

export class Tab {
  #key; #log; #res = null; #beat = null; #waiting = new Map(); #on = new Map();
  constructor({ key, log = () => {} }) { if (!key) throw new Error('Tab needs a key'); this.#key = digest(key); this.#log = log; }

  /* Takes the same time whatever it is given, so the key can't be guessed a letter at a time. */
  valid(key) { return typeof key === 'string' && timingSafeEqual(digest(key), this.#key); }
  get up() { return !!this.#res; }

  /* Keeps `res` open as the stream. A newer connection takes the place of the old one. */
  attach(res) {
    const old = this.#res; this.#drop(); if (old) old.end();
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write(': hello\n\n'); this.#res = res;
    this.#beat = setInterval(() => res.write(': still here\n\n'), 20000); this.#beat.unref?.();
    const gone = () => { if (this.#res === res) { this.#drop(); this.#emit('down', {}); } };
    res.on('close', gone); res.on('error', gone); this.#emit('up', {});
  }
  #drop() { clearInterval(this.#beat); this.#res = null; for (const w of [...this.#waiting.values()]) w.fail('disconnected'); }

  /* Sends without waiting for anything back. False if the app isn't connected. */
  send(cmd, fields = {}) { if (!this.#res) return false; this.#res.write(`data: ${JSON.stringify({ ...fields, cmd })}\n\n`); return true; }
  /* Sends and waits for the app's answer. Fails with the app's own word for what went wrong: stopped, blocked, secure, need-access, need-screen, stale... */
  ask(cmd, fields = {}, ms = 8000) {
    return new Promise((done, no) => {
      if (!this.#res) return no(new Error('disconnected'));
      const id = randomUUID(), end = () => { clearTimeout(timer); this.#waiting.delete(id); }, timer = setTimeout(() => { end(); no(new Error('timeout')); }, ms);
      this.#waiting.set(id, { ok: (v) => { end(); done(v); }, fail: (why) => { end(); no(new Error(why)); } }); this.send(cmd, { ...fields, id });
    });
  }
  /* What the app posts to /api/tab/reply and /api/tab/event. Check `valid(body.key)` first. */
  reply(body) { const { key, id, ok, error, ...rest } = body ?? {}, w = this.#waiting.get(id); if (!w) return false; if (ok === true) w.ok(rest); else w.fail(String(error || 'failed')); return true; }
  event(body) { const { key, type, ...rest } = body ?? {}; if (typeof type !== 'string') return false; this.#emit(type, rest); return true; }

  /* Events: open, close, stop, panic (Escape pressed twice anywhere: stop everything), answer, perms, and up / down when the app connects or goes away. Returns a function that stops listening. */
  on(type, fn) { const s = this.#on.get(type) ?? new Set(); this.#on.set(type, s.add(fn)); return () => s.delete(fn); }
  #emit(type, e) { for (const fn of [...this.#on.get(type) ?? []]) try { Promise.resolve(fn(e)).catch((x) => this.#log(`tab ${type}: ${x?.message ?? x}`)); } catch (x) { this.#log(`tab ${type}: ${x?.message ?? x}`); } }
}
