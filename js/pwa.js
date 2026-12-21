/* pwa.js: install button + version-update prompt (same behavior as the My-Hisab app)
 *
 * Needs:  <meta name="app-version" content="YYYY.MM.DD.NN"> in index.html (name before content)
 *         sw.js at the project root
 * Hooks (all optional, add them where the app UI needs them):
 *   [data-install]        install button (hidden until the browser allows installing)
 *   [data-update]         "check for updates" button
 *   [data-app-version]    element that shows the current version
 *   [data-update-status]  text area for messages (use role="status")
 *
 * Update flow: every minute, on return to the app, and when back online, the page asks the server for a
 * fresh copy of itself (?cv=timestamp). If the version number is higher, a dialog offers "Update now" or "Later"
 * (Later reminds again after 1 minute). Updating clears only the app's caches and reloads. It never touches
 * localStorage or IndexedDB, so user data stays safe.
 */
(() => {
  'use strict';

  const BN = (document.documentElement.lang || '').toLowerCase().startsWith('bn');
  const T = BN ? {
    updTitle: 'নতুন আপডেট এসেছে',
    updBody: (v) => (v ? `নতুন ভার্সন (v${v}) প্রস্তুত। ` : 'নতুন ভার্সন প্রস্তুত। ') + 'আপডেট করলে নতুন ফিচার পাবেন। আপনার ডেটা নিরাপদ থাকবে।',
    now: 'এখনই আপডেট করুন', later: 'পরে', hint: 'পরে বললে ১ মিনিট পর আবার মনে করানো হবে',
    updating: 'আপডেট হচ্ছে…', offline: 'ইন্টারনেট নেই। আপডেটের জন্য অনলাইন থাকতে হবে।',
    latest: (v) => `আপনি সর্বশেষ ভার্সনে আছেন (v${v})`, checking: 'যাচাই করা হচ্ছে…', failed: 'এখন যাচাই করা যায়নি। পরে আবার চেষ্টা করুন।',
    iosTitle: 'অ্যাপ ইনস্টল করুন', iosBody: 'Safari-তে Share বাটন চাপুন, তারপর “Add to Home Screen” বেছে নিন।',
    close: 'বন্ধ করুন', installed: 'অ্যাপ ইনস্টল হয়েছে'
  } : {
    updTitle: 'New update available',
    updBody: (v) => (v ? `A new version (v${v}) is ready. ` : 'A new version is ready. ') + 'Update now to get the latest features. Your data stays safe.',
    now: 'Update now', later: 'Later', hint: 'If you skip, we will remind you again in 1 minute',
    updating: 'Updating…', offline: 'No internet connection. You need to be online to update.',
    latest: (v) => `You are on the latest version (v${v})`, checking: 'Checking…', failed: 'Could not check right now. Try again later.',
    iosTitle: 'Install the app', iosBody: 'In Safari, tap the Share button, then choose “Add to Home Screen”.',
    close: 'Close', installed: 'App installed'
  };

  const meta = document.querySelector('meta[name="app-version"]');
  const APP_VER = meta ? meta.content.trim() : '0';
  document.querySelectorAll('[data-app-version]').forEach((n) => { n.textContent = APP_VER; });

  const vcmp = (a, b) => {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const status = (msg) => document.querySelectorAll('[data-update-status]').forEach((n) => { n.textContent = msg; });

  // small modal dialog; text is always set with textContent
  function dialog(id, build) {
    const o = el('div', 'pwa-overlay');
    o.id = id;
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-modal', 'true');
    const card = el('div', 'pwa-card');
    const close = () => o.remove();
    build(card, close);
    o.appendChild(card);
    document.body.appendChild(o);
    const first = card.querySelector('button');
    if (first) first.focus();
    return o;
  }

  /* ---------- install ---------- */
  let deferred = null;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const showInstall = (on) => document.querySelectorAll('[data-install]').forEach((b) => { b.hidden = !on; });
  showInstall(ios && !standalone);                     // iOS has no install event: show the button and explain on tap

  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    deferred = ev;
    if (!standalone) showInstall(true);
  });
  window.addEventListener('appinstalled', () => { deferred = null; showInstall(false); status(T.installed); });

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-install]');
    if (!b) return;
    if (deferred) {
      deferred.prompt();
      Promise.resolve(deferred.userChoice).finally(() => { deferred = null; showInstall(false); });
    } else if (ios) {
      dialog('pwa-ios', (card, close) => {
        card.appendChild(el('h2', null, T.iosTitle));
        card.appendChild(el('p', null, T.iosBody));
        const ok = el('button', 'pwa-btn pwa-primary', T.close);
        ok.type = 'button';
        ok.addEventListener('click', close);
        card.appendChild(ok);
      });
    }
  });

  /* ---------- version update ---------- */
  let pending = false, pendingVer = '', snoozeUntil = 0, lastCheck = 0;

  async function applyUpdate(btn, note) {
    if (!navigator.onLine) { note.textContent = T.offline; return; }
    btn.disabled = true;
    btn.textContent = T.updating;
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (e) { /* ignore */ }
    try {
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) { /* ignore */ }
    try { await fetch(location.pathname, { cache: 'reload' }); } catch (e) { /* ignore */ }
    const u = new URL(location.href);
    u.searchParams.set('v', Date.now());
    location.replace(u.toString());
  }

  function showUpdate() {
    if (document.getElementById('pwa-update') || Date.now() < snoozeUntil) return;
    dialog('pwa-update', (card, close) => {
      card.appendChild(el('div', 'pwa-icon', '🚀'));
      card.appendChild(el('h2', null, T.updTitle));
      card.appendChild(el('p', null, T.updBody(pendingVer)));
      const note = el('p', 'pwa-note');
      note.setAttribute('role', 'status');
      const now = el('button', 'pwa-btn pwa-primary', T.now);
      now.type = 'button';
      now.addEventListener('click', () => applyUpdate(now, note));
      const later = el('button', 'pwa-btn', T.later);
      later.type = 'button';
      later.addEventListener('click', () => {
        snoozeUntil = Date.now() + 60000;
        close();
        setTimeout(() => { if (pending) showUpdate(); }, 60500);
      });
      card.appendChild(now);
      card.appendChild(later);
      card.appendChild(note);
      card.appendChild(el('p', 'pwa-hint', T.hint));
    });
  }

  function mark(v) {
    pending = true;
    pendingVer = v || pendingVer || '';
    showUpdate();
  }

  const readVersion = (html) => {
    const a = html.match(/<meta[^>]+name=["']app-version["'][^>]+content=["']([\d.]+)["']/i);
    const b = html.match(/<meta[^>]+content=["']([\d.]+)["'][^>]+name=["']app-version["']/i);
    return (a || b || [])[1] || '';
  };

  async function checkUpdate(force) {
    if (pending || !navigator.onLine || !/^https?:$/.test(location.protocol)) return 'skip';
    if (Date.now() - lastCheck < (force ? 10000 : 55000)) return 'skip';
    lastCheck = Date.now();
    try {
      const r = await fetch(location.pathname + '?cv=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return 'error';
      const v = readVersion(await r.text());
      if (v && vcmp(v, APP_VER) > 0) { mark(v); return 'new'; }
      return 'latest';
    } catch (e) { return 'error'; }
  }

  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-update]');
    if (!b) return;
    if (!navigator.onLine) { status(T.offline); return; }
    if (pending) { snoozeUntil = 0; showUpdate(); return; }
    status(T.checking);
    const res = await checkUpdate(true);
    if (res === 'new') status('');
    else if (res === 'error') status(T.failed);
    else status(T.latest(APP_VER));
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      try { reg.update(); } catch (e) { /* ignore */ }
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) mark('');
        });
      });
    }).catch(() => {});
    setTimeout(() => checkUpdate(true), 3000);
    setInterval(() => { if (pending) showUpdate(); else checkUpdate(false); }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { if (pending) showUpdate(); else checkUpdate(true); }
    });
    window.addEventListener('online', () => checkUpdate(true));
  }
})();
