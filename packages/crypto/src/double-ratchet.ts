/**
 * Double Ratchet algorithm.
 * https://signal.org/docs/specifications/doubleratchet/
 *
 * Provides:
 * - Forward secrecy: past messages cannot be decrypted if current keys are compromised
 * - Break-in recovery: future messages are protected after key compromise
 *
 * Key derivation chain:
 * - Root Key (RK) → new Root Key + Chain Key via Diffie-Hellman ratchet
 * - Chain Key (CK) → new Chain Key + Message Key via symmetric ratchet
 * - Message Key (MK) → used directly for AES-256-GCM encrypt/decrypt
 */

import {
  generateDhKeyPair, dhExchange, hmacSha256, hkdfDerive,
  aesGcmEncrypt, aesGcmDecrypt, toBase64, fromBase64,
  type DhKeyPair,
} from "./primitives.js";

// ── Constants ─────────────────────────────────────────────────────────────────

const MAX_SKIP = 1000; // Max skipped message keys to store
const DR_INFO = "WhisperRatchet";
const DR_MSG_INFO = "WhisperMessageKeys";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface RatchetState {
  DHs: DhKeyPair;           // Our current ratchet key pair
  DHr: Uint8Array | null;   // Their current ratchet public key
  RK: Uint8Array;           // Root key (32 bytes)
  CKs: Uint8Array | null;   // Sending chain key
  CKr: Uint8Array | null;   // Receiving chain key
  Ns: number;               // Send message counter
  Nr: number;               // Receive message counter
  PN: number;               // Previous sending chain message count
  MKSKIPPED: Map<string, Uint8Array>; // Skipped message keys: "${dh_pub_b64}:${N}" → MK
}

export interface MessageHeader {
  dh: string;   // Base64 sender ratchet public key
  pn: number;   // Previous chain length
  n: number;    // Message number
}

export interface EncryptedDRMessage {
  header: MessageHeader;
  ciphertext: string;  // Base64
  iv: string;          // Base64
}

// ── Key Derivation ────────────────────────────────────────────────────────────

function kdfRk(rk: Uint8Array, dhOutput: Uint8Array): { rk: Uint8Array; ck: Uint8Array } {
  const derived = hkdfDerive(dhOutput, 64, DR_INFO, rk);
  return {
    rk: derived.slice(0, 32),
    ck: derived.slice(32, 64),
  };
}

function kdfCk(ck: Uint8Array): { ck: Uint8Array; mk: Uint8Array } {
  const newCk = hmacSha256(ck, new Uint8Array([1]));
  const mk = hmacSha256(ck, new Uint8Array([2]));
  return { ck: newCk, mk };
}

function msgKeyFromMk(mk: Uint8Array): { encKey: Uint8Array; authKey: Uint8Array; iv: Uint8Array } {
  const derived = hkdfDerive(mk, 80, DR_MSG_INFO);
  return {
    encKey: derived.slice(0, 32),
    authKey: derived.slice(32, 64),
    iv: derived.slice(64, 80), // Not used — we generate a fresh IV per message
  };
}

// ── State Serialization ───────────────────────────────────────────────────────

export interface SerializedRatchetState {
  DHs: { pub: string; priv: string };
  DHr: string | null;
  RK: string;
  CKs: string | null;
  CKr: string | null;
  Ns: number;
  Nr: number;
  PN: number;
  MKSKIPPED: Record<string, string>;
}

export function serializeState(state: RatchetState): SerializedRatchetState {
  const skipped: Record<string, string> = {};
  for (const [k, v] of state.MKSKIPPED) skipped[k] = toBase64(v);
  return {
    DHs: { pub: toBase64(state.DHs.publicKey), priv: toBase64(state.DHs.privateKey) },
    DHr: state.DHr ? toBase64(state.DHr) : null,
    RK: toBase64(state.RK),
    CKs: state.CKs ? toBase64(state.CKs) : null,
    CKr: state.CKr ? toBase64(state.CKr) : null,
    Ns: state.Ns,
    Nr: state.Nr,
    PN: state.PN,
    MKSKIPPED: skipped,
  };
}

export function deserializeState(s: SerializedRatchetState): RatchetState {
  const skipped = new Map<string, Uint8Array>();
  for (const [k, v] of Object.entries(s.MKSKIPPED)) skipped.set(k, fromBase64(v));
  return {
    DHs: { publicKey: fromBase64(s.DHs.pub), privateKey: fromBase64(s.DHs.priv) },
    DHr: s.DHr ? fromBase64(s.DHr) : null,
    RK: fromBase64(s.RK),
    CKs: s.CKs ? fromBase64(s.CKs) : null,
    CKr: s.CKr ? fromBase64(s.CKr) : null,
    Ns: s.Ns,
    Nr: s.Nr,
    PN: s.PN,
    MKSKIPPED: skipped,
  };
}

// ── Initialization ────────────────────────────────────────────────────────────

/**
 * Initialize Double Ratchet as the sender (Alice).
 * Called after X3DH — SK is the shared secret from X3DH.
 */
export function ratchetInitSender(SK: Uint8Array, bobRatchetPublic: Uint8Array): RatchetState {
  const DHs = generateDhKeyPair();
  const dhOut = dhExchange(DHs.privateKey, bobRatchetPublic);
  const { rk, ck } = kdfRk(SK, dhOut);

  return {
    DHs,
    DHr: bobRatchetPublic,
    RK: rk,
    CKs: ck,
    CKr: null,
    Ns: 0,
    Nr: 0,
    PN: 0,
    MKSKIPPED: new Map(),
  };
}

