import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useMessages, type Message, type MessageAttachment, type MessageReaction } from "../hooks/useMessages";
import { useCurrentUser } from "../context/AppContext";
import { MessageInput } from "./MessageInput";
import { UserProfileCard } from "./UserProfileCard";
import { api, type ApiResponse } from "../lib/api";
import { Marked } from "marked";
import DOMPurify from "dompurify";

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

// Configure marked for chat-style markdown
const chatMarked = new Marked({
  breaks: true,
  gfm: true,
  async: false,
});

function renderMarkdown(content: string): string {
  const raw = chatMarked.parse(content) as string;
  return DOMPurify.sanitize(raw, {
    ALLOWED_TAGS: ["b", "i", "em", "strong", "code", "pre", "a", "br", "p", "ul", "ol", "li", "del", "blockquote", "span"],
    ALLOWED_ATTR: ["href", "target", "rel", "class"],
  });
}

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
  const urls = [...new Set(content.match(URL_REGEX) ?? [])].slice(0, 3);

  const html = useMemo(() => renderMarkdown(content), [content]);

  return (
    <>
      <div
        className="message-content message-markdown"
        dangerouslySetInnerHTML={{ __html: html }}
      />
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

// ── Quick Emoji Picker ────────────────────────────────────────────────────

const QUICK_EMOJIS = ["👍", "❤️", "😂", "🎉", "😮", "😢", "🔥", "👀"];

function EmojiPicker({
  onSelect,
  onClose,
}: {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [onClose]);

  return (
    <div ref={ref} className="emoji-picker" role="listbox" aria-label="Pick an emoji">
      {QUICK_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          className="emoji-picker-btn"
          onClick={() => { onSelect(emoji); onClose(); }}
          role="option"
          aria-label={emoji}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

// ── Reaction Bar ──────────────────────────────────────────────────────────

function ReactionBar({
  reactions,
  currentUserId,
  onAdd,
  onRemove,
}: {
  reactions: MessageReaction[];
  currentUserId: string | undefined;
  onAdd: (emoji: string) => void;
  onRemove: (emoji: string) => void;
}) {
  if (!reactions.length) return null;

  // Group reactions by emoji
  const grouped: Record<string, { emoji: string; count: number; users: MessageReaction[]; hasOwn: boolean }> = {};
  for (const r of reactions) {
    if (!grouped[r.emoji]) {
      grouped[r.emoji] = { emoji: r.emoji, count: 0, users: [], hasOwn: false };
    }
    const entry = grouped[r.emoji]!;
    entry.count++;
    entry.users.push(r);
    if (r.user_id === currentUserId) entry.hasOwn = true;
  }

  return (
    <div className="reaction-bar" role="group" aria-label="Reactions">
      {Object.values(grouped).map((g) => (
        <button
          key={g.emoji}
          className={`reaction-chip${g.hasOwn ? " reaction-chip--active" : ""}`}
          onClick={() => g.hasOwn ? onRemove(g.emoji) : onAdd(g.emoji)}
          title={g.users.map((u) => u.user.display_name ?? u.user.username).join(", ")}
          aria-label={`${g.emoji} ${g.count}${g.hasOwn ? " (click to remove)" : " (click to add)"}`}
        >
          <span className="reaction-emoji">{g.emoji}</span>
          <span className="reaction-count">{g.count}</span>
        </button>
      ))}
    </div>
  );
}

// ── Message Row ───────────────────────────────────────────────────────────────

function MessageRow({
  message,
  isOwn,
  canManage,
  channelId,
  currentUserId,
  onEdit,
  onDelete,
  onAddReaction,
  onRemoveReaction,
  onPin,
  onUnpin,
  onShowProfile,
  onReply,
  onViewThread,
  showAuthor = true,
  showGroupSpacing = false,
}: {
  message: Message;
  isOwn: boolean;
  canManage: boolean;
  channelId: string;
  currentUserId: string | undefined;
  onEdit: (messageId: string, newContent: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  onAddReaction: (messageId: string, emoji: string) => Promise<void>;
  onRemoveReaction: (messageId: string, emoji: string) => Promise<void>;
  onPin: (messageId: string) => Promise<void>;
  onUnpin: (messageId: string) => Promise<void>;
  onShowProfile: (userId: string, name: string, rect: DOMRect) => void;
  onReply: (message: Message) => void;
  onViewThread: (messageId: string, content: string) => void;
  showAuthor?: boolean;
  showGroupSpacing?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.content);
  const [showHistory, setShowHistory] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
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

  const displayName = message.author.nickname ?? message.author.display_name ?? message.author.username;
  const initials = displayName.slice(0, 2).toUpperCase();
  const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" })
    .format(new Date(message.created_at));

  // Don't show zero-width space placeholder content
  const displayContent = message.content === "\u200b" ? "" : message.content;

  return (
    <>
      <article
        className={`message-row${isOwn ? " message-row--own" : ""}${showGroupSpacing ? " message-row--grouped" : ""}`}
        aria-label={`Message from ${displayName}`}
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
              <button
                className="message-author message-author--clickable"
                onClick={(e) => onShowProfile(message.author_id, displayName, e.currentTarget.getBoundingClientRect())}
              >
                {displayName}
              </button>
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

          {message.thread && (
            <div className="message-reply-indicator">
              <span className="message-reply-arrow" aria-hidden="true">↩</span>
              <span className="message-reply-author">
                {message.thread.author.display_name ?? message.thread.author.username}
              </span>
              <span className="message-reply-preview">
                {message.thread.content.slice(0, 60)}{message.thread.content.length > 60 ? "…" : ""}
              </span>
            </div>
          )}

          {message.pinned_at && (
            <div className="message-pin-indicator" aria-label="Pinned message">
              <span aria-hidden="true">📌</span> Pinned
            </div>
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

          <ReactionBar
            reactions={message.reactions ?? []}
            currentUserId={currentUserId}
            onAdd={(emoji) => void onAddReaction(message.id, emoji)}
            onRemove={(emoji) => void onRemoveReaction(message.id, emoji)}
          />

          {(message.reply_count ?? 0) > 0 && (
            <button
              className="message-thread-btn"
              onClick={() => onViewThread(message.id, message.content)}
            >
              💬 {message.reply_count} {message.reply_count === 1 ? "reply" : "replies"}
            </button>
          )}
        </div>

        {!editing && (
          <div className="message-actions" role="group" aria-label="Message actions">
            <button className="btn btn-ghost message-action-btn"
              onClick={() => onReply(message)}
              aria-label="Reply" title="Reply">↩️</button>
            <button className="btn btn-ghost message-action-btn"
              onClick={() => setShowEmojiPicker((v) => !v)}
              aria-label="Add reaction" title="Add reaction">😀</button>
            {canManage && (
              message.pinned_at
                ? <button className="btn btn-ghost message-action-btn" onClick={() => void onUnpin(message.id)}
                    aria-label="Unpin" title="Unpin">📌</button>
                : <button className="btn btn-ghost message-action-btn" onClick={() => void onPin(message.id)}
                    aria-label="Pin" title="Pin">📌</button>
            )}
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

        {showEmojiPicker && (
          <EmojiPicker
            onSelect={(emoji) => void onAddReaction(message.id, emoji)}
            onClose={() => setShowEmojiPicker(false)}
          />
        )}
      </article>

      {showHistory && (
        <EditHistoryModal channelId={channelId} message={message} onClose={() => setShowHistory(false)} />
      )}
    </>
  );
}

// ── Pinned Messages Drawer ────────────────────────────────────────────────────

interface PinnedMessage {
  id: string;
  content: string;
  pinned_at: string;
  created_at: string;
  author: { id: string; username: string; display_name: string | null; avatar_url: string | null };
  pinner: { id: string; username: string; display_name: string | null } | null;
}

function PinnedDrawer({
  channelId,
  onClose,
  canManage,
  onUnpin,
}: {
  channelId: string;
  onClose: () => void;
  canManage: boolean;
  onUnpin: (messageId: string) => Promise<void>;
}) {
  const [pins, setPins] = useState<PinnedMessage[]>([]);
  const [loadingPins, setLoadingPins] = useState(true);

  useEffect(() => {
    void api
      .get<ApiResponse<{ pins: PinnedMessage[]; count: number }>>(
        `/api/v1/channels/${channelId}/pins`,
      )
      .then((res) => setPins(res.data.pins))
      .catch(() => {})
      .finally(() => setLoadingPins(false));
  }, [channelId]);

  return (
    <div className="pinned-drawer" role="dialog" aria-label="Pinned messages">
      <div className="pinned-drawer-header">
        <h3 className="pinned-drawer-title">Pinned Messages</h3>
        <button className="btn btn-ghost" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <div className="pinned-drawer-body">
        {loadingPins && <p style={{ color: "var(--color-text-secondary)" }}>Loading...</p>}
        {!loadingPins && pins.length === 0 && (
          <p style={{ color: "var(--color-text-secondary)", textAlign: "center", padding: "1rem" }}>
            No pinned messages yet.
          </p>
        )}
        {pins.map((pin) => (
          <div key={pin.id} className="pinned-message-card">
            <div className="pinned-message-meta">
              <span className="pinned-message-author">
                {pin.author.display_name ?? pin.author.username}
              </span>
              <time className="pinned-message-time" dateTime={pin.created_at}>
                {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(pin.created_at))}
              </time>
            </div>
            <p className="pinned-message-content">{pin.content}</p>
            {canManage && (
              <button
                className="btn btn-ghost pinned-message-unpin"
                onClick={() => {
                  void onUnpin(pin.id);
                  setPins((prev) => prev.filter((p) => p.id !== pin.id));
                }}
              >
                Unpin
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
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
    addReaction, removeReaction, pinMessage, unpinMessage,
  } = useMessages(channelId);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevLengthRef = useRef(0);
  const [description, setDescription] = useState<string | null>(initialDescription ?? null);
  const [showPins, setShowPins] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Message[]>([]);
  const [searching, setSearching] = useState(false);
  const [profileTarget, setProfileTarget] = useState<{ userId: string; name: string; rect: DOMRect } | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [threadView, setThreadView] = useState<{ messageId: string; content: string } | null>(null);
  const [threadReplies, setThreadReplies] = useState<Message[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const handleShowProfile = useCallback((userId: string, name: string, rect: DOMRect) => {
    setProfileTarget({ userId, name, rect });
  }, []);

  const handleViewThread = useCallback(async (messageId: string, content: string) => {
    setThreadView({ messageId, content });
    setLoadingThread(true);
    try {
      const res = await api.get<ApiResponse<{ replies: Message[] }>>(
        `/api/v1/channels/${channelId}/messages/${messageId}/replies`,
      );
      setThreadReplies(res.data.replies);
    } catch { setThreadReplies([]); }
    finally { setLoadingThread(false); }
  }, [channelId]);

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
        <div className="channel-topbar-actions">
          <button
            className={`btn btn-ghost topbar-action-btn${showSearch ? " topbar-action-btn--active" : ""}`}
            onClick={() => { setShowSearch((v) => !v); setShowPins(false); }}
            aria-label="Search messages"
            title="Search messages"
          >
            🔍
          </button>
          <button
            className={`btn btn-ghost topbar-action-btn${showPins ? " topbar-action-btn--active" : ""}`}
            onClick={() => { setShowPins((v) => !v); setShowSearch(false); }}
            aria-label="Pinned messages"
            title="Pinned messages"
          >
            📌
          </button>
        </div>
      </div>

      {showPins && (
        <PinnedDrawer
          channelId={channelId}
          onClose={() => setShowPins(false)}
          canManage={isOwner || isModerator}
          onUnpin={unpinMessage}
        />
      )}

      {showSearch && (
        <div className="search-panel" role="search" aria-label="Search messages">
          <form
            className="search-panel-form"
            onSubmit={(e) => {
              e.preventDefault();
              const q = searchQuery.trim();
              if (q.length < 2) return;
              setSearching(true);
              void api
                .get<ApiResponse<{ messages: Message[] }>>(
                  `/api/v1/channels/${channelId}/messages/search?q=${encodeURIComponent(q)}&limit=25`,
                )
                .then((res) => setSearchResults(res.data.messages))
                .catch(() => setSearchResults([]))
                .finally(() => setSearching(false));
            }}
          >
            <input
              className="search-input"
              type="search"
              placeholder="Search messages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search query"
              autoFocus
            />
            <button className="btn btn-primary search-submit" type="submit" disabled={searching || searchQuery.trim().length < 2}>
              {searching ? "..." : "Search"}
            </button>
          </form>
          {searchResults.length > 0 && (
            <div className="search-results">
              {searchResults.map((msg) => (
                <div key={msg.id} className="search-result-card">
                  <div className="search-result-meta">
                    <span className="search-result-author">
                      {msg.author.nickname ?? msg.author.display_name ?? msg.author.username}
                    </span>
                    <time className="search-result-time" dateTime={msg.created_at}>
                      {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(msg.created_at))}
                    </time>
                  </div>
                  <p className="search-result-content">{msg.content}</p>
                </div>
              ))}
            </div>
          )}
          {!searching && searchResults.length === 0 && searchQuery.trim().length >= 2 && (
            <p className="search-no-results">No results found.</p>
          )}
        </div>
      )}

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
                currentUserId={currentUser?.id}
                onEdit={editMessage}
                onDelete={deleteMessage}
                onAddReaction={addReaction}
                onRemoveReaction={removeReaction}
                onPin={pinMessage}
                onUnpin={unpinMessage}
                onShowProfile={handleShowProfile}
                onReply={setReplyTo}
                onViewThread={(id, content) => void handleViewThread(id, content)}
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

      {replyTo && (
        <div className="reply-preview-bar">
          <span className="reply-preview-label">Replying to</span>
          <span className="reply-preview-author">
            {replyTo.author.nickname ?? replyTo.author.display_name ?? replyTo.author.username}
          </span>
          <span className="reply-preview-content">
            {replyTo.content.slice(0, 80)}{replyTo.content.length > 80 ? "…" : ""}
          </span>
          <button className="btn btn-ghost reply-preview-close" onClick={() => setReplyTo(null)} aria-label="Cancel reply">✕</button>
        </div>
      )}

      <MessageInput
        channelId={channelId}
        channelName={channelName}
        onSend={(content, attachmentIds) => {
          const result = sendMessage(content, attachmentIds, replyTo?.id);
          setReplyTo(null);
          return result;
        }}
      />

      {profileTarget && (
        <UserProfileCard
          userId={profileTarget.userId}
          fallbackName={profileTarget.name}
          onClose={() => setProfileTarget(null)}
          anchorRect={profileTarget.rect}
        />
      )}

      {threadView && (
        <div className="thread-panel" role="dialog" aria-label="Thread">
          <div className="thread-panel-header">
            <h3 className="thread-panel-title">Thread</h3>
            <button className="btn btn-ghost" onClick={() => { setThreadView(null); setThreadReplies([]); }} aria-label="Close thread">✕</button>
          </div>
          <div className="thread-panel-original">
            <p className="thread-panel-content">{threadView.content}</p>
          </div>
          <div className="thread-panel-replies">
            {loadingThread && <p style={{ color: "var(--color-text-muted)", padding: "1rem" }}>Loading...</p>}
            {!loadingThread && threadReplies.length === 0 && (
              <p style={{ color: "var(--color-text-muted)", padding: "1rem", textAlign: "center" }}>No replies yet.</p>
            )}
            {threadReplies.map((r) => (
              <div key={r.id} className="thread-reply">
                <span className="thread-reply-author">
                  {r.author.nickname ?? r.author.display_name ?? r.author.username}
                </span>
                <span className="thread-reply-content">{r.content}</span>
                <time className="thread-reply-time" dateTime={r.created_at}>
                  {new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(r.created_at))}
                </time>
              </div>
            ))}
          </div>
          <div className="thread-panel-input">
            <input
              type="text"
              className="thread-reply-input"
              placeholder="Reply to thread..."
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  const input = e.currentTarget;
                  const val = input.value.trim();
                  if (!val) return;
                  input.value = "";
                  void sendMessage(val, undefined, threadView.messageId).then(() => {
                    void handleViewThread(threadView.messageId, threadView.content);
                  });
                }
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
