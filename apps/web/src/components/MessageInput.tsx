import { useState, useRef, type KeyboardEvent } from "react";
import { useTyping } from "../hooks/useTyping";
import { api, type ApiResponse } from "../lib/api";

interface AttachmentMeta {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
}

interface MessageInputProps {
  channelId: string;
  channelName: string;
  onSend: (content: string, attachmentIds?: string[]) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessageInput({ channelId, channelName, onSend }: MessageInputProps) {
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentMeta[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const { typingUsers, onInput, onBlur } = useTyping(channelId);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSend = async () => {
    const content = value.trim();
    if ((!content && pendingAttachments.length === 0) || sending) return;

    setSending(true);
    try {
      await onSend(content || "\u200b", pendingAttachments.map((a) => a.id));
      setValue("");
      setPendingAttachments([]);
      if (textRef.current) textRef.current.style.height = "auto";
    } catch { /* silent */ }
    finally {
      setSending(false);
      textRef.current?.focus();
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
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    e.target.value = ""; // reset so same file can be re-selected
    setUploadError("");
    setUploading(true);

    for (const file of files) {
      const form = new FormData();
      form.append("file", file);
      try {
        const res = await api.post<ApiResponse<{ attachment: AttachmentMeta & { url: string } }>>(
          `/api/v1/channels/${channelId}/attachments`,
          form,
        );
        setPendingAttachments((prev) => [...prev, res.data.attachment]);
      } catch {
        setUploadError(`Failed to upload ${file.name}. Check file type/size.`);
      }
    }
    setUploading(false);
  };

  const removeAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const typingText =
    typingUsers.length === 0
      ? ""
      : typingUsers.length === 1
        ? "Someone is typing…"
        : `${typingUsers.length} people are typing…`;

  return (
    <div className="message-input-area">
      {/* Pending attachments preview */}
      {pendingAttachments.length > 0 && (
        <div className="attachment-previews" aria-label="Pending attachments">
          {pendingAttachments.map((a) => (
            <div key={a.id} className="attachment-preview-chip">
              <span className="attachment-chip-icon" aria-hidden="true">
                {a.mime_type.startsWith("image/") ? "🖼️" : a.mime_type.startsWith("video/") ? "🎬" : a.mime_type.startsWith("audio/") ? "🎵" : "📎"}
              </span>
              <span className="attachment-chip-name" title={a.filename}>{a.filename}</span>
              <span className="attachment-chip-size">{formatBytes(a.size_bytes)}</span>
              <button
                className="attachment-chip-remove"
                onClick={() => removeAttachment(a.id)}
                aria-label={`Remove ${a.filename}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {uploadError && (
        <p className="form-error" role="alert" style={{ fontSize: "0.8rem", marginInline: "0.75rem" }}>
          {uploadError}
        </p>
      )}

      <div
        className="message-input-wrapper"
        role="form"
        aria-label={`Send a message to #${channelName}`}
      >
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.pdf,.zip,.txt,.docx,.xlsx"
          style={{ display: "none" }}
          onChange={(e) => void handleFileChange(e)}
          aria-hidden="true"
        />

        {/* Attachment button */}
        <button
          className="btn btn-ghost message-attach-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending || uploading}
          aria-label="Attach file"
          title="Attach file"
          type="button"
        >
          {uploading ? "⏳" : "📎"}
        </button>

        <textarea
          ref={textRef}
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
          disabled={(!value.trim() && pendingAttachments.length === 0) || sending || uploading}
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
