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

interface VoiceParticipant {
  userId: string;
  muted: boolean;
  stream?: MediaStream;
}

export function useVoice(channelId: string | null) {
  const [connected, setConnected] = useState(false);
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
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
    pc.ontrack = (e) => {
      const [remoteStream] = e.streams;
      setParticipants((prev) =>
        prev.map((p) => (p.userId === remoteUserId ? { ...p, stream: remoteStream } : p)),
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

    return () => {
      unsubJoined();
      unsubLeft();
      unsubSignal();
      unsubState();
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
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

    // Stop local media
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;

    setConnected(false);
    setParticipants([]);
    setMuted(false);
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

  // Auto-disconnect on unmount
  useEffect(() => {
    return () => {
      if (connected) disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { connected, participants, muted, error, connect, disconnect, toggleMute };
}
