/**
 * Voice channel hook — WebRTC mesh via WS signaling.
 *
 * Usage:
 *   const { connected, participants, muted, connect, disconnect, toggleMute } = useVoice(channelId);
 *
 * Each remote participant gets an RTCPeerConnection.
 * The channel caller (joiner) initiates offers to all existing participants.
 * Existing participants receive the offer and respond with an answer.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { api, type ApiResponse } from "../lib/api";
import { wsClient } from "../lib/ws";
import { ServerEvent, ClientEvent } from "@constellia/shared";

interface IceServer {
  urls: string;
  username?: string;
  credential?: string;
}

export interface VoiceParticipant {
  userId: string;
  muted: boolean;
  stream?: MediaStream | undefined;
  videoEnabled?: boolean | undefined;
  screenSharing?: boolean | undefined;
  videoStream?: MediaStream | undefined;
  screenStream?: MediaStream | undefined;
}

export function useVoice(channelId: string | null) {
  const [connected, setConnected] = useState(false);
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<MediaStream | null>(null);
  const localScreenRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const iceServersRef = useRef<IceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]);
  const channelIdRef = useRef(channelId);
  channelIdRef.current = channelId;

  const createPeer = useCallback((remoteUserId: string, polite: boolean): RTCPeerConnection => {
    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });

    // Add local tracks
    localStreamRef.current?.getTracks().forEach((track) => {
      pc.addTrack(track, localStreamRef.current!);
    });

    // ICE candidates → relay via WS
    pc.onicecandidate = (e) => {
      if (!e.candidate || !channelIdRef.current) return;
      wsClient.send({ event: ClientEvent.VOICE_SIGNAL, payload: {
        to: remoteUserId,
        channel_id: channelIdRef.current,
        type: "ice-candidate",
        data: e.candidate,
      } });
    };

    // Remote tracks → attach to participant stream
    // Track kind determines which stream property to update
    pc.ontrack = (e) => {
      const [remoteStream] = e.streams;
      const trackKind = e.track.kind; // "audio" or "video"

      setParticipants((prev): VoiceParticipant[] =>
        prev.map((p): VoiceParticipant => {
          if (p.userId !== remoteUserId) return p;
          if (trackKind === "audio") {
            return { ...p, stream: remoteStream };
          }
          // Video tracks — distinguish camera vs screen by stream id convention
          // The sender labels screen share streams with id starting with "screen-"
          if (remoteStream && remoteStream.id.startsWith("screen-")) {
            return { ...p, screenStream: remoteStream, screenSharing: true };
          }
          return { ...p, videoStream: remoteStream, videoEnabled: true };
        }),
      );
    };

    // Polite peer perfect negotiation — initiate offer
    if (!polite) {
      void (async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        wsClient.send({ event: ClientEvent.VOICE_SIGNAL, payload: {
          to: remoteUserId,
          channel_id: channelIdRef.current,
          type: "offer",
          data: offer,
        } });
      })();
    }

    peersRef.current.set(remoteUserId, pc);
    return pc;
  }, []);

  const handleSignal = useCallback(
    async (payload: unknown) => {
      const { from, channel_id, type, data } = payload as {
        from: string;
        channel_id: string;
        type: string;
        data: RTCSessionDescriptionInit | RTCIceCandidateInit;
      };
      if (channel_id !== channelIdRef.current) return;

      let pc = peersRef.current.get(from);
      if (!pc) {
        // Polite peer — responder
        pc = createPeer(from, true);
      }

      if (type === "offer") {
        await pc.setRemoteDescription(new RTCSessionDescription(data as RTCSessionDescriptionInit));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        wsClient.send({ event: ClientEvent.VOICE_SIGNAL, payload: {
          to: from,
          channel_id,
          type: "answer",
          data: answer,
        } });
      } else if (type === "answer") {
        await pc.setRemoteDescription(new RTCSessionDescription(data as RTCSessionDescriptionInit));
      } else if (type === "ice-candidate") {
        await pc.addIceCandidate(new RTCIceCandidate(data as RTCIceCandidateInit));
      }
    },
    [createPeer],
  );

  // Subscribe to WS voice events
  useEffect(() => {
    if (!channelId) return;

    const unsubJoined = wsClient.on(ServerEvent.VOICE_USER_JOINED, (payload: unknown) => {
      const { user_id, participants: ids } = payload as { user_id: string; channel_id: string; participants: string[] };
      setParticipants(ids.map((id) => ({ userId: id, muted: false })));
      // user_id is the NEW joiner — existing participants initiate offers to them
      if (user_id !== undefined && !peersRef.current.has(user_id) && localStreamRef.current) {
        createPeer(user_id, false);
      }
    });

    const unsubLeft = wsClient.on(ServerEvent.VOICE_USER_LEFT, (payload: unknown) => {
      const { user_id, participants: ids } = payload as { user_id: string; channel_id: string; participants: string[] };
      const pc = peersRef.current.get(user_id);
      if (pc) { pc.close(); peersRef.current.delete(user_id); }
      setParticipants(ids.map((id) => ({ userId: id, muted: false })));
    });

    const unsubSignal = wsClient.on(ServerEvent.VOICE_SIGNAL, (payload: unknown) => {
      void handleSignal(payload);
    });

    const unsubState = wsClient.on(ServerEvent.VOICE_STATE, (payload: unknown) => {
      const { channel_id, participants: ids, user_id, muted: isMuted } = payload as {
        channel_id: string;
        participants?: string[];
        user_id?: string;
        muted?: boolean;
      };
      if (channel_id !== channelId) return;
      if (ids) {
        setParticipants(ids.map((id) => ({ userId: id, muted: false })));
      }
      if (user_id !== undefined && isMuted !== undefined) {
        setParticipants((prev) =>
          prev.map((p) => (p.userId === user_id ? { ...p, muted: isMuted } : p)),
        );
      }
    });

    const unsubVideo = wsClient.on(ServerEvent.VOICE_VIDEO_STATE, (payload: unknown) => {
      const { channel_id, user_id, enabled } = payload as {
        channel_id: string; user_id: string; enabled: boolean;
      };
      if (channel_id !== channelId) return;
      setParticipants((prev) =>
        prev.map((p) => (p.userId === user_id ? { ...p, videoEnabled: enabled } : p)),
      );
    });

    const unsubScreen = wsClient.on(ServerEvent.VOICE_SCREEN_STATE, (payload: unknown) => {
      const { channel_id, user_id, enabled } = payload as {
        channel_id: string; user_id: string; enabled: boolean;
      };
      if (channel_id !== channelId) return;
      setParticipants((prev) =>
        prev.map((p) => (p.userId === user_id ? { ...p, screenSharing: enabled } : p)),
      );
    });

    return () => {
      unsubJoined();
      unsubLeft();
      unsubSignal();
      unsubState();
      unsubVideo();
      unsubScreen();
    };
  }, [channelId, createPeer, handleSignal]);

  const connect = useCallback(async () => {
    if (!channelId || connected) return;
    setError(null);

    try {
      // Fetch TURN credentials
      const turnRes = await api.get<ApiResponse<{ ice_servers: IceServer[] }>>(
        `/api/v1/voice/${channelId}/turn`,
      );
      iceServersRef.current = turnRes.data.ice_servers;
    } catch { /* fall back to STUN only */ }

    try {
      const audioDeviceId = localStorage.getItem("constellia_audio_input");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioDeviceId && audioDeviceId !== "default" ? { deviceId: audioDeviceId } : true,
        video: false
      });
      localStreamRef.current = stream;
    } catch {
      setError("Microphone access denied. Please allow microphone access to join voice.");
      return;
    }

    wsClient.send({ event: ClientEvent.VOICE_JOIN, payload: { channel_id: channelId } });
    setConnected(true);
  }, [channelId, connected]);

  const disconnect = useCallback(() => {
    if (!channelId) return;

    wsClient.send({ event: ClientEvent.VOICE_LEAVE, payload: { channel_id: channelId } });

    // Close all peer connections
    for (const pc of peersRef.current.values()) pc.close();
    peersRef.current.clear();

    // Stop all local media
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    localVideoRef.current?.getTracks().forEach((t) => t.stop());
    localVideoRef.current = null;
    localScreenRef.current?.getTracks().forEach((t) => t.stop());
    localScreenRef.current = null;

    setConnected(false);
    setParticipants([]);
    setMuted(false);
    setVideoEnabled(false);
    setScreenSharing(false);
  }, [channelId]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current || !channelId) return;
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (!audioTrack) return;
    audioTrack.enabled = !audioTrack.enabled;
    const newMuted = !audioTrack.enabled;
    setMuted(newMuted);
    wsClient.send({ event: ClientEvent.VOICE_MUTE, payload: { channel_id: channelId, muted: newMuted } });
  }, [channelId]);

  const toggleDeafen = useCallback(() => {
    const newDeafened = !deafened;
    setDeafened(newDeafened);
  }, [deafened]);

  /** Add a track to all existing peer connections and renegotiate. */
  const addTrackToAllPeers = useCallback((track: MediaStreamTrack, stream: MediaStream) => {
    for (const [remoteUserId, pc] of peersRef.current) {
      pc.addTrack(track, stream);
      // Renegotiate — create and send a new offer
      void (async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        wsClient.send({ event: ClientEvent.VOICE_SIGNAL, payload: {
          to: remoteUserId,
          channel_id: channelIdRef.current,
          type: "offer",
          data: offer,
        } });
      })();
    }
  }, []);

  /** Remove a track from all existing peer connections and renegotiate. */
  const removeTrackFromAllPeers = useCallback((track: MediaStreamTrack) => {
    for (const [remoteUserId, pc] of peersRef.current) {
      const sender = pc.getSenders().find((s) => s.track === track);
      if (sender) pc.removeTrack(sender);
      // Renegotiate
      void (async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        wsClient.send({ event: ClientEvent.VOICE_SIGNAL, payload: {
          to: remoteUserId,
          channel_id: channelIdRef.current,
          type: "offer",
          data: offer,
        } });
      })();
    }
  }, []);

  /** Toggle webcam video on/off. */
  const toggleVideo = useCallback(async () => {
    if (!connected || !channelId) return;

    if (videoEnabled) {
      // Stop video
      const stream = localVideoRef.current;
      if (stream) {
        stream.getTracks().forEach((t) => {
          removeTrackFromAllPeers(t);
          t.stop();
        });
        localVideoRef.current = null;
      }
      setVideoEnabled(false);
      wsClient.send({ event: ClientEvent.VOICE_VIDEO, payload: { channel_id: channelId, enabled: false } });
    } else {
      // Start video
      try {
        const videoDeviceId = localStorage.getItem("constellia_video_input");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoDeviceId && videoDeviceId !== "default" ? { deviceId: videoDeviceId } : true,
        });
        localVideoRef.current = stream;
        stream.getVideoTracks().forEach((t) => addTrackToAllPeers(t, stream));
        setVideoEnabled(true);
        wsClient.send({ event: ClientEvent.VOICE_VIDEO, payload: { channel_id: channelId, enabled: true } });
      } catch {
        setError("Camera access denied.");
      }
    }
  }, [connected, channelId, videoEnabled, addTrackToAllPeers, removeTrackFromAllPeers]);

  /** Toggle screen sharing on/off. */
  const toggleScreenShare = useCallback(async () => {
    if (!connected || !channelId) return;

    if (screenSharing) {
      // Stop screen share
      const stream = localScreenRef.current;
      if (stream) {
        stream.getTracks().forEach((t) => {
          removeTrackFromAllPeers(t);
          t.stop();
        });
        localScreenRef.current = null;
      }
      setScreenSharing(false);
      wsClient.send({ event: ClientEvent.VOICE_SCREEN, payload: { channel_id: channelId, enabled: false } });
    } else {
      // Start screen share
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });

        // When user clicks "Stop sharing" in the browser chrome, auto-stop
        stream.getVideoTracks()[0]?.addEventListener("ended", () => {
          stream.getTracks().forEach((t) => {
            removeTrackFromAllPeers(t);
            t.stop();
          });
          localScreenRef.current = null;
          setScreenSharing(false);
          wsClient.send({ event: ClientEvent.VOICE_SCREEN, payload: { channel_id: channelId, enabled: false } });
        });

        localScreenRef.current = stream;
        stream.getVideoTracks().forEach((t) => addTrackToAllPeers(t, stream));
        setScreenSharing(true);
        wsClient.send({ event: ClientEvent.VOICE_SCREEN, payload: { channel_id: channelId, enabled: true } });
      } catch {
        // User cancelled the picker — not an error
      }
    }
  }, [connected, channelId, screenSharing, addTrackToAllPeers, removeTrackFromAllPeers]);

  // Auto-disconnect on unmount
  useEffect(() => {
    return () => {
      if (connected) disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    connected, participants, muted, deafened, videoEnabled, screenSharing, error,
    connect, disconnect, toggleMute, toggleDeafen, toggleVideo, toggleScreenShare,
    localVideoStream: localVideoRef.current,
    localScreenStream: localScreenRef.current,
  };
}
