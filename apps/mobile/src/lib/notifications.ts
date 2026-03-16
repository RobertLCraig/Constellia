/**
 * Mobile push notification setup — Expo Notifications.
 *
 * Call registerPushToken(apiPost) after successful login to:
 * 1. Request OS permission
 * 2. Obtain the Expo push token
 * 3. Register it with the Constellia server via PUT /account/push-token
 *
 * Also exports a helper to set up foreground notification handler.
 */

import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";

// Show notifications as banners + play sound while the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerPushToken(
  apiPut: (path: string, body: unknown) => Promise<unknown>,
): Promise<void> {
  if (!Device.isDevice) {
    // Push notifications require a real device
    return;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    // User denied permission — gracefully abort
    return;
  }

  // Android requires a notification channel
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Messages",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#7c6af7",
    });
  }

  try {
    const tokenData = await Notifications.getExpoPushTokenAsync();
    await apiPut("/api/v1/account/push-token", {
      token: tokenData.data,
      platform: "expo",
    });
  } catch {
    // Non-fatal — app works without push tokens
  }
}

export async function deregisterPushToken(
  apiDelete: (path: string, body: unknown) => Promise<unknown>,
): Promise<void> {
  try {
    const tokenData = await Notifications.getExpoPushTokenAsync();
    await apiDelete("/api/v1/account/push-token", { token: tokenData.data });
  } catch {
    // Non-fatal
  }
}
