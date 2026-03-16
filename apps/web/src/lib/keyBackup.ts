/**
 * E2E key backup — export and import encrypted key material.
 *
 * Export: serialises all keys from IndexedDB, encrypts with PBKDF2-derived
 *   AES-256-GCM key, produces a downloadable JSON blob.
 *
 * Import: parses the JSON blob, decrypts, restores keys to IndexedDB.
 *   Existing sessions are NOT overwritten (they decrypt using the restored keys).
 */

import { storeKey, loadKey } from "./keyStore";
import { toBase64, fromBase64 } from "@constellia/crypto";

const BACKUP_VERSION = 1;
const PBKDF2_ITERATIONS = 600_000;
const KEY_NAMES = [
  "ik_priv", "ik_pub",
  "sk_priv", "sk_pub",
  "spk_priv", "spk_pub",
  "spk_id",
];
// OTPKs are identified dynamically
const OTPK_PREFIX = "otpk_";

interface BackupPayload {
  version: number;
  salt: string;        // Base64 random 32 bytes
  iv: string;          // Base64 12-byte GCM IV
  ciphertext: string;  // Base64 AES-256-GCM encrypted JSON
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/**
 * Export all E2E keys, encrypted with the user's passphrase.
 * Returns a JSON string suitable for download as a .json file.
 */
export async function exportKeyBackup(passphrase: string): Promise<string> {
  // Collect all key names (including OTPKs stored in IndexedDB)
  const keyData: Record<string, string> = {};

  for (const name of KEY_NAMES) {
    const val = await loadKey(name);
    if (val) keyData[name] = val;
  }

  // Export OTPKs — we don't have an enumeration API, so we use a sentinel:
  // OTPKs are stored as "otpk_<uuid>". We keep a list of known OTPK UUIDs
  // in a special "otpk_index" key. Populate if missing.
  const otpkIndexRaw = await loadKey("otpk_index");
  const otpkIndex: string[] = otpkIndexRaw ? (JSON.parse(otpkIndexRaw) as string[]) : [];
  for (const id of otpkIndex) {
    const val = await loadKey(`${OTPK_PREFIX}${id}`);
    if (val) keyData[`${OTPK_PREFIX}${id}`] = val;
  }

  const plaintext = new TextEncoder().encode(JSON.stringify(keyData));

  const salt = crypto.getRandomValues(new Uint8Array(32));
  const iv   = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveKey(passphrase, salt);

  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    plaintext,
  );

  const payload: BackupPayload = {
    version: BACKUP_VERSION,
    salt:       toBase64(salt),
    iv:         toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuf)),
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Import E2E keys from an encrypted backup file.
 * Restores all keys to IndexedDB without overwriting existing sessions.
 */
export async function importKeyBackup(backupJson: string, passphrase: string): Promise<void> {
  const payload = JSON.parse(backupJson) as Partial<BackupPayload>;
  if (payload.version !== BACKUP_VERSION) {
    throw new Error(`Unsupported backup version: ${payload.version ?? "unknown"}`);
  }
  if (!payload.salt || !payload.iv || !payload.ciphertext) {
    throw new Error("Invalid backup file — missing required fields");
  }

  const salt = fromBase64(payload.salt);
  const iv   = fromBase64(payload.iv);
  const ct   = fromBase64(payload.ciphertext);

  const aesKey = await deriveKey(passphrase, salt);

  let plaintextBuf: ArrayBuffer;
  try {
    plaintextBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, ct);
  } catch {
    throw new Error("Decryption failed — wrong passphrase or corrupted backup");
  }

  const keyData = JSON.parse(new TextDecoder().decode(plaintextBuf)) as Record<string, string>;

  for (const [name, value] of Object.entries(keyData)) {
    await storeKey(name, value);
  }

  // Reconstruct otpk_index
  const otpkIds = Object.keys(keyData)
    .filter((k) => k.startsWith(OTPK_PREFIX))
    .map((k) => k.slice(OTPK_PREFIX.length));
  if (otpkIds.length > 0) {
    await storeKey("otpk_index", JSON.stringify(otpkIds));
  }
}
