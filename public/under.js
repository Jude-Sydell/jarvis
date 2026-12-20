/* The update under the clock, taken apart by a spin exactly as the digits are. At rest it is ordinary page text. Once the globe
   turns, each letter moves with the part of the clock above it: first as type, then as dots trailing along its own rows. */
const MOST = 4200, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Under {
  constructor(el, root) { Object.assign(this, { el, root, letters: [], n: 0, whole: true }); const later = () => { clearTimeout(this.wait); this.wait = setTimeout(() => this.read(), 120); }; this.later = later; new MutationObserver(later).observe(el, { subtree: true, childList: true, characterData: true }); new ResizeObserver(later).observe(el); }
  /* Where the page put every letter, and an even scatter of dots inside them. Places are measured from the middle of the globe. */
  read() {
    const { el, root } = this, was = el.style.transform; el.style.transform = ''; const box = root.getBoundingClientRect(), ox = box.left + box.width / 2, oy = box.top + box.height / 2, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), L = [];
    for (const p of el.children) {
      const t = p.firstChild; if (!t || t.nodeType !== 3) continue; const s = getComputedStyle(p), font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`, lum = +(s.color.match(/\d+/) || [255])[0] / 255, edge = p.getBoundingClientRect(), range = document.createRange(), cut = p.scrollHeight > p.clientHeight + 2, mine = []; g.font = font;
      for (let i = 0; i < t.length;) { const ch = String.fromCodePoint(t.data.codePointAt(i)); range.setStart(t, i); range.setEnd(t, i += ch.length); const r = range.getBoundingClientRect(); if (!ch.trim() || !r.width || r.top + r.height / 2 > edge.bottom) continue; mine.push({ ch, font, lum, x: r.left + r.width / 2 - ox, w: r.width, top: r.top - oy, h: r.height }); }
      if (cut && mine.length) { const w = g.measureText('…').width, last = mine.at(-1).top, right = edge.right - ox - w; while (mine.length > 1 && mine.at(-1).top === last && mine.at(-1).x + mine.at(-1).w / 2 > right) mine.pop(); const z = mine.at(-1); mine.push({ ...z, ch: '…', x: z.x + z.w / 2 + w / 2, w }); }
      for (const l of mine) { const m = g.measureText(l.ch), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent; l.y = l.top + (l.h - up - down) / 2 + up; l.k = m.width ? l.w / m.width : 1; L.push(l); }
    }
    el.style.transform = was; this.letters = L; this.sharp = new Float32Array(L.length).fill(1); this.n = 0; if (!L.length) return;
    const q = 4, x0 = Math.min(...L.map(l => l.x - l.w)), x1 = Math.max(...L.map(l => l.x + l.w)), y0 = Math.min(...L.map(l => l.top)) - 4, y1 = Math.max(...L.map(l => l.top + l.h)) + 4, W = c.width = Math.ceil((x1 - x0) * q), H = c.height = Math.ceil((y1 - y0) * q), pts = []; let area = 0; const got = [];
    for (let i = 0; i < L.length; i++) { const l = L[i], a = Math.max(0, Math.floor((l.x - l.w * .8 - x0) * q)), w = Math.min(W - a, Math.ceil(l.w * 1.6 * q)), b = Math.max(0, Math.floor((l.top - y0) * q)), h = Math.min(H - b, Math.ceil(l.h * q)); g.clearRect(a, b, w, h); g.setTransform(q, 0, 0, q, -x0 * q, -y0 * q); this.put(g, l, l.x, l.y, '#fff'); g.setTransform(1, 0, 0, 1, 0, 0); const d = g.getImageData(a, b, w, h).data; g.clearRect(a, b, w, h); for (let k = 3; k < d.length; k += 4) area += d[k] > 127; got.push([a, b, w, h, d]); }
    const s = Math.max(.62 * q, Math.sqrt(area / MOST)); this.gap = s / q;
    got.forEach(([a, b, w, h, d], i) => { for (let y = s / 2; y < h; y += s) for (let x = s / 2; x < w; x += s) if (d[((y | 0) * w + (x | 0)) * 4 + 3] > 127) pts.push(i, (a + x) / q + x0, (b + y) / q + y0); });
    this.n = pts.length / 3; this.pts = new Float32Array(pts); this.seed = Float32Array.from({ length: this.n * 2 }, (_, i) => (i & 1 ? Math.random() * 2 - 1 : Math.random())); this.out = new Float32Array(this.n * 4);
  }
  put(g, l, x, y, fill) { g.font = l.font; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = fill; if (Math.abs(l.k - 1) < .005) return g.fillText(l.ch, x, y); g.save(); g.translate(x, y); g.scale(l.k, 1); g.fillText(l.ch, 0, 0); g.restore(); }
  /* How far the clock has been carried at this distance from its middle, and how fast. */
  at(clock, x) { const { at, G, V } = clock, u = x / this.scale; let c = 0; while (c < at.length - 2 && at[c + 1] < u) c++; const k = clamp((u - at[c]) / (at[c + 1] - at[c]), 0, 1); return [G[c] + (G[c + 1] - G[c]) * k, V[c] + (V[c + 1] - V[c]) * k]; }
  draw(gl, clock, { w, h, dp, cx, cy, r, dt, still, t, show }) {
    this.whole = true; if (!clock.glyphs || !clock.spot || !this.n || still || !show) { this.sharp?.fill(1); return; } const R = r * .95, { letters, sharp, pts, seed, out } = this; this.scale = clock.spot.scale; let dots = false, moved = false; const go = [];
    for (let i = 0; i < letters.length; i++) { const a = this.at(clock, letters[i].x), rest = Math.abs(a[0]) < .075 && Math.abs(a[1]) < .25; // small letters need to be readable again sooner than the digits, while the globe is still easing to a stop
      sharp[i] = clamp(sharp[i] + (rest ? dt * 7 : -dt * 14), 0, 1); if (sharp[i] < 1) dots = true; if (Math.abs(a[0]) > .0012) moved = true; go.push(a); }
    if (!dots && !moved) return; this.whole = false; this.go = go; this.spot = { cx, cy, R }; if (!dots) return;
    const base = (1.15 + .1) * clamp(r / 270, .82, 1.2), solid = this.gap * 1.75;
    for (let i = 0; i < this.n; i++) {
      const l = pts[i * 3], a = seed[i * 2], b = seed[i * 2 + 1], [G, V] = go[l], trail = a * a * a, o = G * (1 + trail * .5) - V * trail * .05, e = Math.min(1, Math.abs(o - G) * 2.2), th = Math.asin(clamp(pts[i * 3 + 1] / R, -1, 1)) + o, n = i * 4;
      out[n] = (cx + R * Math.sin(th)) * dp; out[n + 1] = (cy + pts[i * 3 + 2] + R * b * e * .012) * dp; out[n + 2] = Math.max(solid, base + a * .3 * e); out[n + 3] = clamp(Math.cos(th) * 2.2, 0, 1) * (.8 + .2 * a) * (1 - e * .5) * letters[l].lum * Math.min(1, 2 - 2 * sharp[l]);
    }
    gl.useProgram(clock.p); gl.bindBuffer(gl.ARRAY_BUFFER, clock.buf); gl.bufferData(gl.ARRAY_BUFFER, out, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.uniform2f(clock.uR, w, h); gl.uniform1f(clock.uDP, dp); gl.drawArrays(gl.POINTS, 0, this.n);
  }
  /* Letters that are still, or nearly, as sharp type. */
  type(g) { if (this.whole) return; const { cx, cy, R } = this.spot; this.letters.forEach((l, i) => { const k = Math.min(1, this.sharp[i] * 2); if (k) { const v = Math.round(l.lum * 255); this.put(g, l, cx + R * Math.sin(Math.asin(clamp(l.x / R, -1, 1)) + this.go[i][0]), cy + l.y, `rgba(${v},${v},${v},${k})`); } }); }
}
