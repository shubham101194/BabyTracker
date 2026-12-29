// One list of items ({id, type, ts, ...}), kept in Firestore or, if not configured, on this phone.
import config from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/12.6.0';
export const shared = !!config;

export async function openStore(familyCode, onChange, onStatus) {
  return shared ? firestoreStore(familyCode, onChange, onStatus) : localStore(onChange, onStatus);
}

function localStore(onChange, onStatus) {
  const KEY = 'baby-items';
  const read = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const emit = () => onChange(Object.values(read()));
  addEventListener('storage', emit);
  onStatus('This phone only');
  emit();
  return {
    save(item) {
      const all = read();
      all[item.id] = item;
      localStorage.setItem(KEY, JSON.stringify(all));
      emit();
    },
  };
}

async function firestoreStore(familyCode, onChange, onStatus) {
  const { initializeApp } = await import(`${SDK}/firebase-app.js`);
  const fs = await import(`${SDK}/firebase-firestore.js`);
  const db = fs.initializeFirestore(initializeApp(config), {
    localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
  });
  const items = fs.collection(db, 'families', familyCode, 'items');
  fs.onSnapshot(items, { includeMetadataChanges: true }, (snap) => {
    onStatus(snap.metadata.fromCache || snap.metadata.hasPendingWrites ? 'Waiting to sync' : 'Synced');
    onChange(snap.docs.map((d) => d.data()));
  }, (err) => onStatus(`Sync error: ${err.code}`));
  return {
    // Not awaited: offline writes are queued by Firestore and sent later.
    save(item) {
      fs.setDoc(fs.doc(items, item.id), item).catch((err) => onStatus(`Sync error: ${err.code}`));
    },
  };
}
