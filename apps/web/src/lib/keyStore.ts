/**
 * IndexedDB store for E2E crypto key material and ratchet sessions.
 *
 * DB: constellia_crypto (v1)
 *   keyMaterial  — identity/signing/SPK raw keys  (key: string, value: CryptoKeyEntry)
 *   sessions     — Double Ratchet state per peer   (key: userId string, value: SerializedSession)
 */

export interface CryptoKeyEntry {
  key: string;        // e.g. "identityKey", "signingKey", "signedPreKey", "spkId"
  value: string;      // base64
}

const DB_NAME = "constellia_crypto";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("keyMaterial")) {
        db.createObjectStore("keyMaterial", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("sessions")) {
        db.createObjectStore("sessions", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getStore(storeName: string, mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const db = await openDb();
  return db.transaction(storeName, mode).objectStore(storeName);
}

function idbGet<T>(store: IDBObjectStore, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(store: IDBObjectStore, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// ── Key material ─────────────────────────────────────────────────────────────

export async function storeKey(key: string, value: string): Promise<void> {
  const store = await getStore("keyMaterial", "readwrite");
  await idbPut(store, { key, value });
}

export async function loadKey(key: string): Promise<string | undefined> {
  const store = await getStore("keyMaterial", "readonly");
  const entry = await idbGet<CryptoKeyEntry>(store, key);
  return entry?.value;
}

// ── Session state (Double Ratchet) ───────────────────────────────────────────

export async function storeSession(peerUserId: string, state: object): Promise<void> {
  const store = await getStore("sessions", "readwrite");
  await idbPut(store, { key: peerUserId, state: JSON.stringify(state) });
}

export async function loadSession(peerUserId: string): Promise<object | undefined> {
  const store = await getStore("sessions", "readonly");
  const entry = await idbGet<{ key: string; state: string }>(store, peerUserId);
  if (!entry) return undefined;
  return JSON.parse(entry.state) as object;
}

export async function clearSession(peerUserId: string): Promise<void> {
  const store = await getStore("sessions", "readwrite");
  return new Promise((resolve, reject) => {
    const req = store.delete(peerUserId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
