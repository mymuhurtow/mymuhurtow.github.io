/* cloud.js: Google sign-in + Firestore sync for Link Vault
 * Data path: users/{uid}/groups/{groupId} = { name, order, color, links[], updatedAt }
 * main.js stays the source for the UI; this file mirrors changes to the cloud and applies remote changes.
 * User text is never put into innerHTML here (textContent only).
 */
import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  collection, doc, onSnapshot, writeBatch, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const LV = window.LinkVault;
const $ = (s) => document.querySelector(s);
if (!LV) { console.error('LinkVault bridge missing'); }
if (LV) LV.cloudReady = true;   // tells main.js the sign-in code loaded

const ui = {
  out: $('#acct-out'), inn: $('#acct-in'), name: $('#acct-name'), status: $('#sync-status'),
  chip: $('#sync-chip'), chipText: $('#sync-chip-text')
};
const setStatus = (t) => { ui.status.textContent = t; ui.chipText.textContent = t; };

let user = null, unsub = null, timer = 0;
let synced = new Map();            // groupId -> signature of what the cloud already has
const sig = (g, i) => JSON.stringify([g.name, g.color || 'blue', i, g.links.map((l) => [l.id, l.title, l.url])]);

function explain(e) {
  const c = (e && e.code) || '';
  if (c === 'auth/unauthorized-domain') return 'This domain is not authorized in Firebase. Add it under Authentication > Settings > Authorized domains.';
  if (c === 'auth/operation-not-allowed') return 'Google sign-in is not enabled in Firebase yet.';
  if (c === 'permission-denied') return 'Permission denied. Publish firestore.rules in the Firebase console.';
  if (c === 'auth/network-request-failed') return 'No internet connection.';
  return 'Sign-in failed' + (c ? ' (' + c + ')' : '') + '. Please try again.';
}

/* ---------- sign in / out ---------- */
async function signIn() {
  if (location.protocol === 'file:') { LV.toast('To sign in, open the app from an https site or http://localhost.'); return; }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      try { await signInWithRedirect(auth, provider); return; } catch (e2) { e = e2; }
    }
    LV.toast(explain(e));
  }
}
document.querySelectorAll('[data-signin]').forEach((b) => b.addEventListener('click', signIn));
$('#signout-btn').addEventListener('click', async () => {
  try { await signOut(auth); } catch (e) { LV.toast(explain(e)); }
});
getRedirectResult(auth).catch((e) => LV.toast(explain(e)));

/* ---------- push local changes to the cloud ---------- */
function schedule() {
  if (!user) return;
  setStatus('Syncing…');
  clearTimeout(timer);
  timer = setTimeout(push, 700);
}
async function push() {
  timer = 0;
  if (!user) return;
  const col = collection(db, 'users', user.uid, 'groups');
  const groups = LV.getGroups();
  const ops = [];
  const ids = new Set();
  groups.forEach((g, i) => {
    ids.add(g.id);
    const s = sig(g, i);
    if (synced.get(g.id) !== s) {
      ops.push((b) => b.set(doc(col, g.id), {
        name: g.name, order: i, color: g.color || 'blue', collapsed: false,
        links: g.links.map((l) => ({ id: l.id, title: l.title, url: l.url })),
        updatedAt: serverTimestamp()
      }));
      synced.set(g.id, s);
    }
  });
  Array.from(synced.keys()).forEach((id) => {
    if (!ids.has(id)) { ops.push((b) => b.delete(doc(col, id))); synced.delete(id); }
  });
  if (!ops.length) { setStatus('Sync is on'); return; }
  try {
    for (let i = 0; i < ops.length; i += 400) {
      const b = writeBatch(db);
      ops.slice(i, i + 400).forEach((f) => f(b));
      await b.commit();
    }
    setStatus('Synced across your devices');
  } catch (e) {
    synced.clear();                       // retry everything next time
    setStatus('Sync failed');
    LV.toast(explain(e));
  }
}
LV.onChange(schedule);

/* ---------- apply cloud changes locally ---------- */
function startListening() {
  const col = collection(db, 'users', user.uid, 'groups');
  const flag = 'linkvault:merged:' + user.uid;
  unsub = onSnapshot(query(col, orderBy('order')), (snap) => {
    if (snap.metadata.hasPendingWrites || timer) return;      // our own edits are still on the way
    const remote = snap.docs.map((d) => {
      const x = d.data();
      return { id: d.id, name: String(x.name || ''), color: String(x.color || 'blue'), collapsed: false, links: Array.isArray(x.links) ? x.links : [] };
    });
    synced = new Map(remote.map((g, i) => [g.id, sig(g, i)]));

    let first = false;
    try { first = !localStorage.getItem(flag); } catch (e) { first = false; }
    if (first) {
      // first sign-in on this browser: merge what is already here into the cloud, never lose anything
      const res = LV.mergeGroups(remote, LV.getGroups());
      try { localStorage.setItem(flag, '1'); } catch (e) { /* ignore */ }
      LV.setGroups(res.groups);
      if (res.addedLinks || res.addedGroups) LV.toast('Links from this device were added to your cloud list');
      schedule();
      return;
    }
    const local = LV.getGroups();
    const same = local.length === remote.length && remote.every((g, i) => sig(g, i) === sig(local[i], i));
    if (!same) LV.setGroups(remote);
    setStatus(snap.metadata.fromCache ? 'Offline. Changes sync when you are back online' : 'Synced across your devices');
  }, (e) => { setStatus('Sync failed'); LV.toast(explain(e)); });
}

/* ---------- auth state ---------- */
onAuthStateChanged(auth, (u) => {
  const was = user;
  user = u;
  if (unsub) { unsub(); unsub = null; }
  clearTimeout(timer); timer = 0;
  synced = new Map();
  ui.out.hidden = !!u;
  ui.inn.hidden = !u;
  ui.chip.dataset.state = u ? 'on' : 'off';
  if (u) {
    ui.name.textContent = u.displayName ? `${u.displayName} (${u.email || ''})` : (u.email || 'Signed in');
    setStatus('Syncing…');
    startListening();
  } else {
    setStatus('Sync is off. Data stays on this device');
    if (was) { LV.setGroups([]); LV.toast('Signed out. Your data is safe in the cloud.'); }
  }
});
