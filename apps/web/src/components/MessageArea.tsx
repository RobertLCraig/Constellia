import { useEffect, useRef, useState, useCallback } from "react";
import { useMessages, type Message } from "../hooks/useMessages";
import { useCurrentUser } from "../context/AppContext";
import { MessageInput } from "./MessageInput";
import { api, type ApiResponse } from "../lib/api";

interface MessageAreaProps {
  channelId: string;
  channelName: string;
  isOwner?: boolean;
  isModerator?: boolean;
}

interface MessageEdit {
  id: string;
  content: string;
  edited_at: string;
}

// ── Edit History Modal ────────────────────────────────────────────────────────

function EditHistoryModal({
  channelId,
  message,
  onClose,
}: {
  channelId: string;
  message: Message;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [edits, setEdits] = useState<MessageEdit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dialogRef.current?.showModal();
    void api
      .get<ApiResponse<{ edits: MessageEdit[] }>>(
        `/api/v1/channels/${channelId}/messages/${message.id}/edits`,
      )
      .then((res) => setEdits(res.data.edits))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [channelId, message.id]);

  const handleDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={handleDialogClick}
      aria-label="Edit history"
    >
      <div className="modal-card" style={{ maxWidth: 520 }}>
        <div className="modal-header">
          <h2 className="modal-title">Edit History</h2>
          <button
            className="btn btn-ghost modal-close"
            onClick={onClose}
            aria-label="Close edit history"
          >
            ✕
          </button>
        </div>
        {loading ? (
          <p style={{ color: "var(--color-text-secondary)", padding: "0.75rem 0" }}>Loading…</p>
        ) : edits.length === 0 ? (
          <p style={{ color: "var(--color-text-secondary)", padding: "0.75rem 0" }}>No edit history.</p>
        ) : (
          <ol className="edit-history-list" aria-label="Previous versions">
            {edits.map((edit, i) => (
              <li key={edit.id} className="edit-history-item">
                <time className="edit-history-time" dateTime={edit.edited_at}>
                  {new Intl.DateTimeFormat(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(edit.edited_at))}
                  {i === 0 ? " (original)" : ""}
                </time>
                <p className="edit-history-content">{edit.content}</p>
              </li>
            ))}
            <li className="edit-history-item edit-history-item--current">
              <time className="edit-history-time" dateTime={message.edited_at ?? message.created_at}>
                {new Intl.DateTimeFormat(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(message.edited_at ?? message.created_at))}{" "}
                (current)
              </time>
              <p className="edit-history-content">{message.content}</p>
            </li>
          </ol>
        )}
      </div>
    </dialog>
  );
}

// ── Message Row ───────────────────────────────────────────────────────────────

