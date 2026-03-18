import { useState, useEffect } from "react";
import { Modal } from "./Modal";
import { api, type ApiResponse } from "../lib/api";
import { useCurrentUser } from "../context/AppContext";

interface Community {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  community: Community | null;
  onUpdated: (community: Community) => void;
}

interface Member {
  nickname: string | null;
}

export function CommunitySettingsModal({ open, onClose, community, onUpdated }: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  
  const user = useCurrentUser();
  const isOwner = user && community && user.id === community.owner_id;

  useEffect(() => {
    if (community && open) {
      setName(community.name);
      setDescription(community.description ?? "");
      setError("");
      setSaved(false);

      // Fetch member info
      api.get<ApiResponse<{ nickname: string | null }>>(`/api/v1/communities/${community.id}/members/me`)
        .then(res => setNickname(res.data.nickname ?? ""))
        .catch(() => {});
    }
  }, [community, open]);

  const handleSaveNickname = async () => {
    if (!community) return;
    setLoading(true);
    setError("");
    try {
      await api.patch(`/api/v1/communities/${community.id}/members/me/nickname`, { nickname: nickname.trim() || null });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err: any) {
      setError(err.error?.message ?? "Failed to save nickname.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!community || !name.trim()) return;
    setError("");
    setLoading(true);

    try {
      const res = await api.patch<ApiResponse<{ community: Community }>>(
        `/api/v1/communities/${community.id}`,
        {
          name: name.trim(),
          description: description.trim() || null,
        },
      );
      onUpdated(res.data.community);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to update community. Please try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!community) return null;

  return (
    <Modal open={open} onClose={onClose} title="Community Settings">
      <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
        {/* User Nickname Section (for everyone) */}
        <section className="form-section">
          <h4 style={{ fontSize: "0.875rem", fontWeight: 600, marginBlockEnd: "0.75rem" }}>My Identity</h4>
          <div className="form-group">
            <label htmlFor="settings-member-nickname" className="form-label">Community Nickname</label>
            <input
              id="settings-member-nickname"
              className="form-input"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="How people see you here..."
              maxLength={100}
            />
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: "auto" }}
            onClick={handleSaveNickname}
            disabled={loading}
          >
            Update Nickname
          </button>
        </section>

        {/* Community Settings (Owner only) */}
        {isOwner && (
          <form onSubmit={(e) => void handleSubmit(e)} style={{ borderTop: "1px solid var(--color-border)", paddingBlockStart: "1.5rem" }}>
            <h4 style={{ fontSize: "0.875rem", fontWeight: 600, marginBlockEnd: "0.75rem" }}>Community Settings</h4>
            <div className="form-group">
              <label htmlFor="settings-community-name" className="form-label">
                Name <span aria-hidden="true" style={{ color: "var(--color-danger)" }}>*</span>
              </label>
              <input
                id="settings-community-name"
                className="form-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="settings-community-description" className="form-label">Description</label>
              <textarea
                id="settings-community-description"
                className="form-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                rows={3}
                style={{ resize: "vertical" }}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "auto" }}
              disabled={loading || !name.trim()}
            >
              {loading ? "Saving…" : "Save Changes"}
            </button>
          </form>
        )}
      </div>

      {error && <p className="form-error" role="alert" style={{ marginBlockStart: "1rem" }}>{error}</p>}
      {saved && (
        <p style={{ color: "var(--color-success, #68d391)", fontSize: "0.875rem", marginBlockStart: "0.5rem" }} role="status">
          Changes saved!
        </p>
      )}

      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginBlockStart: "1rem" }}>
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
          Close
        </button>
      </div>
    </Modal>
  );
}
