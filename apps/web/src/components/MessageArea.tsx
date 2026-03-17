import { useEffect, useRef, useState, useCallback } from "react";
import { useMessages, type Message, type MessageAttachment } from "../hooks/useMessages";
import { useCurrentUser } from "../context/AppContext";
import { MessageInput } from "./MessageInput";
import { api, type ApiResponse } from "../lib/api";

interface MessageAreaProps {
  channelId: string;
  channelName: string;
  isOwner?: boolean;
  isModerator?: boolean;
  description?: string | null;
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const URL_REGEX = /https?:\/\/[^\s<>"]+/g;

// ── Attachment renderer ───────────────────────────────────────────────────────

function AttachmentView({ attachment }: { attachment: MessageAttachment }) {
  const url = `/api/v1/attachments/${attachment.id}`;
  const isImage = attachment.mime_type.startsWith("image/");
  const isVideo = attachment.mime_type.startsWith("video/");
  const isAudio = attachment.mime_type.startsWith("audio/");

  if (isImage) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="attachment-image-link"
        aria-label={`Image: ${attachment.filename}`}
      >
        <img
          src={url}
          alt={attachment.filename}
          className="attachment-image"
          style={{ maxWidth: attachment.width ? Math.min(attachment.width, 400) : 400 }}
          loading="lazy"
        />
      </a>
    );
  }

  if (isVideo) {
    return (
      <video
        src={url}
        className="attachment-video"
        controls
        preload="metadata"
        aria-label={attachment.filename}
        style={{ maxWidth: 400 }}
      />
    );
  }

  if (isAudio) {
    return (
      <audio
        src={url}
        controls
        preload="metadata"
        aria-label={attachment.filename}
        className="attachment-audio"
      />
    );
  }

  return (
    <a
      href={url}
      download={attachment.filename}
      className="attachment-file"
      aria-label={`Download ${attachment.filename} (${formatBytes(attachment.size_bytes)})`}
    >
      <span className="attachment-file-icon" aria-hidden="true">📎</span>
      <span className="attachment-file-name">{attachment.filename}</span>
      <span className="attachment-file-size">{formatBytes(attachment.size_bytes)}</span>
    </a>
  );
}

// ── Link unfurl preview ───────────────────────────────────────────────────────

interface UnfurlData {
  title: string | null;
  description: string | null;
  image_url: string | null;
  site_name: string | null;
  url: string;
}

function LinkPreview({ url }: { url: string }) {
  const [data, setData] = useState<UnfurlData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void api
      .get<ApiResponse<UnfurlData>>(`/api/v1/unfurl?url=${encodeURIComponent(url)}`)
      .then((res) => {
        if (res.data.title ?? res.data.description ?? res.data.image_url) {
          setData(res.data);
        } else {
          setFailed(true);
        }
      })
      .catch(() => setFailed(true));
  }, [url]);

  if (failed || !data) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      className="link-preview"
      aria-label={data.title ?? url}
    >
      {data.image_url && (
        <img
          src={data.image_url}
          alt=""
          className="link-preview-image"
          aria-hidden="true"
          loading="lazy"
        />
      )}
      <div className="link-preview-text">
        {data.site_name && <span className="link-preview-site">{data.site_name}</span>}
        {data.title && <strong className="link-preview-title">{data.title}</strong>}
        {data.description && (
          <p className="link-preview-desc">
            {data.description.slice(0, 200)}{data.description.length > 200 ? "…" : ""}
          </p>
        )}
        <span className="link-preview-url">{new URL(url).hostname}</span>
      </div>
    </a>
  );
}

function MessageContent({ content }: { content: string }) {
  // Extract unique URLs for unfurl previews
  const urls = [...new Set(content.match(URL_REGEX) ?? [])].slice(0, 3); // max 3 previews

  return (
    <>
      <p className="message-content">{content}</p>
      {urls.map((url) => (
        <LinkPreview key={url} url={url} />
      ))}
    </>
  );
}

// ── Edit History Modal ────────────────────────────────────────────────────────

