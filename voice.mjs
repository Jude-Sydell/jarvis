/* Keeps the voice loaded all the time. Loading it again takes ten seconds or more, which used to sound like silence. */
import path from 'node:path';
import { fork } from 'node:child_process';

import { spoken } from './public/speech.js';

/* British speakers from the VCTK corpus (University of Edinburgh, CC BY 4.0), recorded for making voices. */
export const VOICES = { p254: 'Deep', p287: 'Bright', p256: 'Low and steady' };
export class Speaker {
  constructor(root) { this.file = path.join(root, 'tts.mjs'); this.calls = new Map(); this.n = 0; this.kid = null; this.voice = 'p254'; this.waiting = false; } // waiting: his voice is still downloading, so nothing is loaded yet and the Mac's own voice speaks for him
  warm() {
    if (this.kid) return;
    this.met = '';    const kid = this.kid = fork(this.file, [], { serialization: 'advanced', stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    kid.on('message', m => { const c = this.calls.get(m.id); if (!c) return; this.calls.delete(m.id); clearTimeout(c.t); m.wav ? c.ok(Buffer.from(m.wav)) : m.ready ? c.ok() : c.no(new Error(m.error)); });
    const gone = () => { if (this.kid !== kid) return; this.kid = null; this.loaded = false; for (const c of this.calls.values()) { clearTimeout(c.t); c.no(new Error('Jarvis’s voice stopped.')); } this.calls.clear(); }; kid.on('exit', gone); kid.on('error', gone);
  }
  ready() { if (this.waiting) return; this.warm(); if (this.met === this.voice) return; this.met = this.voice; this.send('').then(() => { this.loaded = true; }, () => {}); }
  landed() { this.waiting = false; this.ready(); }
  say(text) { if (this.waiting) return Promise.reject(Object.assign(new Error('Jarvis’s voice is still downloading.'), { waiting: true })); return this.send(spoken(text)); }
  send(text) { this.warm(); return new Promise((ok, no) => { const id = ++this.n, t = setTimeout(() => { this.calls.delete(id); this.kid?.kill('SIGKILL'); no(new Error('Jarvis’s voice took too long.')); }, 90000); this.calls.set(id, { ok, no, t }); this.kid.send({ id, text, voice: this.voice }, e => { if (e) { clearTimeout(t); this.calls.delete(id); no(e); } }); }); }
}
