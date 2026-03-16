/**
 * E2E encryption helpers for the web client.
 *
 * Wraps @constellia/crypto (Signal Protocol) with:
 *  - IndexedDB-backed key/session persistence
 *  - Server key-bundle upload/fetch
 *  - High-level encryptDm / decryptDm API
 *
 * Note: the crypto library uses numeric keyIds internally.
 * The server uses UUID strings. This module bridges that gap by
 * using the lower-level x3dh / ratchet functions directly and
 * carrying UUID IDs in a separate transport header.
 */

import {
  generateDhKeyPair,
  generateSigningKeyPair,
  dhExchange,
  sign,
  verify,
  hkdfDerive,
  toBase64,
  fromBase64,
  ratchetInitSender,
  ratchetInitReceiver,
  ratchetEncrypt,
  ratchetDecrypt,
  serializeState,
  deserializeState,
  type DhKeyPair,
  type SerializedRatchetState,
  type MessageHeader,
} from "@constellia/crypto";
import { api } from "./api";
import { storeKey, loadKey, storeSession, loadSession } from "./keyStore";

// ── Key identifiers ───────────────────────────────────────────────────────────

const KEY_IK_PRIV  = "ik_priv";
const KEY_IK_PUB   = "ik_pub";
const KEY_SK_PRIV  = "sk_priv";
const KEY_SK_PUB   = "sk_pub";
const KEY_SPK_PRIV = "spk_priv";
const KEY_SPK_PUB  = "spk_pub";
const KEY_SPK_ID   = "spk_id";
const OTPK_PREFIX  = "otpk_";

const OTPK_LOW_WATERMARK = 10;
const OTPK_BATCH         = 20;
const X3DH_INFO          = "WhisperText";
const F                  = new Uint8Array(32).fill(0xff);

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) { out.set(a, off); off += a.length; }
  return out;
}

// ── Persisted session shape ───────────────────────────────────────────────────

interface StoredSession {
  ratchet: SerializedRatchetState;
}

// ── Key bundle initialization ─────────────────────────────────────────────────

export async function hasKeyBundle(): Promise<boolean> {
  return (await loadKey(KEY_IK_PRIV)) !== undefined;
}

/**
 * Generate identity/signing/SPK keys + a batch of OTPKs, upload to server.
 * Idempotent — no-op if keys are already in IndexedDB.
 */
export async function generateAndUploadKeyBundle(): Promise<void> {
  if (await hasKeyBundle()) return;

  const ik: DhKeyPair = generateDhKeyPair();
  const sk = generateSigningKeyPair();
  const spk: DhKeyPair = generateDhKeyPair();
  const spkId = crypto.randomUUID();

  // Ed25519-sign the SPK public key with the signing key
  const spkSig: Uint8Array = sign(sk.privateKey, spk.publicKey);

  // OTPKs
  const otpks: Array<{ id: string; public_key: string }> = [];
  const otpkIds: string[] = [];
  for (let i = 0; i < OTPK_BATCH; i++) {
    const otpk = generateDhKeyPair();
    const id = crypto.randomUUID();
    otpks.push({ id, public_key: toBase64(otpk.publicKey) });
    otpkIds.push(id);
    await storeKey(`${OTPK_PREFIX}${id}`, toBase64(otpk.privateKey));
  }
  await storeKey("otpk_index", JSON.stringify(otpkIds));

  // Persist identity material
  await storeKey(KEY_IK_PRIV,  toBase64(ik.privateKey));
  await storeKey(KEY_IK_PUB,   toBase64(ik.publicKey));
  await storeKey(KEY_SK_PRIV,  toBase64(sk.privateKey));
  await storeKey(KEY_SK_PUB,   toBase64(sk.publicKey));
  await storeKey(KEY_SPK_PRIV, toBase64(spk.privateKey));
  await storeKey(KEY_SPK_PUB,  toBase64(spk.publicKey));
  await storeKey(KEY_SPK_ID,   spkId);

  await api.put("/api/v1/keys/bundle", {
    identity_key:       toBase64(ik.publicKey),
    signing_key:        toBase64(sk.publicKey),
    signed_prekey:      toBase64(spk.publicKey),
    signed_prekey_id:   spkId,
    signed_prekey_sig:  toBase64(spkSig),
    one_time_prekeys:   otpks,
  });
}

