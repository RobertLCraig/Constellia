import { useEffect, useRef } from "react";
import { useMessages, type Message } from "../hooks/useMessages";
import { useCurrentUser } from "../context/AppContext";
import { MessageInput } from "./MessageInput";

interface MessageAreaProps {
  channelId: string;
  channelName: string;
}

function MessageRow({ message, isOwn }: { message: Message; isOwn: boolean }) {
  const initials = (message.author.display_name ?? message.author.username)
    .slice(0, 2)
    .toUpperCase();

  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(message.created_at));

  return (
    <article className="message-row" aria-label={`Message from ${message.author.display_name ?? message.author.username}`}>
      <div className="message-avatar" aria-hidden="true" style={{ backgroundColor: isOwn ? "var(--color-accent)" : undefined }}>
        {initials}
      </div>
      <div className="message-body">
        <div className="message-meta">
          <span className="message-author">{message.author.display_name ?? message.author.username}</span>
          <time className="message-time" dateTime={message.created_at}>{time}</time>
        </div>
        <p className="message-content">{message.content}</p>
      </div>
    </article>
  );
}

export function MessageArea({ channelId, channelName }: MessageAreaProps) {
  const currentUser = useCurrentUser();
  const { messages, loading, hasMore, loadMore, sendMessage, deleteMessage } = useMessages(channelId);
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

        {messages.map((msg) => (
          <MessageRow
            key={msg.id}
            message={msg}
            isOwn={msg.author_id === currentUser?.id}
          />
        ))}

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
