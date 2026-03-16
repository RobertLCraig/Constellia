import { useState, useEffect } from "react";
import { Modal } from "./Modal";
import { api, type ApiResponse } from "../lib/api";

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

export function CommunitySettingsModal({ open, onClose, community, onUpdated }: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (community) {
      setName(community.name);
      setDescription(community.description ?? "");
      setError("");
      setSaved(false);
    }
  }, [community]);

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
      <form onSubmit={(e) => void handleSubmit(e)}>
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

        {error && <p className="form-error" role="alert">{error}</p>}
        {saved && (
          <p style={{ color: "var(--color-success, #68d391)", fontSize: "0.875rem" }} role="status">
            Settings saved!
          </p>
        )}

        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginBlockStart: "1rem" }}>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
            Close
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "auto" }}
            disabled={loading || !name.trim()}
          >
            {loading ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
