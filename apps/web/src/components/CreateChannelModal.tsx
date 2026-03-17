import { useState } from "react";
import { Modal } from "./Modal";
import { api, type ApiResponse } from "../lib/api";

interface Channel {
  id: string;
  name: string;
  type: string;
  description: string | null;
  visible: boolean;
  sort_order: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  communityId: string;
  onCreated: (channel: Channel) => void;
}

export function CreateChannelModal({ open, onClose, communityId, onCreated }: Props) {
  const [name, setName] = useState("");
  const [type, setType] = useState("text");
  const [description, setDescription] = useState("");
  const [visible, setVisible] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError("");
    setLoading(true);

    try {
      const res = await api.post<ApiResponse<{ channel: Channel }>>(
        `/api/v1/communities/${communityId}/channels`,
        {
          name: name.trim().toLowerCase(),
          type,
          description: description.trim() || undefined,
          visible,
        },
      );
      onCreated(res.data.channel);
      setName("");
      setDescription("");
      setType("text");
      setVisible(true);
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to create channel. Please try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create a Channel">
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="form-group">
          <label htmlFor="channel-type" className="form-label">Type</label>
          <select
            id="channel-type"
            className="form-input select"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="text"># Text channel</option>
            <option value="voice">Voice channel</option>
            <option value="forum">Forum channel</option>
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="channel-name" className="form-label">
            Name <span aria-hidden="true" style={{ color: "var(--color-danger)" }}>*</span>
          </label>
          <input
            id="channel-name"
            className="form-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
            maxLength={100}
            required
            autoFocus
            placeholder="e.g. general"
          />
        </div>

        <div className="form-group">
          <label htmlFor="channel-description" className="form-label">Description</label>
          <input
            id="channel-description"
            className="form-input"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1024}
            placeholder="What is this channel for? (optional)"
          />
        </div>

        <div className="form-group" style={{ flexDirection: "row", alignItems: "center", gap: "0.75rem" }}>
          <input
            id="channel-visible"
            type="checkbox"
            checked={visible}
            onChange={(e) => setVisible(e.target.checked)}
            style={{ width: "1rem", height: "1rem", cursor: "pointer" }}
          />
          <label htmlFor="channel-visible" className="form-label" style={{ margin: 0, cursor: "pointer" }}>
            Visible to all members
          </label>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginBlockStart: "1rem" }}>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "auto" }}
            disabled={loading || !name.trim()}
          >
            {loading ? "Creating…" : "Create Channel"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
