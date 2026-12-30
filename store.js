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

  const PHOTOS = 'baby-photos';
  const readPhotos = () => JSON.parse(localStorage.getItem(PHOTOS) || '{}');
  let photoListener;
  const writePhotos = (all) => {
    localStorage.setItem(PHOTOS, JSON.stringify(all));
    photoListener?.();
  };
  return {
    watchPhotos(count, cb) {
      photoListener = () => cb(Object.values(readPhotos()).sort((a, b) => b.day.localeCompare(a.day)).slice(0, count));
      photoListener();
      return () => (photoListener = null);
    },
    async hasPhoto(day) {
      return !!readPhotos()[day];
    },
    async savePhoto(day, data) {
      writePhotos({ ...readPhotos(), [day]: { day, data } });
    },
    removePhoto(day) {
      const all = readPhotos();
      delete all[day];
      writePhotos(all);
    },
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
  // Photos have their own collection so the main list stays small.
  const photos = fs.collection(db, 'families', familyCode, 'photos');
  const report = (err) => alert(`Photo sync error: ${err.code}`);
  return {
    watchPhotos(count, cb) {
      const newest = fs.query(photos, fs.orderBy('day', 'desc'), fs.limit(count));
      return fs.onSnapshot(newest, (snap) => cb(snap.docs.map((d) => d.data())), report);
    },
    async hasPhoto(day) {
      // Offline and not cached counts as "no photo".
      return fs.getDoc(fs.doc(photos, day)).then((d) => d.exists(), () => false);
    },
    async savePhoto(day, data) {
      fs.setDoc(fs.doc(photos, day), { day, data }).catch(report);
    },
    removePhoto(day) {
      fs.deleteDoc(fs.doc(photos, day)).catch(report);
    },
    // Not awaited: offline writes are queued by Firestore and sent later.
    save(item) {
      fs.setDoc(fs.doc(items, item.id), item).catch((err) => onStatus(`Sync error: ${err.code}`));
    },
  };
}
