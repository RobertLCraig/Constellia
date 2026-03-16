import { useState, useEffect } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp } from "../context/AppContext";

interface Channel {
  id: string;
  name: string;
  type: string;
  sort_order: number;
}

interface Community {
  id: string;
  name: string;
}

export function ChannelSidebar() {
  const { state, setActiveChannel, logout } = useApp();
  const { activeCommunityId } = state;

  const [channels, setChannels] = useState<Channel[]>([]);
  const [communityName, setCommunityName] = useState("");

  useEffect(() => {
    if (!activeCommunityId) {
      setChannels([]);
      setCommunityName("");
      return;
    }

    api
      .get<ApiResponse<{ community: Community }>>(`/api/v1/communities/${activeCommunityId}`)
      .then((res) => setCommunityName(res.data.community.name))
      .catch(() => { });

    api
      .get<ApiResponse<{ channels: Channel[] }>>(`/api/v1/communities/${activeCommunityId}/channels`)
      .then((res) => setChannels(res.data.channels))
      .catch(() => { });
  }, [activeCommunityId]);

  if (!activeCommunityId) {
    return (
      <aside className="sidebar-channels" aria-label="Channels">
        <div className="empty-state">Select a community</div>
      </aside>
    );
  }

  return (
    <aside className="sidebar-channels" aria-label={`${communityName} channels`}>
      <div className="channel-header" aria-label={communityName}>
        {communityName}
      </div>

      <ul className="channel-list" role="list">
        {channels.map((ch) => (
          <li key={ch.id} role="listitem">
            <button
              className="channel-item"
              aria-current={state.activeChannelId === ch.id ? "page" : undefined}
              onClick={() => setActiveChannel(ch.id)}
            >
              <span className="channel-hash" aria-hidden="true">#</span>
              <span>{ch.name}</span>
            </button>
          </li>
        ))}
        {channels.length === 0 && (
          <li style={{ padding: "0.5rem", fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
            No channels yet
          </li>
        )}
      </ul>

      <div style={{ marginBlockStart: "auto", padding: "0.75rem" }}>
        <button className="btn btn-ghost" style={{ width: "100%", justifyContent: "flex-start" }} onClick={logout}>
          Sign out
        </button>
      </div>
    </aside>
  );
}
