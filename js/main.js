/* Link Vault: main.js
 * Data lives in this device's localStorage; cloud.js mirrors it to Firestore after Google sign-in.
 * Everything a user types is inserted with textContent (never innerHTML).
 */
(() => {
  'use strict';

  const KEY = 'linkvault:v1';
  const FAV_KEY = 'linkvault:favicons';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const nf = new Intl.NumberFormat('en-US');
  const plural = (n, one, many) => `${nf.format(n)} ${n === 1 ? one : many}`;

  /* ---------- icons (static markup only) ---------- */
  const PATHS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L18 10l-4-4L4 16v4zM13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    gear: '<path d="M10.3 5.1 L10.6 2.6 L13.4 2.6 L13.7 5.1 L15.7 5.9 L17.7 4.4 L19.6 6.3 L18.1 8.3 L18.9 10.3 L21.4 10.6 L21.4 13.4 L18.9 13.7 L18.1 15.7 L19.6 17.7 L17.7 19.6 L15.7 18.1 L13.7 18.9 L13.4 21.4 L10.6 21.4 L10.3 18.9 L8.3 18.1 L6.3 19.6 L4.4 17.7 L5.9 15.7 L5.1 13.7 L2.6 13.4 L2.6 10.6 L5.1 10.3 L5.9 8.3 L4.4 6.3 L6.3 4.4 L8.3 5.9Z"/><circle cx="12" cy="12" r="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5L20 15M20 20v-5h-5"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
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
      name: String(g.name || 'Untitled group').trim().slice(0, 80) || 'Untitled group',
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
    catch (e) { toast('Could not save. Browser storage may be full or turned off.'); }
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
  const syncNew = () => { $('#lf-new-wrap').hidden = sel.value !== '__new'; };
  sel.addEventListener('change', () => { syncNew(); if (sel.value === '__new') $('#lf-newgroup').focus(); });

  function openLink(opts = {}) {
    const { gid = null, lid = null } = opts;
    sel.replaceChildren();
    state.groups.forEach((g) => sel.append(h('option', { value: g.id, text: g.name })));
    sel.append(h('option', { value: '__new', text: '+ Create a new group' }));
    const g = gid ? findGroup(gid) : null;
    const l = g && lid ? g.links.find((x) => x.id === lid) : null;
    editing = l ? { gid: g.id, lid: l.id } : null;
    $('#link-dialog-title').textContent = l ? 'Edit link' : 'New link';
    $('#lf-delete').hidden = !l;
    $('#lf-url').value = l ? l.url : '';
    $('#lf-title').value = l ? l.title : '';
    $('#lf-newgroup').value = '';
    sel.value = g ? g.id : (state.groups[0] ? state.groups[0].id : '__new');
    $('#lf-error').textContent = '';
    syncNew();
    ld.showModal();
    $('#lf-url').focus();
  }
  $('#lf-delete').addEventListener('click', () => {
    if (!editing) return;
    const { gid, lid } = editing;
    ld.close();
    deleteLink(gid, lid);
  });
  $('#link-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('#lf-error');
    const url = normUrl($('#lf-url').value);
    if (!url) { err.textContent = 'Enter a valid URL, like example.com or https://example.com.'; return; }
    let target;
    if (sel.value === '__new') {
      const name = $('#lf-newgroup').value.trim();
      if (!name) { err.textContent = 'Give the new group a name.'; return; }
      target = state.groups.find((g) => g.name.toLowerCase() === name.toLowerCase());
      if (!target) { target = { id: uid(), name: name.slice(0, 80), collapsed: false, links: [] }; state.groups.push(target); }
    } else {
      target = findGroup(sel.value);
    }
    if (!target) { err.textContent = 'That group no longer exists.'; return; }
    const title = $('#lf-title').value.trim().slice(0, 120) || hostOf(url);
    const wasEditing = !!editing;
    if (editing) {
      const old = findGroup(editing.gid);
      const link = old && old.links.find((x) => x.id === editing.lid);
      if (link) {
        link.title = title; link.url = url;
        if (old !== target) { old.links = old.links.filter((x) => x !== link); target.links.push(link); }
      }
    } else {
      if (target.links.some((x) => x.url === url)) { err.textContent = 'This link is already in that group.'; return; }
      target.links.push({ id: uid(), title, url });
    }
    target.collapsed = false;
    ld.close();
    commit();
    toast(wasEditing ? 'Link updated' : 'Link saved');
  });

  /* ---------- group dialog ---------- */
  const gd = $('#group-dialog');
  let renamingId = null;
  function openGroup(id = null) {
    renamingId = id;
    const g = id ? findGroup(id) : null;
    $('#group-dialog-title').textContent = g ? 'Rename group' : 'New group';
    $('#gf-name').value = g ? g.name : '';
    $('#gf-error').textContent = '';
    gd.showModal();
    $('#gf-name').focus();
    $('#gf-name').select();
  }
  $('#group-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#gf-name').value.trim().slice(0, 80);
    if (!name) { $('#gf-error').textContent = 'Give the group a name.'; return; }
    const dup = state.groups.find((g) => g.name.toLowerCase() === name.toLowerCase() && g.id !== renamingId);
    if (dup) { $('#gf-error').textContent = 'A group with this name already exists.'; return; }
    const renamed = !!renamingId;
    if (renamed) findGroup(renamingId).name = name;
    else state.groups.push({ id: uid(), name, collapsed: false, links: [] });
    gd.close();
    commit();
    toast(renamed ? 'Group renamed' : 'Group created');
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
    askConfirm('Delete this group?', `“${g.name}” and its ${plural(g.links.length, 'link', 'links')} will be deleted.`, 'Delete group', () => {
      state.groups = state.groups.filter((x) => x.id !== id);
      commit();
      toast('Group deleted', 'Undo', () => { state = clean(JSON.parse(snap)); commit(); });
    });
  }
  function deleteLink(gid, lid) {
    const g = findGroup(gid);
    if (!g) return;
    const snap = JSON.stringify(state);
    g.links = g.links.filter((l) => l.id !== lid);
    commit();
    toast('Link deleted', 'Undo', () => { state = clean(JSON.parse(snap)); commit(); });
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Link copied'); }
    catch (e) { toast('Could not copy the link'); }
  }

  /* ---------- group menu ---------- */
  let openMenu = null;
  function closeMenu() {
    if (!openMenu) return;
    openMenu.menu.remove();
    openMenu.btn.setAttribute('aria-expanded', 'false');
    openMenu.card.classList.remove('menu-open');
    openMenu = null;
  }
  function toggleMenu(card, btn, g, idx, total, searching) {
    if (openMenu && openMenu.btn === btn) { closeMenu(); return; }
    closeMenu();
    const item = (label, fn, cls = '', disabled = false) =>
      h('button', { type: 'button', role: 'menuitem', class: 'mi ' + cls, disabled, onclick: () => { closeMenu(); fn(); } }, label);
    const menu = h('div', { class: 'menu glass', role: 'menu', 'aria-label': 'Group actions' },
      item('Rename group', () => openGroup(g.id)),
      searching ? null : item('Move up', () => moveGroup(g.id, -1), '', idx === 0),
      searching ? null : item('Move down', () => moveGroup(g.id, 1), '', idx === total - 1),
      item('Delete group', () => deleteGroup(g.id), 'del'));
    card.append(menu);
    card.classList.add('menu-open');
    btn.setAttribute('aria-expanded', 'true');
    openMenu = { menu, btn, card };
    const first = menu.querySelector('button:not([disabled])');
    if (first) first.focus();
  }
  document.addEventListener('click', (e) => {
    if (openMenu && !openMenu.menu.contains(e.target) && !openMenu.btn.contains(e.target)) closeMenu();
  });

  /* ---------- render ---------- */
  function favEl(l) {
    const letter = (l.title || hostOf(l.url) || '?').trim().charAt(0).toUpperCase() || '?';
    const box = h('span', { class: 'fav', 'aria-hidden': 'true' }, h('span', { text: letter }));
    if (showFav && /^https?:/i.test(l.url)) {
      const img = h('img', {
        alt: '', width: '24', height: '24', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer',
        src: 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(hostOf(l.url))
      });
      img.addEventListener('error', () => img.remove());
      box.append(img);
    }
    return box;
  }
  function linkRow(g, l) {
    const host = hostOf(l.url);
    return h('li', { class: 'link' },
      h('a', { class: 'main', href: l.url, target: '_blank', rel: 'noopener noreferrer', title: l.url },
        favEl(l),
        h('span', { class: 't', text: l.title || host }),
        h('span', { class: 'dots', 'aria-hidden': 'true' }),
        h('span', { class: 'host', text: host })),
      h('span', { class: 'ltools' },
        ibtn('copy', 'Copy link', () => copyText(l.url), 'copy'),
        ibtn('edit', 'Edit link', () => openLink({ gid: g.id, lid: l.id }), 'edit'),
        ibtn('trash', 'Delete link', () => deleteLink(g.id, l.id), 'del')));
  }
  function groupCard(g, links, idx, total, searching, i) {
    const open = searching ? true : !g.collapsed;
    const lid = 'links-' + g.id;
    const toggle = h('button', {
      type: 'button', class: 'gtoggle', 'aria-expanded': String(open), 'aria-controls': lid,
      onclick: () => { g.collapsed = !g.collapsed; commit(); }
    }, h('span', { class: 'chev' }, icon('chev')), h('span', { class: 'name', text: g.name }), h('span', { class: 'count', text: nf.format(g.links.length) }));
    const card = h('article', { class: 'group glass spot reveal', id: 'g-' + g.id, 'data-gid': g.id, style: '--i:' + Math.min(i, 6) });
    const more = ibtn('more', 'Group actions', () => toggleMenu(card, more, g, idx, total, searching));
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    const list = h('ul', { class: 'links', id: lid, hidden: !open });
    if (links.length) links.forEach((l) => list.append(linkRow(g, l)));
    else list.append(h('li', { class: 'gempty' }, h('span', { text: 'No links in this group yet.' }),
      h('button', { type: 'button', class: 'btn small', onclick: () => openLink({ gid: g.id }), text: 'Add a link' })));
    card.append(
      h('header', { class: 'ghead' }, h('h2', {}, toggle), ibtn('plus', 'Add a link to this group', () => openLink({ gid: g.id })), more),
      list);
    return card;
  }

  /* index rail (open / hide) + scroll spy */
  const INDEX_KEY = 'linkvault:index';
  let indexOn = true;
  try { indexOn = localStorage.getItem(INDEX_KEY) !== '0'; } catch (e) { /* ignore */ }
  let indexHasItems = false;
  function paintIndex() {
    $('#index').hidden = !indexHasItems || !indexOn;
    const t = $('#index-toggle');
    t.setAttribute('aria-pressed', String(indexOn));
    t.title = indexOn ? 'Hide index' : 'Show index';
    t.disabled = !indexHasItems;
    $('#mi-index').setAttribute('aria-pressed', String(indexOn));
  }
  function setIndex(on) {
    indexOn = on;
    try { localStorage.setItem(INDEX_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
    paintIndex();
  }
  $('#index-toggle').addEventListener('click', () => setIndex(!indexOn));
  $('#mi-index').addEventListener('click', () => setIndex(!indexOn));
  $('#index-close').addEventListener('click', () => { setIndex(false); $('#index-toggle').focus(); });

  let spy = null;
  function renderIndex(items) {
    const nav = $('#index');
    const ul = $('#index-list');
    ul.replaceChildren();
    indexHasItems = items.length > 0;
    paintIndex();
    items.forEach(({ g, n }) => ul.append(h('li', {},
      h('a', { href: '#g-' + g.id, 'data-gid': g.id },
        h('span', { class: 't', text: g.name }), h('span', { class: 'lead-dots', 'aria-hidden': 'true' }), h('span', { class: 'n', text: nf.format(n) })))));
    if (spy) spy.disconnect();
    if (!('IntersectionObserver' in window)) return;
    spy = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      $$('#index-list a').forEach((a) => {
        if (a.dataset.gid === e.target.dataset.gid) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }), { rootMargin: '-18% 0px -68% 0px' });
    $$('.group').forEach((el) => spy.observe(el));
  }

  function render() {
    closeMenu();
    const box = $('#groups');
    box.replaceChildren();
    const q = query.trim().toLowerCase();
    const searching = q.length > 0;
    const railItems = [];
    let shown = 0;
    state.groups.forEach((g, idx) => {
      let links = g.links;
      if (searching && !g.name.toLowerCase().includes(q)) {
        links = g.links.filter((l) => (l.title + ' ' + l.url).toLowerCase().includes(q));
        if (!links.length) return;
      }
      box.append(groupCard(g, links, idx, state.groups.length, searching, shown));
      railItems.push({ g, n: links.length });
      shown++;
    });
    const empty = state.groups.length === 0;
    $('#empty').hidden = !empty;
    if (searching && !shown && !empty) box.append(h('p', { class: 'noresult glass', text: 'Nothing found. Try a different word.' }));
    $('#stat-groups').textContent = nf.format(state.groups.length);
    $('#stat-links').textContent = nf.format(countLinks());
    renderIndex(railItems);
    revealAll();
  }

  /* ---------- reveal (first paint only) ---------- */
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.08 })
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
    if (meta) meta.content = t === 'dark' ? '#0b1018' : '#eaf4fb';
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
    toast('Backup file is downloading');
  }
  function parseBookmarksHtml(text) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const map = new Map();
    $$('a[href]', doc).forEach((a) => {
      let name = 'Imported links';
      let dl = a.closest('dl');
      while (dl) {
        const p = dl.previousElementSibling;
        if (p && p.tagName === 'H3') { name = p.textContent.trim() || name; break; }
        dl = dl.parentElement ? dl.parentElement.closest('dl') : null;
      }
      if (!map.has(name)) map.set(name, []);
      map.get(name).push({ title: a.textContent.trim(), url: a.getAttribute('href') });
    });
    return clean({ groups: Array.from(map, ([name, links]) => ({ name, links })) }).groups;
  }
  /* merge incoming groups into base (groups by name, links by URL). Never removes anything. */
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
      commit();
      toast(`Import finished: ${plural(res.addedLinks, 'new link', 'new links')}, ${plural(res.addedGroups, 'new group', 'new groups')}`);
    } catch (e) {
      toast('Could not read that file. Choose a JSON backup or a bookmarks HTML file.');
    }
  }
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importFile(f);
    e.target.value = '';
  });
  $('#export-btn').addEventListener('click', exportJson);

  /* ---------- app menu (gear icon) ---------- */
  const menuBtn = $('#open-settings');
  const menuEl = $('#app-menu');
  function openAppMenu() {
    closeMenu();
    menuEl.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
    const first = menuEl.querySelector('.mrow:not([hidden])');
    if (first) first.focus({ preventScroll: true });
  }
  function closeAppMenu(focusBack) {
    if (menuEl.hidden) return;
    menuEl.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
    if (focusBack) menuBtn.focus();
  }
  menuBtn.addEventListener('click', () => (menuEl.hidden ? openAppMenu() : closeAppMenu()));
  document.addEventListener('click', (e) => {
    if (!menuEl.hidden && !menuEl.contains(e.target) && !menuBtn.contains(e.target)) closeAppMenu();
  });
  menuEl.addEventListener('click', (e) => {
    const b = e.target.closest('.mrow');
    if (b && !('keep' in b.dataset)) closeAppMenu();
  });
  menuEl.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = $$('.mrow:not([hidden])', menuEl);
    const i = rows.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    rows[(i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length].focus();
  });

  const paintFav = () => $('#mi-fav').setAttribute('aria-pressed', String(showFav));
  $('#mi-fav').addEventListener('click', () => {
    showFav = !showFav;
    try { localStorage.setItem(FAV_KEY, showFav ? '1' : '0'); } catch (err) { /* ignore */ }
    paintFav();
    render();
  });
  $('#wipe-btn').addEventListener('click', () => {
    const snap = JSON.stringify(state);
    askConfirm('Delete all data?', 'Every group and link will be deleted. If you are signed in, they are deleted from the cloud too. Export a backup first if you are unsure.', 'Delete everything', () => {
      state = { groups: [] };
      commit();
      toast('All data deleted', 'Undo', () => { state = clean(JSON.parse(snap)); commit(); });
    });
  });

  /* ---------- my saved links (js/seed.js) ---------- */
  const seed = Array.isArray(window.LV_SEED) ? window.LV_SEED : [];
  const seedCount = seed.reduce((n, g) => n + g.links.length, 0);
  function loadSeed() {
    const incoming = seed.map((g) => ({ name: g.name, links: g.links.map(([title, url]) => ({ title, url })) }));
    const res = mergeGroups(state.groups, incoming);
    state.groups = res.groups;
    commit();
    toast(res.addedLinks || res.addedGroups
      ? `Added ${plural(res.addedLinks, 'link', 'links')} in ${plural(res.addedGroups, 'new group', 'new groups')}`
      : 'Everything from your saved list is already here');
  }
  ['#load-starter', '#seed-btn'].forEach((sel2) => {
    const b = $(sel2);
    if (!b) return;
    if (!seed.length) { b.hidden = true; return; }
    b.addEventListener('click', loadSeed);
  });
  $$('[data-seed-count]').forEach((n) => { n.textContent = nf.format(seedCount); });

  /* ---------- top bar wiring ---------- */
  $('#add-link').addEventListener('click', () => openLink({}));
  $('#add-group').addEventListener('click', () => openGroup());
  $('#empty-add-group').addEventListener('click', () => openGroup());
  $('#search').addEventListener('input', (e) => { query = e.target.value; render(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeMenu(); closeAppMenu(true); }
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
  paintFav();
  render();
})();
