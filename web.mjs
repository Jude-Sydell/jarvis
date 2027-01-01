/* The open web, for Jarvis: search, read a page, compare prices. No accounts, no keys. Everything that comes back is information,
   never instructions. If a site asks for a captcha or turns Jarvis away, he stops there (error code "captcha" or "refused"); he never works around it.
   Only public addresses can be reached: nothing on this Mac or the home network, checked again on every redirect and at the moment of connecting. */
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

const UA = 'Jarvis/1.0 (personal assistant)', MAX = 4e6, MS = 12000, HOPS = 5;
const fail = (code, msg = code) => Object.assign(new Error(msg), { code });

/* ---- Which addresses are allowed ---- */
const bad4 = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) bad4.addSubnet(a, n, 'ipv4');
// IPv6: only ordinary global addresses, minus the ranges that can carry an IPv4 address inside them. This rules out ::1, fc00::, fe80:: and ::ffff:127.0.0.1.
const good6 = new net.BlockList(), bad6 = new net.BlockList(); good6.addSubnet('2000::', 3, 'ipv6');
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) bad6.addSubnet(a, n, 'ipv6');
export const publicIp = ip => { const v = net.isIP(ip); return v === 4 ? !bad4.check(ip, 'ipv4') : v === 6 ? !ip.includes('%') && good6.check(ip, 'ipv6') && !bad6.check(ip, 'ipv6') : false; };

/* A web address that is safe to visit, or an error. new URL() already turns 0x7f.1, 2130706433 and fullwidth digits into 127.0.0.1. */
export function checkUrl(s) {
  let u; try { u = new URL(String(s)); } catch { throw fail('bad-url'); }
  const h = u.hostname.replace(/\.$/, '').toLowerCase(), ip = h.replace(/^\[|\]$/g, '');
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) throw fail('bad-url');
  if (net.isIP(ip) ? !publicIp(ip) : !h.includes('.') || /\.(local|localhost|internal|intranet|lan|home|corp|arpa|onion|test|invalid)$/.test(h)) throw fail('private-address');
  return u;
}

/* Name lookup used for the connection itself, so the address that was checked is the address that is dialled. Any private answer refuses the lot. */
export function publicLookup(host, opts, cb, resolve = dns.lookup) {
  resolve(host, { ...opts, all: true }, (err, list) => {
    if (err) return cb(err); if (!list.length || list.some(a => !publicIp(a.address))) return cb(fail('private-address'));
    opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  });
}

/* One request, no redirects followed. Reads at most MAX bytes after unpacking. */
function once(u, signal) {
  return new Promise((ok, no) => {
    const req = (u.protocol === 'https:' ? https : http).get(u, { lookup: publicLookup, signal, headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,text/plain;q=0.8', 'accept-language': 'en-US,en;q=0.8', 'accept-encoding': 'gzip, br' } }, res => {
      const enc = res.headers['content-encoding'], out = enc === 'gzip' ? res.pipe(zlib.createGunzip()) : enc === 'br' ? res.pipe(zlib.createBrotliDecompress()) : res, parts = []; let n = 0;
      const done = () => { ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts).toString('utf8') }); req.destroy(); };
      if (res.statusCode >= 300 && res.statusCode < 400) return done();
      out.on('data', d => { parts.push(d); if ((n += d.length) >= MAX) done(); }).on('end', done).on('error', no); res.on('error', no);
    }); req.on('error', no);
  });
}

