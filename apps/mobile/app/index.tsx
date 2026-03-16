/**
 * Entry point — redirect to the correct initial screen based on state.
 */

import { Redirect } from "expo-router";
import { getServerUrl, getAccessToken } from "../src/lib/api";

export default function Index() {
  const serverUrl = getServerUrl();
  const token = getAccessToken();

  if (!serverUrl) return <Redirect href="/setup" />;
  if (!token) return <Redirect href="/(auth)/login" />;
  return <Redirect href="/(app)" />;
}
