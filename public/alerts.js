/* Notifications: the switches, and asking this phone for permission. */
import { call } from './sync.js';
const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), KINDS = { school: ['School', 'The evening before something is due or a test, and 3 hours before if it is not turned in'], event: ['Events and reminders', '30 minutes before'], mail: ['Important email', 'When it arrives, from 7 AM to 10 PM'], timer: ['Timers', 'The moment one is done'], rain: ['Rain', 'Before it starts, if you asked him to warn you'], price: ['Prices', 'When one you are waiting for gets there'] };
const apple = /iPhone|iPad/.test(navigator.userAgent), added = () => navigator.standalone || matchMedia('(display-mode:standalone)').matches;
export const can = () => 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator;
const same = (a, b) => a && a.byteLength === b.length && new Uint8Array(a).every((v, i) => v === b[i]);
async function join(key) {
  const slow = new Promise((_, no) => setTimeout(() => no(new Error('That took too long. Close Jarvis, open it again and retry.')), 20000)), reg = await Promise.race([navigator.serviceWorker.ready, slow]), k = un(key); let s = await reg.pushManager.getSubscription(); if (s && !same(s.options?.applicationServerKey, k)) { await s.unsubscribe(); s = null; }
  s ||= await Promise.race([reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }), slow]); slow.catch(() => {}); const r = await call('/api/alerts', { sub: s.toJSON() }); if (!r.stale) return r;
  await s.unsubscribe(); s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }); return call('/api/alerts', { sub: s.toJSON() }); // the delivery service had retired the old one
}
const want = v => { try { if (v === undefined) return localStorage.getItem('vesper-alerts'); localStorage.setItem('vesper-alerts', v); } catch {} return ''; };
/* The permission question has to come straight from a tap. */
export async function turnOn() {
  if (apple && !added()) throw new Error('First add Jarvis to your home screen, then open it from there.'); if (!can()) throw new Error('This phone can’t get notifications from a web app.');
  if (await Notification.requestPermission() !== 'granted') throw new Error(`Notifications are blocked. Allow them for Jarvis in your ${apple ? 'iPhone’s Settings, under Notifications' : 'phone’s settings'}.`);
  let s = await call('/api/alerts'); if (!s.key) s = await call('/api/alerts', { kinds: {} }); s = await join(s.key); want('on'); return s;
}
export async function turnOff() { want('off'); const reg = await navigator.serviceWorker.getRegistration(); await (await reg?.pushManager.getSubscription())?.unsubscribe(); return call('/api/alerts', { off: true }); }
/* Phones sometimes drop a sign-up, and a new password clears them all, so it is quietly renewed on opening. */
export async function renew() { if (!can() || Notification.permission !== 'granted' || want() !== 'on') return; const s = await call('/api/alerts'); if (s.key) await join(s.key); }
export const offer = () => can() && (!apple || added()) && Notification.permission === 'default' && !want();
export const later = () => want('asked');

export async function alertsView({ fill, card, toast, away, isOpen }) {
  fill('<h2 id="cardTitle">Notifications</h2><p role="status">One moment</p>'); let s; try { s = await call('/api/alerts', null, 9000); } catch (e) { if (isOpen()) fill(`<h2 id="cardTitle">Notifications</h2><p>${e.offline ? 'Your Mac is out of reach. It sends your notifications, so none arrive until it is back.' : 'Something went wrong. Try again.'}</p>`); return; }
  const draw = () => {
    if (!isOpen()) return; const on = s.on || (!away() && s.phones.length);
    fill(`<h2 id="cardTitle">Notifications</h2><p>${away() ? (s.on ? 'On for this phone. Your Mac sends them, so it has to be on and awake.' : 'Get told about due dates, events and important email, even when Jarvis is closed.') : s.phones.length ? `Sent to ${s.phones.length === 1 ? 'your ' + s.phones[0].replace('Browser', 'phone') : s.phones.length + ' phones'}. This Mac sends them, so it has to be on and awake.` : 'Open Jarvis on your phone, find Notifications on the globe and turn them on there.'}</p>${on ? `<ul class="rows kinds">${Object.entries(KINDS).map(([k, [n, d]]) => `<li><label><span><b>${n}</b><small>${d}</small></span><input type="checkbox" role="switch" data-kind="${k}"${s.kinds[k] ? ' checked' : ''}></label></li>`).join('')}</ul>` : ''}${away() ? `<div class="acts">${s.on ? '<button class="ghost" data-do="test">Send a test</button><button class="ghost" data-do="off">Turn off</button>' : '<button class="solid" data-do="on">Turn on</button>'}</div>` : ''}`);
    card.querySelectorAll('[data-kind]').forEach(i => { i.onchange = async () => { try { s = await call('/api/alerts', { kinds: { [i.dataset.kind]: i.checked } }); } catch (e) { i.checked = !i.checked; toast(e.message); } }; });
    card.querySelectorAll('[data-do]').forEach(b => { b.onclick = async () => { b.disabled = true; try { const d = b.dataset.do; s = d === 'on' ? await turnOn() : d === 'off' ? await turnOff() : await call('/api/alerts', { test: true }); toast(d === 'on' ? 'Notifications are on' : d === 'off' ? 'Notifications are off' : 'Test sent'); if (d !== 'test') draw(); } catch (e) { toast(e.message); } b.disabled = false; }; });
  }; draw();
}