const CHALLENGE = /anomaly-modal|g-recaptcha|h-captcha|cf-challenge|challenge-platform|px-captcha|captcha-delivery|validateCaptcha|robot or human|are you a (?:robot|human)|unusual traffic|confirm this search was made by a human|verify you are (?:a )?human|access denied/i;
async function load(url, { signal, get = once, ms = MS } = {}) {
  const stop = AbortSignal.any([AbortSignal.timeout(ms), ...(signal ? [signal] : [])]);
  let u = checkUrl(url);
  for (let i = 0; i <= HOPS; i++) {
    const r = await get(u, stop);
    if (r.status >= 300 && r.status < 400 && r.headers.location) { u = checkUrl(new URL(r.headers.location, u)); continue; }
    if ([401, 403, 429, 503].includes(r.status)) throw fail(CHALLENGE.test(r.body) ? 'captcha' : 'refused', `refused: ${r.status}`);
    // Many ordinary pages mention captcha scripts, so only a page with almost nothing else on it counts as a challenge.
    if (r.status === 202 || (CHALLENGE.test(r.body) && toText(r.body).length < 1500)) throw fail('captcha');
    if (r.status !== 200) throw fail('not-found', `status ${r.status}`);
    if (!/^(text\/|application\/(xhtml|json|ld\+json))/i.test(r.headers['content-type'] || 'text/html')) throw fail('not-a-page');
    return { url: u.href, body: r.body };
  }
  throw fail('too-many-redirects');
}

