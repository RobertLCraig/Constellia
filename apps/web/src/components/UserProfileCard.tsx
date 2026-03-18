/**
 * User profile card — popup shown when clicking a username in chat.
 * Fetches the user's public profile from GET /api/v1/users/:id.
 */

import { useState, useEffect, useRef } from "react";
import { api, type ApiResponse } from "../lib/api";

interface UserProfile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  tagline: string | null;
  status_text: string | null;
  status_emoji: string | null;
  created_at: string;
}

interface Props {
  userId: string;
  /** Display name to show while loading */
  fallbackName: string;
  onClose: () => void;
  /** Position anchor — top-left of the card */
  anchorRect?: DOMRect | null;
}

export function UserProfileCard({ userId, fallbackName, onClose, anchorRect }: Props) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void api
      .get<ApiResponse<{ user: UserProfile }>>(`/api/v1/users/${userId}`)
      .then((res) => setProfile(res.data.user))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [userId]);

  // Close on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) onClose();
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [onClose]);

  const displayName = profile?.display_name ?? profile?.username ?? fallbackName;
  const initials = displayName.slice(0, 2).toUpperCase();
  const memberSince = profile
    ? new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(new Date(profile.created_at))
    : null;

  // Position the card near the click target
  const style: React.CSSProperties = {
    position: "fixed",
    zIndex: 1000,
  };
  if (anchorRect) {
    style.left = Math.min(anchorRect.right + 8, window.innerWidth - 320);
    style.top = Math.max(anchorRect.top - 20, 8);
  }

  return (
    <div ref={cardRef} className="profile-card" style={style} role="dialog" aria-label={`${displayName}'s profile`}>
      {/* Banner area */}
      <div className="profile-card-banner" />

      {/* Avatar */}
      <div className="profile-card-avatar" aria-hidden="true">
        {profile?.avatar_url ? (
          <img src={profile.avatar_url} alt="" className="profile-card-avatar-img" />
        ) : (
          initials
        )}
      </div>

      <div className="profile-card-body">
        {loading ? (
          <p className="profile-card-loading">Loading...</p>
        ) : profile ? (
          <>
            <h3 className="profile-card-name">{displayName}</h3>
            <p className="profile-card-username">@{profile.username}</p>

            {(profile.status_emoji || profile.status_text) && (
              <div className="profile-card-status">
                {profile.status_emoji && <span>{profile.status_emoji}</span>}
                {profile.status_text && <span>{profile.status_text}</span>}
              </div>
            )}

            {profile.tagline && (
              <p className="profile-card-tagline">{profile.tagline}</p>
            )}

            {profile.bio && (
              <div className="profile-card-section">
                <h4 className="profile-card-section-title">About Me</h4>
                <p className="profile-card-bio">{profile.bio}</p>
              </div>
            )}

            <div className="profile-card-section">
              <h4 className="profile-card-section-title">Member Since</h4>
              <p className="profile-card-meta">{memberSince}</p>
            </div>
          </>
        ) : (
          <p className="profile-card-loading">User not found.</p>
        )}
      </div>
    </div>
  );
}
