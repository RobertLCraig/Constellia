/**
 * @constellia/crypto — End-to-End Encryption
 *
 * PHASE 1 STUB — Implemented in Phase 6.
 *
 * Protocol decision: Signal Protocol (Double Ratchet + X3DH key agreement).
 * See docs/ARCHITECTURE.md for the full design rationale.
 *
 * All functions in this stub throw NotImplementedError.
 * This ensures all clients import from the same package and cannot
 * accidentally implement incompatible crypto.
 *
 * DO NOT implement encryption in individual apps — always use this package.
 */

export class NotImplementedError extends Error {
  constructor(method: string) {
    super(
      `${method} is not implemented. E2E encryption is scheduled for Phase 6. ` +
        `See docs/ARCHITECTURE.md for the design.`,
    );
    this.name = "NotImplementedError";
  }
}

// ---------------------------------------------------------------------------
// Interfaces (defined Phase 1 — implemented Phase 6)
// ---------------------------------------------------------------------------

export interface KeyPair {
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

export interface EncryptedMessage {
  ciphertext: Uint8Array;
  encryptionVersion: string;
}

export interface DecryptedMessage {
  plaintext: string;
}

/**
 * A Signal Protocol key bundle used for X3DH key agreement.
 * Published to the server so other clients can initiate an encrypted session.
 */
export interface KeyBundle {
  userId: string;
  deviceId: string;
  identityKey: Uint8Array;
  signedPreKey: {
    key: Uint8Array;
    signature: Uint8Array;
    keyId: number;
  };
  oneTimePreKeys: Array<{
    key: Uint8Array;
    keyId: number;
  }>;
}

export interface EncryptionVersion {
  version: string; // e.g. "signal-v1"
}

// ---------------------------------------------------------------------------
// Stub implementations
// ---------------------------------------------------------------------------

/**
 * Generate a new identity key pair for a device.
 * (Phase 6: uses libsignal-client or equivalent)
 */
export function generateIdentityKeyPair(): KeyPair {
  throw new NotImplementedError("generateIdentityKeyPair");
}

/**
 * Generate a signed pre-key for X3DH.
 */
export function generateSignedPreKey(_identityKeyPair: KeyPair, _keyId: number): KeyPair {
  throw new NotImplementedError("generateSignedPreKey");
}

/**
 * Generate one-time pre-keys for X3DH.
 */
export function generateOneTimePreKeys(_count: number): KeyPair[] {
  throw new NotImplementedError("generateOneTimePreKeys");
}

/**
 * Encrypt a message for a recipient using their key bundle.
 */
export function encryptMessage(_plaintext: string, _recipientBundle: KeyBundle): EncryptedMessage {
  throw new NotImplementedError("encryptMessage");
}

/**
 * Decrypt a received encrypted message.
 */
export function decryptMessage(_message: EncryptedMessage, _keyPair: KeyPair): DecryptedMessage {
  throw new NotImplementedError("decryptMessage");
}

/**
 * Publish a key bundle to the server.
 * The server never sees private keys — only the public components.
 */
export function extractPublicKeyBundle(_keyPair: KeyPair, _deviceId: string): Omit<KeyBundle, "userId"> {
  throw new NotImplementedError("extractPublicKeyBundle");
}

export const CURRENT_ENCRYPTION_VERSION: EncryptionVersion = {
  version: "signal-v1",
};
