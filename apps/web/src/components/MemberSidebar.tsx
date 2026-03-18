import { useEffect, useState } from "react";
import { useApp } from "../context/AppContext";
import { api, type ApiResponse } from "../lib/api";

interface Member {
  id: string;
  user_id: string;
  nickname: string | null;
  role: string;
  user: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    status_text: string | null;
    status_emoji: string | null;
  };
}

export function MemberSidebar() {
  const { state } = useApp();
  const { activeCommunityId } = state;
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!activeCommunityId) {
      setMembers([]);
      return;
    }

    setLoading(true);
    api
      .get<ApiResponse<{ members: Member[] }>>(`/api/v1/communities/${activeCommunityId}/members`)
      .then((res) => setMembers(res.data.members))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [activeCommunityId]);

  if (!activeCommunityId) return null;

  // Group members by role
  const roles = ["owner", "moderator", "member"];
  const grouped = roles.map((role) => ({
    role,
    members: members.filter((m) => m.role === role),
  }));

  return (
    <aside className="sidebar-members" aria-label="Community members">
      {loading && <div className="sidebar-loading">Loading members...</div>}
      {!loading &&
        grouped.map(
          ({ role, members }) =>
            members.length > 0 && (
              <div key={role} className="member-group">
                <h3 className="sidebar-section-title member-group-title">
                  {role === "owner" ? "Owner" : role === "moderator" ? "Moderators" : "Members"} — {members.length}
                </h3>
                <ul className="member-list" role="list">
                  {members.map((member) => (
                    <li key={member.id} className="member-item" role="listitem">
                      <div className="member-avatar-wrapper">
                        <div className="member-avatar">
                          {member.nickname?.[0] ?? member.user.display_name[0] ?? member.user.username[0]}
                        </div>
                        <div className="member-status-indicator member-status-online" />
                      </div>
                      <div className="member-info">
                        <span className="member-name">
                          {member.nickname ?? member.user.display_name ?? member.user.username}
                        </span>
                        {member.user.status_text && (
                          <span className="member-activity">
                            {member.user.status_emoji} {member.user.status_text}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )
        )}
    </aside>
  );
}