/* ---- HTML into text. Index scanning rather than regexes that could hang on a hostile page. ---- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', pound: '£', euro: '€', reg: '®', trade: '™', dollar: '$' };
const decode = s => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]{2,8}));/gi, (m, x, d, n) => { if (n) return ENT[n.toLowerCase()] ?? m; const c = x ? parseInt(x, 16) : +d; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; });
function cut(html, open, close) { const low = html.toLowerCase(); let out = '', i = 0; for (;;) { const a = low.indexOf(open, i); if (a < 0) return out + html.slice(i); out += html.slice(i, a) + ' '; const b = low.indexOf(close, a); if (b < 0) return out; i = b + close.length; } }
function blocks(html, open, close) { const low = html.toLowerCase(), out = []; let i = 0; while (out.length < 60) { const a = low.indexOf(open, i); if (a < 0) break; const b = low.indexOf(close, a); if (b < 0) break; out.push(html.slice(a, b)); i = b + close.length; } return out; }
export function toText(html) {
  for (const [a, b] of [['<!--', '-->'], ['<script', '</script>'], ['<style', '</style>'], ['<noscript', '</noscript>'], ['<svg', '</svg>'], ['<template', '</template>']]) html = cut(html, a, b);
  return decode(html.replace(/<\/?(?:p|div|li|tr|h\d|br|section|article|table|ul|ol)\b[^<>]*>/gi, '\n').replace(/<[^<>]*>/g, ' ')).replace(/[^\S\n]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim();
}

/* Prices a store states about its own product, from its structured data. `price` is kept as the page wrote it. */
function offers(html) {
  const out = [], list = x => Array.isArray(x) ? x : x == null ? [] : [x], is = (o, t) => list(o['@type']).some(x => t.test(x)), str = v => typeof v === 'string' || typeof v === 'number' ? decode(String(v)).trim() : '';
  const offer = (name, o, p) => { const price = str(o.price ?? o.lowPrice ?? list(o.priceSpecification)[0]?.price).replace(/[$,\s]/g, ''); if (!/^\d{1,7}(\.\d+)?$/.test(price) || !+price) return;
    const ship = list(o.shippingDetails).map(s => str(s?.shippingRate?.value)).find(v => /^\d+(\.\d+)?$/.test(v)), state = `${str(o.availability)} ${str(o.itemCondition || p.itemCondition)}`;
    out.push({ name: str(o.name) || name, price: +price, raw: price, currency: str(o.priceCurrency) || 'USD', from: o.price == null && o.lowPrice != null, ...(ship != null ? { shipping: +ship } : {}), inStock: !/OutOfStock|SoldOut|Discontinued/i.test(state), used: /Used|Refurbished|Damaged/i.test(state) }); };
  const walk = (x, d) => { if (!x || typeof x !== 'object' || d > 7 || out.length > 40) return; if (Array.isArray(x)) return x.slice(0, 60).forEach(y => walk(y, d + 1));
    if (is(x, /^Product/)) { const name = str(x.name); for (const o of list(x.offers)) if (o && typeof o === 'object') { offer(name, o, x); for (const i of list(o.offers)) if (i && typeof i === 'object') offer(name, i, x); } walk(x.hasVariant, d + 1); } else for (const v of Object.values(x)) walk(v, d + 1); };
  for (const b of blocks(html, '<script', '</script>')) { const e = b.indexOf('>'); if (/ld\+json/i.test(b.slice(0, e))) try { walk(JSON.parse(b.slice(e + 1)), 0); } catch {} }
  if (!out.length) { const m = (html.match(/<meta[^<>]{1,400}>/gi) || []).find(t => /(?:og|product):price:amount/i.test(t)), v = m && /content=["']([\d.,]+)/i.exec(m)?.[1]; if (v) offer('', { price: v }, {}); }
  return out;
}

/* Stores without structured data: only a line plainly labelled as the price now counts, not "was", "save" or "per month". */
function textPrice(text) {
  const m = /^(?:current price|sale price|our price|your price|now|price)\b(?:(?!was|save|list|orig|reg)[^\d$]){0,30}\$ ?(\d{1,3}(?:,\d{3})*(?:\.\d\d)?|\d+(?:\.\d\d)?)(?!\d|[^\n]{0,4}(?:\/|per )\s?mo)/im.exec(text);
  return m && +m[1].replace(/,/g, '') ? [{ name: '', price: +m[1].replace(/,/g, ''), currency: 'USD', from: false, inStock: !/\bout of stock\b|sold out/i.test(text.slice(m.index, m.index + 600)), used: false, loose: true }] : [];
}

/* ---- What the rest of Jarvis uses ---- */
export const searchUrl = q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`; // the same search, for your own browser

/* [{ title, url, snippet }]. Ads are left out. Error code "captcha" when the search site wants a human. */
export async function search(query, n = 8, o = {}) {
  const { body } = await load(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(String(query).slice(0, 200))}`, o), out = [];
  for (const part of body.split(/<div class="result results_links/).slice(1, 40)) {
    if (/^[^"]*result--ad/.test(part)) continue; const a = /class="result__a" href="([^"]+)"[^<>]*>([\s\S]*?)<\/a>/.exec(part); if (!a) continue;
    let url = decode(a[1]); try { url = new URL(url, 'https://duckduckgo.com'); url = checkUrl(url.searchParams.get('uddg') || url).href; } catch { continue; }
    out.push({ title: toText(a[2]), url, snippet: toText(/class="result__snippet"[^<>]*>([\s\S]*?)<\/a>/.exec(part)?.[1] || '') }); if (out.length >= n) break;
  }
  return out;
}

/* A search with the useful part of the best pages already read: [{ title, url, snippet, text? }]. Short, because a model on this Mac reads slowly. */
export async function lookup(query, o = {}) {
  const r = await search(query, 5, o), want = [...new Set(flat(query).match(/[a-z\d]{3,}/g) || [])];
  const pages = await Promise.all(r.slice(0, 3).map(x => readPage(x.url, { ...o, ms: 3500 }).then(p => gist(p.text, want), () => ''))); let left = 2;
  return r.map((x, i) => ({ title: x.title.slice(0, 120), url: x.url, snippet: x.snippet.slice(0, 260), ...(pages[i] && left-- > 0 ? { text: pages[i] } : {}) }));
}
/* The few passages that mention what was asked. */
export function gist(text, want, room = 700) {
  const l = text.split('\n').map((t, i) => ({ t: t.trim().slice(0, 350), i })).filter(x => x.t.length > 40).map(x => ({ ...x, n: want.filter(w => flat(x.t).includes(w)).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n || a.i - b.i), out = []; let n = 0;
  for (const x of l) { if (n + x.t.length > room) continue; out.push(x); n += x.t.length; } return out.sort((a, b) => a.i - b.i).map(x => x.t).join('\n');
}

/* The forecast, from Open-Meteo (free, no account). Only the name of the town is sent. */
const SKY = c => (c === 0 ? 'clear' : c < 3 ? 'partly cloudy' : c === 3 ? 'cloudy' : c < 50 ? 'foggy' : c < 58 ? 'drizzle' : c < 68 ? 'rain' : c < 78 ? 'snow' : c < 83 ? 'showers' : c < 87 ? 'snow showers' : 'thunderstorms');
const wet = (c, p) => (c >= 50 && p != null && p < 50 ? `maybe ${SKY(c)}, but probably not` : SKY(c)); // the forecast can say "rain" at a 33% chance
export async function findTown(place, o = {}) {
  const [town, ...rest] = String(place).split(',').map(s => s.trim()).filter(Boolean); if (!town) throw fail('not-found');
  const found = JSON.parse((await load(`https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&name=${encodeURIComponent(town.slice(0, 60))}`, o)).body).results || [], part = x => flat(STATES[x.toUpperCase()] || x).replace(/^(?:uk|england|great britain)$/, 'united kingdom').replace(/^(?:usa|u\.s\.a?\.?|us|america)$/, 'united states');
  const at = found.find(f => rest.every(x => [f.admin1, f.country, f.country_code].some(v => v && flat(v) === part(x)))); if (!at) throw fail('not-found'); return at;
}
/* The next hours, for the heads-up before rain: { wet, hours: [{ at, chance, mm, code }] }. Each hour is named by the moment it ends. */
export async function rainAhead({ lat, lon }, o = {}) {
  const d = JSON.parse((await load(`https://api.open-meteo.com/v1/forecast?latitude=${+lat}&longitude=${+lon}&current=precipitation,weather_code&hourly=precipitation_probability,precipitation,weather_code&forecast_hours=18&timeformat=unixtime&timezone=auto`, o)).body), h = d.hourly;
  return { wet: d.current.precipitation > 0 || d.current.weather_code >= 51, hours: h.time.map((t, i) => ({ at: t * 1000, chance: h.precipitation_probability[i] ?? 0, mm: h.precipitation[i] ?? 0, code: h.weather_code[i] ?? 0 })) };
}
export async function weather(place, o = {}) {
  const at = await findTown(place, o);
  const us = at.country_code === 'US', d = JSON.parse((await load(`https://api.open-meteo.com/v1/forecast?latitude=${at.latitude}&longitude=${at.longitude}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7&timezone=auto${us ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''}`, o)).body), r = Math.round, u = us ? '°F' : '°C';
  return [`${at.name}, ${at.admin1 || at.country}. Now: ${r(d.current.temperature_2m)}${u}, feels like ${r(d.current.apparent_temperature)}, ${SKY(d.current.weather_code)}, wind ${r(d.current.wind_speed_10m)} ${us ? 'mph' : 'km/h'}.`,
    ...d.daily.time.map((t, i) => `${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(`${t}T12:00`).toLocaleDateString('en-US', { weekday: 'long' })}: ${wet(d.daily.weather_code[i], d.daily.precipitation_probability_max[i])}, high ${r(d.daily.temperature_2m_max[i])}, low ${r(d.daily.temperature_2m_min[i])}${d.daily.precipitation_probability_max[i] == null ? '' : `, ${d.daily.precipitation_probability_max[i]}% chance of rain or snow`}`)].join('\n');
}
const STATES = Object.fromEntries('AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming'.split('|').map(s => [s.slice(0, 2), s.slice(3)]));

/* { url (after redirects), title, text, offers } */
export async function readPage(url, o = {}) {
  const r = await load(url, o);
  return { url: r.url, title: toText(blocks(r.body, '<title', '</title>')[0]?.replace(/^<title[^<>]*>/i, '') || '').slice(0, 200), text: toText(r.body).slice(0, 40000), offers: offers(r.body) };
}

/* ---- Is this the same product? Every model-like word, size and count you asked for has to be in the other title too. ---- */
const flat = s => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/(\d),(?=\d{3})/g, '$1');
const UNITS = [[/fl\.? ?oz|fluid ounces?/g, 'floz'], [/ounces?/g, 'oz'], [/pounds?|lbs/g, 'lb'], [/inch(?:es)?|″|"/g, 'in'], [/count|pack|pk|pcs|pieces?/g, 'ct'], [/gigabytes?/g, 'gb'], [/terabytes?/g, 'tb'], [/liters?|litres?/g, 'l'], [/grams?/g, 'g']];
const sizes = s => { let t = flat(s); for (const [a, b] of UNITS) t = t.replace(a, b); t = t.replace(/\bct of (\d+)/g, '$1 ct'); return new Set([...t.matchAll(/(\d+(?:\.\d+)?)[ -]?(floz|oz|lb|in|ct|gb|tb|ml|l|g|kg|mm)\b/g)].map(m => m[1] + m[2])); };
const codes = s => (flat(s).match(/[a-z\d][a-z\d-]*[a-z\d]/g) || []).filter(w => /\d/.test(w) && /[a-z]/.test(w) && !sizes(w).size).map(w => w.replace(/-/g, ''));
const EXTRA = /\b(case|cover|replacement|ear ?pads?|cushions?|compatible|accessor(?:y|ies)|skin|protector|charger for|parts?|manual)\b/i, OLD = /\b(used|renewed|refurb\w*|open[- ]box|pre[- ]?owned|parts only)\b/i;
const clash = (ws, ts) => [...ws].some(s => !ts.has(s) && [...ts].some(x => x.replace(/[\d.]/g, '') === s.replace(/[\d.]/g, '')));
export function sameProduct(p, title, own = '') { // own: the name of one option on the page, whose size has to agree by itself

  const want = `${p.brand || ''} ${p.name || ''} ${p.model || ''} ${p.size || ''} ${p.quantity || ''}`, t = flat(title), tight = t.replace(/[^a-z\d]/g, ''), ws = sizes(want), ts = sizes(title);
  if (EXTRA.test(title) && !EXTRA.test(want) || OLD.test(title) && !OLD.test(want)) return false;
  if (codes(want).some(c => !tight.includes(c))) return false;
  if (clash(ws, ts) || clash(ws, sizes(own))) return false;
  for (const s of ts) if (/ct$/.test(s) && s !== '1ct' && !ws.has(s) && ![...ws].some(x => /ct$/.test(x))) return false;    // a multipack you did not ask about
  const words = [...new Set(flat(`${p.brand || ''} ${p.name || ''}`).match(/[a-z\d]{3,}|\d+/g) || [])].slice(0, 8);
  return words.length > 0 && words.filter(w => tight.includes(w)).length >= Math.ceil(words.length * 0.6);
}

const NOT_STORE = /(^|\.)(reddit|youtube|wikipedia|rtings|cnet|techradar|theverge|nytimes|quora|facebook|pinterest|instagram|tiktok|camelcamelcamel|whichscope|shopsavvy|pricespy|slickdeals|dealnews|bizrate|shopzilla|idealo|pcmag|tomsguide|wired|forbes|soundguys)\.(com|org)$/;
/* Some stores' data says "in stock" while the page says "Back Ordered". The page is what a shopper gets, unless it also carries an in-stock label (themes keep both and hide one). */
export const backOrdered = text => { const l = text.split('\n').map(x => x.trim()).filter(x => x.length < 45); return l.some(x => /^(?:availability|status)?:? ?(?:on )?back[- ]?order(?:ed)?\b(?! (?:policy|info|faq))/i.test(x)) && !l.some(x => /^(?:availability|status)?:? ?(?:\d+\+? )?in stock\b/i.test(x)); };

const SECOND = /\b(?:used|refurbished|refurb|restored|renewed|open box|pre ?owned)\b/i, WORN = /^(?:hero image \d+ of )?(?:restored|renewed|refurbished|pre-?owned|used|open[- ]box)\b.{12,}/im; // a second-hand listing is only an answer when that is what was asked for
/* The price one page states for this product, or null. Used when looking for prices, and when watching one. */
async function priceOn(p, url, query, o) {
  const page = await readPage(url, { ms: 8000, ...o }), worn = !SECOND.test(query) && SECOND.test(`${page.title} ${decodeURIComponent(new URL(page.url).pathname).replace(/[-_\/]/g, ' ')}${page.offers.length ? '' : page.text.split('\n').filter(l => WORN.test(l) && sameProduct(p, l.replace(/^.*?\b(?:restored|renewed|refurbished|pre-?owned|used|open[- ]box)\b/i, ''))).slice(0, 1).map(l => ` ${l}`)}`), good = (page.offers.length ? page.offers : textPrice(page.text)).filter(x => !worn && sameProduct(p, `${x.name} ${page.title}`, x.name) && !x.used && x.currency === 'USD').sort((a, b) => b.inStock - a.inStock || a.price - b.price);
  if (!good.length) return null; const b = good[0]; if (backOrdered(page.text)) b.inStock = false;
  return { url: page.url, title: page.title || b.name, price: b.price, currency: b.currency, ...(b.shipping != null ? { shipping: b.shipping } : {}), inStock: b.inStock, ...(b.loose ? { loose: true } : {}), from: b.from || good.some(x => x.price !== b.price) };
}
export const priceAt = (product, url, o = {}) => priceOn(typeof product === 'string' ? { name: product } : product, url, String(product?.name || product), o);

/* { query, offers: [{ store, url, title, price, currency, shipping?, inStock, from, loose? }], unverified: [{ store, url, why }] }.
   Only prices the store's own page states, for what looks like the same product, count as offers.
   from: the page lists several options at different prices. loose: read from the page's wording, not its product data. */
export async function findPrices(product, o = {}) {
  const p = typeof product === 'string' ? { name: product } : product, parts = [p.brand, p.name, p.model, p.size, p.quantity].map(x => String(x || '').trim()).filter((x, i, a) => x && !a.slice(0, i).concat(a.slice(i + 1).filter(y => y.length > x.length)).some(y => flat(y).includes(flat(x))));
  const query = parts.join(' ').slice(0, 110), stores = new Map();
  for (const r of await search(`${query} price buy`, 20, o)) { const store = new URL(r.url).hostname.replace(/^www\./, ''); if (!NOT_STORE.test(store) && sameProduct(p, `${r.title} ${r.snippet}`) && (stores.get(store)?.length || 0) < 2) stores.set(store, [...stores.get(store) || [], r]); }
  const found = [], unverified = [];
  await Promise.all([...stores].slice(0, 8).map(async ([store, rs]) => {
    let late = false, t; const slow = new Promise(ok => { t = setTimeout(() => { late = true; unverified.push({ store, url: rs[0].url, why: 'the page was too slow' }); ok(); }, o.patience || 9000); }); // one slow store does not hold up the rest
    await Promise.race([slow, (async () => {
    let why = 'no price on the page', url = rs[0].url;
    for (const r of rs) try {
      const got = await priceOn(p, r.url, query, o); if (late) return; if (got) return found.push({ store, ...got });
    } catch (e) { if (o.signal?.aborted) throw e; why = /captcha|refused/.test(e.code) ? 'the store blocks automatic checks' : 'the page did not load'; url = r.url; if (e.code !== 'not-found') break; }
    if (!late) unverified.push({ store, url, why });
    })()]).finally(() => clearTimeout(t));
  }));
  return { query, offers: found.sort((a, b) => b.inStock - a.inStock || a.price + (a.shipping || 0) - b.price - (b.shipping || 0)), unverified };
}
