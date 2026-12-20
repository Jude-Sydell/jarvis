/* The phone's own microphone. Records while held and hands back a small sound file. */
const RATE = 16000; let stream = null, ready = null;
export const prepare = ac => ready ||= ac.audioWorklet.addModule('/tape.js').catch(e => { ready = null; throw e; });
const session = type => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} };
export const speaker = () => session('playback'); // answers are heard even with the ring switch on silent
export async function record(ac, onLevel) {
  session('play-and-record');
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { speaker(); throw new Error(e.name === 'NotAllowedError' ? 'I need the microphone. Allow it for Jarvis in your phone’s settings.' : 'No microphone was found.'); }
  const mine = stream; try { await ac.resume(); await prepare(ac); } catch { mine.getTracks().forEach(t => t.stop()); speaker(); throw new Error('The microphone did not start. Try again.'); }
  const src = ac.createMediaStreamSource(mine), node = new AudioWorkletNode(ac, 'tape'), mute = ac.createGain(), parts = []; let n = 0; mute.gain.value = 0;
  node.port.onmessage = e => { const d = e.data; if (n > ac.sampleRate * 60) return; parts.push(d); n += d.length; let s = 0; for (const v of d) s += v * v; onLevel(Math.min(1, Math.sqrt(s / d.length) * 9)); };
  src.connect(node); node.connect(mute); mute.connect(ac.destination);
  return { stop() { node.port.onmessage = null; src.disconnect(); node.disconnect(); mute.disconnect(); mine.getTracks().forEach(t => t.stop()); speaker(); return wav(parts, n, ac.sampleRate); } };
}
function wav(parts, n, rate) {
  const all = new Float32Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } const k = rate / RATE, m = Math.floor(n / k), v = new DataView(new ArrayBuffer(44 + m * 2)), str = (a, s) => [...s].forEach((c, i) => v.setUint8(a + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + m * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, m * 2, true);
  for (let i = 0; i < m; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.min(n, Math.floor((i + 1) * k))); let s = 0; for (let j = a; j < b; j++) s += all[j]; v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (b - a))) * 32767, true); }
  return { blob: new Blob([v.buffer], { type: 'audio/wav' }), seconds: n / rate };
}
