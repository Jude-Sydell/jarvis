/* Says a finished line faster or slower without changing how high the voice is. 16-bit mono in, the same out. */
export const PACE = { slow: .88, normal: 1, quick: 1.12, fast: 1.25 };
export function pace(wav, rate) {
  if (!rate || rate === 1) return wav;
  let at = 12, hz = 24000; for (let id; at + 8 < wav.length && (id = wav.toString('latin1', at, at + 4)) !== 'data';) { if (id === 'fmt ') hz = wav.readUInt32LE(at + 12); const l = wav.readUInt32LE(at + 4); at += 8 + l + (l & 1); } at += 8;
  const n = Math.floor((wav.length - at) / 2), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = wav.readInt16LE(at + i * 2);
  const hop = Math.round(hz * .02), size = hop * 2, reach = Math.round(hz * .009), len = Math.floor(n / rate); if (n < size * 3) return wav;
  const y = new Float32Array(len + size), win = Float32Array.from({ length: size }, (_, i) => .5 - .5 * Math.cos(Math.PI * i / hop)); let from = 0;
  for (let i = 0; i < hop; i++) y[i] = x[i]; // the first half has nothing before it to blend with
  for (let out = 0; out < len; out += hop) {
    let best = Math.round(out * rate); if (out) { const want = from + hop; let top = -Infinity; for (let s = Math.max(0, best - reach), e = best + reach; s <= e; s += 2) { let c = 0, p = 1; for (let i = 0; i < hop; i += 4) { const a = x[s + i] || 0; c += a * (x[want + i] || 0); p += a * a; } c /= Math.sqrt(p); if (c > top) { top = c; from = s; } } } else from = 0;
    for (let i = out ? 0 : hop; i < size && out + i < y.length; i++) y[out + i] += (x[from + i] || 0) * win[i];
  }
  const b = Buffer.alloc(44 + len * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + len * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(hz, 24); b.writeUInt32LE(hz * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) b.writeInt16LE(Math.round(Math.max(-32768, Math.min(32767, y[i]))), 44 + i * 2); return b;
}
