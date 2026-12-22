/* Link Vault: main.js (Finder style)
 * Folders (groups) live in the sidebar and as icons; links open from list or icon view.
 * Data is kept in localStorage; cloud.js mirrors it to Firestore after Google sign-in.
 * Everything a user types is inserted with textContent (never innerHTML).
 */
(() => {
  'use strict';

  const KEY = 'linkvault:v1';
  const FAV_KEY = 'linkvault:favicons';
  const SIDE_KEY = 'linkvault:sidebar';
  const VIEW_KEY = 'linkvault:view';
  const COLORS = [['blue', 'Blue'], ['purple', 'Purple'], ['red', 'Red'], ['orange', 'Orange'], ['yellow', 'Yellow'], ['green', 'Green'], ['gray', 'Gray']];
  const isColor = (c) => COLORS.some((x) => x[0] === c);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const nf = new Intl.NumberFormat('en-US');
  const plural = (n, one, many) => `${nf.format(n)} ${n === 1 ? one : many}`;
  const isMobile = () => matchMedia('(max-width:759px)').matches;

  /* ---------- icons (static markup only) ---------- */
  const PATHS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L18 10l-4-4L4 16v4zM13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    gear: '<path d="M10.3 5.1 L10.6 2.6 L13.4 2.6 L13.7 5.1 L15.7 5.9 L17.7 4.4 L19.6 6.3 L18.1 8.3 L18.9 10.3 L21.4 10.6 L21.4 13.4 L18.9 13.7 L18.1 15.7 L19.6 17.7 L17.7 19.6 L15.7 18.1 L13.7 18.9 L13.4 21.4 L10.6 21.4 L10.3 18.9 L8.3 18.1 L6.3 19.6 L4.4 17.7 L5.9 15.7 L5.1 13.7 L2.6 13.4 L2.6 10.6 L5.1 10.3 L5.9 8.3 L4.4 6.3 L6.3 4.4 L8.3 5.9Z"/><circle cx="12" cy="12" r="3"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
    login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5L20 15M20 20v-5h-5"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    fwd: '<path d="M9 5l7 7-7 7"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    layers: '<path d="M3 9l9-5 9 5-9 5-9-5zM3 14l9 5 9-5"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'
  };
  function icon(name) {
    const s = document.createElement('span');
    s.className = 'ico';
    s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (PATHS[name] || '') + '</svg>';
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
  function folderIco(color, size) {
    const s = h('span', { class: 'fico', 'data-color': isColor(color) ? color : 'blue', style: '--s:' + size + 'px', 'aria-hidden': 'true' });
    s.innerHTML = '<svg viewBox="0 0 80 64" focusable="false"><use href="#i-folder"/></svg>';
    return s;
  }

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
  let cur = null;                 // open folder id, or null for "All Folders"
  let hist = [null], hpos = 0;
  let query = '';
  let showFav = true;
  let sideOn = true;
  let view = 'list';              // 'list' | 'icons'

  function clean(d) {
    const groups = (d && Array.isArray(d.groups) ? d.groups : []).filter((g) => g && typeof g === 'object').map((g) => ({
      id: String(g.id || uid()),
      name: String(g.name || 'Untitled folder').trim().slice(0, 80) || 'Untitled folder',
      color: isColor(g.color) ? g.color : 'blue',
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
    try {
      showFav = localStorage.getItem(FAV_KEY) !== '0';
      sideOn = localStorage.getItem(SIDE_KEY) !== '0';
      view = localStorage.getItem(VIEW_KEY) === 'icons' ? 'icons' : 'list';
    } catch (e) { /* ignore */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('Could not save. Browser storage may be full or turned off.'); }
  }
  const listeners = [];
  function commit() { save(); render(); listeners.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } }); }
  const findGroup = (id) => state.groups.find((g) => g.id === id);
  const countLinks = () => state.groups.reduce((n, g) => n + g.links.length, 0);
  const pref = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(msg, actionLabel, action) {
    const t = $('#toast');
    t.replaceChildren(h('span', { text: msg }));
    if (actionLabel && action) t.append(h('button', { type: 'button', text: actionLabel, onclick: () => { action(); t.hidden = true; } }));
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

  /* ---------- popovers (context menus) ---------- */
  let pop = null;
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  function openPop(items, x, y, alignRight) {
    closePop(); closeAppMenu();
    const el = h('div', { class: 'pop', role: 'menu' }, items.map((it) => it === '-' ? h('hr') :
      h('button', { type: 'button', role: 'menuitem', class: 'pi' + (it.danger ? ' danger' : ''), disabled: !!it.disabled, onclick: () => { closePop(); it.fn(); } },
        it.icon ? icon(it.icon) : h('span', { class: 'ico' }), h('span', { text: it.label }))));
    document.body.append(el);
    const r = el.getBoundingClientRect();
    let left = alignRight ? x - r.width : x;
    left = Math.max(8, Math.min(left, innerWidth - r.width - 8));
    let top = y;
    if (top + r.height > innerHeight - 8) top = Math.max(8, innerHeight - r.height - 8);
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    pop = el;
    const first = el.querySelector('button:not([disabled])');
    if (first && !(isMobile() === false && x && !alignRight)) first.focus({ preventScroll: true });
  }
  function popFrom(btn, items) {
    const r = btn.getBoundingClientRect();
    openPop(items, r.right, r.bottom + 6, true);
  }
  document.addEventListener('pointerdown', (e) => { if (pop && !pop.contains(e.target)) closePop(); }, true);
  addEventListener('resize', () => { closePop(); closeAppMenu(); });
  $('#main').addEventListener('scroll', closePop, { passive: true });

  const folderItems = (g) => {
    const i = state.groups.indexOf(g);
    return [
      { label: 'Open', icon: 'folder', fn: () => go(g.id) },
      { label: 'New link here…', icon: 'plus', fn: () => openLink({ gid: g.id }) },
      '-',
      { label: 'Rename or change color…', icon: 'edit', fn: () => openGroup(g.id) },
      { label: 'Move earlier', icon: 'up', disabled: i <= 0, fn: () => moveGroup(g.id, -1) },
      { label: 'Move later', icon: 'down', disabled: i >= state.groups.length - 1, fn: () => moveGroup(g.id, 1) },
      '-',
      { label: 'Delete folder', icon: 'trash', danger: true, fn: () => deleteGroup(g.id) }
    ];
  };
  const linkItems = (g, l) => [
    { label: 'Open in new tab', icon: 'external', fn: () => window.open(l.url, '_blank', 'noopener,noreferrer') },
    { label: 'Copy link', icon: 'copy', fn: () => copyText(l.url) },
    { label: 'Edit or move…', icon: 'edit', fn: () => openLink({ gid: g.id, lid: l.id }) },
    '-',
    { label: 'Delete', icon: 'trash', danger: true, fn: () => deleteLink(g.id, l.id) }
  ];
  const ctx = (el, items) => el.addEventListener('contextmenu', (e) => { e.preventDefault(); openPop(items(), e.clientX, e.clientY); });
  const moreBtn = (items, cls = 'more') => {
    const b = h('button', { type: 'button', class: cls, 'aria-label': 'More actions', 'aria-haspopup': 'menu', title: 'More' });
    b.append(icon('more'));
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); popFrom(b, items()); });
    return b;
  };

  /* ---------- link dialog ---------- */
  const ld = $('#link-dialog');
  const sel = $('#lf-group');
  let editing = null;
  const syncNew = () => { $('#lf-new-wrap').hidden = sel.value !== '__new'; };
  sel.addEventListener('change', () => { syncNew(); if (sel.value === '__new') $('#lf-newgroup').focus(); });

  function openLink(opts = {}) {
    closePop();
    const { gid = cur, lid = null } = opts;
    sel.replaceChildren();
    state.groups.forEach((g) => sel.append(h('option', { value: g.id, text: g.name })));
    sel.append(h('option', { value: '__new', text: '+ New folder…' }));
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
      if (!name) { err.textContent = 'Give the new folder a name.'; return; }
      target = state.groups.find((g) => g.name.toLowerCase() === name.toLowerCase());
      if (!target) { target = { id: uid(), name: name.slice(0, 80), color: 'blue', collapsed: false, links: [] }; state.groups.push(target); }
    } else {
      target = findGroup(sel.value);
    }
    if (!target) { err.textContent = 'That folder no longer exists.'; return; }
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
      if (target.links.some((x) => x.url === url)) { err.textContent = 'This link is already in that folder.'; return; }
      target.links.push({ id: uid(), title, url });
    }
    ld.close();
    commit();
    toast(wasEditing ? 'Link updated' : `Saved to “${target.name}”`);
  });

  /* ---------- folder dialog ---------- */
  const gd = $('#group-dialog');
  let renamingId = null, pickedColor = 'blue';
  function paintSwatches() {
    const box = $('#gf-colors');
    box.replaceChildren();
    COLORS.forEach(([c, label]) => box.append(h('button', {
      type: 'button', class: 'swatch', role: 'radio', 'data-color': c, 'aria-label': label, title: label,
      'aria-checked': String(c === pickedColor), onclick: () => { pickedColor = c; paintSwatches(); }
    })));
  }
  function openGroup(id = null) {
    closePop();
    renamingId = id;
    const g = id ? findGroup(id) : null;
    pickedColor = g ? g.color : 'blue';
    $('#group-dialog-title').textContent = g ? 'Rename folder' : 'New folder';
    $('#gf-name').value = g ? g.name : '';
    $('#gf-error').textContent = '';
    paintSwatches();
    gd.showModal();
    $('#gf-name').focus();
    $('#gf-name').select();
  }
  $('#group-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#gf-name').value.trim().slice(0, 80);
    if (!name) { $('#gf-error').textContent = 'Give the folder a name.'; return; }
    const dup = state.groups.find((g) => g.name.toLowerCase() === name.toLowerCase() && g.id !== renamingId);
    if (dup) { $('#gf-error').textContent = 'A folder with this name already exists.'; return; }
    let created = null;
    if (renamingId) { const g = findGroup(renamingId); g.name = name; g.color = pickedColor; }
    else { created = { id: uid(), name, color: pickedColor, collapsed: false, links: [] }; state.groups.push(created); }
    gd.close();
    commit();
    if (created) go(created.id);
    toast(created ? 'Folder created' : 'Folder updated');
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
    askConfirm('Delete this folder?', `“${g.name}” and its ${plural(g.links.length, 'link', 'links')} will be deleted.`, 'Delete folder', () => {
      state.groups = state.groups.filter((x) => x.id !== id);
      if (cur === id) go(null);
      commit();
      toast('Folder deleted', 'Undo', () => { state = clean(JSON.parse(snap)); commit(); });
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
  function moveLink(sg, sl, tg) {
    if (sg === tg) return;
    const a = findGroup(sg), b = findGroup(tg);
    const l = a && a.links.find((x) => x.id === sl);
    if (!b || !l) return;
    if (b.links.some((x) => x.url === l.url)) { toast(`That link is already in “${b.name}”`); return; }
    a.links = a.links.filter((x) => x !== l);
    b.links.push(l);
    commit();
    toast(`Moved to “${b.name}”`);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Link copied'); }
    catch (e) { toast('Could not copy the link'); }
  }

  /* drag a link onto a folder */
  function dragLink(el, g, l) {
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/x-lv', g.id + '|' + l.id);
      e.dataTransfer.effectAllowed = 'move';
    });
  }
  function dropTarget(el, gid) {
    el.addEventListener('dragover', (e) => {
      if (Array.from(e.dataTransfer.types).includes('text/x-lv')) { e.preventDefault(); el.classList.add('drop'); }
    });
    el.addEventListener('dragleave', () => el.classList.remove('drop'));
    el.addEventListener('drop', (e) => {
      e.preventDefault(); el.classList.remove('drop');
      const [sg, sl] = (e.dataTransfer.getData('text/x-lv') || '').split('|');
      moveLink(sg, sl, gid);
    });
  }

  /* ---------- navigation ---------- */
  function go(id, push = true) {
    if (id && !findGroup(id)) id = null;
    if (push && hist[hpos] !== id) { hist = hist.slice(0, hpos + 1); hist.push(id); hpos = hist.length - 1; }
    cur = id;
    if (isMobile()) $('#window').classList.remove('side-open');
    render();
    $('#main').scrollTop = 0;
  }
  const histGo = (d) => {
    const n = hpos + d;
    if (n < 0 || n >= hist.length) return;
    hpos = n;
    go(hist[hpos], false);
  };
  $('#nav-back').addEventListener('click', () => histGo(-1));
  $('#nav-fwd').addEventListener('click', () => histGo(1));

  /* ---------- render pieces ---------- */
  function favEl(l, size, extra = '') {
    const letter = (l.title || hostOf(l.url) || '?').trim().charAt(0).toUpperCase() || '?';
    const box = h('span', { class: 'fav ' + extra, 'aria-hidden': 'true', style: '--fs:' + size + 'px' }, h('span', { class: 'lt', text: letter }));
    if (showFav && /^https?:/i.test(l.url)) {
      const img = h('img', {
        alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer',
        src: 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(hostOf(l.url))
      });
      img.addEventListener('error', () => img.remove());
      box.append(img);
    }
    return box;
  }

  function renderSide() {
    const home = $('#side-home');
    home.replaceChildren(h('li', {}, h('button', {
      type: 'button', class: 'side-row', 'aria-current': cur === null ? 'page' : false, onclick: () => go(null)
    }, icon('layers'), h('span', { class: 't', text: 'All Folders' }), h('span', { class: 'n', text: nf.format(state.groups.length) }))));
    const ul = $('#side-folders');
    ul.replaceChildren();
    state.groups.forEach((g) => {
      const b = h('button', { type: 'button', class: 'side-row', 'aria-current': cur === g.id ? 'page' : false, onclick: () => go(g.id) },
        folderIco(g.color, 22), h('span', { class: 't', text: g.name }), h('span', { class: 'n', text: nf.format(g.links.length) }));
      ctx(b, () => folderItems(g));
      dropTarget(b, g.id);
      ul.append(h('li', {}, b));
    });
  }

  function emptyState() {
    return h('div', { class: 'empty' },
      folderIco('blue', 110),
      h('h2', { text: 'No folders yet' }),
      h('p', { text: 'Make a folder such as Courses, Jobs or Tools, then add links inside it. You can also import links you already have and choose exactly which ones to keep.' }),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => openGroup(), text: 'New folder' }),
        h('button', { type: 'button', class: 'btn', onclick: () => $('#import-file').click(), text: 'Import links…' })));
  }
  function folderCell(g) {
    const tile = h('button', { type: 'button', class: 'tile', onclick: () => go(g.id) },
      folderIco(g.color, 76), h('span', { class: 'tn', text: g.name }), h('span', { class: 'ts', text: plural(g.links.length, 'item', 'items') }));
    ctx(tile, () => folderItems(g));
    dropTarget(tile, g.id);
    return h('div', { class: 'cell' }, tile, moreBtn(() => folderItems(g)));
  }
  function linkCell(g, l) {
    const a = h('a', { class: 'tile', href: l.url, target: '_blank', rel: 'noopener noreferrer', title: l.url },
      favEl(l, 56, 'favt'), h('span', { class: 'tn', text: l.title || hostOf(l.url) }));
    ctx(a, () => linkItems(g, l));
    dragLink(a, g, l);
    return h('div', { class: 'cell' }, a, moreBtn(() => linkItems(g, l)));
  }
  function listHead(withFolder) {
    return h('div', { class: 'lhead' },
      h('div', { class: 'lcols' }, h('span', { class: 'hn', text: 'Name' }), h('span', { class: 'hh', text: 'Website' })),
      withFolder ? h('span', { class: 'hf', text: 'Folder' }) : null, h('span', { class: 'hm' }));
  }
  function listRow(g, l, withFolder) {
    const a = h('a', { class: 'lmain', href: l.url, target: '_blank', rel: 'noopener noreferrer', title: l.url },
      h('span', { class: 'ln' }, favEl(l, 20), h('span', { class: 't', text: l.title || hostOf(l.url) })),
      h('span', { class: 'lh', text: hostOf(l.url) }));
    const row = h('div', { class: 'lrow', role: 'listitem' }, a,
      withFolder ? h('button', { type: 'button', class: 'lf', onclick: () => go(g.id) }, folderIco(g.color, 18), h('span', { class: 't', text: g.name })) : null,
      moreBtn(() => linkItems(g, l)));
    ctx(row, () => linkItems(g, l));
    dragLink(a, g, l);
    return row;
  }
  const addRow = (label, fn) => h('button', { type: 'button', class: 'lrow add', onclick: fn }, icon('plus'), label);

  function renderHome(box) {
    const grid = h('div', { class: 'fgrid' });
    state.groups.forEach((g) => grid.append(folderCell(g)));
    grid.append(h('div', { class: 'cell' }, h('button', { type: 'button', class: 'tile add', onclick: () => openGroup() },
      h('span', { class: 'plus' }, icon('plus')), h('span', { class: 'tn', text: 'New folder' }))));
    box.append(grid);
  }
  function renderFolder(box, g) {
    if (!g.links.length) {
      box.append(h('div', { class: 'empty' }, folderIco(g.color, 96), h('h2', { text: 'This folder is empty' }),
        h('p', { text: 'Add a link, or drag one here from another folder.' }),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => openLink({ gid: g.id }), text: 'Add a link' }))));
      return;
    }
    if (view === 'icons') {
      const grid = h('div', { class: 'igrid' });
      g.links.forEach((l) => grid.append(linkCell(g, l)));
      grid.append(h('div', { class: 'cell' }, h('button', { type: 'button', class: 'tile add', onclick: () => openLink({ gid: g.id }) },
        h('span', { class: 'plus' }, icon('plus')), h('span', { class: 'tn', text: 'Add link' }))));
      box.append(grid);
    } else {
      const list = h('div', { class: 'list', role: 'list' });
      g.links.forEach((l) => list.append(listRow(g, l, false)));
      list.append(addRow('Add link', () => openLink({ gid: g.id })));
      box.append(listHead(false), list);
    }
  }
  function renderSearch(box, q) {
    const folders = [], rows = [];
    state.groups.forEach((g) => {
      const nameHit = g.name.toLowerCase().includes(q);
      if (nameHit) folders.push(g);
      (nameHit ? g.links : g.links.filter((l) => (l.title + ' ' + l.url).toLowerCase().includes(q))).forEach((l) => rows.push([g, l]));
    });
    if (!folders.length && !rows.length) {
      box.append(h('div', { class: 'empty' }, folderIco('gray', 80), h('h2', { text: 'No results' }), h('p', { text: 'Nothing matches “' + query.trim() + '”.' })));
      return;
    }
    if (folders.length) {
      box.append(h('p', { class: 'sec-head', text: 'Folders' }));
      const grid = h('div', { class: 'fgrid' });
      folders.forEach((g) => grid.append(folderCell(g)));
      box.append(grid);
    }
    if (rows.length) {
      box.append(h('p', { class: 'sec-head', text: `Links (${nf.format(rows.length)})` }), listHead(true));
      const list = h('div', { class: 'list', role: 'list' });
      rows.slice(0, 300).forEach(([g, l]) => list.append(listRow(g, l, true)));
      if (rows.length > 300) list.append(h('p', { class: 'sec-head', text: `Showing the first 300 of ${nf.format(rows.length)}. Type more to narrow it down.` }));
      box.append(list);
    }
  }
  function renderContent() {
    const box = $('#view');
    box.replaceChildren();
    const q = query.trim().toLowerCase();
    if (q) { renderSearch(box, q); return; }
    if (!state.groups.length) { box.append(emptyState()); return; }
    if (cur === null) renderHome(box); else renderFolder(box, findGroup(cur));
  }
  function renderChrome() {
    const g = cur ? findGroup(cur) : null;
    const searching = query.trim().length > 0;
    $('#title').textContent = searching ? 'Search' : (g ? g.name : 'All Folders');
    document.title = (g && !searching ? g.name + ' | ' : '') + 'Omar Faruk | Link Vault';
    $('#seg').hidden = !(g && !searching);
    $('#view-icons').setAttribute('aria-pressed', String(view === 'icons'));
    $('#view-list').setAttribute('aria-pressed', String(view === 'list'));
    $('#nav-back').disabled = hpos <= 0;
    $('#nav-fwd').disabled = hpos >= hist.length - 1;
    const path = $('#path');
    path.replaceChildren(h('button', { type: 'button', class: 'crumb', 'aria-current': g ? false : 'page', onclick: () => go(null), text: 'Link Vault' }));
    if (g) path.append(h('span', { class: 'sep', 'aria-hidden': 'true', text: '›' }), h('span', { class: 'crumb', 'aria-current': 'page', text: g.name }));
    $('#count').textContent = g ? plural(g.links.length, 'item', 'items') : `${plural(state.groups.length, 'folder', 'folders')}, ${plural(countLinks(), 'link', 'links')}`;
  }
  function render() {
    closePop();
    if (cur && !findGroup(cur)) { cur = null; hist = [null]; hpos = 0; }
    renderSide();
    renderChrome();
    renderContent();
  }

  /* ---------- toolbar wiring ---------- */
  $('#view-icons').addEventListener('click', () => { view = 'icons'; pref(VIEW_KEY, view); render(); });
  $('#view-list').addEventListener('click', () => { view = 'list'; pref(VIEW_KEY, view); render(); });
  $('#add-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    popFrom($('#add-btn'), [
      { label: 'New link…', icon: 'plus', fn: () => openLink({ gid: cur }) },
      { label: 'New folder…', icon: 'folder', fn: () => openGroup() },
      '-',
      { label: 'Import links…', icon: 'upload', fn: () => $('#import-file').click() }
    ]);
  });
  $('#search').addEventListener('input', (e) => { query = e.target.value; render(); });

  function paintSide() {
    const w = $('#window');
    w.classList.toggle('side-off', !sideOn);
    const open = isMobile() ? w.classList.contains('side-open') : sideOn;
    $('#side-toggle').setAttribute('aria-pressed', String(open));
    $('#mi-side').setAttribute('aria-pressed', String(sideOn));
  }
  function toggleSide() {
    if (isMobile()) { $('#window').classList.toggle('side-open'); paintSide(); return; }
    sideOn = !sideOn;
    pref(SIDE_KEY, sideOn ? '1' : '0');
    paintSide();
  }
  $('#side-toggle').addEventListener('click', toggleSide);
  $('#mi-side').addEventListener('click', () => { sideOn = !sideOn; pref(SIDE_KEY, sideOn ? '1' : '0'); paintSide(); });
  $('#scrim').addEventListener('click', () => { $('#window').classList.remove('side-open'); paintSide(); });

  /* ---------- gear menu ---------- */
  const menuBtn = $('#open-settings');
  const menuEl = $('#app-menu');
  function placeMenu() {
    const r = menuBtn.getBoundingClientRect();
    menuEl.style.top = (r.bottom + 8) + 'px';
    menuEl.style.right = Math.max(8, innerWidth - r.right) + 'px';
    menuEl.style.maxHeight = Math.max(240, innerHeight - r.bottom - 20) + 'px';
  }
  function openAppMenu() {
    closePop();
    menuEl.hidden = false;
    placeMenu();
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
  $('#mi-fav').addEventListener('click', () => { showFav = !showFav; pref(FAV_KEY, showFav ? '1' : '0'); paintFav(); render(); });

  /* theme */
  function currentTheme() {
    return document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  function paintTheme() {
    const dark = currentTheme() === 'dark';
    $('#mi-dark').setAttribute('aria-pressed', String(dark));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#14162a' : '#dfe6f7';
  }
  $('#mi-dark').addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    pref('theme', next);
    paintTheme();
  });

  $('#wipe-btn').addEventListener('click', () => {
    const snap = JSON.stringify(state);
    askConfirm('Delete all data?', 'Every folder and link will be deleted. If you are signed in, they are deleted from the cloud too. Export a backup first if you are unsure.', 'Delete everything', () => {
      state = { groups: [] };
      go(null);
      commit();
      toast('All data deleted', 'Undo', () => { state = clean(JSON.parse(snap)); commit(); });
    });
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
  $('#export-btn').addEventListener('click', exportJson);
  $('#import-btn').addEventListener('click', () => $('#import-file').click());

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
  /* merge incoming groups into base (folders by name, links by URL). Never removes anything. */
  function mergeGroups(base, incoming) {
    const groups = clean({ groups: base }).groups;
    let addedLinks = 0, addedGroups = 0;
    clean({ groups: incoming }).groups.forEach((ig) => {
      let g = groups.find((x) => x.name.toLowerCase() === ig.name.toLowerCase());
      if (!g) { g = { id: uid(), name: ig.name, color: ig.color, collapsed: false, links: [] }; groups.push(g); addedGroups++; }
      ig.links.forEach((l) => {
        if (!g.links.some((x) => x.url === l.url)) { g.links.push({ id: uid(), title: l.title, url: l.url }); addedLinks++; }
      });
    });
    return { groups, addedLinks, addedGroups };
  }

  /* ---------- import picker: choose what to add ---------- */
  const pd = $('#pick-dialog');
  let pick = null;
  const PERSONAL = [
    /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i,
    /drive\.google\.com|docs\.google\.com|mail\.google\.com|myaccount\.google\.com/i,
    /facebook\.com\/(groups|arafat|profile)|m\.me\/|wa\.me\/|t\.me\/arafat|linktr\.ee\/|solo\.to\/|bento\.me\//i,
    /[?&](email|e-mail|mail|token|sonod_?id|session|key|uid|user)=/i,
    /@(gmail|yahoo|outlook|hotmail)\./i, /^mailto:/i,
    /dashboard|\/student|enrolled|my-drive|myinfo|\/people\.|\/login|signin|account\.|\/profile|\/channel_switcher|studio\.youtube|brandaccounts|\/verification\//i,
    /arafatthemaster|arafatthewriter|arafatahmed/i
  ];
  const looksPersonal = (l) => PERSONAL.some((re) => re.test(l.url)) || /\b(my |your channel|applicant|information)\b/i.test(l.title);

  function openPicker(groups, sourceName) {
    pick = groups.map((g) => ({
      name: g.name, color: g.color || 'blue', rendered: false,
      links: g.links.map((l) => { const flag = looksPersonal(l); return { title: l.title, url: l.url, flag, on: !flag }; })
    })).filter((g) => g.links.length);
    if (!pick.length) { toast('No links found in that file.'); return; }
    const total = pick.reduce((n, g) => n + g.links.length, 0);
    const flagged = pick.reduce((n, g) => n + g.links.filter((l) => l.flag).length, 0);
    $('#pick-sub').textContent = `${plural(total, 'link', 'links')} in ${plural(pick.length, 'folder', 'folders')} found in ${sourceName}. ` +
      (flagged ? `${plural(flagged, 'link looks', 'links look')} personal (account pages, private addresses, your own profiles), so ${flagged === 1 ? 'it is' : 'they are'} unticked. ` : '') +
      'Open a folder to tick or untick single links.';
    $('#pick-q').value = '';
    buildPicker();
    pd.showModal();
  }
  function groupCount(gi) { const g = pick[gi]; return g.links.filter((l) => l.on).length; }
  function syncPickGroup(gi) {
    const det = $(`#pick-list [data-gi="${gi}"]`);
    if (!det) return;
    const on = groupCount(gi), tot = pick[gi].links.length;
    const cb = $('summary input', det);
    cb.checked = on === tot; cb.indeterminate = on > 0 && on < tot;
    $('.ct', det).textContent = `${nf.format(on)} / ${nf.format(tot)}`;
  }
  function syncPickTotal() {
    const n = pick.reduce((s, g) => s + g.links.filter((l) => l.on).length, 0);
    const b = $('#pick-add');
    b.textContent = n ? `Add ${plural(n, 'link', 'links')}` : 'Add selected';
    b.disabled = n === 0;
  }
  function fillPickGroup(det, gi) {
    const box = h('div', { class: 'pk-links' });
    pick[gi].links.forEach((l, li) => {
      const cb = h('input', { type: 'checkbox', 'aria-label': 'Add ' + (l.title || l.url) });
      cb.checked = l.on;
      cb.addEventListener('change', () => { l.on = cb.checked; syncPickGroup(gi); syncPickTotal(); });
      box.append(h('label', { class: 'pk-link', 'data-q': (l.title + ' ' + l.url).toLowerCase(), 'data-li': li }, cb,
        h('span', { class: 't', text: l.title || hostOf(l.url), title: l.url }), h('small', { text: hostOf(l.url) }),
        l.flag ? h('span', { class: 'flag', text: 'Personal?' }) : null));
    });
    det.append(box);
    pick[gi].rendered = true;
  }
  function buildPicker() {
    const list = $('#pick-list');
    list.replaceChildren();
    pick.forEach((g, gi) => {
      const cb = h('input', { type: 'checkbox', 'aria-label': 'Add folder ' + g.name });
      cb.addEventListener('click', (e) => e.stopPropagation());
      cb.addEventListener('change', () => {
        g.links.forEach((l) => { l.on = cb.checked; });
        const det = cb.closest('details');
        $$('.pk-link input', det).forEach((i) => { i.checked = cb.checked; });
        syncPickGroup(gi); syncPickTotal();
      });
      const det = h('details', { class: 'pk-group', 'data-gi': gi, 'data-q': g.name.toLowerCase() },
        h('summary', {}, cb, folderIco(g.color, 22), h('span', { class: 'nm', text: g.name }), h('span', { class: 'ct' })));
      det.addEventListener('toggle', () => { if (det.open && !g.rendered) { fillPickGroup(det, gi); applyPickFilter(); } });
      list.append(det);
      syncPickGroup(gi);
    });
    syncPickTotal();
  }
  function applyPickFilter() {
    const term = $('#pick-q').value.trim().toLowerCase();
    $$('#pick-list .pk-group').forEach((det) => {
      const gi = Number(det.dataset.gi);
      const nameHit = !term || det.dataset.q.includes(term);
      const any = !term || nameHit || pick[gi].links.some((l) => (l.title + ' ' + l.url).toLowerCase().includes(term));
      det.hidden = !any;
      if (term && any && !pick[gi].rendered) fillPickGroup(det, gi);
      if (term && any && !nameHit) det.open = true;
      $$('.pk-link', det).forEach((lab) => { lab.hidden = !!term && !nameHit && !lab.dataset.q.includes(term); });
    });
  }
  const setAll = (fn) => {
    pick.forEach((g, gi) => {
      g.links.forEach((l) => { l.on = fn(l); });
      const det = $(`#pick-list [data-gi="${gi}"]`);
      if (det) $$('.pk-link', det).forEach((lab) => { lab.querySelector('input').checked = g.links[Number(lab.dataset.li)].on; });
      syncPickGroup(gi);
    });
    syncPickTotal();
  };
  $('#pick-q').addEventListener('input', applyPickFilter);
  $('#pick-all').addEventListener('click', () => setAll(() => true));
  $('#pick-none').addEventListener('click', () => setAll(() => false));
  $('#pick-clean').addEventListener('click', () => setAll((l) => !l.flag));
  $('#pick-add').addEventListener('click', () => {
    const chosen = pick.map((g) => ({ name: g.name, color: g.color, links: g.links.filter((l) => l.on).map((l) => ({ title: l.title, url: l.url })) })).filter((g) => g.links.length);
    const res = mergeGroups(state.groups, chosen);
    state.groups = res.groups;
    pd.close();
    pick = null;
    commit();
    toast(res.addedLinks || res.addedGroups
      ? `Added ${plural(res.addedLinks, 'link', 'links')} and ${plural(res.addedGroups, 'new folder', 'new folders')}`
      : 'Everything you chose is already here');
  });

  async function importFile(file) {
    try {
      const text = await file.text();
      const groups = (/\.json$/i.test(file.name) || text.trim().startsWith('{'))
        ? clean(JSON.parse(text)).groups
        : parseBookmarksHtml(text);
      openPicker(groups, file.name);
    } catch (e) {
      toast('Could not read that file. Choose a JSON backup or a bookmarks HTML file.');
    }
  }
  $('#import-file').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importFile(f);
    e.target.value = '';
  });

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closePop(); closeAppMenu(true); }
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
    toast,
    cloudReady: false
  };
  // if the sign-in module never loaded (for example the file was opened by double-click), say so instead of staying silent
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-signin]') || window.LinkVault.cloudReady) return;
    toast(location.protocol === 'file:'
      ? 'Sign-in does not work when the file is opened directly. Open the site from GitHub Pages or Netlify, or run it at http://localhost.'
      : 'Sign-in could not start. Check your internet connection and reload the page.');
  });

  /* ---------- init ---------- */
  $$('[data-icon]').forEach((n) => n.replaceChildren(icon(n.dataset.icon)));
  load();
  addEventListener('resize', paintSide);
  paintTheme();
  paintFav();
  paintSide();
  render();
})();
