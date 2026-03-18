import { useState } from "react";
import { useApp } from "./context/AppContext";
import { LoginPage } from "./pages/Login";
import { RegisterPage } from "./pages/Register";
import { CommunitySidebar } from "./components/CommunitySidebar";
import { ChannelSidebar } from "./components/ChannelSidebar";
import { MessageArea } from "./components/MessageArea";
import { VoiceChannel } from "./components/VoiceChannel";
import { DmList } from "./components/DmList";
import { MemberSidebar } from "./components/MemberSidebar";
import { useDesktopNotifications } from "./hooks/useDesktopNotifications";

function AppShell() {
  const { state } = useApp();
  const { activeChannelId, dmView } = state;

  useDesktopNotifications();

  return (
    <>
      <a href="#main-content" className="skip-nav">Skip to content</a>
      <div className="app-shell">
        <CommunitySidebar />

        {dmView ? (
          <DmList />
        ) : (
          <>
            <ChannelSidebar />
            {activeChannelId ? (
              <>
                <ActiveChannel
                  channelId={activeChannelId}
                  channelType={state.activeChannelType ?? "text"}
                  channelName={state.activeChannelName ?? activeChannelId}
                  description={state.activeChannelDescription}
                />
                <MemberSidebar />
              </>
            ) : (
              <main id="main-content" className="main-content">
                <div className="empty-state">
                  <span aria-hidden="true" style={{ fontSize: "3rem" }}>✦</span>
                  <p>Select a channel to start chatting</p>
                </div>
              </main>
            )}
          </>
        )}
      </div>
    </>
  );
}

function ActiveChannel({ channelId, channelType, channelName, description }: {
  channelId: string;
  channelType: string;
  channelName: string;
  description?: string | null;
}) {
  if (channelType === "voice") {
    return <VoiceChannel channelId={channelId} channelName={channelName} />;
  }
  return <MessageArea channelId={channelId} channelName={channelName} description={description ?? null} />;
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
