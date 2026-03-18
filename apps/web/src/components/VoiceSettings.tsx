import { useState, useEffect, useRef } from "react";
import { api, type ApiResponse } from "../lib/api";

export function VoiceSettings() {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioInput, setAudioInput] = useState<string>(localStorage.getItem("constellia_audio_input") || "default");
  const [audioOutput, setAudioOutput] = useState<string>(localStorage.getItem("constellia_audio_output") || "default");
  const [videoInput, setVideoInput] = useState<string>(localStorage.getItem("constellia_video_input") || "default");
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const loadDevices = async () => {
      try {
        // Request permissions first to get labels
        await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        const devs = await navigator.mediaDevices.enumerateDevices();
        setDevices(devs);
      } catch (err) {
        console.error("Failed to enumerate devices", err);
      }
    };
    void loadDevices();

    return () => {
      previewStream?.getTracks().forEach(t => t.stop());
    };
  }, []);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = previewStream;
    }
  }, [previewStream]);

  const togglePreview = async () => {
    if (previewStream) {
      previewStream.getTracks().forEach(t => t.stop());
      setPreviewStream(null);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoInput === "default" ? true : { deviceId: videoInput }
      });
      setPreviewStream(stream);
    } catch (err) {
      console.error("Preview failed", err);
    }
  };

  const handleSave = (key: string, value: string, setter: (v: string) => void) => {
    localStorage.setItem(key, value);
    setter(value);
  };

  return (
    <div className="voice-settings">
      <div className="settings-field">
        <label className="settings-label">Input Device (Microphone)</label>
        <select
          className="settings-select"
          value={audioInput}
          onChange={(e) => handleSave("constellia_audio_input", e.target.value, setAudioInput)}
        >
          <option value="default">Default</option>
          {devices.filter(d => d.kind === "audioinput").map(d => (
            <option key={d.deviceId} value={d.deviceId}>{d.label || "Microphone"}</option>
          ))}
        </select>
      </div>

      <div className="settings-field">
        <label className="settings-label">Output Device (Speakers)</label>
        <select
          className="settings-select"
          value={audioOutput}
          onChange={(e) => handleSave("constellia_audio_output", e.target.value, setAudioOutput)}
        >
          <option value="default">Default</option>
          {devices.filter(d => d.kind === "audiooutput").map(d => (
            <option key={d.deviceId} value={d.deviceId}>{d.label || "Speaker"}</option>
          ))}
        </select>
      </div>

      <div className="settings-field">
        <label className="settings-label">Video Device (Webcam)</label>
        <select
          className="settings-select"
          value={videoInput}
          onChange={(e) => handleSave("constellia_video_input", e.target.value, setVideoInput)}
        >
          <option value="default">Default</option>
          {devices.filter(d => d.kind === "videoinput").map(d => (
            <option key={d.deviceId} value={d.deviceId}>{d.label || "Camera"}</option>
          ))}
        </select>
      </div>

      <div className="video-preview-container" style={{ marginBlockStart: "1rem" }}>
        <button className="btn btn-secondary" onClick={togglePreview} style={{ marginBottom: "0.5rem" }}>
          {previewStream ? "Stop Preview" : "Preview Camera"}
        </button>
        {previewStream && (
          <div style={{ background: "#000", borderRadius: "8px", overflow: "hidden", aspectRatio: "16/9" }}>
            <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
        )}
      </div>
    </div>
  );
}