function MessageRow({
  message,
  isOwn,
  canManage,
  channelId,
  onEdit,
  onDelete,
}: {
  message: Message;
  isOwn: boolean;
  canManage: boolean;
  channelId: string;
  onEdit: (messageId: string, newContent: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.content);
  const [showHistory, setShowHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const editInputRef = useRef<HTMLTextAreaElement>(null);

  const canEdit = isOwn || canManage;
  const canDelete = isOwn || canManage;

  const startEdit = useCallback(() => {
    setEditValue(message.content);
    setEditing(true);
    setTimeout(() => {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }, 0);
  }, [message.content]);

  const cancelEdit = useCallback(() => {
    setEditing(false);
  }, []);

  const submitEdit = useCallback(async () => {
    const trimmed = editValue.trim();
    if (!trimmed || trimmed === message.content) { setEditing(false); return; }
    setSaving(true);
    try {
      await onEdit(message.id, trimmed);
      setEditing(false);
    } catch { /* error surfaced by parent */ }
    finally { setSaving(false); }
  }, [editValue, message.content, message.id, onEdit]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submitEdit(); }
    if (e.key === "Escape") { cancelEdit(); }
  };

  const initials = (message.author.display_name ?? message.author.username)
    .slice(0, 2).toUpperCase();

  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(message.created_at));

  return (
    <>
      <article
        className={`message-row${isOwn ? " message-row--own" : ""}`}
        aria-label={`Message from ${message.author.display_name ?? message.author.username}`}
      >
        <div
          className="message-avatar"
          aria-hidden="true"
          style={{ backgroundColor: isOwn ? "var(--color-accent)" : undefined }}
        >
          {initials}
        </div>
        <div className="message-body">
          <div className="message-meta">
            <span className="message-author">
              {message.author.display_name ?? message.author.username}
            </span>
            <time className="message-time" dateTime={message.created_at}>{time}</time>
            {message.edited_at && (
              <button
                className="message-edited-badge"
                onClick={() => setShowHistory(true)}
                aria-label="This message was edited. View edit history."
                title="Edited — click to view history"
              >
                edited
              </button>
            )}
          </div>

          {editing ? (
            <div className="message-edit-form">
              <textarea
                ref={editInputRef}
                className="message-edit-input"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label="Edit message"
                rows={2}
                disabled={saving}
              />
              <div className="message-edit-actions">
                <span className="message-edit-hint">Enter to save · Esc to cancel</span>
                <button
                  className="btn btn-ghost"
                  onClick={cancelEdit}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => void submitEdit()}
                  disabled={saving || !editValue.trim()}
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          ) : (
            <p className="message-content">{message.content}</p>
          )}
        </div>

        {!editing && (canEdit || canDelete) && (
          <div className="message-actions" role="group" aria-label="Message actions">
            {canEdit && (
              <button
                className="btn btn-ghost message-action-btn"
                onClick={startEdit}
                aria-label="Edit message"
                title="Edit"
              >
                ✏️
              </button>
            )}
            {canDelete && (
              <button
                className="btn btn-ghost message-action-btn message-action-btn--danger"
                onClick={() => void onDelete(message.id)}
                aria-label="Delete message"
                title="Delete"
              >
                🗑️
              </button>
            )}
          </div>
        )}
      </article>

      {showHistory && (
        <EditHistoryModal
          channelId={channelId}
          message={message}
          onClose={() => setShowHistory(false)}
        />
      )}
    </>
  );
}

// ── Message Area ──────────────────────────────────────────────────────────────

export function MessageArea({
  channelId,
  channelName,
  isOwner = false,
  isModerator = false,
}: MessageAreaProps) {
  const currentUser = useCurrentUser();
  const {
    messages, loading, hasMore, loadMore, sendMessage, editMessage, deleteMessage,
  } = useMessages(channelId);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevLengthRef = useRef(0);

  // Auto-scroll to bottom on new messages (not on load-more)
  useEffect(() => {
    if (messages.length > prevLengthRef.current && prevLengthRef.current > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevLengthRef.current = messages.length;
  }, [messages.length]);

  // Scroll to bottom on initial load
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "instant" });
  }, [channelId]);

  return (
    <section className="main-content" aria-label={`#${channelName} messages`}>
      <div className="channel-topbar" aria-label={`Channel: ${channelName}`}>
        <span aria-hidden="true" style={{ opacity: 0.6 }}>#</span>
        <span>{channelName}</span>
      </div>

      <main
        id="main-content"
        className="message-area"
        role="log"
        aria-live="polite"
        aria-label="Message history"
      >
        {hasMore && (
          <button
            className="btn btn-ghost message-load-more"
            onClick={loadMore}
            disabled={loading}
          >
            {loading ? "Loading…" : "Load earlier messages"}
          </button>
        )}

        {messages.map((msg) => {
          const isOwn = msg.author_id === currentUser?.id;
          const canManage = isOwner || isModerator;
          return (
            <MessageRow
              key={msg.id}
              message={msg}
              isOwn={isOwn}
              canManage={canManage}
              channelId={channelId}
              onEdit={editMessage}
              onDelete={deleteMessage}
            />
          );
        })}

        {messages.length === 0 && !loading && (
          <div className="empty-state">
            <span aria-hidden="true" style={{ fontSize: "2rem" }}>💬</span>
            <p>No messages yet. Be the first to say something!</p>
          </div>
        )}

        <div ref={bottomRef} aria-hidden="true" />
      </main>

      <MessageInput channelId={channelId} channelName={channelName} onSend={sendMessage} />
    </section>
  );
}
