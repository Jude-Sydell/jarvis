/* Sends a notification to a phone. It travels through Apple's or Google's delivery service, locked so that only that phone can read it (RFC 8291 and 8292). */
import { createECDH, createCipheriv, createPrivateKey, hkdfSync, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
const b64 = b => Buffer.from(b).toString('base64url'), un = s => Buffer.from(String(s), 'base64url'), hk = (secret, salt, info, n) => Buffer.from(hkdfSync('sha256', secret, salt, info, n));
/* Only the real delivery services, so a made-up address can never turn this Mac against something else. */
const SERVICES = /^([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

export function newKeys() { const j = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }); return { jwk: j, public: b64(Buffer.concat([Buffer.from([4]), un(j.x), un(j.y)])) }; }
export function checkSub(s) {
  let u; try { u = new URL(s.endpoint); } catch { return null; } const p = un(s.keys?.p256dh || ''), a = un(s.keys?.auth || '');
  if (u.protocol !== 'https:' || u.port || u.username || !SERVICES.test(u.hostname) || s.endpoint.length > 1500 || p.length !== 65 || p[0] !== 4 || a.length !== 16) return null;
  return { endpoint: u.href, keys: { p256dh: b64(p), auth: b64(a) } };
}
export function seal(text, { p256dh, auth }, fixed = {}) {
  const me = createECDH('prime256v1'); fixed.key ? me.setPrivateKey(fixed.key) : me.generateKeys(); const salt = fixed.salt || randomBytes(16), them = un(p256dh), mine = me.getPublicKey();
  const ikm = hk(me.computeSecret(them), un(auth), Buffer.concat([Buffer.from('WebPush: info\0'), them, mine]), 32), c = createCipheriv('aes-128-gcm', hk(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hk(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const size = Buffer.alloc(5); size.writeUInt32BE(4096); size[4] = mine.length; return Buffer.concat([salt, size, mine, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}
export async function push(sub, note, { keys, site, ttl = 3600 }) {
  const { origin } = new URL(sub.endpoint), part = o => b64(JSON.stringify(o)), head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: site })}`;
  const token = `${head}.${b64(sign('sha256', Buffer.from(head), { key: createPrivateKey({ key: keys.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }))}`;
  const r = await fetch(sub.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), headers: { authorization: `vapid t=${token}, k=${keys.public}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(Math.max(60, Math.round(ttl))), urgency: 'high' }, body: seal(JSON.stringify(note), sub.keys) });
  const why = r.ok ? '' : (await r.text().catch(() => '')).slice(0, 200); return { ok: r.ok, gone: r.status === 404 || r.status === 410, status: r.status, why };
}
