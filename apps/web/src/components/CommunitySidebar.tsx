import { useState, useEffect } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp } from "../context/AppContext";

interface Community {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  role: string;
}

export function CommunitySidebar() {
  const { state, setActiveCommunity } = useApp();
  const [communities, setCommunities] = useState<Community[]>([]);

  useEffect(() => {
    if (!state.auth.accessToken) return;
    api
      .get<ApiResponse<{ communities: Community[] }>>("/api/v1/communities")
      .then((res) => setCommunities(res.data.communities))
      .catch(() => { /* silent — user sees empty list */ });
  }, [state.auth.accessToken]);

  const initials = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();

  return (
    <nav
      aria-label="Communities"
      className="sidebar-communities"
    >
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
    </nav>
  );
}
