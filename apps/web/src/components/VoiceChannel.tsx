/**
 * VoiceChannel component (Phase 5 + Phase 11).
 *
 * Renders for `type="voice"` channels. Shows connect/disconnect controls,
 * participant list, mute toggle, camera toggle, and screen share.
 * Uses the useVoice hook which manages RTCPeerConnections and WebRTC signaling.
 */

import { useEffect, useRef } from "react";
import { useVoice, type VoiceParticipant } from "../hooks/useVoice";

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

function VideoFeed({ stream, label, muted: isMuted = false }: { stream: MediaStream; label: string; muted?: boolean | undefined }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="voice-video-feed" aria-label={label}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isMuted}
        className="voice-video-element"
      />
      <span className="voice-video-label">{label}</span>
    </div>
  );
}

export function VoiceChannel({ channelId, channelName }: VoiceChannelProps) {
  const {
    connected, participants, muted, videoEnabled, screenSharing, error,
    connect, disconnect, toggleMute, toggleVideo, toggleScreenShare,
    localVideoStream, localScreenStream,
  } = useVoice(channelId);

  // Collect all video/screen streams to display in a grid
  const videoFeeds: { stream: MediaStream; label: string; muted?: boolean }[] = [];

  // Local camera preview
  if (localVideoStream) {
    videoFeeds.push({ stream: localVideoStream, label: "You (Camera)", muted: true });
  }
  // Local screen share preview
  if (localScreenStream) {
    videoFeeds.push({ stream: localScreenStream, label: "You (Screen)", muted: true });
  }
  // Remote feeds
  for (const p of participants) {
    if (p.videoStream) {
      videoFeeds.push({ stream: p.videoStream, label: `${p.userId.slice(0, 8)}… (Camera)` });
    }
    if (p.screenStream) {
      videoFeeds.push({ stream: p.screenStream, label: `${p.userId.slice(0, 8)}… (Screen)` });
    }
  }

  return (
    <section className="main-content" aria-label={`Voice channel: ${channelName}`}>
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
            {/* Video grid */}
            {videoFeeds.length > 0 && (
              <div
                className="voice-video-grid"
                role="region"
                aria-label="Video feeds"
                style={{
                  gridTemplateColumns: videoFeeds.length === 1 ? "1fr"
                    : videoFeeds.length <= 4 ? "1fr 1fr"
                    : "1fr 1fr 1fr",
                }}
              >
                {videoFeeds.map((feed, i) => (
                  <VideoFeed
                    key={`${feed.label}-${i}`}
                    stream={feed.stream}
                    label={feed.label}
                    muted={feed.muted}
                  />
                ))}
              </div>
            )}

            {/* Controls */}
            <div className="voice-controls" role="group" aria-label="Voice controls">
              <button
                className={`btn voice-control-btn${muted ? " voice-control-btn--active" : ""}`}
                onClick={toggleMute}
                aria-pressed={muted}
                aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                title={muted ? "Unmute" : "Mute"}
              >
                {muted ? "🔇 Unmute" : "🎙️ Mute"}
              </button>
              <button
                className={`btn voice-control-btn${videoEnabled ? " voice-control-btn--active" : ""}`}
                onClick={() => void toggleVideo()}
                aria-pressed={videoEnabled}
                aria-label={videoEnabled ? "Turn off camera" : "Turn on camera"}
                title={videoEnabled ? "Camera Off" : "Camera On"}
              >
                {videoEnabled ? "📷 Cam Off" : "📷 Cam On"}
              </button>
              <button
                className={`btn voice-control-btn${screenSharing ? " voice-control-btn--active" : ""}`}
                onClick={() => void toggleScreenShare()}
                aria-pressed={screenSharing}
                aria-label={screenSharing ? "Stop screen share" : "Share screen"}
                title={screenSharing ? "Stop Sharing" : "Share Screen"}
              >
                {screenSharing ? "🖥️ Stop Share" : "🖥️ Share"}
              </button>
              <button
                className="btn btn-ghost voice-disconnect-btn"
                onClick={disconnect}
                aria-label="Disconnect from voice channel"
              >
                Disconnect
              </button>
            </div>

            {/* Participant list */}
            <div className="voice-participants" aria-label="Voice participants">
              <h3 className="voice-participants-title">
                Participants — {participants.length}
              </h3>
              {participants.length === 0 ? (
                <p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)", textAlign: "center", padding: "1rem" }}>
                  No other participants
                </p>
              ) : (
                <ul className="voice-participant-list" role="list">
                  {participants.map((p) => (
                    <li key={p.userId} className="voice-participant" role="listitem">
                      <span
                        className="voice-participant-avatar"
                        title={p.userId}
                        aria-hidden="true"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: "1.75rem",
                          height: "1.75rem",
                          borderRadius: "50%",
                          background: p.muted ? "rgba(248, 113, 113, 0.15)" : "rgba(88, 101, 242, 0.15)",
                          fontSize: "0.875rem",
                          fontWeight: 600,
                        }}
                      >
                        {p.muted ? "🔇" : "🎙️"}
                      </span>
                      <span className="voice-participant-name">
                        {p.userId.slice(0, 12)}
                      </span>
                      {p.muted && (
                        <span className="voice-participant-badge voice-participant-badge--muted" aria-label="muted">Muted</span>
                      )}
                      {p.videoEnabled && (
                        <span className="voice-participant-badge voice-participant-badge--video" aria-label="camera on">📷</span>
                      )}
                      {p.screenSharing && (
                        <span className="voice-participant-badge voice-participant-badge--screen" aria-label="sharing screen">🖥️</span>
                      )}
                      {p.stream && <ParticipantAudio stream={p.stream} />}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
