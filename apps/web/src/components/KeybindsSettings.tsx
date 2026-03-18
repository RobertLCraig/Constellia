import { useState, useEffect } from "react";
import { api, type ApiResponse } from "../lib/api";

const DEFAULT_KEYBINDS = {
  toggle_mute: "M",
  toggle_deafen: "D",
  push_to_talk: "Ctrl",
  toggle_overlay: "Shift+Z",
};

export function KeybindsSettings() {
  const [keybinds, setKeybinds] = useState<Record<string, string>>({});
  const [recording, setRecording] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("constellia_keybinds");
    if (saved) {
      try {
        setKeybinds(JSON.parse(saved));
      } catch {
        setKeybinds(DEFAULT_KEYBINDS);
      }
    } else {
      setKeybinds(DEFAULT_KEYBINDS);
    }
  }, []);

  const handleRecord = (action: string) => {
    setRecording(action);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();

    const keys = [];
    if (e.ctrlKey) keys.push("Ctrl");
    if (e.shiftKey) keys.push("Shift");
    if (e.altKey) keys.push("Alt");
    if (e.metaKey) keys.push("Meta");
    
    if (!["Control", "Shift", "Alt", "Meta"].includes(e.key)) {
      keys.push(e.key.toUpperCase());
    }

    const value = keys.join("+");
    if (value) {
      const next = { ...keybinds, [recording]: value };
      setKeybinds(next);
      localStorage.setItem("constellia_keybinds", JSON.stringify(next));
      void api.patch("/api/v1/account/settings", { keybinds: next });
      setRecording(null);
    }
  };

  useEffect(() => {
    if (recording) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [recording]);

  return (
    <div className="keybinds-settings">
      <p style={{ fontSize: "0.8125rem", color: "var(--color-text-muted)", marginBlockEnd: "1rem" }}>
        Click an action to start recording a new keybind. Esc to cancel.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        {Object.entries(keybinds).map(([action, value]) => (
          <div key={action} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem", background: "rgba(255,255,255,0.03)", borderRadius: "4px" }}>
            <span style={{ fontSize: "0.875rem", textTransform: "capitalize" }}>{action.replace(/_/g, " ")}</span>
            <button
              className={`btn ${recording === action ? "btn-primary" : "btn-ghost"}`}
              style={{ minWidth: "80px", fontSize: "0.8125rem" }}
              onClick={() => handleRecord(action)}
            >
              {recording === action ? "Recording..." : value || "None"}
            </button>
          </div>
        ))}
      </div>
      <button
        className="btn btn-ghost"
        style={{ marginBlockStart: "1rem", fontSize: "0.8125rem" }}
        onClick={() => {
          setKeybinds(DEFAULT_KEYBINDS);
          localStorage.setItem("constellia_keybinds", JSON.stringify(DEFAULT_KEYBINDS));
          void api.patch("/api/v1/account/settings", { keybinds: DEFAULT_KEYBINDS });
        }}
      >
        Reset to Defaults
      </button>
    </div>
  );
}
