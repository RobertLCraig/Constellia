import { useState, useEffect, useRef } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp, useCurrentUser } from "../context/AppContext";
import { LanguageSelector } from "./LanguageSelector";
import { CommunitySettingsModal } from "./CommunitySettingsModal";
import { CreateChannelModal } from "./CreateChannelModal";
import { ChannelPermissionsModal } from "./ChannelPermissionsModal";
import { ModerationModal } from "./ModerationModal";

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
      .then((res) => setChannels(res.data.channels))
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
      next.splice(index, 0, moved);
      dragIndex.current = index;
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

  const channelIcon = (type: string) => (type === "forum" ? "📋" : "#");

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
          {isOwner && (
            <div style={{ display: "flex", gap: "0.125rem" }}>
              <button
                className="btn btn-ghost"
                aria-label="Moderation dashboard"
                title="Moderation"
                style={{ padding: "0.25rem", fontSize: "0.875rem" }}
                onClick={() => setShowModeration(true)}
              >
                🛡️
              </button>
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
          )}
        </div>

        {/* Channel list with drag-and-drop */}
        <div
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0.75rem 0.25rem" }}
        >
          <span style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--color-text-muted)" }}>
            Channels
          </span>
          {isOwner && (
            <button
              className="btn btn-ghost"
              aria-label="Create channel"
              title="Create channel"
              style={{ padding: "0.125rem 0.25rem", fontSize: "1rem", lineHeight: 1 }}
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
              <button
                className="channel-item"
                aria-current={state.activeChannelId === ch.id ? "page" : undefined}
                onClick={() => setActiveChannel(ch.id, ch.name, ch.type)}
              >
                <span className="channel-hash" aria-hidden="true">{channelIcon(ch.type)}</span>
                <span style={{ flex: 1, textAlign: "start" }}>{ch.name}</span>
                {!ch.visible && (
                  <span aria-label="Hidden channel" title="Hidden" style={{ fontSize: "0.75rem", opacity: 0.6 }}>👁‍🗨</span>
                )}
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
              </button>
            </li>
          ))}
          {channels.length === 0 && (
            <li style={{ padding: "0.5rem 0.75rem", fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
              No channels yet
            </li>
          )}
        </ul>

        {/* Footer */}
        <div style={{ marginBlockStart: "auto", padding: "0.75rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          <LanguageSelector />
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
    </>
  );
}
