/**
 * DmThread — the E2E-encrypted direct message conversation view.
 */

import { useState, useEffect, useRef } from "react";
import { useCurrentUser } from "../context/AppContext";
import type { DmMessage } from "../hooks/useDms";

interface DmThreadProps {
  conversationId: string | null;  // null = pending (first message creates it)
  peerId: string;
  peerName: string;
  messages: DmMessage[];
  loading: boolean;
  onSend: (plaintext: string) => Promise<void>;
  onBack: () => void;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return "Today";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export function DmThread({ conversationId, peerId: _peerId, peerName, messages, loading, onSend, onBack }: DmThreadProps) {
  const user = useCurrentUser();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend(text);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send");
    } finally {
      setSending(false);
    }
  };

  // Group messages by date
  const grouped: Array<{ date: string; msgs: DmMessage[] }> = [];
  for (const msg of messages) {
    const d = formatDate(msg.created_at);
    const last = grouped[grouped.length - 1];
    if (last && last.date === d) {
      last.msgs.push(msg);
    } else {
      grouped.push({ date: d, msgs: [msg] });
    }
  }

  return (
    <main id="main-content" className="main-content dm-thread" aria-label={`Conversation with ${peerName}`}>
      {/* Header */}
      <div className="message-area-header">
        <button
          className="btn btn-ghost"
          aria-label="Back to DM list"
          onClick={onBack}
          style={{ marginInlineEnd: "0.5rem", padding: "0.25rem 0.5rem" }}
        >
          ←
        </button>
        <span style={{ fontWeight: 600 }}>{peerName}</span>
        <span
          aria-label="End-to-end encrypted"
          title="Messages are end-to-end encrypted"
          style={{ marginInlineStart: "0.5rem", fontSize: "0.8rem", opacity: 0.55 }}
        >
          🔒 E2E encrypted
        </span>
      </div>

      {/* Message list */}
      <div className="messages-list" role="log" aria-live="polite" aria-label="Messages">
        {loading && (
          <div className="empty-state" style={{ fontSize: "0.875rem" }}>Loading…</div>
        )}

        {!loading && messages.length === 0 && (
          <div className="empty-state">
            <span aria-hidden="true" style={{ fontSize: "2rem" }}>🔒</span>
            <p>No messages yet. All messages are end-to-end encrypted.</p>
            {conversationId === null && (
              <p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
                Send a message to start the conversation.
              </p>
            )}
          </div>
        )}

        {grouped.map(({ date, msgs }) => (
          <div key={date}>
            <div className="message-date-divider" aria-label={`Messages from ${date}`}>
              <span>{date}</span>
            </div>
            {msgs.map((msg) => {
              const isMine = msg.sender_id === user?.id;
              return (
                <div
                  key={msg.id}
                  className={`dm-message ${isMine ? "dm-message--mine" : "dm-message--theirs"}`}
                >
                  {!isMine && (
                    <span className="dm-message-sender">
                      {msg.sender_display_name ?? msg.sender_username ?? msg.sender_id.slice(0, 8)}
                    </span>
                  )}
                  <div className="dm-bubble">
                    {msg.deleted_at ? (
                      <em style={{ opacity: 0.55, fontSize: "0.875rem" }}>Message deleted</em>
                    ) : msg.decryptError ? (
                      <span style={{ color: "var(--color-danger)", fontSize: "0.875rem" }}>
                        ⚠ Could not decrypt this message
                      </span>
                    ) : (
                      <span style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                        {msg.plaintext}
                      </span>
                    )}
                  </div>
                  <time
                    className="dm-message-time"
                    dateTime={msg.created_at}
                    aria-label={new Date(msg.created_at).toLocaleString()}
                  >
                    {formatTime(msg.created_at)}
                  </time>
                </div>
              );
            })}
          </div>
        ))}

        <div ref={bottomRef} aria-hidden="true" />
      </div>

      {/* Input */}
      <div className="message-input-area">
        {error && (
          <div role="alert" style={{ color: "var(--color-danger)", fontSize: "0.875rem", padding: "0.25rem 0.75rem" }}>
            {error}
          </div>
        )}
        <div className="message-input-row">
          <textarea
            className="message-input"
            placeholder={`Message ${peerName} (end-to-end encrypted)`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            rows={1}
            aria-label={`Message ${peerName}`}
            disabled={sending}
          />
          <button
            className="btn btn-primary"
            onClick={() => void handleSend()}
            disabled={!draft.trim() || sending}
            aria-label="Send message"
          >
            Send
          </button>
        </div>
      </div>
    </main>
  );
}
