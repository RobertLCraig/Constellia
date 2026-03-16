/**
 * DmList — sidebar panel listing E2E-encrypted direct message conversations.
 * Shown when the user activates the DM view from CommunitySidebar.
 */

import { useState, useCallback } from "react";
import { useDms } from "../hooks/useDms";
import { useCurrentUser } from "../context/AppContext";
import { DmThread } from "./DmThread";
import { Modal } from "./Modal";
import { api, type ApiResponse } from "../lib/api";

interface UserSearchResult {
  id: string;
  username: string;
  display_name: string | null;
}

export function DmList() {
  const user = useCurrentUser();
  const {
    conversations,
    loadingConvs,
    activeConvId,
    setActiveConvId,
    messages,
    loadingMsgs,
    sendDm,
    startConversation,
  } = useDms(user?.id ?? null);

  const [showNewDm, setShowNewDm] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const activeConv = conversations.find((c) => c.id === activeConvId) ?? null;

  const handleSearch = useCallback(async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) { setSearchResults([]); return; }
    setSearching(true);
    try {
      const res = await api.get<ApiResponse<{ users: UserSearchResult[] }>>(
        `/api/v1/users/search?q=${encodeURIComponent(q)}`
      );
      setSearchResults(res.data.users.filter((u) => u.id !== user?.id));
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, [user?.id]);

  const handleStartDm = useCallback(async (peerId: string, peerUsername: string) => {
    setShowNewDm(false);
    setSearchQuery("");
    setSearchResults([]);
    // Start with an empty initial message placeholder — the user will type
    // in the thread. We just need to open the conversation.
    // Find existing conversation with this peer first.
    const existing = conversations.find((c) => c.peer.id === peerId);
    if (existing) {
      setActiveConvId(existing.id);
      return;
    }
    // Prompt the user to type a first message via the thread (we just set active peer)
    // We can't create a conversation without a first message due to server design.
    // Open a "pending" thread that will create the conversation on first send.
    setActiveConvId(`new:${peerId}:${peerUsername}`);
  }, [conversations, setActiveConvId]);

  if (activeConvId) {
    const isPending = activeConvId.startsWith("new:");
    const parts = isPending ? activeConvId.split(":") : [];
    const peerId = isPending ? (parts[1] ?? "") : (activeConv?.peer.id ?? "");
    const peerName = isPending ? (parts[2] ?? "") : (activeConv?.peer.display_name ?? activeConv?.peer.username ?? "");

    return (
      <DmThread
        conversationId={isPending ? null : activeConvId}
        peerId={peerId}
        peerName={peerName}
        messages={isPending ? [] : messages}
        loading={isPending ? false : loadingMsgs}
        onSend={async (text) => {
          if (isPending) {
            const newId = await startConversation(peerId, text);
            setActiveConvId(newId);
          } else {
            await sendDm(activeConvId, peerId, text);
          }
        }}
        onBack={() => setActiveConvId(null)}
      />
    );
  }

  return (
    <aside className="sidebar-channels dm-sidebar" aria-label="Direct messages">
      <div className="channel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>Direct Messages</span>
        <button
          className="btn btn-ghost"
          aria-label="New direct message"
          title="New direct message"
          style={{ padding: "0.25rem", fontSize: "1rem", lineHeight: 1 }}
          onClick={() => setShowNewDm(true)}
        >
          +
        </button>
      </div>

      {loadingConvs ? (
        <div style={{ padding: "1rem", fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
          Loading…
        </div>
      ) : conversations.length === 0 ? (
        <div style={{ padding: "1rem", fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
          No conversations yet. Start one with the + button.
        </div>
      ) : (
        <ul className="channel-list" role="list">
          {conversations.map((conv) => (
            <li key={conv.id} role="listitem">
              <button
                className="channel-item dm-item"
                onClick={() => setActiveConvId(conv.id)}
              >
                <span className="dm-avatar" aria-hidden="true">
                  {(conv.peer.display_name ?? conv.peer.username).charAt(0).toUpperCase()}
                </span>
                <span style={{ flex: 1, textAlign: "start" }}>
                  <span style={{ display: "block", fontWeight: 500 }}>
                    {conv.peer.display_name ?? conv.peer.username}
                  </span>
                  <span style={{ display: "block", fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                    @{conv.peer.username}
                  </span>
                </span>
                <span
                  aria-label="End-to-end encrypted"
                  title="End-to-end encrypted"
                  style={{ fontSize: "0.7rem", opacity: 0.5 }}
                >
                  🔒
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={showNewDm} onClose={() => { setShowNewDm(false); setSearchQuery(""); setSearchResults([]); }} title="New Direct Message">
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <input
            className="input"
            type="search"
            placeholder="Search by username…"
            value={searchQuery}
            onChange={(e) => void handleSearch(e.target.value)}
            autoFocus
          />
          {searching && (
            <p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)" }}>Searching…</p>
          )}
          {searchResults.length > 0 && (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              {searchResults.map((u) => (
                <li key={u.id}>
                  <button
                    className="btn btn-ghost"
                    style={{ width: "100%", textAlign: "start", padding: "0.5rem 0.75rem" }}
                    onClick={() => void handleStartDm(u.id, u.display_name ?? u.username)}
                  >
                    <strong>{u.display_name ?? u.username}</strong>
                    {" "}
                    <span style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>@{u.username}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!searching && searchQuery && searchResults.length === 0 && (
            <p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)" }}>No users found.</p>
          )}
        </div>
      </Modal>
    </aside>
  );
}
