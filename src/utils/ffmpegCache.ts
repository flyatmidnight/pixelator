const DB_NAME = "pixelator_ffmpeg_cache";
const DB_VERSION = 1;
const META_STORE = "meta";
const CHUNK_STORE = "chunks";
export const FFMPEG_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const FFMPEG_CHUNK_SIZE = 1024 * 1024; // 1 MB

export interface FFmpegCacheMeta {
  key: string;
  totalBytes: number;
  chunkSize: number;
  etag: string | null;
  completed: boolean;
  expiresAt: number;
}

interface FFmpegChunkRecord {
  id: string;
  key: string;
  index: number;
  data: ArrayBuffer | Blob;
}

interface FFmpegCacheState {
  progress: number;
  completed: boolean;
  meta: FFmpegCacheMeta | null;
  existingIndices: Set<number>;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openCacheDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(CHUNK_STORE)) {
        const store = db.createObjectStore(CHUNK_STORE, { keyPath: "id" });
        store.createIndex("key", "key", { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function runTx<T>(
  mode: IDBTransactionMode,
  stores: string[],
  fn: (tx: IDBTransaction, setResult: (v: T) => void) => void,
): Promise<T> {
  return openCacheDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(stores, mode);
        } catch (err) {
          dbPromise = null;
          reject(err);
          return;
        }
        let result: T | undefined;
        tx.oncomplete = () => resolve(result as T);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
        try {
          fn(tx, (v: T) => {
            result = v;
          });
        } catch (err) {
          reject(err);
        }
      }),
  );
}

export async function clearFFmpegCache(key: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    await runTx<void>("readwrite", [META_STORE, CHUNK_STORE], (tx) => {
      tx.objectStore(META_STORE).delete(key);
      const chunkStore = tx.objectStore(CHUNK_STORE);
      const req = chunkStore.index("key").getAllKeys(key);
      req.onsuccess = () => {
        for (const id of req.result) {
          chunkStore.delete(id);
        }
      };
    });
  } catch {
    /* ignore */
  }
}

export async function getFFmpegCacheState(
  key: string,
): Promise<FFmpegCacheState> {
  const empty: FFmpegCacheState = {
    progress: 0,
    completed: false,
    meta: null,
    existingIndices: new Set(),
  };
  if (typeof indexedDB === "undefined") return empty;

  try {
    const { meta, keys } = await runTx<{
      meta: FFmpegCacheMeta | undefined;
      keys: IDBValidKey[];
    }>("readonly", [META_STORE, CHUNK_STORE], (tx, setResult) => {
      let metaVal: FFmpegCacheMeta | undefined;
      let keysVal: IDBValidKey[] = [];
      const metaReq = tx.objectStore(META_STORE).get(key);
      metaReq.onsuccess = () => {
        metaVal = metaReq.result as FFmpegCacheMeta | undefined;
        setResult({ meta: metaVal, keys: keysVal });
      };
      const keysReq = tx.objectStore(CHUNK_STORE).index("key").getAllKeys(key);
      keysReq.onsuccess = () => {
        keysVal = keysReq.result;
        setResult({ meta: metaVal, keys: keysVal });
      };
    });

    if (!meta) return empty;
    if (Date.now() > meta.expiresAt) {
      await clearFFmpegCache(key);
      return empty;
    }

    const existingIndices = new Set<number>();
    const prefixLen = key.length + 1;
    for (const k of keys) {
      const idx = Number(String(k).slice(prefixLen));
      if (Number.isInteger(idx) && idx >= 0) existingIndices.add(idx);
    }

    const totalChunks = Math.max(
      1,
      Math.ceil(meta.totalBytes / meta.chunkSize),
    );
    const progress = meta.completed
      ? 100
      : Math.min(99, Math.round((existingIndices.size / totalChunks) * 100));

    return { progress, completed: meta.completed, meta, existingIndices };
  } catch {
    return empty;
  }
}

export async function saveFFmpegMeta(meta: FFmpegCacheMeta): Promise<void> {
  await runTx<void>("readwrite", [META_STORE], (tx) => {
    tx.objectStore(META_STORE).put(meta);
  });
}

