/**
 * X3DH (Extended Triple Diffie-Hellman) key agreement.
 * https://signal.org/docs/specifications/x3dh/
 *
 * Establishes a shared secret between Alice (sender) and Bob (receiver)
 * using their long-term identity keys, signed prekeys, and optional OTPKs.
 *
 * The server distributes Bob's public key bundle; only the shared secret
 * and session state are stored on devices — never on the server.
 */

import { generateDhKeyPair, dhExchange, sign, verify, hkdfDerive, type DhKeyPair, type SigningKeyPair } from "./primitives.js";

export interface IdentityKeyBundle {
  identityKey: Uint8Array;      // IK_B public (X25519)
  signedPreKey: {
    keyId: number;
    publicKey: Uint8Array;      // SPK_B public (X25519)
    signature: Uint8Array;      // Ed25519 signature of SPK_B by IK_B (signing key)
  };
  oneTimePreKey?: {
    keyId: number;
    publicKey: Uint8Array;      // OPK_B public (X25519)
  };
}

export interface X3DHSenderOutput {
  /** The established shared secret (32 bytes). Use to initialize Double Ratchet. */
  sharedSecret: Uint8Array;
  /** The ephemeral key public key to send to Bob in the initial message header. */
  ephemeralKeyPublic: Uint8Array;
  /** The one-time prekey ID used (null if none available). */
  usedOneTimePreKeyId: number | null;
}

export interface X3DHReceiverOutput {
  /** The established shared secret (32 bytes). */
  sharedSecret: Uint8Array;
}

// F = 0xFF * 32 bytes — padding for HKDF input per Signal spec
const F = new Uint8Array(32).fill(0xff);

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) { result.set(a, offset); offset += a.length; }
  return result;
}

const X3DH_INFO = "WhisperText"; // per Signal spec

/**
 * Alice (sender) performs X3DH to establish a shared secret with Bob.
 *
 * @param aliceIdentityKey  Alice's long-term X25519 DH key pair
 * @param bobBundle         Bob's public key bundle fetched from the server
 * @param bobSigningKey     Bob's Ed25519 identity signing key (used to verify SPK signature)
 */
export function x3dhSender(
  aliceIdentityKey: DhKeyPair,
  bobBundle: IdentityKeyBundle,
  bobSigningKey: Uint8Array, // Bob's Ed25519 public key for signature verification
): X3DHSenderOutput {
  // Verify SPK signature
  if (!verify(bobSigningKey, bobBundle.signedPreKey.publicKey, bobBundle.signedPreKey.signature)) {
    throw new Error("Invalid signed prekey signature — bundle may be tampered.");
  }

  const ephemeralKey = generateDhKeyPair();

  const dh1 = dhExchange(aliceIdentityKey.privateKey, bobBundle.signedPreKey.publicKey); // DH(IK_A, SPK_B)
  const dh2 = dhExchange(ephemeralKey.privateKey, bobBundle.identityKey);                // DH(EK_A, IK_B)
  const dh3 = dhExchange(ephemeralKey.privateKey, bobBundle.signedPreKey.publicKey);     // DH(EK_A, SPK_B)

  let dhInput: Uint8Array;
  let usedOtpkId: number | null = null;

  if (bobBundle.oneTimePreKey) {
    const dh4 = dhExchange(ephemeralKey.privateKey, bobBundle.oneTimePreKey.publicKey); // DH(EK_A, OPK_B)
    dhInput = concat(F, dh1, dh2, dh3, dh4);
    usedOtpkId = bobBundle.oneTimePreKey.keyId;
  } else {
    dhInput = concat(F, dh1, dh2, dh3);
  }

  const sharedSecret = hkdfDerive(dhInput, 32, X3DH_INFO);

  return {
    sharedSecret,
    ephemeralKeyPublic: ephemeralKey.publicKey,
    usedOneTimePreKeyId: usedOtpkId,
  };
}

/**
 * Bob (receiver) performs X3DH to derive the same shared secret.
 *
 * @param bobIdentityKey     Bob's long-term X25519 DH key pair
 * @param bobSignedPreKey    Bob's signed prekey pair
 * @param bobOneTimePreKey   Bob's OTP key pair (if one was consumed)
 * @param aliceIdentityKey   Alice's X25519 identity public key (from message header)
 * @param aliceEphemeralKey  Alice's ephemeral public key (from message header)
 */
export function x3dhReceiver(
  bobIdentityKey: DhKeyPair,
  bobSignedPreKey: DhKeyPair,
  bobOneTimePreKey: DhKeyPair | null,
  aliceIdentityKey: Uint8Array,
  aliceEphemeralKey: Uint8Array,
): X3DHReceiverOutput {
  const dh1 = dhExchange(bobSignedPreKey.privateKey, aliceIdentityKey);    // DH(SPK_B, IK_A)
  const dh2 = dhExchange(bobIdentityKey.privateKey, aliceEphemeralKey);    // DH(IK_B, EK_A)
  const dh3 = dhExchange(bobSignedPreKey.privateKey, aliceEphemeralKey);   // DH(SPK_B, EK_A)

  let dhInput: Uint8Array;

  if (bobOneTimePreKey) {
    const dh4 = dhExchange(bobOneTimePreKey.privateKey, aliceEphemeralKey); // DH(OPK_B, EK_A)
    dhInput = concat(F, dh1, dh2, dh3, dh4);
  } else {
    dhInput = concat(F, dh1, dh2, dh3);
  }

  const sharedSecret = hkdfDerive(dhInput, 32, X3DH_INFO);
  return { sharedSecret };
}
