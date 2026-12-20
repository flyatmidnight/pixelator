/**
 * IndexedDB storage for video transcode chunks and completed proxy with 24-hour TTL expiration.
 */

const DB_NAME = "pixelator_transcode_db";
const STORE_NAME = "chunks";
const DB_VERSION = 1;

interface StoredChunkRecord {
  id: string; // `${fileKey}_chunk_${chunkIndex}` or `${fileKey}_proxy`
  fileKey: string;
  chunkIndex: number; // -1 for final completed proxy
  blob: Blob;
  createdAt: number;
  expiresAt: number;
}

export async function computeFileHash(file: File): Promise<string> {
  const metadata = `${file.name}-${file.size}-${file.lastModified}`;
  const chunk = file.slice(0, Math.min(file.size, 1024 * 1024));
  const chunkBuffer = await chunk.arrayBuffer();
  const encoder = new TextEncoder();
  const metaBuffer = encoder.encode(metadata);
  const combined = new Uint8Array(
    metaBuffer.byteLength + chunkBuffer.byteLength,
  );
  combined.set(metaBuffer, 0);
  combined.set(new Uint8Array(chunkBuffer), metaBuffer.byteLength);

  const hashBuffer = await crypto.subtle.digest("SHA-1", combined);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return reject(
        new Error("IndexedDB is not supported in this environment"),
      );
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onblocked = () => {};

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("fileKey", "fileKey", { unique: false });
        store.createIndex("expiresAt", "expiresAt", { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore, setResult: (val: T) => void) => void,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        let result: T | undefined = undefined;

        tx.oncomplete = () => {
          db.close();
          resolve(result as T);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };

        try {
          fn(store, (val: T) => {
            result = val;
          });
        } catch (err) {
          db.close();
          reject(err);
        }
      }),
  );
}

/**
 * Checks whether the transcode database already exists without creating it.
 */
async function databaseExists(): Promise<boolean> {
  if (typeof window === "undefined" || !window.indexedDB) return false;
  if (typeof indexedDB.databases === "function") {
    try {
      const dbs = await indexedDB.databases();
      return dbs.some((db) => db.name === DB_NAME);
    } catch {
      return false;
    }
  }
  // Fallback for browsers lacking indexedDB.databases() (e.g. Firefox)
  return true;
}

/**
 * Saves a completed transcode slice chunk with a 24-hour expiration timestamp.
 */
function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === "QuotaExceededError" ||
    e.code === 22 ||
    /quota/i.test(e.message ?? "")
  );
}

export async function saveChunk(
  fileKey: string,
  chunkIndex: number,
  blob: Blob,
): Promise<void> {
  try {
    const now = Date.now();
    await withStore("readwrite", (store) => {
      store.put({
        id: `${fileKey}_chunk_${chunkIndex}`,
        fileKey,
        chunkIndex,
        blob,
        createdAt: now,
        expiresAt: now + 24 * 60 * 60 * 1000,
      });
    });
  } catch (err) {
    if (isQuotaError(err)) {
      throw err;
    }
  }
}

/**
 * Saves the final assembled proxy video with a 24-hour expiration timestamp.
 */
export async function saveCompletedProxy(
  fileKey: string,
  blob: Blob,
): Promise<void> {
  try {
    const now = Date.now();
    await withStore("readwrite", (store) => {
      store.put({
        id: `${fileKey}_proxy`,
        fileKey,
        chunkIndex: -1,
        blob,
        createdAt: now,
        expiresAt: now + 24 * 60 * 60 * 1000,
      });
    });
  } catch {
    /* ignore */
  }
}

/**
 * Retrieves the completed proxy blob if it exists and has not expired.
 */
export async function getCompletedProxy(fileKey: string): Promise<Blob | null> {
  try {
    if (!(await databaseExists())) return null;
    return await withStore<Blob | null>("readonly", (store, setResult) => {
      const req = store.get(`${fileKey}_proxy`);
      req.onsuccess = () => {
        const record = req.result as StoredChunkRecord | undefined;
        if (record && record.expiresAt > Date.now()) {
          setResult(record.blob);
        } else {
          setResult(null);
        }
      };
    });
  } catch {
    return null;
  }
}

/**
 * Returns an array of chunk slice indices that have been saved and are unexpired.
 */
export async function getCompletedChunkIndices(
  fileKey: string,
): Promise<number[]> {
  try {
    if (!(await databaseExists())) return [];
    return await withStore<number[]>("readonly", (store, setResult) => {
      const req = store.index("fileKey").getAll(fileKey);
      req.onsuccess = () => {
        const records = (req.result as StoredChunkRecord[]) || [];
        const now = Date.now();
        setResult(
          records
            .filter((r) => r.chunkIndex >= 0 && r.expiresAt > now)
            .map((r) => r.chunkIndex)
            .sort((a, b) => a - b),
        );
      };
    });
  } catch {
    return [];
  }
}

/**
 * Retrieves all completed, unexpired slice chunks for a file sorted by chunk index.
 */
export async function getAllCompletedChunks(
  fileKey: string,
): Promise<{ index: number; blob: Blob }[]> {
  try {
    if (!(await databaseExists())) return [];
    return await withStore<{ index: number; blob: Blob }[]>(
      "readonly",
      (store, setResult) => {
        const req = store.index("fileKey").getAll(fileKey);
        req.onsuccess = () => {
          const records = (req.result as StoredChunkRecord[]) || [];
          const now = Date.now();
          setResult(
            records
              .filter((r) => r.chunkIndex >= 0 && r.expiresAt > now)
              .sort((a, b) => a.chunkIndex - b.chunkIndex)
              .map((r) => ({ index: r.chunkIndex, blob: r.blob })),
          );
        };
      },
    );
  } catch {
    return [];
  }
}

/**
 * Deletes only the intermediate slice chunks for a file, preserving the completed proxy.
 */
export async function clearSliceChunks(fileKey: string): Promise<void> {
  try {
    if (!(await databaseExists())) return;
    await withStore("readwrite", (store) => {
      const req = store.index("fileKey").getAll(fileKey);
      req.onsuccess = () => {
        const records = (req.result as StoredChunkRecord[]) || [];
        for (const r of records) {
          if (r.chunkIndex >= 0) store.delete(r.id);
        }
      };
    });
  } catch {
    /* ignore */
  }
}

/** Purges expired 24h chunks from IndexedDB via key index to avoid hydrating Blobs. */
export async function cleanExpiredChunks(): Promise<void> {
  try {
    if (!(await databaseExists())) return;
    await withStore("readwrite", (store) => {
      const index = store.index("expiresAt");
      const range = IDBKeyRange.upperBound(Date.now());
      const req = index.getAllKeys(range);
      req.onsuccess = () => {
        for (const key of req.result) {
          store.delete(key);
        }
      };
    });
  } catch {
    /* ignore */
  }
}
