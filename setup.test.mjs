/* node --test setup.test.mjs   (finding a browser, signing in to Schoology, and updating himself; no network, no windows, no sound) */
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import path from 'node:path';
process.env.JARVIS_DATA = await mkdtemp(path.join(tmpdir(), 'jarvis-setup-')); // nobody's own settings
const { findBrowser } = await import('./browser.mjs'), { SCHOOL } = await import('./school.mjs'), { Schoology, NEW_PASSWORD, aim, inside } = await import('./schoology.mjs'), { Updater, read, newer, plist } = await import('./update.mjs');

test('a browser is found wherever it is kept', async () => {
  const at = (...l) => ({ own: '', home: '/Users/sam', has: p => l.includes(p) }), chrome = 'Google Chrome.app/Contents/MacOS/Google Chrome', none = async () => [];
  for (const p of [`/Applications/${chrome}`, `/Users/sam/Applications/${chrome}`]) assert.equal(await findBrowser({ ...at(p), ask: none }), p);
  const odd = `/Users/sam/Downloads/${chrome}`; assert.equal(await findBrowser({ ...at(odd), ask: async c => (c === '/bin/ps' ? ['/sbin/launchd', odd] : []) }), odd); // open right now
  assert.equal(await findBrowser({ ...at(odd), ask: async (c, a) => (c === '/usr/bin/mdfind' && a[0].includes('"com.google.Chrome"') ? ['/Users/sam/Downloads/Google Chrome.app'] : []) }), odd); // known to Spotlight
  const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'; assert.equal(await findBrowser({ ...at(brave), ask: none }), brave); assert.equal(await findBrowser({ ...at(), ask: none }), '');
  let there = false; const late = { own: '', home: '/x', has: p => there && p === `/Applications/${chrome}`, ask: none }; assert.equal(await findBrowser(late), ''); there = true; assert.ok(await findBrowser(late)); // added while he runs
});

/* A pretend sign-in window: each look shows the next page. */
const windowOf = (pages, cookies = []) => { let n = 0; const b = { closed: false, close: async () => { b.closed = true; }, send: async (m, p, s) => {
  if (m === 'Target.getTargets') { const at = pages[Math.min(n++, pages.length - 1)]; if (at === 'closed') { b.closed = true; return { targetInfos: [] }; } b.now = at; return { targetInfos: [{ type: 'page', targetId: 't', url: at.url || at }] }; }
  if (m === 'Target.attachToTarget') return { sessionId: 's' }; if (m === 'Runtime.evaluate') return { result: { value: b.now.boxes || 0 } }; if (m === 'Storage.getCookies') return { cookies }; return {}; } }; return b; };
const portal = async (pages, cookies, more) => { const dir = await mkdtemp(path.join(tmpdir(), 'jarvis-sch-')), moved = [], s = new Schoology(dir, { pace: 1, open: async () => windowOf(pages, cookies), moved: async at => moved.push(at), ...more }); s.refresh = () => {}; await s.signIn(); return { s, moved }; };

test('a page that wants a new password is never taken for a finished sign-in', async () => {
  SCHOOL.schoology = 'https://oak.schoology.com'; aim(); const home = 'https://oak.schoology.com/home';
  for (const p of [{ url: 'https://oak.schoology.com/user/1/edit', boxes: 2 }, 'https://oak.schoology.com/login/change_password']) { const { s } = await portal([p, p, p, 'closed']); assert.equal(s.on, false); assert.equal(s.error, NEW_PASSWORD); assert.equal(s.hint, ''); }
  const { s } = await portal([{ url: home, boxes: 2 }, home, home], [{ name: 'a', domain: '.schoology.com' }, { name: 'b', domain: '.google.com' }]); assert.equal(s.error, ''); assert.deepEqual(s.cookies.map(c => c.name), ['a']); // got past it
  assert.match((await portal(['https://oak.schoology.com/login', 'closed'])).s.error, /closed before/);
});
test('starting from another page still ends at the right Schoology', async () => {
  SCHOOL.schoology = 'https://oak.schoology.com'; aim(); const { s, moved } = await portal(['https://launchpad.classlink.com/oak', 'https://app.schoology.com/home'], [{ name: 'a', domain: 'app.schoology.com' }]); assert.deepEqual(moved, ['https://app.schoology.com']); assert.equal(s.on, true);
  aim(); assert.equal(inside('https://app.schoology.com/home'), false); for (const u of ['https://support.schoology.com/hc', 'https://www.schoology.com/home', 'https://app.schoology.com.evil.com/home', 'https://evil.com/home', 'http://app.schoology.com/home', 'https://app.schoology.com/login']) assert.equal(inside(u, true), false, u);
});
test('without the school’s address there is no sign-in to offer', () => { SCHOOL.schoology = ''; aim(); assert.equal(new Schoology('/nowhere').status().address, false); SCHOOL.schoology = 'https://oak.schoology.com'; assert.equal(new Schoology('/nowhere').status().address, true); });