export async function saveFFmpegChunk(
  key: string,
  index: number,
  data: ArrayBuffer,
): Promise<void> {
  await runTx<void>("readwrite", [CHUNK_STORE], (tx) => {
    const record: FFmpegChunkRecord = {
      id: `${key}_${index}`,
      key,
      index,
      data,
    };
    tx.objectStore(CHUNK_STORE).put(record);
  });
}

export async function compactFFmpegCache(
  key: string,
  mimeType: string,
): Promise<boolean> {
  try {
    const state = await getFFmpegCacheState(key);
    if (!state.meta) return false;

    const records = await runTx<FFmpegChunkRecord[]>(
      "readonly",
      [CHUNK_STORE],
      (tx, setResult) => {
        const req = tx.objectStore(CHUNK_STORE).index("key").getAll(key);
        req.onsuccess = () => setResult(req.result as FFmpegChunkRecord[]);
      },
    );

    const bundle = records.find((r) => r.index === -1);
    if (bundle) {
      const size =
        bundle.data instanceof Blob ? bundle.data.size : bundle.data.byteLength;
      return size === state.meta.totalBytes;
    }

    const parts = records
      .filter((r) => r.index >= 0)
      .sort((a, b) => a.index - b.index);
    const totalSize = parts.reduce(
      (sum, r) =>
        sum + (r.data instanceof Blob ? r.data.size : r.data.byteLength),
      0,
    );
    if (totalSize !== state.meta.totalBytes) {
      await clearFFmpegCache(key);
      return false;
    }

    const blob = new Blob(
      parts.map((r) => r.data),
      { type: mimeType },
    );
    const completedMeta: FFmpegCacheMeta = {
      ...state.meta,
      completed: true,
    };

    await runTx<void>("readwrite", [META_STORE, CHUNK_STORE], (tx) => {
      const metaStore = tx.objectStore(META_STORE);
      const chunkStore = tx.objectStore(CHUNK_STORE);
      const oldMetaReq = metaStore.getAllKeys();
      oldMetaReq.onsuccess = () => {
        for (const oldKey of oldMetaReq.result) {
          if (oldKey !== key) {
            metaStore.delete(oldKey);
            const oldChunksReq = chunkStore.index("key").getAllKeys(oldKey);
            oldChunksReq.onsuccess = () => {
              for (const id of oldChunksReq.result) {
                chunkStore.delete(id);
              }
            };
          }
        }
      };
      metaStore.put(completedMeta);
      for (const r of parts) {
        chunkStore.delete(r.id);
      }
      chunkStore.put({
        id: `${key}_bundle`,
        key,
        index: -1,
        data: blob,
      });
    });

    return true;
  } catch {
    return false;
  }
}

export async function assembleFFmpegBlob(
  key: string,
  mimeType: string,
): Promise<Blob | null> {
  try {
    const { meta, bundle } = await runTx<{
      meta: FFmpegCacheMeta | undefined;
      bundle: FFmpegChunkRecord | undefined;
    }>("readonly", [META_STORE, CHUNK_STORE], (tx, setResult) => {
      let metaVal: FFmpegCacheMeta | undefined;
      let bundleVal: FFmpegChunkRecord | undefined;
      const metaReq = tx.objectStore(META_STORE).get(key);
      metaReq.onsuccess = () => {
        metaVal = metaReq.result as FFmpegCacheMeta | undefined;
        setResult({ meta: metaVal, bundle: bundleVal });
      };
      const bundleReq = tx.objectStore(CHUNK_STORE).get(`${key}_bundle`);
      bundleReq.onsuccess = () => {
        bundleVal = bundleReq.result as FFmpegChunkRecord | undefined;
        setResult({ meta: metaVal, bundle: bundleVal });
      };
    });

    if (!meta) return null;
    if (Date.now() > meta.expiresAt) {
      await clearFFmpegCache(key);
      return null;
    }
    if (!meta.completed) return null;

    if (!bundle) {
      await clearFFmpegCache(key);
      return null;
    }

    const blob =
      bundle.data instanceof Blob
        ? bundle.data
        : new Blob([bundle.data], { type: mimeType });
    if (blob.size !== meta.totalBytes) {
      await clearFFmpegCache(key);
      return null;
    }
    return blob;
  } catch {
    return null;
  }
}
