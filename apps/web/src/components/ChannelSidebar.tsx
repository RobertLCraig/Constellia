import { useState, useEffect, useRef, useCallback } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp, useCurrentUser } from "../context/AppContext";
import { CommunitySettingsModal } from "./CommunitySettingsModal";
import { CreateChannelModal } from "./CreateChannelModal";
import { ChannelPermissionsModal } from "./ChannelPermissionsModal";
import { ModerationModal } from "./ModerationModal";
import { useVoice } from "../hooks/useVoice";
import { AccountPanel } from "./AccountPanel";

interface Channel {
  id: string;
  name: string;
  type: string;
  description: string | null;
  visible: boolean;
  sort_order: number;
}

interface Community {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
}

export function ChannelSidebar() {
  const { state, setActiveChannel } = useApp();
  const user = useCurrentUser();
  const { activeCommunityId } = state;

  const [channels, setChannels] = useState<Channel[]>([]);
  const [community, setCommunity] = useState<Community | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showModeration, setShowModeration] = useState(false);
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [permissionsChannelId, setPermissionsChannelId] = useState<string | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<Record<string, string>>({});
  const [showAccount, setShowAccount] = useState(false);

  const { connected, muted, deafened, toggleMute, toggleDeafen, disconnect } = useVoice(state.activeChannelId);

  // Drag-and-drop state
  const dragIndex = useRef<number | null>(null);

  const isOwner = user && community && user.id === community.owner_id;

  useEffect(() => {
    if (!activeCommunityId) {
      setChannels([]);
      setCommunity(null);
      return;
    }

    api
      .get<ApiResponse<{ community: Community }>>(`/api/v1/communities/${activeCommunityId}`)
      .then((res) => setCommunity(res.data.community))
      .catch(() => { });

    api
      .get<ApiResponse<{ channels: Channel[] }>>(`/api/v1/communities/${activeCommunityId}/channels`)
      .then((res) => {
        setChannels(res.data.channels);

        // Fetch notification preferences for each channel
        const communityId = activeCommunityId;
        const prefs: Record<string, string> = {};
        Promise.all(
          res.data.channels.map(async (ch) => {
            try {
              const prefRes = await api.get<ApiResponse<{ level: string }>>(
                `/api/v1/communities/${communityId}/channels/${ch.id}/notifications`,
              );
              prefs[ch.id] = prefRes.data.level;
            } catch { /* default to "all" */ }
          }),
        ).then(() => setNotifPrefs(prefs));
      })
      .catch(() => { });
  }, [activeCommunityId]);

  // ── Drag-and-drop reorder ──
  const handleDragStart = (index: number) => {
    dragIndex.current = index;
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    const from = dragIndex.current;
    if (from === null || from === index) return;

    setChannels((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      if (moved) {
        next.splice(index, 0, moved);
        dragIndex.current = index;
      }
      return next;
    });
  };

  const handleDrop = async () => {
    dragIndex.current = null;
    if (!activeCommunityId) return;

    // Persist new order
    const reorder = channels.map((ch, i) => ({ id: ch.id, sort_order: i }));
    try {
      await api.patch(`/api/v1/communities/${activeCommunityId}/channels/reorder`, {
        channels: reorder,
      });
    } catch { /* optimistic — already reordered in state */ }
  };

  // ── Notification preference cycling ──
  const notifIcon = (level: string) => {
    if (level === "none") return "🔕";
    if (level === "mentions") return "🔔";
    return "🔔"; // "all" — default
  };

  const notifTitle = (level: string) => {
    if (level === "none") return "Muted — click to unmute";
    if (level === "mentions") return "Mentions only — click to mute";
    return "All notifications — click for mentions only";
  };

  const cycleNotif = useCallback(async (channelId: string) => {
    if (!activeCommunityId) return;
    const current = notifPrefs[channelId] ?? "all";
    const next = current === "all" ? "mentions" : current === "mentions" ? "none" : "all";
    setNotifPrefs((prev) => ({ ...prev, [channelId]: next }));
    try {
      await api.put(`/api/v1/communities/${activeCommunityId}/channels/${channelId}/notifications`, { level: next });
    } catch {
      // Revert on failure
      setNotifPrefs((prev) => ({ ...prev, [channelId]: current }));
    }
  }, [activeCommunityId, notifPrefs]);

  const channelIcon = (type: string) => {
    if (type === "voice") return "\u{1F50A}";
    if (type === "forum") return "\u{1F4CB}";
    return "#";
  };

  if (!activeCommunityId) {
    return (
      <aside className="sidebar-channels" aria-label="Channels">
        <div className="empty-state" style={{ flex: "unset", padding: "1.5rem 0.75rem" }}>
          <span style={{ fontSize: "0.875rem" }}>Select a community</span>
        </div>
      </aside>
    );
  }

  return (
    <>
      <aside className="sidebar-channels" aria-label={`${community?.name ?? ""} channels`}>
        {/* Community header */}
        <div
          className="channel-header"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
        >
          <span>{community?.name ?? ""}</span>
          <div style={{ display: "flex", gap: "0.125rem" }}>
            {isOwner && (
              <button
                className="btn btn-ghost"
                aria-label="Moderation dashboard"
                title="Moderation"
                style={{ padding: "0.25rem", fontSize: "0.875rem" }}
                onClick={() => setShowModeration(true)}
              >
                🛡️
              </button>
            )}
            <button
              className="btn btn-ghost"
              aria-label="Community settings"
              title="Community settings"
              style={{ padding: "0.25rem", fontSize: "0.875rem" }}
              onClick={() => setShowSettings(true)}
            >
              ⚙️
            </button>
          </div>
        </div>

        <div className="sidebar-channels-scrollable">
          {/* Channel list with drag-and-drop */}
          <div className="sidebar-section-header">
            <span className="sidebar-section-title">Channels</span>
            {isOwner && (
              <button
                className="btn btn-ghost sidebar-section-action"
                aria-label="Create channel"
                title="Create channel"
                onClick={() => setShowCreateChannel(true)}
              >
                +
              </button>
            )}
          </div>

          <ul className="channel-list" role="list">
            {channels.map((ch, index) => (
              <li
                key={ch.id}
                role="listitem"
                draggable={isOwner ?? false}
                onDragStart={() => handleDragStart(index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={() => void handleDrop()}
                style={{ opacity: !ch.visible ? 0.55 : 1 }}
                title={ch.description ?? undefined}
              >
                <div
                  className="channel-item"
                  role="button"
                  tabIndex={0}
                  aria-current={state.activeChannelId === ch.id ? "page" : undefined}
                  onClick={() => setActiveChannel(ch.id, ch.name, ch.type, ch.description)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActiveChannel(ch.id, ch.name, ch.type, ch.description); } }}
                >
                  <span className="channel-hash" aria-hidden="true">{channelIcon(ch.type)}</span>
                  <span style={{ flex: 1, textAlign: "start" }}>{ch.name}</span>
                  {!ch.visible && (
                    <span aria-label="Hidden channel" title="Hidden" style={{ fontSize: "0.75rem", opacity: 0.6 }}>👁‍🗨</span>
                  )}
                  {/* Notification mute toggle */}
                  <button
                    className="btn btn-ghost message-action-btn"
                    aria-label={notifTitle(notifPrefs[ch.id] ?? "all")}
                    title={notifTitle(notifPrefs[ch.id] ?? "all")}
                    style={{
                      padding: "0.1rem 0.25rem",
                      fontSize: "0.7rem",
                      opacity: (notifPrefs[ch.id] ?? "all") === "all" ? 0.3 : 0.8,
                    }}
                    onClick={(e) => { e.stopPropagation(); void cycleNotif(ch.id); }}
                  >
                    {notifIcon(notifPrefs[ch.id] ?? "all")}
                  </button>
                  {isOwner && (
                    <>
                      <button
                        className="btn btn-ghost message-action-btn"
                        aria-label={`Permissions for ${ch.name}`}
                        title="Channel permissions"
                        style={{ padding: "0.1rem 0.25rem", fontSize: "0.7rem", opacity: 0.5 }}
                        onClick={(e) => { e.stopPropagation(); setPermissionsChannelId(ch.id); }}
                      >
                        🔒
                      </button>
                      <span
                        className="drag-handle"
                        aria-hidden="true"
                        title="Drag to reorder"
                        style={{ cursor: "grab", opacity: 0.4, fontSize: "0.75rem", paddingInlineStart: "0.25rem" }}
                      >
                        ⠿
                      </span>
                    </>
                  )}
                </div>
              </li>
            ))}
            {channels.length === 0 && (
              <li style={{ padding: "0.5rem 0.75rem", fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
                No channels yet
              </li>
            )}
          </ul>
        </div>

        {/* Sticky footer blocks */}
        <div className="sidebar-footer">
          {connected && (
            <div className="voice-connected-block">
              <div className="voice-info">
                <span className="voice-status">Voice Connected</span>
                <span className="voice-channel-name">{state.activeChannelName}</span>
              </div>
              <div className="voice-actions">
                <button className="btn btn-ghost" onClick={disconnect} title="Disconnect">
                  <span style={{ transform: "rotate(135deg)", display: "inline-block" }}>📞</span>
                </button>
              </div>
            </div>
          )}

          <div className="user-status-bar">
            <div className="user-info-area" onClick={() => setShowAccount(true)}>
              <div className="user-avatar-small">
                {user?.display_name?.[0] ?? user?.username?.[0] ?? "?"}
              </div>
              <div className="user-names">
                <span className="user-display-name">{user?.display_name ?? user?.username}</span>
                <span className="user-status-tag">Online</span>
              </div>
            </div>
            <div className="user-controls">
              <button 
                className={`btn btn-ghost control-btn ${muted ? "control-btn--active" : ""}`} 
                onClick={toggleMute}
                title={muted ? "Unmute" : "Mute"}
              >
                {muted ? "🔇" : "🎤"}
              </button>
              <button 
                className={`btn btn-ghost control-btn ${deafened ? "control-btn--active" : ""}`} 
                onClick={toggleDeafen}
                title={deafened ? "Undeafen" : "Deafen"}
              >
                {deafened ? "🎧" : "🔊"}
              </button>
              <button className="btn btn-ghost control-btn" onClick={() => setShowAccount(true)} title="Settings">
                ⚙️
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Modals */}
      <CommunitySettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        community={community}
        onUpdated={(updated) => setCommunity(updated)}
      />

      {activeCommunityId && (
        <CreateChannelModal
          open={showCreateChannel}
          onClose={() => setShowCreateChannel(false)}
          communityId={activeCommunityId}
          onCreated={(ch) => setChannels((prev) => [...prev, ch])}
        />
      )}

      {activeCommunityId && permissionsChannelId && (
        <ChannelPermissionsModal
          communityId={activeCommunityId}
          channelId={permissionsChannelId}
          channelName={channels.find((c) => c.id === permissionsChannelId)?.name ?? ""}
          onClose={() => setPermissionsChannelId(null)}
        />
      )}

      {activeCommunityId && (
        <ModerationModal
          open={showModeration}
          onClose={() => setShowModeration(false)}
          communityId={activeCommunityId}
          communityName={community?.name ?? ""}
        />
      )}

      <AccountPanel open={showAccount} onClose={() => setShowAccount(false)} />
    </>
  );
}
