/**
 * App layout — tab navigator (communities list, then channel/messages).
 */

import { Tabs } from "expo-router";

export default function AppLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: "#1e1f2e" },
        headerTintColor: "#e2e8f0",
        tabBarStyle: { backgroundColor: "#16161e", borderTopColor: "#2d2e4a" },
        tabBarActiveTintColor: "#7c6af7",
        tabBarInactiveTintColor: "#718096",
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Communities", tabBarLabel: "Communities" }}
      />
    </Tabs>
  );
}
