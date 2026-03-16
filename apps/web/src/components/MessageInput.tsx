import { useState, useRef, type KeyboardEvent } from "react";
import { useTyping } from "../hooks/useTyping";

interface MessageInputProps {
  channelId: string;
  channelName: string;
  onSend: (content: string) => Promise<void>;
}

export function MessageInput({ channelId, channelName, onSend }: MessageInputProps) {
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const { typingUsers, onInput, onBlur } = useTyping(channelId);
  const ref = useRef<HTMLTextAreaElement>(null);

  const handleSend = async () => {
    const content = value.trim();
    if (!content || sending) return;

    setSending(true);
    try {
      await onSend(content);
      setValue("");
      if (ref.current) {
        ref.current.style.height = "auto";
      }
    } catch { /* silent — typing state should reflect error via toast in Phase 2 */ }
    finally {
      setSending(false);
      ref.current?.focus();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value);
    onInput();
    // Auto-resize
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };

  const typingText =
    typingUsers.length === 0
      ? ""
      : typingUsers.length === 1
        ? `Someone is typing…`
        : `${typingUsers.length} people are typing…`;

  return (
    <div className="message-input-area">
      <div
        className="message-input-wrapper"
        role="form"
        aria-label={`Send a message to #${channelName}`}
      >
        <textarea
          ref={ref}
          className="message-input-field"
          placeholder={`Message #${channelName}`}
          aria-label={`Message #${channelName}`}
          rows={1}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={onBlur}
          disabled={sending}
          maxLength={4000}
        />
        <button
          className="btn btn-primary"
          style={{ padding: "0.375rem 0.75rem", width: "auto" }}
          onClick={() => void handleSend()}
          disabled={!value.trim() || sending}
          aria-label="Send message"
        >
          Send
        </button>
      </div>
      <p
        className="typing-indicator"
        aria-live="polite"
        aria-atomic="true"
        role="status"
      >
        {typingText}
      </p>
    </div>
  );
}
