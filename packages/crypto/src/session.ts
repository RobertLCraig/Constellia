/**
 * Session management — ties together X3DH + Double Ratchet for a conversation.
 *
 * A "session" represents an encrypted conversation between two devices.
 * Multiple sessions per conversation are possible (multi-device).
 *
 * Storage of session state is the responsibility of the caller:
 * - Web: IndexedDB
 * - Mobile: expo-secure-store (small state) or SQLite
 */

import { x3dhSender, x3dhReceiver, type IdentityKeyBundle } from "./x3dh.js";
import {
  ratchetInitSender, ratchetInitReceiver, ratchetEncrypt, ratchetDecrypt,
  serializeState, deserializeState,
  type RatchetState, type EncryptedDRMessage, type SerializedRatchetState,
} from "./double-ratchet.js";
import { toBase64, fromBase64, type DhKeyPair, type SigningKeyPair } from "./primitives.js";

export interface SessionInitParams {
  myIdentityDhKey: DhKeyPair;       // My X25519 identity key
  theirBundle: IdentityKeyBundle;    // Their public key bundle from server
  theirSigningKey: Uint8Array;       // Their Ed25519 signing public key (to verify SPK sig)
}

export interface SessionState {
  sessionId: string;
  theirUserId: string;
  myEphemeralPublic: string;          // Base64 — sent to them in first message
  usedOneTimePreKeyId: number | null;
  ratchetState: SerializedRatchetState;
  initialized: boolean;               // false = awaiting first message (Bob side)
}

export interface OutboundFirstMessage {
  /** Include in the first message header so Bob can perform X3DH */
  x3dhHeader: {
    senderIdentityKey: string;   // Base64 Alice's IK_A public (X25519)
    senderSigningKey: string;    // Base64 Alice's Ed25519 signing public (for Bob to verify future SPK)
    ephemeralKey: string;        // Base64 EK_A public
    usedOneTimePreKeyId: number | null;
    usedSignedPreKeyId: number;
  };
  encryptedMessage: EncryptedDRMessage;
  sessionState: SessionState;
}

/**
 * Alice initiates an encrypted session with Bob.
 * Call this the first time you want to send Bob an encrypted message.
 */
export async function initiateSession(
  params: SessionInitParams,
  mySigningKey: SigningKeyPair,
  myUserId: string,
  theirUserId: string,
  plaintext: string,
): Promise<OutboundFirstMessage> {
  const { sharedSecret, ephemeralKeyPublic, usedOneTimePreKeyId } = x3dhSender(
    params.myIdentityDhKey,
    params.theirBundle,
    params.theirSigningKey,
  );

  // Init ratchet — Bob's signed prekey is the initial ratchet key for Alice
  const ratchetState = ratchetInitSender(sharedSecret, params.theirBundle.signedPreKey.publicKey);

  const { state: newRatchetState, message: encryptedMessage } = await ratchetEncrypt(
    ratchetState,
    plaintext,
  );

  const sessionState: SessionState = {
    sessionId: toBase64(ephemeralKeyPublic).slice(0, 16),
    theirUserId,
    myEphemeralPublic: toBase64(ephemeralKeyPublic),
    usedOneTimePreKeyId,
    ratchetState: serializeState(newRatchetState),
    initialized: true,
  };

  return {
    x3dhHeader: {
      senderIdentityKey: toBase64(params.myIdentityDhKey.publicKey),
      senderSigningKey: toBase64(mySigningKey.publicKey),
      ephemeralKey: toBase64(ephemeralKeyPublic),
      usedOneTimePreKeyId,
      usedSignedPreKeyId: params.theirBundle.signedPreKey.keyId,
    },
    encryptedMessage,
    sessionState,
  };
}

/**
 * Bob receives Alice's first message and derives the shared secret.
 */
export async function receiveInitialMessage(
  myIdentityKey: DhKeyPair,
  mySignedPreKey: DhKeyPair,
  myOneTimePreKey: DhKeyPair | null,
  aliceIdentityKey: Uint8Array,  // from x3dhHeader.senderIdentityKey
  aliceEphemeralKey: Uint8Array, // from x3dhHeader.ephemeralKey
  encryptedMessage: EncryptedDRMessage,
  theirUserId: string,
): Promise<{ sessionState: SessionState; plaintext: string }> {
  const { sharedSecret } = x3dhReceiver(
    myIdentityKey,
    mySignedPreKey,
    myOneTimePreKey,
    aliceIdentityKey,
    aliceEphemeralKey,
  );

  const ratchetState = ratchetInitReceiver(sharedSecret, mySignedPreKey);
  const { state: newState, plaintext } = await ratchetDecrypt(ratchetState, encryptedMessage);

  const sessionState: SessionState = {
    sessionId: toBase64(aliceEphemeralKey).slice(0, 16),
    theirUserId,
    myEphemeralPublic: toBase64(aliceEphemeralKey),
    usedOneTimePreKeyId: null,
    ratchetState: serializeState(newState),
    initialized: true,
  };

  return { sessionState, plaintext };
}

/**
 * Encrypt a subsequent message in an established session.
 */
export async function encryptMessage(
  sessionState: SessionState,
  plaintext: string,
): Promise<{ sessionState: SessionState; encryptedMessage: EncryptedDRMessage }> {
  const ratchetState = deserializeState(sessionState.ratchetState);
  const { state: newState, message: encryptedMessage } = await ratchetEncrypt(ratchetState, plaintext);

  return {
    sessionState: { ...sessionState, ratchetState: serializeState(newState) },
    encryptedMessage,
  };
}

/**
 * Decrypt a subsequent message in an established session.
 */
export async function decryptMessage(
  sessionState: SessionState,
  encryptedMessage: EncryptedDRMessage,
): Promise<{ sessionState: SessionState; plaintext: string }> {
  const ratchetState = deserializeState(sessionState.ratchetState);
  const { state: newState, plaintext } = await ratchetDecrypt(ratchetState, encryptedMessage);

  return {
    sessionState: { ...sessionState, ratchetState: serializeState(newState) },
    plaintext,
  };
}
