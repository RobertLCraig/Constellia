/**
 * Biometric authentication utilities — expo-local-authentication.
 *
 * After a successful password login, the app offers to enable biometric
 * unlock. On subsequent launches, if biometrics are available and the user
 * has opted in, the biometric prompt is shown before auto-restoring the
 * stored refresh token.
 *
 * Storage: the biometric opt-in flag is stored alongside the existing
 * access/refresh tokens in expo-secure-store.
 */

import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";

const BIOMETRIC_ENABLED_KEY = "constellia_biometric_enabled";

// ── Capabilities ──────────────────────────────────────────────────────────────

export async function isBiometricAvailable(): Promise<boolean> {
  const compatible = await LocalAuthentication.hasHardwareAsync();
  if (!compatible) return false;
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  return enrolled;
}

export async function getSupportedBiometricType(): Promise<string> {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return "Face ID";
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return "Touch ID / Fingerprint";
  }
  if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
    return "Iris";
  }
  return "Biometrics";
}

// ── Opt-in / opt-out ──────────────────────────────────────────────────────────

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, enabled ? "1" : "0");
}

export async function isBiometricEnabled(): Promise<boolean> {
  const val = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
  return val === "1";
}

// ── Authenticate ──────────────────────────────────────────────────────────────

export interface BiometricAuthResult {
  success: boolean;
  /** Reason the prompt was cancelled or failed */
  reason?: string;
}

export async function authenticateWithBiometrics(
  prompt = "Confirm your identity",
): Promise<BiometricAuthResult> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: prompt,
    fallbackLabel: "Use password",
    cancelLabel: "Cancel",
    disableDeviceFallback: false,
  });

  if (result.success) return { success: true };

  return {
    success: false,
    reason: result.error,
  };
}

// ── Full biometric unlock flow ────────────────────────────────────────────────

/**
 * Attempt biometric unlock on app start.
 * Returns true if the user authenticated successfully (or if biometrics
 * are not enabled/available — treated as "continue without biometrics").
 */
export async function attemptBiometricUnlock(): Promise<boolean> {
  const enabled = await isBiometricEnabled();
  if (!enabled) return true;

  const available = await isBiometricAvailable();
  if (!available) return true;

  const biometricType = await getSupportedBiometricType();
  const result = await authenticateWithBiometrics(`Unlock Constellia with ${biometricType}`);
  return result.success;
}
