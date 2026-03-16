import { useState } from "react";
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
  onCreated: (community: Community) => void;
}

export function CreateCommunityModal({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError("");
    setLoading(true);

    try {
      const res = await api.post<ApiResponse<{ community: Community }>>(
        "/api/v1/communities",
        { name: name.trim(), description: description.trim() || undefined },
      );
      onCreated(res.data.community);
      setName("");
      setDescription("");
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to create community. Please try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create a Community">
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="form-group">
          <label htmlFor="community-name" className="form-label">
            Name <span aria-hidden="true" style={{ color: "var(--color-danger)" }}>*</span>
          </label>
          <input
            id="community-name"
            className="form-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
            autoFocus
            placeholder="e.g. My Community"
          />
        </div>

        <div className="form-group">
          <label htmlFor="community-description" className="form-label">Description</label>
          <textarea
            id="community-description"
            className="form-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            rows={3}
            style={{ resize: "vertical" }}
            placeholder="What is this community about? (optional)"
          />
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginBlockStart: "1rem" }}>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={loading || !name.trim()}>
            {loading ? "Creating…" : "Create Community"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
