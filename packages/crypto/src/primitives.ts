/**
 * Low-level crypto primitives for the Signal Protocol implementation.
 * Uses @noble/curves (X25519, Ed25519) and @noble/hashes (HKDF, HMAC, SHA-256).
 * Works in Node.js and browsers — no native modules required.
 */

// x25519 was merged into the ed25519 module in @noble/curves v1.9
import { x25519, ed25519 } from "@noble/curves/ed25519";
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha256";
import { hmac } from "@noble/hashes/hmac";
import { randomBytes } from "@noble/hashes/utils";

export { randomBytes };

// ── DH (X25519) ───────────────────────────────────────────────────────────────

export interface DhKeyPair {
  publicKey: Uint8Array;  // 32 bytes
  privateKey: Uint8Array; // 32 bytes
}

export function generateDhKeyPair(): DhKeyPair {
  const privateKey = x25519.utils.randomPrivateKey();
  const publicKey = x25519.getPublicKey(privateKey);
  return { publicKey, privateKey };
}

export function dhExchange(privateKey: Uint8Array, theirPublicKey: Uint8Array): Uint8Array {
  return x25519.getSharedSecret(privateKey, theirPublicKey);
}

// ── Signing (Ed25519) ─────────────────────────────────────────────────────────

export interface SigningKeyPair {
  publicKey: Uint8Array;  // 32 bytes
  privateKey: Uint8Array; // 64 bytes (seed+public in noble)
}

export function generateSigningKeyPair(): SigningKeyPair {
  const privateKey = ed25519.utils.randomPrivateKey();
  const publicKey = ed25519.getPublicKey(privateKey);
  return { publicKey, privateKey };
}

export function sign(privateKey: Uint8Array, message: Uint8Array): Uint8Array {
  return ed25519.sign(message, privateKey);
}

export function verify(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
  try {
    return ed25519.verify(signature, message, publicKey);
  } catch {
    return false;
  }
}

// ── HKDF ──────────────────────────────────────────────────────────────────────

export function hkdfDerive(
  inputKeyMaterial: Uint8Array,
  length: number,
  info: string,
  salt?: Uint8Array,
): Uint8Array {
  return hkdf(sha256, inputKeyMaterial, salt, new TextEncoder().encode(info), length);
}

// ── HMAC-SHA256 ───────────────────────────────────────────────────────────────

export function hmacSha256(key: Uint8Array, data: Uint8Array): Uint8Array {
  return hmac(sha256, key, data);
}

// ── AES-256-GCM ───────────────────────────────────────────────────────────────
// Uses SubtleCrypto (available in Node 18+ and all modern browsers)

export async function aesGcmEncrypt(
  key: Uint8Array, // 32 bytes
  plaintext: Uint8Array,
  associatedData?: Uint8Array,
): Promise<{ ciphertext: Uint8Array; iv: Uint8Array }> {
  const iv = randomBytes(12); // 96-bit IV for GCM
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    "raw", key, { name: "AES-GCM" }, false, ["encrypt"],
  );
  const ct = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: associatedData },
    cryptoKey,
    plaintext,
  );
  return { ciphertext: new Uint8Array(ct), iv };
}

export async function aesGcmDecrypt(
  key: Uint8Array, // 32 bytes
  ciphertext: Uint8Array,
  iv: Uint8Array,
  associatedData?: Uint8Array,
): Promise<Uint8Array> {
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    "raw", key, { name: "AES-GCM" }, false, ["decrypt"],
  );
  const pt = await globalThis.crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: associatedData },
    cryptoKey,
    ciphertext,
  );
  return new Uint8Array(pt);
}

// ── Constant-time bytes comparison ────────────────────────────────────────────

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

// ── Encoding helpers ──────────────────────────────────────────────────────────

export function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

export function fromBase64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