interface MessageEdit {
  id: string;
  content: string;
  edited_at: string;
}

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
          <button className="btn btn-ghost modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {loading ? (
          <p style={{ color: "var(--color-text-secondary)" }}>Loading…</p>
        ) : edits.length === 0 ? (
          <p style={{ color: "var(--color-text-secondary)" }}>No edit history.</p>
        ) : (
          <ol className="edit-history-list" aria-label="Previous versions">
            {edits.map((edit, i) => (
              <li key={edit.id} className="edit-history-item">
                <time className="edit-history-time" dateTime={edit.edited_at}>
                  {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(edit.edited_at))}
                  {i === 0 ? " (original)" : ""}
                </time>
                <p className="edit-history-content">{edit.content}</p>
              </li>
            ))}
            <li className="edit-history-item edit-history-item--current">
              <time className="edit-history-time" dateTime={message.edited_at ?? message.created_at}>
                {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(message.edited_at ?? message.created_at))}{" "}(current)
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
  showAuthor = true,
  showGroupSpacing = false,
}: {
  message: Message;
  isOwn: boolean;
  canManage: boolean;
  channelId: string;
  onEdit: (messageId: string, newContent: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  showAuthor?: boolean;
  showGroupSpacing?: boolean;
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
    setTimeout(() => { editInputRef.current?.focus(); editInputRef.current?.select(); }, 0);
  }, [message.content]);

  const cancelEdit = useCallback(() => setEditing(false), []);

  const submitEdit = useCallback(async () => {
    const trimmed = editValue.trim();
    if (!trimmed || trimmed === message.content) { setEditing(false); return; }
    setSaving(true);
    try {
      await onEdit(message.id, trimmed);
      setEditing(false);
    } catch { /* surfaced by parent */ }
    finally { setSaving(false); }
  }, [editValue, message.content, message.id, onEdit]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submitEdit(); }
    if (e.key === "Escape") cancelEdit();
  };

  const initials = (message.author.display_name ?? message.author.username).slice(0, 2).toUpperCase();
  const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" })
    .format(new Date(message.created_at));

  // Don't show zero-width space placeholder content
  const displayContent = message.content === "\u200b" ? "" : message.content;

  return (
    <>
      <article
        className={`message-row${isOwn ? " message-row--own" : ""}${showGroupSpacing ? " message-row--grouped" : ""}`}
        aria-label={`Message from ${message.author.display_name ?? message.author.username}`}
      >
        {showAuthor ? (
          <div className="message-avatar" aria-hidden="true"
            style={{ backgroundColor: isOwn ? "var(--color-accent)" : undefined }}>
            {initials}
          </div>
        ) : (
          <div className="message-avatar-spacer" aria-hidden="true" />
        )}
        <div className="message-body">
          {showAuthor && (
            <div className="message-meta">
              <span className="message-author">{message.author.display_name ?? message.author.username}</span>
              <time className="message-time" dateTime={message.created_at}>{time}</time>
              {message.edited_at && (
                <button className="message-edited-badge" onClick={() => setShowHistory(true)}
                  aria-label="Edited — view history" title="Edited">
                  edited
                </button>
              )}
            </div>
          )}
          {!showAuthor && (
            <time className="message-time-only" dateTime={message.created_at} title={new Date(message.created_at).toLocaleString()}>{time}</time>
          )}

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
                <button className="btn btn-ghost" onClick={cancelEdit} disabled={saving}>Cancel</button>
                <button className="btn btn-primary" onClick={() => void submitEdit()}
                  disabled={saving || !editValue.trim()}>
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {displayContent && <MessageContent content={displayContent} />}
              {message.attachments?.map((a) => <AttachmentView key={a.id} attachment={a} />)}
            </>
          )}
        </div>

        {!editing && (canEdit || canDelete) && (
          <div className="message-actions" role="group" aria-label="Message actions">
            {canEdit && (
              <button className="btn btn-ghost message-action-btn" onClick={startEdit}
                aria-label="Edit" title="Edit">✏️</button>
            )}
            {canDelete && (
              <button className="btn btn-ghost message-action-btn message-action-btn--danger"
                onClick={() => void onDelete(message.id)} aria-label="Delete" title="Delete">🗑️</button>
            )}
          </div>
        )}
      </article>

      {showHistory && (
        <EditHistoryModal channelId={channelId} message={message} onClose={() => setShowHistory(false)} />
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
  description: initialDescription = null,
}: MessageAreaProps) {
  const currentUser = useCurrentUser();
  const {
    messages, loading, hasMore, loadMore, sendMessage, editMessage, deleteMessage,
  } = useMessages(channelId);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevLengthRef = useRef(0);
  const [description, setDescription] = useState<string | null>(initialDescription ?? null);

  useEffect(() => {
    if (messages.length > prevLengthRef.current && prevLengthRef.current > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevLengthRef.current = messages.length;
  }, [messages.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "instant" });
  }, [channelId]);

  // Fetch channel description if not provided
  useEffect(() => {
    if (initialDescription !== undefined) {
      setDescription(initialDescription);
      return;
    }
    // Description not provided, fetch from API
    // (In the future, this could be moved to a parent component for efficiency)
  }, [initialDescription]);

  // Group consecutive messages from same user
  const groupedMessages: Array<{ messages: Message[]; author: Message["author"]; date: string }> = [];
  let currentGroup: Message[] | null = null;
  let currentAuthorId: string | null = null;
  let currentDate: string | null = null;

  for (const msg of messages) {
    const msgDate = new Date(msg.created_at).toLocaleDateString();
    const isNewAuthor = msg.author_id !== currentAuthorId;
    const isNewDate = msgDate !== currentDate;

    if (isNewAuthor || isNewDate || !currentGroup) {
      if (currentGroup) {
        groupedMessages.push({
          messages: currentGroup,
          author: currentGroup[0]!.author,
          date: currentDate!,
        });
      }
      currentGroup = [msg];
      currentAuthorId = msg.author_id;
      currentDate = msgDate;
    } else {
      currentGroup.push(msg);
    }
  }
  if (currentGroup) {
    groupedMessages.push({
      messages: currentGroup,
      author: currentGroup[0]!.author,
      date: currentDate!,
    });
  }

  // Format date display
  const formatDateDivider = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toLocaleDateString() === today.toLocaleDateString()) return "Today";
    if (date.toLocaleDateString() === yesterday.toLocaleDateString()) return "Yesterday";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: date.getFullYear() !== today.getFullYear() ? "numeric" : undefined });
  };

  return (
    <section className="main-content" aria-label={`#${channelName} messages`}>
      <div className="channel-topbar" aria-label={`Channel: ${channelName}`}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
            <span aria-hidden="true" style={{ opacity: 0.6 }}>#</span>
            <span>{channelName}</span>
          </div>
          {description && (
            <p className="channel-description">{description}</p>
          )}
        </div>
      </div>

      <main
        id="main-content"
        className="message-area"
        role="log"
        aria-live="polite"
        aria-label="Message history"
      >
        {hasMore && (
          <button className="btn btn-ghost message-load-more" onClick={loadMore} disabled={loading}>
            {loading ? "Loading…" : "Load earlier messages"}
          </button>
        )}

        {groupedMessages.map((group, groupIdx) => (
          <div key={`${group.date}-${group.author.id}`}>
            {groupIdx === 0 || groupedMessages[groupIdx - 1]!.date !== group.date ? (
              <div className="message-date-divider">{formatDateDivider(group.date)}</div>
            ) : null}
            {group.messages.map((msg, msgIdx) => (
              <MessageRow
                key={msg.id}
                message={msg}
                isOwn={msg.author_id === currentUser?.id}
                canManage={isOwner || isModerator}
                channelId={channelId}
                onEdit={editMessage}
                onDelete={deleteMessage}
                showAuthor={msgIdx === 0}
                showGroupSpacing={msgIdx > 0}
              />
            ))}
          </div>
        ))}

        {messages.length === 0 && !loading && (
          <div className="empty-state">
            <span aria-hidden="true" style={{ fontSize: "2rem" }}>💬</span>
            <p>No messages yet. Be the first to say something!</p>
          </div>
        )}

        <div ref={bottomRef} aria-hidden="true" />
      </main>

      <MessageInput
        channelId={channelId}
        channelName={channelName}
        onSend={sendMessage}
      />
    </section>
  );
}
