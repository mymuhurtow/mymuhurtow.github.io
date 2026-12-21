/* cloud.js: Google sign-in + Firestore sync for লিংক ভল্ট
 * Data path: users/{uid}/groups/{groupId} = { name, order, collapsed, links[], updatedAt }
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

const ui = {
  out: $('#acct-out'), inn: $('#acct-in'), name: $('#acct-name'), status: $('#sync-status'),
  chip: $('#sync-chip'), chipText: $('#sync-chip-text')
};
const setStatus = (t) => { ui.status.textContent = t; ui.chipText.textContent = t; };

let user = null, unsub = null, timer = 0;
let synced = new Map();            // groupId -> signature of what the cloud already has
const sig = (g, i) => JSON.stringify([g.name, !!g.collapsed, i, g.links.map((l) => [l.id, l.title, l.url])]);

function explain(e) {
  const c = (e && e.code) || '';
  if (c === 'auth/unauthorized-domain') return 'এই ডোমেইন Firebase-এ অনুমোদিত নয়। Authentication > Settings > Authorized domains-এ যোগ করুন।';
  if (c === 'auth/operation-not-allowed') return 'Firebase-এ Google সাইন-ইন চালু করা হয়নি।';
  if (c === 'permission-denied') return 'অনুমতি নেই। firestore.rules ফাইলটি Firebase-এ publish করুন।';
  if (c === 'auth/network-request-failed') return 'ইন্টারনেট সংযোগ নেই।';
  return 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।';
}

/* ---------- sign in / out ---------- */
async function signIn() {
  if (location.protocol === 'file:') { LV.toast('সাইন-ইন করতে https সাইট বা http://localhost-এ খুলুন।'); return; }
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
  setStatus('সিঙ্ক হচ্ছে…');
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
        name: g.name, order: i, collapsed: !!g.collapsed,
        links: g.links.map((l) => ({ id: l.id, title: l.title, url: l.url })),
        updatedAt: serverTimestamp()
      }));
      synced.set(g.id, s);
    }
  });
  Array.from(synced.keys()).forEach((id) => {
    if (!ids.has(id)) { ops.push((b) => b.delete(doc(col, id))); synced.delete(id); }
  });
  if (!ops.length) { setStatus('সিঙ্ক চালু আছে'); return; }
  try {
    for (let i = 0; i < ops.length; i += 400) {
      const b = writeBatch(db);
      ops.slice(i, i + 400).forEach((f) => f(b));
      await b.commit();
    }
    setStatus('সব ডিভাইসে সিঙ্ক হয়েছে');
  } catch (e) {
    synced.clear();                       // retry everything next time
    setStatus('সিঙ্ক করা যায়নি');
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
      return { id: d.id, name: String(x.name || ''), collapsed: !!x.collapsed, links: Array.isArray(x.links) ? x.links : [] };
    });
    synced = new Map(remote.map((g, i) => [g.id, sig(g, i)]));

    let first = false;
    try { first = !localStorage.getItem(flag); } catch (e) { first = false; }
    if (first) {
      // first sign-in on this browser: merge what is already here into the cloud, never lose anything
      const res = LV.mergeGroups(remote, LV.getGroups());
      try { localStorage.setItem(flag, '1'); } catch (e) { /* ignore */ }
      LV.setGroups(res.groups);
      if (res.addedLinks || res.addedGroups) LV.toast('এই ডিভাইসের লিংকগুলো ক্লাউডে যোগ করা হয়েছে');
      schedule();
      return;
    }
    const local = LV.getGroups();
    const same = local.length === remote.length && remote.every((g, i) => sig(g, i) === sig(local[i], i));
    if (!same) LV.setGroups(remote);
    setStatus(snap.metadata.fromCache ? 'অফলাইন, সংযোগ এলে সিঙ্ক হবে' : 'সব ডিভাইসে সিঙ্ক হয়েছে');
  }, (e) => { setStatus('সিঙ্ক করা যায়নি'); LV.toast(explain(e)); });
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
    ui.name.textContent = u.displayName ? `${u.displayName} (${u.email || ''})` : (u.email || 'সাইন-ইন করা আছে');
    setStatus('সিঙ্ক হচ্ছে…');
    startListening();
  } else {
    setStatus('সিঙ্ক বন্ধ, ডেটা শুধু এই ডিভাইসে');
    if (was) { LV.setGroups([]); LV.toast('সাইন আউট হয়েছে। আপনার ডেটা ক্লাউডে নিরাপদ আছে।'); }
  }
});
