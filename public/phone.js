/* Your phone: the card on the Mac that lets one in, and the screen on the phone that asks for the password. */
const $ = (s, r = document) => r.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const square = rows => `<svg class="qr" viewBox="-2 -2 ${rows.length + 4} ${rows.length + 4}" role="img" aria-label="Square code for the address"><rect x="-2" y="-2" width="100%" height="100%" fill="#fff"/><path d="${rows.map((r, y) => [...r].map((c, x) => (c === '1' ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('')}"/></svg>`;

/* Easy to say and type, hard to guess: about 60 bits. */
const suggest = () => { const A = 'bdfgklmnprstvz', B = 'aeiou', r = n => { const a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= 4294967296 - 4294967296 % n); return a[0] % n; }, w = () => A[r(14)] + B[r(5)] + A[r(14)] + B[r(5)] + A[r(14)]; return [w(), w(), w(), w()].join('-'); };

export function phoneCard(el, { call, toast, seat }) {
  let timer = 0, changing = false, shown = '';
  const form = again => `<form class="pw"><input type="text" name="username" value="vesper" autocomplete="username" hidden><label for="newPw">${again ? 'New password' : 'Choose a password, at least 12 characters'}</label><input id="newPw" type="password" autocomplete="new-password" maxlength="200"><div class="acts"><button class="solid">${again ? 'Change it' : 'Save password'}</button><button type="button" class="ghost" data-suggest>Suggest one</button></div>${again ? '<p>Every device has to sign in again.</p>' : ''}</form>`;
  const draw = s => {
    if (!el.isConnected) return; clearTimeout(timer); if (s.step === 'on' || s.link) timer = setTimeout(() => { if (el.isConnected && el.open && !document.hidden) s.link ? go({ on: true }, true) : go(); else draw(s); }, 5000); // carries on once you have approved, and shows a phone as soon as it signs in
    const was = JSON.stringify([s, changing]); if (was === shown) return; shown = was; const n = s.devices.length;
    $('small', el).textContent = s.step === 'on' ? (n ? `${n} signed in` : 'Link is on') : 'Not set up';
    const body = !s.password ? `<p>This gives Jarvis a public link you can open on any phone. Anyone can find the link, so the password is what keeps them out. Use one you don’t use anywhere else.</p>${form()}`
      : s.link ? `<p>Tailscale needs your OK to make the link. Open their page and approve it. Then come back here and the code appears by itself.</p><div class="acts"><a class="main" href="${esc(s.link)}" target="_blank" rel="noopener">Open the page</a></div><p class="alt" role="status">Waiting for your approval</p>`
      : s.step === 'install' ? '<p>Tailscale makes the link. It is only needed on this Mac, not on your phone. Install it and sign in.</p><div class="acts"><a href="https://tailscale.com/download/mac" target="_blank" rel="noopener">Get Tailscale</a><button type="button" class="ghost" data-look>Check again</button></div>'
      : s.step === 'signin' ? '<p>Tailscale is installed. Open it on this Mac, sign in and connect.</p><div class="acts"><button type="button" class="solid" data-look>Check again</button></div>'
      : s.step === 'off' ? '<p>Turning this on puts Jarvis on a public link, behind your password. While this Mac is plugged in it stays awake, so your phone can reach it.</p><div class="acts"><button type="button" class="solid" data-on="1">Turn on</button></div>'
      : `<p>Scan this with your iPhone. In Safari, tap Share, then Add to Home Screen. Open Jarvis from there and sign in. A new link can take 10 minutes to start working.</p>${s.qr ? square(s.qr) : ''}<p class="addr">${esc(s.url)}</p>${s.wrong ? `<p>${s.wrong} wrong password${s.wrong === 1 ? '' : 's'} in the last 15 minutes.</p>` : ''}<div class="acts"><button type="button" class="ghost" data-on="">Turn off</button></div>`;
    $('.phone', el).innerHTML = body + (s.password ? (changing ? form(true) : '<div class="acts"><button type="button" class="ghost" data-change>Change password</button></div>') : '') + (n ? `<ul class="rows">${s.devices.map(d => `<li><span><b>${esc(d.name)}</b><small>Signed in ${new Date(d.added).toLocaleDateString([], { month: 'short', day: 'numeric' })}</small></span><button type="button" class="rm" data-rm="${esc(d.id)}" aria-label="Sign out ${esc(d.name)}">&times;</button></li>`).join('')}</ul>` : ''); seat();
  };
  const go = async (body, quiet) => { try { const s = await call('/api/phone', body); if (body && !quiet) shown = ''; if (body?.password) { changing = false; toast('Password saved'); } else if (changing && !body) { draw(JSON.parse(last)); return; } last = JSON.stringify(s); draw(s); } catch (e) { if (quiet) return draw(JSON.parse(last)); if (el.isConnected) { toast(e.message); $('.phone', el).querySelectorAll('button').forEach(b => { b.disabled = false; }); } } };
  let last = 'null';
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.classList.contains('solid') && b.closest('form')) return; const d = b.dataset;
    if ('suggest' in d) { const i = $('#newPw', el); i.type = 'text'; i.value = suggest(); i.focus(); i.select(); return; } if ('change' in d) { changing = true; draw(JSON.parse(last)); return $('#newPw', el).focus(); }
    b.disabled = true; if ('on' in d) { b.textContent = d.on ? 'Turning on' : 'Turning off'; go({ on: !!d.on }); } else if (d.rm) go({ remove: d.rm }); else { shown = ''; go(); }
  });
  el.addEventListener('submit', e => { e.preventDefault(); const v = $('#newPw', el).value; if (v.length < 12) { toast('Use at least 12 characters.'); return $('#newPw', el).focus(); } $('form .solid', el).disabled = true; go({ password: v }); });
  go();
}

export function askPassword({ call, done }) {
  const el = $('#pair'); if (!el.hidden) return; el.hidden = false; $('#root').classList.add('locked');
  const added = navigator.standalone || matchMedia('(display-mode:standalone)').matches, apple = /iPhone|iPad/.test(navigator.userAgent);
  $('p', el).textContent = apple && !added ? 'For the app, tap Share, then Add to Home Screen, and sign in there.' : 'Enter your password.'; const f = $('form', el), i = $('#pass', f), err = $('.err', f);
  f.onsubmit = async e => { e.preventDefault(); if (!i.value) return i.focus(); const b = $('button', f); b.disabled = true; err.textContent = ''; try { await call('/api/signin', { password: i.value }); i.value = ''; i.blur(); el.hidden = true; $('#root').classList.remove('locked'); done(); } catch (x) { err.textContent = x.message; i.select(); } finally { b.disabled = false; } };
}
