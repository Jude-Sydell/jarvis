/* The time, drawn in the globe's own dots, on the front of the sphere. Turning the globe sweeps the digits round
   and stretches each into trails along its own rows; once the turn eases off they snap shut one digit after another. */
const VERT = `attribute vec4 p;uniform vec2 R;uniform float DP;varying float a;void main(){gl_Position=vec4(p.x/R.x*2.-1.,1.-p.y/R.y*2.,0.,1.);gl_PointSize=p.z*DP;a=p.w;}`;
const FRAG = `precision mediump float;varying float a;uniform vec3 I;void main(){float d=length(gl_PointCoord-.5),e=min(1.,a*smoothstep(.5,.28,d));gl_FragColor=vec4(I*e,e);}`;
const RINGS = 30, CORE = 800, SPAN = 70; // Jarvis's pool: rings of dots round a small star
const MANY = 1500, MORE = 1300, FEW = 260, FULL = MANY + MORE, CHARS = 8, H = 160, RIM = .05, colon = i => i === 2 || i === 5;

export class Clock {
  constructor() {
    this.text = ''; this.kind = 'full'; this.ink = this.accent = [255, 255, 255]; this.dim = 1; this.swing = 0; this.seed = []; this.glyphs = null;
    for (let i = 0; i < CHARS; i++) for (let j = 0, n = colon(i) ? FEW : MANY; j < n; j++) this.seed.push([i, j, Math.random(), Math.random() * 2 - 1]);
    // Extra dots that only fill the digits in; they fade out when the rest leave to become the pool or the orb.
    const base = this.base = this.seed.length; for (let i = 0; i < CHARS; i++) if (!colon(i)) for (let j = MANY; j < FULL; j++) this.seed.push([i, j, Math.random(), Math.random() * 2 - 1]);
    const n = this.n = this.seed.length; this.hx = new Float32Array(n).fill(NaN); this.hy = new Float32Array(n); this.G = new Float32Array(CHARS); this.V = new Float32Array(CHARS); this.past = []; this.time = 0; this.sharp = new Float32Array(CHARS); this.since = new Float32Array(CHARS); this.shown = ''; this.prev = Array(CHARS).fill(''); this.out = new Float32Array(n * 4);
    /* Each dot's place in the pool: how far out, at what angle, and which ring. The first few make the star. */
    this.rho = new Float32Array(n); this.ang = new Float32Array(n); this.ring = new Int16Array(n); this.up = new Float32Array(n); this.told = new Float32Array(SPAN); this.morph = 0; this.gather = 0; this.orb = 0; this.ph = 0; this.dir = new Float32Array(n * 3); this.beat = 0;
    for (let i = 0; i < base; i++) { const k = (i * 7919) % base, dy = 1 - 2 * (k + .5) / base, dr = Math.sqrt(1 - dy * dy); this.dir.set([dr * Math.cos(k * 2.39996323), dy, dr * Math.sin(k * 2.39996323)], i * 3); const q = (k - CORE) / (base - CORE); this.ang[i] = k * 2.39996323; if (k < CORE) { this.ring[i] = -1; this.rho[i] = Math.cbrt(Math.random()); this.up[i] = Math.random() * 2 - 1; } else { const R = Math.sqrt(.03 + .97 * q), j = Math.min(RINGS - 1, Math.floor(R * RINGS)), loose = Math.random() < .16; this.ring[i] = j; this.rho[i] = .12 + .70 * (loose ? R : (j + .5 + (Math.random() - .5) * .42) / RINGS); this.ang[i] = Math.random() * 6.2832; } }
  }
  /* Which numbers: with seconds, without them, in the plainer face, hollow, or left as separate dots. */
  wear(kind = 'full', ink = this.ink) { this.ink = ink; if (kind === this.kind) return; this.kind = kind; if (this.glyphs) (document.fonts?.load(this.font(40), '0') || Promise.resolve()).catch(() => {}).then(() => this.sample()); }
  font(px) { return this.kind === 'plain' ? `500 ${px}px Saira, sans-serif` : `${px}px Michroma, sans-serif`; }
  ink2d(g, ch, x, y, px) { if (this.kind !== 'outline') return g.fillText(ch, x, y); g.lineWidth = Math.max(1, px * RIM); g.lineJoin = 'round'; g.strokeText(ch, x, y); }
  setup(gl) {
    const p = this.p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); this.buf = gl.createBuffer(); this.uR = gl.getUniformLocation(p, 'R'); this.uDP = gl.getUniformLocation(p, 'DP'); this.uI = gl.getUniformLocation(p, 'I');
  }
  /* Turn each character into an even scatter of points inside its outline. */
  sample() {
    const c = document.createElement('canvas'); c.width = c.height = H * 2; const g = c.getContext('2d', { willReadFrequently: true }); g.font = this.font(H); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = g.strokeStyle = '#fff'; const loose = this.kind === 'dots'; this.pitch = 0;
    const cap = g.measureText('0').actualBoundingBoxAscent; this.cell = Math.max(...[...'0123456789'].map(d => g.measureText(d).width)) / H; this.gap = g.measureText(':').width / H * 1.05; this.cap = cap / H; this.glyphs = {};
    for (const ch of '0123456789:') {
      g.clearRect(0, 0, H * 2, H * 2); this.ink2d(g, ch, H, H * 1.5, H); const d = g.getImageData(0, 0, H * 2, H * 2).data, inside = (x, y) => d[((y | 0) * H * 2 + (x | 0)) * 4 + 3] > 127; let area = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 127) area++;
      const want = ch === ':' ? FEW : FULL; const most = loose ? Math.round(want / 14) : want; let s = Math.sqrt(area / most), pts;
      for (;; s *= 1.004) { pts = []; for (let y = 0; y < H * 2; y += s) for (let x = 0; x < H * 2; x += s) { let u = 0, v = 0, m = 0; for (let p = .125; p < 1; p += .25) for (let q = .125; q < 1; q += .25) { const a = x + p * s, b = y + q * s; if (a < H * 2 && b < H * 2 && inside(a, b)) { u += a; v += b; m++; } } if (m > 3) pts.push([(u / m - H) / H, (v / m - H * 1.5 + cap / 2) / H]); } if (pts.length <= most) break; } // never more spots than dots, or some would be left empty; a spot on the edge sits inside the line, so edges stay smooth
      this.pitch = Math.max(ch === '0' ? 0 : this.pitch || 0, s / H); // how far apart the dots sit
      this.glyphs[ch] = Array.from({ length: want }, (_, i) => pts[Math.floor(((i * 1597) % want) / want * pts.length)] || [0, 0]);
    }
    this.glyphs[' '] = Array.from({ length: FULL }, () => [0, 0]);
    const short = this.kind === 'short'; this.fit = short ? 1.34 : 1.5; this.wide = short ? this.cell * 4 + this.gap : this.cell * 6 + this.gap * 2; this.at = []; let x = -this.wide / 2; for (let i = 0; i < CHARS; i++) { const w = short && i > 4 ? .01 : colon(i) ? this.gap : this.cell; this.at.push(x + w / 2); x += w; }
  }
  /* The settled numbers. They come up over their dots before the dots go, so the change is not seen. */
  type(g) {
    if (!this.spot || !this.glyphs) return; const { cx, cy, scale, R } = this.spot; g.font = this.font(scale); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.globalCompositeOperation = 'lighter'; // strokes both numbers share stay fully white
    for (let c = 0; c < CHARS; c++) { const k = Math.min(1, this.sharp[c] * 2); if (!k) continue; const u = this.prev[c] ? Math.min(1, this.since[c] / .2) : 1, put = (ch, o) => { if (o <= 0) return; g.fillStyle = g.strokeStyle = `rgba(${this.ink},${o})`; this.ink2d(g, ch, cx + R * Math.sin(Math.asin(Math.max(-1, Math.min(1, this.at[c] * scale / R))) + this.G[c]), cy + this.cap / 2 * scale, scale); }; put(this.seen[c], k * u); if (u < 1) put(this.prev[c], k * (1 - u)); }
    g.globalCompositeOperation = 'source-over';
  }
  /* spin: how fast the globe is turning, in radians a second. */
  draw(gl, { w, h, dp, cx, cy, r, spin, held, dt, still, t, f, size = 1, mood = '', level = 0 }) {
    if (!this.glyphs || this.text.length !== CHARS) return; const text = this.seen = this.kind === 'short' ? this.text.slice(0, 5) + '   ' : this.text, loose = this.kind === 'dots', R = r * .95, scale = r * this.fit / this.wide * size, { hx, hy, G, V, out, seed, past } = this;
    // How far the digits are carried: a slight lean when turning slowly, a full sweep when spun hard.
    const m = Math.abs(spin), ease = held ? .9 : 3.2, sign = Math.sign(spin), to = Math.max(-.9, Math.min(.9, spin)) * .08 + sign * .72 * (1 - Math.exp(-Math.max(0, m - ease) / 1.8)); if (m > .9) this.way = sign;
    if (still) { G.fill(0); V.fill(0); } else for (let left = dt; left > 1e-4;) {
      const q = Math.min(.01, left); left -= q; this.time += q; past.push([this.time, to]); while (past[0][0] < this.time - .4) past.shift();
      for (let c = 0; c < CHARS; c++) { const when = this.time - (this.way < 0 ? CHARS - 1 - c : c) * .034; let i = past.length - 1; while (i && past[i][0] > when) i--; V[c] += ((past[i][1] - G[c]) * 420 - V[c] * 35) * q; G[c] += V[c] * q; }
    }
    this.swing = (G[3] + G[4]) / 2; 
    /* The pool. What it hears is kept for a moment and laid across the rings so your voice runs in from the edge to the star. When Jarvis speaks, the same dots draw together into one calm orb that swells and glows with the words. */
    this.morph += ((mood ? 1 : 0) - this.morph) * (still ? 1 : 1 - Math.exp(-dt * 5.5)); if (this.morph < .002) this.morph = 0; const thinking = mood === 'think' || mood === 'wait', told = this.told, M = this.morph;
    this.gather += ((thinking ? 1 : 0) - this.gather) * (still ? 1 : 1 - Math.exp(-dt * 4)); this.orb += ((mood === 'speak' ? 1 : 0) - this.orb) * (still ? 1 : 1 - Math.exp(-dt * 3.2)); if (this.orb < .002) this.orb = 0; const orb = this.orb, dir = this.dir, oc = Math.cos(t * .22), os = Math.sin(t * .22), gat = this.gather;
    if (!still) { this.ph -= dt * 9; for (this.beat += dt; this.beat > .016; this.beat -= .016) { told.copyWithin(1, 0); told[0] = mood === 'listen' ? level : 0; } }
    const TC = Math.cos(1.12), TS = Math.sin(1.12), lift = -.19, rc = [], rs = [], rz = [], ry = [], hear = []; if (M) for (let j = 0; j < RINGS; j++) { const u = j / (RINGS - 1), k = gat * (t * 1.5 + j * .24), q = gat * Math.sin(t * .9 + j * .13) * 1.1; rc.push(Math.cos(k)); rs.push(Math.sin(k)); rz.push(Math.cos(q)); ry.push(Math.sin(q)); hear.push(told[Math.round((1 - u) * (SPAN - 1))]); }
    const mix = still ? 1 : 1 - Math.exp(-dt * 16);
    /* A number that has settled turns into real, sharp type. It is dots again the moment it swings or becomes something else. One number turns into the next as type, with nothing missing on the way. */
    for (let c = 0; c < CHARS; c++) {
      if (text[c] !== this.shown[c]) { this.since[c] = 0; this.prev[c] = this.shown[c] || ''; } this.since[c] += still ? 1 : dt;
      const rest = !loose && !mood && !M && f > .98 && Math.abs(G[c]) < .012 && (still || this.sharp[c] > 0 || this.since[c] > .2); this.sharp[c] = still ? +rest : Math.max(0, Math.min(1, this.sharp[c] + (rest ? dt * 7 : -dt * 14)));
    }
    this.shown = text; this.spot = { cx, cy, scale, R };
    for (let i = 0; i < this.n; i++) {
      const [c, j, a, b] = seed[i], g = this.glyphs[text[c]][j];
      const tx = (this.at[c] + g[0]) * scale / R, ty = g[1] * scale / R; if (still || hx[i] !== hx[i]) { hx[i] = tx; hy[i] = ty; } else { hx[i] += (tx - hx[i]) * mix; hy[i] += (ty - hy[i]) * mix; }
      const trail = a * a * a, o = G[c] * (1 + trail * .5) - V[c] * trail * .05, e = Math.min(1, Math.abs(o - G[c]) * 2.2), th = Math.asin(Math.max(-1, Math.min(1, hx[i]))) + o + (1 - f) * b * a * 1.2, z = Math.cos(th), n = i * 4;
      out[n] = (cx + R * Math.sin(th) + (still ? 0 : Math.sin(t * 1.3 + a * 40) * .1)) * dp; out[n + 1] = (cy + R * (hy[i] + b * e * .012) + (still ? 0 : Math.cos(t * 1.1 + b * 40) * .1)) * dp;
      const dot = (1.3 + a * .35) * Math.max(.82, Math.min(1.25, r / 270)), solid = this.pitch * scale * (loose ? 1.15 : 1.9); out[n + 2] = dot + Math.max(0, solid - dot) * (1 - e) * (1 - this.morph); out[n + 3] = Math.max(0, Math.min(1, z * 2.2)) * (.8 + .2 * a) * (1 - e * .55) * f * this.dim * Math.min(1, 2 - 2 * this.sharp[c]) * (text[c] === ' ' ? 0 : 1);
      if (!M) continue; const go = Math.max(0, Math.min(1, M * 1.45 - a * .45)), m1 = go * go * (3 - 2 * go); if (!m1) continue; if (i >= this.base) { out[n + 3] *= (1 - m1) ** 3; continue; } const k2 = this.ring[i]; let X, Y, Z, lum, big = 1;
      if (k2 < 0) { const rr = this.rho[i] * (.042 + level * .05 + gat * .012), v = this.up[i], w = Math.sqrt(1 - v * v), q = this.ang[i] + t * 1.6; X = rr * w * Math.cos(q); Z = rr * w * Math.sin(q); Y = rr * v; lum = .5 + level * .4; }
      else {
        const u = k2 / (RINGS - 1), heard = hear[k2], q = this.ang[i] + t * (.10 + .22 * (1 - u)) * (1 + gat * 3), ro = this.rho[i] + (.30 + u * .07 - this.rho[i]) * gat, wave = Math.sin(u * 13 - this.ph), lean = .72 + .28 * Math.sin(q * 3 + t * .7 + u * 4);
        const rise = (heard * .30 * lean * (.35 + .65 * Math.sin(Math.PI * Math.min(1, u * .88 + .12))) + .016) * wave * (1 - gat); X = ro * Math.cos(q); Z = ro * Math.sin(q); Y = -rise;
        if (gat > .001) { const y1 = Y * rc[k2] - Z * rs[k2], z1 = Y * rs[k2] + Z * rc[k2], x2 = X * rz[k2] - y1 * ry[k2]; Y = X * ry[k2] + y1 * rz[k2]; X = x2; Z = z1; }
        const top = Math.max(0, wave); lum = (.26 + .26 * (1 - u) + .16 * top) * (1 - gat) + (.30 + .5 * ((i * .618) % 1) ** 4) * gat + heard * (.15 + .95 * top * top); big = 1 + .35 * ((i * .618) % 1) ** 3 + heard * top * .7;
      }
      let orbX = 0, orbY = 0, orbL = 0, orbS = 1; if (orb) {
        // A small world of its own: folded and clouded like the big globe, never a clean outline. The words lift its folds and light it from inside.
        const dx = dir[i * 3] + b * .05, dy = dir[i * 3 + 1] + (a - .5) * .10, dz = dir[i * 3 + 2], ox = dx * oc + dz * os, oz = dz * oc - dx * os, pick = (i * .618034) % 1, f1 = Math.sin(dx * 2.9 + t * .8 + 1.6 * Math.sin(dy * 2.3 - t * .5)), f2 = Math.sin(dy * 4.1 - t * .6 + 1.4 * Math.sin(dz * 3.1 + t * .4)), fold = (1 - Math.abs(f1 * .6 + f2 * .4)) ** 3;
        let rr = .30 * (1 + level * .13 + f1 * .035 + f2 * .03 + fold * (.05 + level * .17)) + (a * a * b) * .012, fade = 1; if (pick > .80) { const life = (pick * 37 + t * (.10 + a * .10)) % 1; rr += life * (.05 + level * .22) * (.3 + a); fade = (1 - life) * 1.1; } // some drift off it like embers
        const rim = 1 - Math.min(1, Math.abs(oz)); orbX = ox * rr; orbY = dy * rr; orbL = (.11 + .34 * rim * rim * rim + fold * fold * (.75 + level * .9) + fold * (.14 + level * .35)) * (.45 + .8 * a) * (oz < 0 ? .28 : 1) * fade; orbS = .82 + a * .4 + fold * (.35 + level * .55);
      }
      const Y2 = Y * TS + Z * TC, Z2 = Z * TS - Y * TC, near = 1 + Z2 * .16, swirl = (1 - m1) * m1 * 1.6, X1 = X * near, ob = Math.max(0, Math.min(1, orb * 1.3 - b * .15 - .15 * (1 - orb))), PX = X1 + (orbX - X1) * ob, PY = Y2 * near + (orbY - Y2 * near) * ob, sx = cx + r * (PX * Math.cos(swirl) - PY * Math.sin(swirl)), sy = h / dp / 2 + r * (lift + PY * Math.cos(swirl) + PX * Math.sin(swirl)), glow = Math.min(1, lum * (1 + .57 * Z2)), size1 = big + (orbS - big) * ob;
      out[n] += (sx * dp - out[n]) * m1; out[n + 1] += (sy * dp - out[n + 1]) * m1; out[n + 2] *= 1 + (size1 - 1) * m1; out[n + 3] += ((glow + (orbL - glow) * ob) * f - out[n + 3]) * m1;
    }
    gl.useProgram(this.p); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, out, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.uniform2f(this.uR, w, h); gl.uniform1f(this.uDP, dp); gl.uniform3fv(this.uI, this.ink.map((v, i) => (v + (this.accent[i] - v) * this.morph) / 255)); gl.drawArrays(gl.POINTS, 0, this.n);
  }
}
