import { useState } from "react";
import { useApp } from "./context/AppContext";
import { LoginPage } from "./pages/Login";
import { RegisterPage } from "./pages/Register";
import { CommunitySidebar } from "./components/CommunitySidebar";
import { ChannelSidebar } from "./components/ChannelSidebar";
import { MessageArea } from "./components/MessageArea";
import { useDesktopNotifications } from "./hooks/useDesktopNotifications";

function AppShell() {
  const { state } = useApp();
  const { activeChannelId } = state;

  useDesktopNotifications();

  return (
    <>
      <a href="#main-content" className="skip-nav">Skip to content</a>
      <div className="app-shell">
        <CommunitySidebar />
        <ChannelSidebar />
        {activeChannelId ? (
          <ActiveChannel channelId={activeChannelId} />
        ) : (
          <main id="main-content" className="main-content">
            <div className="empty-state">
              <span aria-hidden="true" style={{ fontSize: "3rem" }}>✦</span>
              <p>Select a channel to start chatting</p>
            </div>
          </main>
        )}
      </div>
    </>
  );
}

function ActiveChannel({ channelId }: { channelId: string }) {
  // Resolve channel name from state — for now we pass the ID until a
  // channel-detail lookup is wired in; the topbar will show the full name
  // from the MessageArea component in a future pass.
  return <MessageArea channelId={channelId} channelName={channelId} />;
}

type Page = "login" | "register";

export function App() {
  const { state } = useApp();
  const [page, setPage] = useState<Page>("login");

  if (state.auth.user) {
    return <AppShell />;
  }

  if (page === "register") {
    return <RegisterPage onNavigateLogin={() => setPage("login")} />;
  }

  return <LoginPage onNavigateRegister={() => setPage("register")} />;
}