const script = v => `#!/bin/bash\nVERSION="v${v}"\nJARVIS_SHA="${'a'.repeat(64)}"\n{ main "$@" </dev/null; exit; }\n`;
const rig = async (t, { version = '1.1.0', body = script('1.2.0'), config = {}, code = 200, folder = 'app', ...more } = {}) => {
  const base = await mkdtemp(path.join(tmpdir(), 'jarvis up&date-')), root = path.join(base, folder), dir = path.join(base, 'data'), jobs = [], box = { body, code, asked: 0, clock: 1e12, idle: true }; await mkdir(root); await mkdir(dir); await writeFile(path.join(root, 'package.json'), JSON.stringify({ version })); await writeFile(path.join(root, 'server.mjs'), '');
  const s = http.createServer((q, r) => { box.asked++; r.writeHead(box.code); r.end(box.body); }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); t.after(() => s.close());
  const u = new Updater({ root, dir, config, save: async () => {}, idle: () => box.idle, log: () => {}, from: `http://127.0.0.1:${s.address().port}/`, begin: async f => { jobs.push(f); }, now: () => box.clock, node: path.join(base, 'runtime/node/bin/node'), ...more }); return { u, box, jobs, config, dir, base };
};
test('a newer version is put in once he is idle', async t => {
  const r = await rig(t); r.box.idle = false; await r.u.tick(); assert.equal(r.jobs.length, 0); assert.equal(r.u.status().latest, '1.2.0'); r.box.idle = true; r.box.clock += 3e5; await r.u.tick(); assert.equal(r.jobs.length, 1); assert.equal(r.box.asked, 1);
  assert.equal(await readFile(path.join(r.dir, 'update.sh'), 'utf8'), script('1.2.0')); const p = await readFile(r.jobs[0], 'utf8'); assert.match(p, /<key>JARVIS_AUTO<\/key><string>1</); assert.ok(p.includes('up&amp;date-')); await r.u.tick(); assert.equal(r.jobs.length, 1);
});
test('one that failed waits a day, and is given up on after three tries', async t => {
  const r = await rig(t); await r.u.tick(); for (const h of [1, 25, 50, 75, 100]) { r.box.clock = 1e12 + h * 36e5; await r.u.tick(); } assert.equal(r.jobs.length, 3); r.box.body = script('1.3.0'); r.box.clock += 7 * 36e5; await r.u.tick(); assert.equal(r.jobs.length, 4); assert.equal(r.config.update.tried.n, 1);
});
test('nothing happens when it should not', async t => {
  for (const o of [{ body: script('1.1.0') }, { body: script('1.0.9') }, { body: script('1.2.0').slice(0, -20) }, { body: 'not found', code: 404 }, { config: { update: { auto: false } } }, { folder: 'jarvis' }, { node: '/usr/local/bin/node' }]) { const r = await rig(t, o); await r.u.tick(); assert.equal(r.jobs.length, 0, JSON.stringify(o)); }
  const r = await rig(t, { config: { update: { auto: false } } }); await r.u.check(); await r.u.start(); assert.equal(r.jobs.length, 1); // asked for by hand
});
test('versions compare by number, and this installer can be read', async () => { assert.ok(newer('1.10.0', '1.9.9')); assert.ok(!newer('1.0.4', '1.0.4')); assert.ok(!newer('1.0.4', '1.1.0')); assert.match(read(await readFile(new URL('./install.sh', import.meta.url), 'utf8')), /^\d+\.\d+\.\d+$/); assert.ok(plist('/a', '/b', '/c').includes('local.vesper.update')); });