/** Upload more OTPKs if the server-side count is below the watermark. */
export async function replenishOneTimePrekeys(): Promise<void> {
  const res = await api.get<{ data: { count: number } }>("/api/v1/keys/count");
  if (res.data.count >= OTPK_LOW_WATERMARK) return;

  const otpks: Array<{ id: string; public_key: string }> = [];
  const newIds: string[] = [];
  for (let i = 0; i < OTPK_BATCH; i++) {
    const otpk = generateDhKeyPair();
    const id = crypto.randomUUID();
    otpks.push({ id, public_key: toBase64(otpk.publicKey) });
    newIds.push(id);
    await storeKey(`${OTPK_PREFIX}${id}`, toBase64(otpk.privateKey));
  }

  // Append to backup index
  const indexRaw = await loadKey("otpk_index");
  const existing: string[] = indexRaw ? (JSON.parse(indexRaw) as string[]) : [];
  await storeKey("otpk_index", JSON.stringify([...existing, ...newIds]));

  await api.post("/api/v1/keys/one-time-prekeys", { one_time_prekeys: otpks });
}

// ── Transport types ───────────────────────────────────────────────────────────

/** Stored inside the x3dh_header field of the first DM. */
export interface X3DHHeader {
  ikA: string;   // Alice's X25519 identity public key (base64)
  ekA: string;   // Alice's ephemeral public key (base64)
  otpkId?: string | null;
  spkId: string;
}

export interface DmPayload {
  ciphertext: string;              // base64 — DR ciphertext
  iv: string;                      // base64 — AES-GCM IV
  dr_header: MessageHeader;        // DR header object — stored as Json on server
  x3dh_header?: X3DHHeader | null; // X3DH header — only in first message of a session
}

// ── Key loading helpers ───────────────────────────────────────────────────────

async function loadIkPair(): Promise<DhKeyPair> {
  const priv = await loadKey(KEY_IK_PRIV);
  const pub  = await loadKey(KEY_IK_PUB);
  if (!priv || !pub) throw new Error("Identity keys not initialised — call generateAndUploadKeyBundle first");
  return { privateKey: fromBase64(priv), publicKey: fromBase64(pub) };
}

async function loadSpkPair(): Promise<DhKeyPair> {
  const priv = await loadKey(KEY_SPK_PRIV);
  const pub  = await loadKey(KEY_SPK_PUB);
  if (!priv || !pub) throw new Error("Signed pre-key not found");
  return { privateKey: fromBase64(priv), publicKey: fromBase64(pub) };
}

// ── Server bundle type ────────────────────────────────────────────────────────

interface ServerBundle {
  identity_key:       string;
  signing_key:        string;
  signed_prekey:      string;
  signed_prekey_id:   string;
  signed_prekey_sig:  string;
  one_time_prekey?: { id: string; public_key: string } | null;
}

// ── Encrypt ───────────────────────────────────────────────────────────────────

/**
 * Encrypt a plaintext DM for peerUserId.
 * Initiates X3DH + Double Ratchet on first message; uses existing ratchet subsequently.
 */