/**
 * Initialize Double Ratchet as the receiver (Bob).
 * SK is the shared secret from X3DH; DHs is Bob's current signed prekey pair
 * (used as the initial ratchet key).
 */
export function ratchetInitReceiver(SK: Uint8Array, bobRatchetKeyPair: DhKeyPair): RatchetState {
  return {
    DHs: bobRatchetKeyPair,
    DHr: null,
    RK: SK,
    CKs: null,
    CKr: null,
    Ns: 0,
    Nr: 0,
    PN: 0,
    MKSKIPPED: new Map(),
  };
}

// ── Encrypt ───────────────────────────────────────────────────────────────────

export async function ratchetEncrypt(
  state: RatchetState,
  plaintext: string,
  associatedData?: Uint8Array,
): Promise<{ state: RatchetState; message: EncryptedDRMessage }> {
  if (!state.CKs) throw new Error("Ratchet: no sending chain key");

  const { ck, mk } = kdfCk(state.CKs);
  const { encKey } = msgKeyFromMk(mk);

  const header: MessageHeader = {
    dh: toBase64(state.DHs.publicKey),
    pn: state.PN,
    n: state.Ns,
  };

  const plaintextBytes = new TextEncoder().encode(plaintext);
  const { ciphertext, iv } = await aesGcmEncrypt(encKey, plaintextBytes, associatedData);

  const newState: RatchetState = {
    ...state,
    CKs: ck,
    Ns: state.Ns + 1,
    MKSKIPPED: new Map(state.MKSKIPPED),
  };

  return {
    state: newState,
    message: {
      header,
      ciphertext: toBase64(ciphertext),
      iv: toBase64(iv),
    },
  };
}

// ── Decrypt ───────────────────────────────────────────────────────────────────

export async function ratchetDecrypt(
  state: RatchetState,
  message: EncryptedDRMessage,
  associatedData?: Uint8Array,
): Promise<{ state: RatchetState; plaintext: string }> {
  let newState = { ...state, MKSKIPPED: new Map(state.MKSKIPPED) };

  // Check if this is a skipped message
  const skippedKey = `${message.header.dh}:${message.header.n}`;
  const skippedMk = newState.MKSKIPPED.get(skippedKey);

  if (skippedMk) {
    newState.MKSKIPPED.delete(skippedKey);
    const { encKey } = msgKeyFromMk(skippedMk);
    const plaintext = await doDecrypt(encKey, message, associatedData);
    return { state: newState, plaintext };
  }

  const headerDhKey = fromBase64(message.header.dh);

  // DH ratchet step if new ratchet key
  if (!newState.DHr || !bytesEqualSimple(headerDhKey, newState.DHr)) {
    // Skip any remaining messages on the receiving chain
    newState = skipMessageKeys(newState, message.header.pn);

    // Perform DH ratchet step
    newState = dhRatchetStep(newState, headerDhKey);
  }

  // Skip messages up to n
  newState = skipMessageKeys(newState, message.header.n);

  if (!newState.CKr) throw new Error("Ratchet: no receiving chain key");

  const { ck, mk } = kdfCk(newState.CKr);
  newState = { ...newState, CKr: ck, Nr: newState.Nr + 1 };

  const { encKey } = msgKeyFromMk(mk);
  const plaintext = await doDecrypt(encKey, message, associatedData);

  return { state: newState, plaintext };
}

function bytesEqualSimple(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function skipMessageKeys(state: RatchetState, until: number): RatchetState {
  if (!state.CKr) return state;
  if (until > state.Nr + MAX_SKIP) throw new Error("Ratchet: too many skipped messages");

  const skipped = new Map(state.MKSKIPPED);
  let ck = state.CKr;
  let nr = state.Nr;

  while (nr < until) {
    const { ck: newCk, mk } = kdfCk(ck);
    const key = `${state.DHr ? toBase64(state.DHr) : ""}:${nr}`;
    skipped.set(key, mk);
    ck = newCk;
    nr++;
  }

  return { ...state, CKr: ck, Nr: nr, MKSKIPPED: skipped };
}

function dhRatchetStep(state: RatchetState, theirNewDhKey: Uint8Array): RatchetState {
  const pn = state.Ns;
  const newDHs = generateDhKeyPair();

  const dhOut1 = dhExchange(state.DHs.privateKey, theirNewDhKey);
  const { rk: rk1, ck: ckr } = kdfRk(state.RK, dhOut1);

  const dhOut2 = dhExchange(newDHs.privateKey, theirNewDhKey);
  const { rk: rk2, ck: cks } = kdfRk(rk1, dhOut2);

  return {
    ...state,
    DHs: newDHs,
    DHr: theirNewDhKey,
    RK: rk2,
    CKs: cks,
    CKr: ckr,
    Ns: 0,
    Nr: 0,
    PN: pn,
  };
}

async function doDecrypt(
  key: Uint8Array,
  message: EncryptedDRMessage,
  associatedData?: Uint8Array,
): Promise<string> {
  const plaintext = await aesGcmDecrypt(
    key,
    fromBase64(message.ciphertext),
    fromBase64(message.iv),
    associatedData,
  );
  return new TextDecoder().decode(plaintext);
}
