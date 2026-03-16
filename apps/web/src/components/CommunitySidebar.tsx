import { useState, useEffect } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp, useCurrentUser } from "../context/AppContext";
import { CreateCommunityModal } from "./CreateCommunityModal";
import { AccountPanel } from "./AccountPanel";
import { generateAndUploadKeyBundle, replenishOneTimePrekeys } from "../lib/e2e";

interface Community {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  role: string;
}

export function CommunitySidebar() {
  const { state, setActiveCommunity, setDmView } = useApp();
  const user = useCurrentUser();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showAccount, setShowAccount] = useState(false);

  useEffect(() => {
    if (!state.auth.accessToken) return;
    api
      .get<ApiResponse<{ communities: Community[] }>>("/api/v1/communities")
      .then((res) => setCommunities(res.data.communities))
      .catch(() => { });
    // Ensure E2E keys are initialised and OTPKs are replenished
    void generateAndUploadKeyBundle().then(() => replenishOneTimePrekeys());
  }, [state.auth.accessToken]);

  const initials = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();

  const handleCreated = (community: Community) => {
    setCommunities((prev) => [...prev, community]);
    setActiveCommunity(community.id);
  };

  return (
    <>
      <nav aria-label="Communities" className="sidebar-communities">
        {communities.map((c) => (
          <button
            key={c.id}
            className="community-icon"
            aria-label={c.name}
            aria-current={state.activeCommunityId === c.id ? "page" : undefined}
            title={c.name}
            onClick={() => setActiveCommunity(c.id)}
          >
            {initials(c.name)}
          </button>
        ))}

        {/* Direct messages */}
        <div style={{ width: "2rem", height: "1px", background: "var(--color-border)", margin: "0.25rem auto" }} role="separator" />
        <button
          className="community-icon community-icon--dm"
          aria-label="Direct messages"
          aria-current={state.dmView ? "page" : undefined}
          title="Direct messages"
          onClick={() => setDmView(true)}
        >
          💬
        </button>

        {/* Divider + create button */}
        <div style={{ width: "2rem", height: "1px", background: "var(--color-border)", margin: "0.25rem auto" }} role="separator" />
        <button
          className="community-icon community-icon--add"
          aria-label="Create a community"
          title="Create a community"
          onClick={() => setShowCreate(true)}
        >
          +
        </button>

        {/* Account button — pinned to bottom */}
        <div style={{ marginBlockStart: "auto" }}>
          <button
            className="community-icon community-icon--account"
            aria-label="Account settings"
            title="Account settings"
            onClick={() => setShowAccount(true)}
          >
            {(user?.display_name ?? user?.username ?? "?").slice(0, 2).toUpperCase()}
          </button>
        </div>
      </nav>

      <CreateCommunityModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={handleCreated}
      />

      <AccountPanel
        open={showAccount}
        onClose={() => setShowAccount(false)}
      />
    </>
  );
}
