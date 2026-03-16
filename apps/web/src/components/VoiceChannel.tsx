/**
 * VoiceChannel component (Phase 5).
 *
 * Renders for `type="voice"` channels. Shows connect/disconnect controls,
 * participant list, and mute toggle. Uses the useVoice hook which manages
 * RTCPeerConnections and WebRTC signaling.
 */

import { useEffect, useRef } from "react";
import { useVoice } from "../hooks/useVoice";

interface VoiceChannelProps {
  channelId: string;
  channelName: string;
}

function ParticipantAudio({ stream }: { stream: MediaStream }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline aria-hidden="true" />;
}

export function VoiceChannel({ channelId, channelName }: VoiceChannelProps) {
  const { connected, participants, muted, error, connect, disconnect, toggleMute } = useVoice(channelId);

  return (
    <section className="main-content" aria-label={`🔊 ${channelName} voice channel`}>
      <div className="channel-topbar" aria-label={`Voice channel: ${channelName}`}>
        <span aria-hidden="true" style={{ opacity: 0.6 }}>🔊</span>
        <span>{channelName}</span>
        <span
          style={{
            marginInlineStart: "auto",
            fontSize: "0.75rem",
            fontWeight: 600,
            color: connected ? "var(--color-success, #4ade80)" : "var(--color-text-secondary)",
          }}
        >
          {connected ? `${participants.length} connected` : "Voice Channel"}
        </span>
      </div>

      <div className="voice-panel">
        {error && (
          <p className="form-error" role="alert" style={{ marginBottom: "1rem" }}>
            {error}
          </p>
        )}

        {!connected ? (
          <div className="voice-idle">
            <div className="voice-idle-icon" aria-hidden="true">🎙️</div>
            <p className="voice-idle-text">
              Click below to join the voice channel.<br />
              Your microphone will be requested.
            </p>
            <button
              className="btn btn-primary voice-connect-btn"
              onClick={() => void connect()}
            >
              Connect to Voice
            </button>
          </div>
        ) : (
          <>
            <div className="voice-controls" role="group" aria-label="Voice controls">
              <button
                className={`btn voice-mute-btn${muted ? " voice-mute-btn--muted" : ""}`}
                onClick={toggleMute}
                aria-pressed={muted}
                aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                title={muted ? "Unmute" : "Mute"}
              >
                {muted ? "🔇 Unmute" : "🎙️ Mute"}
              </button>
              <button
                className="btn btn-ghost voice-disconnect-btn"
                onClick={disconnect}
                aria-label="Disconnect from voice channel"
              >
                Disconnect
              </button>
            </div>

            <div className="voice-participants" aria-label="Voice participants">
              <h3 className="voice-participants-title">
                Participants — {participants.length}
              </h3>
              <ul className="voice-participant-list" role="list">
                {participants.map((p) => (
                  <li key={p.userId} className="voice-participant" role="listitem">
                    <span className="voice-participant-avatar" aria-hidden="true">
                      {p.muted ? "🔇" : "🎙️"}
                    </span>
                    <span className="voice-participant-name">
                      {p.userId.slice(0, 8)}…
                    </span>
                    {p.muted && (
                      <span className="voice-participant-muted" aria-label="muted">muted</span>
                    )}
                    {p.stream && <ParticipantAudio stream={p.stream} />}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
