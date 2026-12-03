const DB_NAME = "pixelator_transfer_db";
const STORE_NAME = "transfer";
const KEY = "video";

function openPendingDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function sendVideoToEditor(file: File): Promise<void> {
  const db = await openPendingDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(file, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function receiveVideoForEditor(): Promise<File | null> {
  const db = await openPendingDB();
  const file = await new Promise<File | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(KEY);
    getReq.onsuccess = () => {
      const result = (getReq.result as File | undefined) ?? null;
      if (result) store.delete(KEY);
      resolve(result);
    };
    getReq.onerror = () => reject(getReq.error);
  });
  db.close();
  return file;
}
