// Firebase setup: the only place that holds the config.
// The web apiKey is not a secret. Real protection = firestore.rules (publish it in the Firebase console).
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAlKMdH723Uhm5MHzzRJCzooqQkCt5Dafs",
  authDomain: "link-vult-70fc4.firebaseapp.com",
  projectId: "link-vult-70fc4",
  storageBucket: "link-vult-70fc4.firebasestorage.app",
  messagingSenderId: "207931601935",
  appId: "1:207931601935:web:3288b0a15f4dced4d95f7a",
  measurementId: "G-V81QDQLQJD"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// offline cache so the app keeps working without internet and syncs later
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
