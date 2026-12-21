/* লিংক ভল্ট — main.js
 * ডেটা শুধু এই ডিভাইসের localStorage-এ থাকে। ব্যাকআপের জন্য JSON এক্সপোর্ট/ইমপোর্ট আছে।
 * ব্যবহারকারীর লেখা সব টেক্সট textContent দিয়ে বসানো হয় (innerHTML নয়)।
 */
(() => {
  'use strict';

  const KEY = 'linkvault:v1';
  const FAV_KEY = 'linkvault:favicons';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const nf = new Intl.NumberFormat('bn-BD');

  /* ---------- icons (static markup only) ---------- */
  const PATHS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L18 10l-4-4L4 16v4zM13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>'
  };
  function icon(name) {
    const s = document.createElement('span');
    s.className = 'ico';
    s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (PATHS[name] || '') + '</svg>';
    return s;
  }
  function h(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => { if (c != null) n.append(c); });
    return n;
  }
  const ibtn = (name, label, onClick, cls = '') => {
    const b = h('button', { type: 'button', class: 'ib ' + cls, 'aria-label': label, title: label, onclick: onClick });
    b.append(icon(name));
    return b;
  };

  /* ---------- url helpers ---------- */
  function normUrl(v) {
    v = String(v || '').trim();
    if (!v) return '';
    if (/^localhost(:|\/|$)/i.test(v)) v = 'http://' + v;
    else if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
    try {
      const u = new URL(v);
      if (!['http:', 'https:', 'mailto:', 'tel:'].includes(u.protocol)) return '';
      if (u.protocol.startsWith('http') && u.hostname !== 'localhost' && !u.hostname.includes('.')) return '';
      return u.href;
    } catch (e) { return ''; }
  }
  function hostOf(url) {
    try {
      const u = new URL(url);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.hostname.replace(/^www\./, '');
      return u.protocol.replace(':', '') + ': ' + (u.pathname || '');
    } catch (e) { return url; }
  }

  /* ---------- state ---------- */
  let state = { groups: [] };
  let query = '';
  let showFav = true;
  let firstPaint = true;

  function clean(d) {
    const groups = (d && Array.isArray(d.groups) ? d.groups : []).filter((g) => g && typeof g === 'object').map((g) => ({
      id: String(g.id || uid()),
      name: String(g.name || 'নামহীন গ্রুপ').trim().slice(0, 80) || 'নামহীন গ্রুপ',
      collapsed: !!g.collapsed,
      links: (Array.isArray(g.links) ? g.links : []).map((l) => {
        const url = normUrl(l && l.url);
        return url ? { id: String((l && l.id) || uid()), title: String((l && l.title) || '').trim().slice(0, 120), url } : null;
      }).filter(Boolean)
    }));
    return { groups };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) state = clean(JSON.parse(raw));
    } catch (e) { state = { groups: [] }; }
    try { showFav = localStorage.getItem(FAV_KEY) !== '0'; } catch (e) { /* ignore */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('ডেটা সেভ করা যায়নি। ব্রাউজারের স্টোরেজ বন্ধ বা পূর্ণ হতে পারে।'); }
  }
  const listeners = [];
  function commit() { save(); render(); listeners.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } }); }
  const findGroup = (id) => state.groups.find((g) => g.id === id);
  const countLinks = () => state.groups.reduce((n, g) => n + g.links.length, 0);

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(msg, actionLabel, action) {
    const t = $('#toast');
    t.replaceChildren(h('span', { text: msg }));
    if (actionLabel && action) {
      t.append(h('button', { type: 'button', text: actionLabel, onclick: () => { action(); t.hidden = true; } }));
    }
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, actionLabel ? 7000 : 3500);
  }

  /* ---------- dialogs ---------- */
  $$('dialog.modal').forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    $$('[data-close]', d).forEach((b) => b.addEventListener('click', () => d.close()));
  });
  let confirmFn = null;
  function askConfirm(title, text, okLabel, fn) {
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    $('#confirm-ok').textContent = okLabel;
    confirmFn = fn;
    $('#confirm-dialog').showModal();
  }
  $('#confirm-ok').addEventListener('click', () => {
    $('#confirm-dialog').close();
    if (confirmFn) { const f = confirmFn; confirmFn = null; f(); }
  });

  /* ---------- link dialog ---------- */
  const ld = $('#link-dialog');
  const sel = $('#lf-group');
  let editing = null;
  function syncNew() {
    const isNew = sel.value === '__new';
    $('#lf-new-wrap').hidden = !isNew;
  }
  sel.addEventListener('change', () => { syncNew(); if (sel.value === '__new') $('#lf-newgroup').focus(); });

  function openLink(opts = {}) {
    const { gid = null, lid = null } = opts;
    sel.replaceChildren();
    state.groups.forEach((g) => sel.append(h('option', { value: g.id, text: g.name })));
    sel.append(h('option', { value: '__new', text: '＋ নতুন গ্রুপ তৈরি করুন' }));
    const g = gid ? findGroup(gid) : null;
    const l = g && lid ? g.links.find((x) => x.id === lid) : null;
    editing = l ? { gid: g.id, lid: l.id } : null;
    $('#link-dialog-title').textContent = l ? 'লিংক সম্পাদনা' : 'নতুন লিংক';
    $('#lf-url').value = l ? l.url : '';
    $('#lf-title').value = l ? l.title : '';
    $('#lf-newgroup').value = '';
    sel.value = g ? g.id : (state.groups[0] ? state.groups[0].id : '__new');
    $('#lf-error').textContent = '';
    syncNew();
    ld.showModal();
    $('#lf-url').focus();
  }
  $('#link-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('#lf-error');
    const url = normUrl($('#lf-url').value);
    if (!url) { err.textContent = 'সঠিক লিংক দিন, যেমন example.com বা https://example.com'; return; }
    let target;
    if (sel.value === '__new') {
      const name = $('#lf-newgroup').value.trim();
      if (!name) { err.textContent = 'নতুন গ্রুপের একটি নাম দিন।'; return; }
      target = state.groups.find((g) => g.name.toLowerCase() === name.toLowerCase());
      if (!target) { target = { id: uid(), name: name.slice(0, 80), collapsed: false, links: [] }; state.groups.push(target); }
    } else {
      target = findGroup(sel.value);
    }
    if (!target) { err.textContent = 'গ্রুপ পাওয়া যায়নি।'; return; }
    const title = $('#lf-title').value.trim().slice(0, 120) || hostOf(url);
    if (editing) {
      const old = findGroup(editing.gid);
      const link = old && old.links.find((x) => x.id === editing.lid);
      if (link) {
        link.title = title; link.url = url;
        if (old !== target) { old.links = old.links.filter((x) => x !== link); target.links.push(link); }
      }
    } else {
      if (target.links.some((x) => x.url === url)) { err.textContent = 'এই লিংকটি এই গ্রুপে আগে থেকেই আছে।'; return; }
      target.links.push({ id: uid(), title, url });
    }
    target.collapsed = false;
    ld.close();
    commit();
    toast(editing ? 'লিংক আপডেট হয়েছে' : 'লিংক সেভ হয়েছে');
  });

  /* ---------- group dialog ---------- */
  const gd = $('#group-dialog');
  let renamingId = null;
  function openGroup(id = null) {
    renamingId = id;
    const g = id ? findGroup(id) : null;
    $('#group-dialog-title').textContent = g ? 'গ্রুপের নাম বদলান' : 'নতুন গ্রুপ';
    $('#gf-name').value = g ? g.name : '';
    $('#gf-error').textContent = '';
    gd.showModal();
    $('#gf-name').focus();
    $('#gf-name').select();
  }
  $('#group-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#gf-name').value.trim().slice(0, 80);
    if (!name) { $('#gf-error').textContent = 'গ্রুপের একটি নাম দিন।'; return; }
    const dup = state.groups.find((g) => g.name.toLowerCase() === name.toLowerCase() && g.id !== renamingId);
    if (dup) { $('#gf-error').textContent = 'এই নামে গ্রুপ আগে থেকেই আছে।'; return; }
    if (renamingId) findGroup(renamingId).name = name;
    else state.groups.push({ id: uid(), name, collapsed: false, links: [] });
    gd.close();
    commit();
    toast(renamingId ? 'নাম বদলানো হয়েছে' : 'গ্রুপ তৈরি হয়েছে');
  });

  /* ---------- actions ---------- */
  function moveGroup(id, dir) {
    const i = state.groups.findIndex((g) => g.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= state.groups.length) return;
    [state.groups[i], state.groups[j]] = [state.groups[j], state.groups[i]];
    commit();
  }
  function deleteGroup(id) {
    const g = findGroup(id);
    if (!g) return;
    const snap = JSON.stringify(state);
    askConfirm('গ্রুপ মুছবেন?', `“${g.name}” গ্রুপ এবং এর ${nf.format(g.links.length)}টি লিংক মুছে যাবে।`, 'হ্যাঁ, মুছুন', () => {
      state.groups = state.groups.filter((x) => x.id !== id);
      commit();
      toast('গ্রুপ মুছে ফেলা হয়েছে', 'ফিরিয়ে আনুন', () => { state = clean(JSON.parse(snap)); commit(); });
    });
  }
  function deleteLink(gid, lid) {
    const g = findGroup(gid);
    if (!g) return;
    const snap = JSON.stringify(state);
    g.links = g.links.filter((l) => l.id !== lid);
    commit();
    toast('লিংক মুছে ফেলা হয়েছে', 'ফিরিয়ে আনুন', () => { state = clean(JSON.parse(snap)); commit(); });
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('লিংক কপি হয়েছে'); }
    catch (e) { toast('কপি করা যায়নি'); }
  }

  /* ---------- render ---------- */
  function favEl(l) {
    const letter = (l.title || hostOf(l.url) || '?').trim().charAt(0).toUpperCase() || '?';
    const box = h('span', { class: 'fav', 'aria-hidden': 'true' }, h('span', { text: letter }));
    if (showFav && /^https?:/i.test(l.url)) {
      const img = h('img', {
        alt: '', width: '30', height: '30', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer',
        src: 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(hostOf(l.url))
      });
      img.addEventListener('error', () => img.remove());
      box.append(img);
    }
    return box;
  }
  function linkRow(g, l) {
    return h('li', { class: 'link' },
      h('a', { class: 'main', href: l.url, target: '_blank', rel: 'noopener noreferrer', title: l.url },
        favEl(l),
        h('span', { class: 'meta' }, h('strong', { text: l.title || hostOf(l.url) }), h('small', { text: hostOf(l.url) }))),
      h('span', { class: 'ltools' },
        ibtn('copy', 'লিংক কপি করুন', () => copyText(l.url)),
        ibtn('edit', 'সম্পাদনা করুন', () => openLink({ gid: g.id, lid: l.id })),
        ibtn('trash', 'মুছুন', () => deleteLink(g.id, l.id), 'del')));
  }
  function groupCard(g, links, idx, total, searching, i) {
    const open = searching ? true : !g.collapsed;
    const lid = 'links-' + g.id;
    const toggle = h('button', {
      type: 'button', class: 'gtoggle', 'aria-expanded': String(open), 'aria-controls': lid,
      onclick: () => { g.collapsed = !g.collapsed; commit(); }
    }, h('span', { class: 'chev' }, icon('chev')), h('span', { class: 'name', text: g.name }), h('span', { class: 'count', text: nf.format(g.links.length) }));
    const tools = h('div', { class: 'gtools' },
      ibtn('plus', 'এই গ্রুপে লিংক যোগ করুন', () => openLink({ gid: g.id })),
      ibtn('edit', 'গ্রুপের নাম বদলান', () => openGroup(g.id)),
      searching ? null : ibtn('up', 'উপরে সরান', () => moveGroup(g.id, -1)),
      searching ? null : ibtn('down', 'নিচে সরান', () => moveGroup(g.id, 1)),
      ibtn('trash', 'গ্রুপ মুছুন', () => deleteGroup(g.id), 'del'));
    if (!searching) {
      const btns = $$('.ib', tools);
      if (idx === 0) btns[2].disabled = true;
      if (idx === total - 1) btns[3].disabled = true;
    }
    const list = h('ul', { class: 'links', id: lid, hidden: !open });
    if (links.length) links.forEach((l) => list.append(linkRow(g, l)));
    else list.append(h('li', { class: 'gempty' }, h('span', { text: 'এই গ্রুপে এখনো কোনো লিংক নেই।' }),
      h('button', { type: 'button', class: 'btn', onclick: () => openLink({ gid: g.id }), text: 'লিংক যোগ করুন' })));
    return h('article', { class: 'group glass spot reveal', style: '--i:' + Math.min(i, 8) },
      h('div', { class: 'ghead' }, h('h2', {}, toggle), tools), list);
  }
  function render() {
    const box = $('#groups');
    box.replaceChildren();
    const q = query.trim().toLowerCase();
    const searching = q.length > 0;
    let shown = 0;
    state.groups.forEach((g, idx) => {
      let links = g.links;
      if (searching && !g.name.toLowerCase().includes(q)) {
        links = g.links.filter((l) => (l.title + ' ' + l.url).toLowerCase().includes(q));
        if (!links.length) return;
      }
      box.append(groupCard(g, links, idx, state.groups.length, searching, shown));
      shown++;
    });
    const empty = state.groups.length === 0;
    $('#empty').hidden = !empty;
    if (searching && !shown && !empty) box.append(h('p', { class: 'noresult glass', text: 'কিছু পাওয়া যায়নি। অন্য শব্দ দিয়ে খুঁজুন।' }));
    $('#stat-groups').textContent = nf.format(state.groups.length);
    $('#stat-links').textContent = nf.format(countLinks());
    revealAll();
  }

  /* ---------- reveal on scroll ---------- */
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.1 })
    : null;
  function revealAll() {
    $$('.reveal:not(.in)').forEach((el) => {
      if (io && firstPaint) io.observe(el); else el.classList.add('in');
    });
    firstPaint = false;
  }
  // spotlight on glass cards (desktop pointers only)
  if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
    $('#groups').addEventListener('pointermove', (e) => {
      const el = e.target.closest && e.target.closest('.spot');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      el.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
  }

  /* ---------- theme ---------- */
  function currentTheme() {
    return document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  }
  function paintTheme() {
    const t = currentTheme();
    const b = $('#theme-toggle');
    b.setAttribute('aria-pressed', String(t === 'dark'));
    b.replaceChildren(icon(t === 'dark' ? 'sun' : 'moon'));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t === 'dark' ? '#07121c' : '#e9f6f3';
  }
  $('#theme-toggle').addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) { /* ignore */ }
    paintTheme();
  });

  /* ---------- backup: export / import ---------- */
  function exportJson() {
    const data = { app: 'link-vault', version: 1, exportedAt: new Date().toISOString(), groups: state.groups };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'link-vault-' + new Date().toISOString().slice(0, 10) + '.json' });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('ব্যাকআপ ফাইল ডাউনলোড হচ্ছে');
  }
  function parseBookmarksHtml(text) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const map = new Map();
    $$('a[href]', doc).forEach((a) => {
      let name = 'ইমপোর্ট করা লিংক';
      let dl = a.closest('dl');
      while (dl) {
        let p = dl.previousElementSibling;
        if (p && p.tagName === 'H3') { name = p.textContent.trim() || name; break; }
        dl = dl.parentElement ? dl.parentElement.closest('dl') : null;
      }
      if (!map.has(name)) map.set(name, []);
      map.get(name).push({ title: a.textContent.trim(), url: a.getAttribute('href') });
    });
    return clean({ groups: Array.from(map, ([name, links]) => ({ name, links })) }).groups;
  }
  /* merge incoming groups into base (by group name, links by url). Never removes anything. */
  function mergeGroups(base, incoming) {
    const groups = clean({ groups: base }).groups;
    let addedLinks = 0, addedGroups = 0;
    clean({ groups: incoming }).groups.forEach((ig) => {
      let g = groups.find((x) => x.name.toLowerCase() === ig.name.toLowerCase());
      if (!g) { g = { id: uid(), name: ig.name, collapsed: false, links: [] }; groups.push(g); addedGroups++; }
      ig.links.forEach((l) => {
        if (!g.links.some((x) => x.url === l.url)) { g.links.push({ id: uid(), title: l.title, url: l.url }); addedLinks++; }
      });
    });
    return { groups, addedLinks, addedGroups };
  }
  async function importFile(file) {
    try {
      const text = await file.text();
      const incoming = (/\.json$/i.test(file.name) || text.trim().startsWith('{'))
        ? clean(JSON.parse(text)).groups
        : parseBookmarksHtml(text);
      const res = mergeGroups(state.groups, incoming);
      state.groups = res.groups;
      const { addedLinks, addedGroups } = res;
      commit();
      $('#settings-dialog').close();
      toast(`ইমপোর্ট শেষ: ${nf.format(addedLinks)}টি নতুন লিংক, ${nf.format(addedGroups)}টি নতুন গ্রুপ`);
    } catch (e) {
      toast('ফাইলটি পড়া যায়নি। সঠিক JSON বা বুকমার্ক HTML ফাইল দিন।');
    }
  }
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importFile(f);
    e.target.value = '';
  });
  $('#export-btn').addEventListener('click', exportJson);

  /* ---------- settings ---------- */
  $('#open-settings').addEventListener('click', () => { $('#fav-toggle').checked = showFav; $('#settings-dialog').showModal(); });
  $('#fav-toggle').addEventListener('change', (e) => {
    showFav = e.target.checked;
    try { localStorage.setItem(FAV_KEY, showFav ? '1' : '0'); } catch (err) { /* ignore */ }
    render();
  });
  $('#wipe-btn').addEventListener('click', () => {
    const snap = JSON.stringify(state);
    askConfirm('সব ডেটা মুছবেন?', 'সব গ্রুপ ও লিংক মুছে যাবে। সাইন-ইন করা থাকলে ক্লাউড থেকেও মুছবে। আগে ব্যাকআপ নিয়ে রাখা ভালো।', 'হ্যাঁ, সব মুছুন', () => {
      state = { groups: [] };
      $('#settings-dialog').close();
      commit();
      toast('সব ডেটা মুছে গেছে', 'ফিরিয়ে আনুন', () => { state = clean(JSON.parse(snap)); commit(); });
    });
  });

  /* ---------- starter groups ---------- */
  const STARTER = [
    { name: 'সার্চ ও এআই', links: [['Google', 'https://www.google.com/'], ['Gemini', 'https://gemini.google.com/'], ['Claude', 'https://claude.ai/'], ['ChatGPT', 'https://chat.openai.com/']] },
    { name: 'ডিজাইন টুলস', links: [['Canva', 'https://www.canva.com/'], ['Figma', 'https://www.figma.com/'], ['Photopea', 'https://www.photopea.com/']] },
    { name: 'ওয়েব ডেভেলপমেন্ট', links: [['GitHub', 'https://github.com/'], ['W3Schools', 'https://www.w3schools.com/'], ['Netlify', 'https://www.netlify.com/']] }
  ];
  $('#load-starter').addEventListener('click', () => {
    STARTER.forEach((s) => state.groups.push({ id: uid(), name: s.name, collapsed: false, links: s.links.map(([title, url]) => ({ id: uid(), title, url })) }));
    commit();
    toast('নমুনা গ্রুপ যোগ হয়েছে। এগুলো নিজের মতো বদলে নিন।');
  });

  /* ---------- top bar wiring ---------- */
  $('#add-link').addEventListener('click', () => openLink({}));
  $('#add-group').addEventListener('click', () => openGroup());
  $('#empty-add-group').addEventListener('click', () => openGroup());
  $('#search').addEventListener('input', (e) => { query = e.target.value; render(); });
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    if (e.key === '/' && !typing && !document.querySelector('dialog[open]')) { e.preventDefault(); $('#search').focus(); }
    if (e.key === 'Escape' && document.activeElement === $('#search') && query) { $('#search').value = ''; query = ''; render(); }
  });

  /* ---------- bridge for cloud.js (Firebase sync) ---------- */
  window.LinkVault = {
    getGroups: () => state.groups,
    setGroups: (groups) => { state = clean({ groups }); save(); render(); },
    mergeGroups,
    onChange: (fn) => listeners.push(fn),
    toast
  };

  /* ---------- init ---------- */
  $$('[data-icon]').forEach((n) => n.replaceChildren(icon(n.dataset.icon)));
  load();
  paintTheme();
  render();
})();