export async function encryptDm(peerUserId: string, plaintext: string): Promise<DmPayload> {
  const myIk = await loadIkPair();
  const existing = await loadSession(peerUserId) as StoredSession | undefined;

  if (existing) {
    // Subsequent message — just ratchet encrypt
    const rState = deserializeState(existing.ratchet);
    const { state: newState, message } = await ratchetEncrypt(rState, plaintext);
    await storeSession(peerUserId, { ratchet: serializeState(newState) });
    return {
      ciphertext: message.ciphertext,
      iv: message.iv,
      dr_header: message.header,
      x3dh_header: null,
    };
  }

  // First message — X3DH handshake
  const res = await api.get<{ data: { bundle: ServerBundle } }>(`/api/v1/keys/${peerUserId}`);
  const bundle = res.data.bundle;

  const bobIk     = fromBase64(bundle.identity_key);
  const bobSkPub  = fromBase64(bundle.signing_key);
  const bobSpkPub = fromBase64(bundle.signed_prekey);
  const bobSpkSig = fromBase64(bundle.signed_prekey_sig);

  // Verify SPK signature
  if (!verify(bobSkPub, bobSpkPub, bobSpkSig)) {
    throw new Error("Invalid signed prekey signature — possible tamper");
  }

  // X3DH sender
  const ekA: DhKeyPair = generateDhKeyPair();
  const dh1 = dhExchange(myIk.privateKey, bobSpkPub);   // DH(IK_A, SPK_B)
  const dh2 = dhExchange(ekA.privateKey,  bobIk);        // DH(EK_A, IK_B)
  const dh3 = dhExchange(ekA.privateKey,  bobSpkPub);   // DH(EK_A, SPK_B)

  let otpkId: string | null = null;
  let dhInput: Uint8Array;

  if (bundle.one_time_prekey) {
    const bobOtpk = fromBase64(bundle.one_time_prekey.public_key);
    const dh4 = dhExchange(ekA.privateKey, bobOtpk);      // DH(EK_A, OPK_B)
    dhInput = concat(F, dh1, dh2, dh3, dh4);
    otpkId = bundle.one_time_prekey.id;
  } else {
    dhInput = concat(F, dh1, dh2, dh3);
  }

  const sharedSecret = hkdfDerive(dhInput, 32, X3DH_INFO);

  // Init ratchet — Bob's SPK is the first ratchet public key
  const rState = ratchetInitSender(sharedSecret, bobSpkPub);
  const { state: newState, message } = await ratchetEncrypt(rState, plaintext);

  await storeSession(peerUserId, { ratchet: serializeState(newState) });

  const x3dhHdr: X3DHHeader = {
    ikA:    toBase64(myIk.publicKey),
    ekA:    toBase64(ekA.publicKey),
    otpkId,
    spkId:  bundle.signed_prekey_id,
  };

  return {
    ciphertext:  message.ciphertext,
    iv:          message.iv,
    dr_header:   message.header,
    x3dh_header: x3dhHdr,
  };
}

// ── Decrypt ───────────────────────────────────────────────────────────────────

/**
 * Decrypt a received DM from senderUserId.
 * If x3dh_header is present, performs X3DH receiver side first.
 */
export async function decryptDm(senderUserId: string, payload: DmPayload): Promise<string> {
  const existing = await loadSession(senderUserId) as StoredSession | undefined;

  let rState = existing ? deserializeState(existing.ratchet) : null;

  if (!rState) {
    if (!payload.x3dh_header) {
      throw new Error("No ratchet session and no X3DH header — cannot decrypt");
    }

    const hdr = payload.x3dh_header;
    const myIk  = await loadIkPair();
    const mySpk = await loadSpkPair();

    const aliceIk  = fromBase64(hdr.ikA);
    const aliceEk  = fromBase64(hdr.ekA);

    // X3DH receiver
    const dh1 = dhExchange(mySpk.privateKey, aliceIk);   // DH(SPK_B, IK_A)
    const dh2 = dhExchange(myIk.privateKey,  aliceEk);   // DH(IK_B, EK_A)
    const dh3 = dhExchange(mySpk.privateKey, aliceEk);   // DH(SPK_B, EK_A)

    let dhInput: Uint8Array;

    if (hdr.otpkId) {
      const otpkPriv = await loadKey(`${OTPK_PREFIX}${hdr.otpkId}`);
      if (!otpkPriv) throw new Error(`One-time prekey ${hdr.otpkId} not found`);
      const otpkPrivBytes = fromBase64(otpkPriv);
      const dh4 = dhExchange(otpkPrivBytes, aliceEk);    // DH(OPK_B, EK_A)
      dhInput = concat(F, dh1, dh2, dh3, dh4);
    } else {
      dhInput = concat(F, dh1, dh2, dh3);
    }

    const sharedSecret = hkdfDerive(dhInput, 32, X3DH_INFO);
    rState = ratchetInitReceiver(sharedSecret, mySpk);
  }

  const message = {
    header: payload.dr_header,
    ciphertext: payload.ciphertext,
    iv: payload.iv,
  };

  const { state: newState, plaintext } = await ratchetDecrypt(rState, message);
  await storeSession(senderUserId, { ratchet: serializeState(newState) });

  return plaintext;
}
