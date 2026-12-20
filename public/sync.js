/* Keeps this device in step with the Mac. Holds the last copy for when the Mac cannot be reached, and anything you did meanwhile until it can. */
const box = { get(k, d) { try { return JSON.parse(localStorage.getItem('vesper-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('vesper-' + k, JSON.stringify(v)); } catch {} } };
export const uid = () => 'own-' + ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
export const saved = { read: () => box.get('copy', null), write: v => box.set('copy', { ...v, saved: Date.now() }), clear: () => { try { for (const k of ['copy', 'waiting']) localStorage.removeItem('vesper-' + k); } catch {} } };

export async function call(url, body, wait) {
  let r; const lost = () => Object.assign(new Error('Jarvis can’t reach your Mac. Check that it is on and Jarvis is running.'), { offline: true });
  try { r = await fetch(url, { ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), ...(wait ? { signal: AbortSignal.timeout(wait) } : {}) }); } catch { throw lost(); }
  const j = await r.json().catch(() => null); if (!j) throw lost(); // the private address answers for a Mac whose Jarvis is not running
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), { status: r.status }); return j;
}
/* Adding, finishing and hiding things work without the Mac too. They wait here, in order, and are sent when it is back. */
export async function post(url, body) {
  if (!box.get('waiting', []).length) try { return await call(url, body, 9000); } catch (e) { if (!e.offline) throw e; }
  box.set('waiting', [...box.get('waiting', []), { url, body }]); return { ...body, made: Date.now(), own: true, detail: '', where: '', link: '', waiting: true };
}
let sending = null;
export const flush = () => sending ||= (async () => { let l; while ((l = box.get('waiting', [])).length) { try { await call(l[0].url, l[0].body, 9000); } catch (e) { if (e.offline || e.status === 401) throw e; } box.set('waiting', box.get('waiting', []).slice(1)); } })().finally(() => { sending = null; });

export function follow(onChange) {
  let es = null, lost = false, again = 0; const open = () => {
    clearTimeout(again); es?.close(); es = new EventSource('/api/changes'); es.onmessage = onChange; es.onopen = () => { if (lost) onChange(); lost = false; };
    es.onerror = () => { lost = true; if (es.readyState === 2) again = setTimeout(open, 8000); };
  };
  open(); document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(again); es.close(); } else open(); }); addEventListener('online', () => { onChange(); open(); });
}
