/**
 * @constellia/crypto — End-to-End Encryption (Phase 6)
 *
 * Signal Protocol implementation:
 * - X25519 for Diffie-Hellman key exchange
 * - Ed25519 for identity signing
 * - X3DH for initial key agreement
 * - Double Ratchet for forward-secret message encryption
 * - AES-256-GCM for symmetric encryption
 *
 * Private keys NEVER leave the device.
 * The server only stores public key bundles.
 */

export * from "./primitives.js";
export * from "./x3dh.js";
export * from "./double-ratchet.js";
export * from "./session.js";

export const CURRENT_ENCRYPTION_VERSION = "signal-v1";
