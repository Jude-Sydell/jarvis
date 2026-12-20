/* Collects sound away from the page, so a busy globe never drops a word. */
registerProcessor('tape', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process([i]) { const d = i[0]; if (d) for (const v of d) { this.b[this.n++] = v; if (this.n === 2048) { this.port.postMessage(this.b.slice()); this.n = 0; } } return true; }
});
