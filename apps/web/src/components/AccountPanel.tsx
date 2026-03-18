/**
 * Account settings slide-out panel.
 *
 * Shows: user info, data export, email verification status, sign out.
 */

import { useState, useEffect, useRef } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp, useCurrentUser } from "../context/AppContext";
import { exportKeyBackup, importKeyBackup } from "../lib/keyBackup";
import { hasKeyBundle } from "../lib/e2e";
import type { ThemeId, FontId } from "@constellia/theme";
import { LanguageSelector } from "./LanguageSelector";
import { VoiceSettings } from "./VoiceSettings";
import { KeybindsSettings } from "./KeybindsSettings";

interface ExportJob {
  id: string;
  status: string;
  requested_at: string;
  completed_at: string | null;
  file_size_bytes: string | null;
  expires_at: string | null;
  download_token: string | null;
}

interface UserSession {
  id: string;
  user_agent: string | null;
  last_used_at: string;
  created_at: string;
  expires_at: string;
}

interface UserProfile {
  bio: string | null;
  tagline: string | null;
  age: number | null;
  public_email: string | null;
}

interface UserSettings {
  keybinds: Record<string, string> | null;
  appearance_custom: Record<string, any> | null;
  reduced_motion: boolean;
  notifications_enabled: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

const themeOptions: { id: ThemeId; label: string }[] = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "high-contrast-dark", label: "High Contrast Dark" },
  { id: "high-contrast-light", label: "High Contrast Light" },
];

const fontOptions: { id: FontId; label: string }[] = [
  { id: "system", label: "System Default" },
  { id: "inter", label: "Inter" },
  { id: "opendyslexic", label: "OpenDyslexic" },
  { id: "atkinson", label: "Atkinson Hyperlegible" },
  { id: "monospace", label: "Monospace" },
];

const fontSizeOptions = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
  { id: "extra-large", label: "Extra Large" },
];

export function AccountPanel({ open, onClose }: Props) {
  const { logout, state, setTheme, setFont, setFontSize } = useApp();
  const user = useCurrentUser();
  const [exportJobs, setExportJobs] = useState<ExportJob[]>([]);
  const [requesting, setRequesting] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const [sendingVerify, setSendingVerify] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState("");
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [profile, setProfile] = useState<UserProfile>({ bio: "", tagline: "", age: null, public_email: "" });
  const [settings, setSettings] = useState<UserSettings>({ keybinds: null, appearance_custom: null, reduced_motion: false, notifications_enabled: true });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  // E2E key backup state
  const [hasKeys, setHasKeys] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [backupMsg, setBackupMsg] = useState("");
  const [importPassphrase, setImportPassphrase] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    api
      .get<ApiResponse<{ export_jobs: ExportJob[] }>>("/api/v1/account/export")
      .then((res) => setExportJobs(res.data.export_jobs))
      .catch(() => { });

    api
      .get<ApiResponse<{ sessions: UserSession[] }>>("/api/v1/account/sessions")
      .then((res) => setSessions(res.data.sessions))
      .catch(() => { });

    api
      .get<ApiResponse<{ user: UserProfile }>>("/api/v1/account/profile")
      .then((res) => setProfile(res.data.user))
      .catch(() => { });

    api
      .get<ApiResponse<{ settings: UserSettings }>>("/api/v1/account/settings")
      .then((res) => setSettings(res.data.settings))
      .catch(() => { });

    void hasKeyBundle().then(setHasKeys);
  }, [open]);

  const handleSaveProfile = async () => {
    setIsSavingProfile(true);
    setSaveMsg("");
    try {
      await api.patch("/api/v1/account/profile", profile);
      setSaveMsg("Profile updated successfully!");
    } catch (err: any) {
      setSaveMsg(err.error?.message ?? "Failed to save profile.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    try {
      await api.delete(`/api/v1/account/sessions/${id}`);
      setSessions(prev => prev.filter(s => s.id !== id));
    } catch { }
  };

  const handleExportKeys = async () => {
    if (!backupPassphrase) { setBackupMsg("Enter a passphrase first."); return; }
    setBackupMsg("");
    try {
      const json = await exportKeyBackup(backupPassphrase);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `constellia-e2e-keys-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupMsg("Keys exported. Store this file safely — it contains your encryption keys.");
      setBackupPassphrase("");
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : "Export failed.");
    }
  };

  const handleImportKeys = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!importPassphrase) { setImportMsg("Enter the passphrase used when the backup was created."); return; }
    setImportBusy(true);
    setImportMsg("");
    try {
      const text = await file.text();
      await importKeyBackup(text, importPassphrase);
      setImportMsg("Keys restored successfully. Your E2E sessions are now available on this device.");
      setImportPassphrase("");
      void hasKeyBundle().then(setHasKeys);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImportBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const requestExport = async () => {
    setRequesting(true);
    setExportMsg("");
    try {
      await api.post("/api/v1/account/export", {});
      setExportMsg("Export requested! You will receive an email when it is ready.");
      // Refresh job list
      const res = await api.get<ApiResponse<{ export_jobs: ExportJob[] }>>("/api/v1/account/export");
      setExportJobs(res.data.export_jobs);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to request export.";
      setExportMsg(msg);
    } finally {
      setRequesting(false);
    }
  };

  const sendVerification = async () => {
    setSendingVerify(true);
    setVerifyMsg("");
    try {
      await api.post("/api/v1/auth/email/send-verification", {});
      setVerifyMsg("Verification email sent! Check your inbox.");
    } catch {
      setVerifyMsg("Failed to send verification email.");
    } finally {
      setSendingVerify(false);
    }
  };

  const hasPendingExport = exportJobs.some(
    (j) => j.status === "pending" || j.status === "processing",
  );

  const formatBytes = (bytes: string | null): string => {
    if (!bytes) return "";
    const n = parseInt(bytes, 10);
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <>
      {/* Backdrop */}
      {open && (
        <div
          className="panel-backdrop"
          aria-hidden="true"
          onClick={onClose}
        />
      )}

      {/* Panel */}
      <aside
        className={`account-panel${open ? " account-panel--open" : ""}`}
        aria-label="Account settings"
        aria-hidden={!open}
      >
        <div className="panel-header">
          <h2 className="panel-title">Account</h2>
          <button
            className="btn btn-ghost btn-icon"
            aria-label="Close account panel"
            onClick={onClose}
            style={{ padding: "0.25rem", fontSize: "1.25rem", lineHeight: 1 }}
          >
            ×
          </button>
        </div>

        <div className="panel-body">
          {/* User info */}
          <section className="panel-section">
            <div className="panel-avatar">
              {(user?.display_name ?? user?.username ?? "?").slice(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700 }}>{user?.display_name ?? user?.username}</div>
              <div style={{ fontSize: "0.8125rem", color: "var(--color-text-muted)" }}>
                @{user?.username}
              </div>
            </div>
          </section>

          {/* Extended Profile */}
          <section className="panel-section panel-section--bordered">
            <h3 className="panel-section-title">Extended Profile</h3>
            
            <div className="settings-field">
              <label className="settings-label">Tagline</label>
              <input
                className="input"
                value={profile.tagline || ""}
                onChange={(e) => setProfile({ ...profile, tagline: e.target.value })}
                placeholder="A short punchy line..."
                maxLength={100}
              />
            </div>

            <div className="settings-field">
              <label className="settings-label">Bio</label>
              <textarea
                className="input"
                style={{ minHeight: "80px", resize: "vertical" }}
                value={profile.bio || ""}
                onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                placeholder="Tell us about yourself..."
                maxLength={2000}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div className="settings-field">
                <label className="settings-label">Public Email</label>
                <input
                  className="input"
                  type="email"
                  value={profile.public_email || ""}
                  onChange={(e) => setProfile({ ...profile, public_email: e.target.value })}
                  placeholder="hello@example.com"
                />
              </div>
              <div className="settings-field">
                <label className="settings-label">Age</label>
                <input
                  className="input"
                  type="number"
                  value={profile.age ?? ""}
                  onChange={(e) => setProfile({ ...profile, age: e.target.value ? parseInt(e.target.value, 10) : null })}
                  min={0}
                  max={150}
                />
              </div>
            </div>

            <button
              className="btn btn-primary"
              style={{ width: "auto", marginBlockStart: "0.5rem" }}
              onClick={handleSaveProfile}
              disabled={isSavingProfile}
            >
              {isSavingProfile ? "Saving..." : "Save Profile"}
            </button>
            {saveMsg && <p style={{ fontSize: "0.8125rem", marginBlockStart: "0.5rem", color: "var(--color-success)" }}>{saveMsg}</p>}
          </section>

          {/* Appearance */}
          <section className="panel-section panel-section--bordered">
            <h3 className="panel-section-title">Appearance</h3>

            <div className="settings-field">
              <label htmlFor="theme-select" className="settings-label">Theme</label>
              <select
                id="theme-select"
                className="settings-select"
                value={state.theme}
                onChange={(e) => setTheme(e.target.value as ThemeId)}
              >
                {themeOptions.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label htmlFor="font-select" className="settings-label">Font</label>
              <select
                id="font-select"
                className="settings-select"
                value={state.font}
                onChange={(e) => setFont(e.target.value as FontId)}
              >
                {fontOptions.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label htmlFor="font-size-select" className="settings-label">Font Size</label>
              <select
                id="font-size-select"
                className="settings-select"
                value={state.fontSize}
                onChange={(e) => setFontSize(e.target.value as "small" | "medium" | "large" | "extra-large")}
              >
                {fontSizeOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>

            <LanguageSelector />

            <div className="settings-field" style={{ marginBlockStart: "1rem" }}>
              <label className="checkbox-label" style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={settings.reduced_motion}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setSettings({ ...settings, reduced_motion: next });
                    void api.patch("/api/v1/account/settings", { reduced_motion: next });
                  }}
                />
                <span style={{ fontSize: "0.875rem" }}>Reduced Motion</span>
              </label>
            </div>
          </section>

          {/* Keybinds */}
          <section className="panel-section panel-section--bordered">
            <h3 className="panel-section-title">Keybinds</h3>
            <KeybindsSettings />
          </section>

          {/* Audio & Video */}
          <section className="panel-section panel-section--bordered">
            <h3 className="panel-section-title">Audio & Video</h3>
            <VoiceSettings />
          </section>

          {/* Sessions */}
          <section className="panel-section panel-section--bordered">
            <h3 className="panel-section-title">Active Sessions</h3>
            <p style={{ fontSize: "0.8125rem", color: "var(--color-text-muted)", marginBlockEnd: "0.75rem" }}>
              You are currently logged in on these devices.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {sessions.map((s) => (
                <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", fontSize: "0.8125rem", padding: "0.5rem", background: "rgba(255,255,255,0.03)", borderRadius: "4px" }}>
                  <div style={{ overflow: "hidden" }}>
                    <div style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {s.user_agent || "Unknown Device"}
                    </div>
                    <div style={{ color: "var(--color-text-muted)", fontSize: "0.75rem" }}>
                      Last active: {new Date(s.last_used_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    className="btn btn-ghost"
                    style={{ color: "var(--color-danger)", padding: "2px 6px", fontSize: "0.75rem" }}
                    onClick={() => handleRevokeSession(s.id)}
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Email verification */}
          <section className="panel-section panel-section--bordered">
            <h3 className="panel-section-title">Email Verification</h3>
            {user?.email_verified ? (
              <p style={{ color: "var(--color-success, #68d391)", fontSize: "0.875rem" }}>
                ✓ Your email is verified.
              </p>
            ) : (
              <>
                <p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)", marginBlockEnd: "0.75rem" }}>
                  Your email is not yet verified.
                </p>
                <button
                  className="btn btn-primary"
                  style={{ width: "auto" }}
                  onClick={() => void sendVerification()}
                  disabled={sendingVerify}
                >
                  {sendingVerify ? "Sending…" : "Send Verification Email"}
                </button>
                {verifyMsg && (
                  <p style={{ fontSize: "0.8125rem", marginBlockStart: "0.5rem", color: "var(--color-text-muted)" }} role="status">
                    {verifyMsg}
                  </p>
                )}
              </>
            )}
          </section>

          {/* Data export */}
          <section className="panel-section panel-section--bordered">
            <h3 className="panel-section-title">Data Export</h3>
            <p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)", marginBlockEnd: "0.75rem" }}>
              Download a copy of all your data (GDPR Article 20).
            </p>

            <button
              className="btn btn-primary"
              style={{ width: "auto" }}
              onClick={() => void requestExport()}
              disabled={requesting || hasPendingExport}
            >
              {requesting ? "Requesting…" : hasPendingExport ? "Export in progress…" : "Request Data Export"}
            </button>

            {exportMsg && (
              <p style={{ fontSize: "0.8125rem", marginBlockStart: "0.5rem", color: "var(--color-text-muted)" }} role="status">
                {exportMsg}
              </p>
            )}

            {exportJobs.length > 0 && (
              <ul style={{ listStyle: "none", marginBlockStart: "1rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {exportJobs.map((j) => (
                  <li key={j.id} style={{ fontSize: "0.8125rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>
                      <span
                        style={{
                          color: j.status === "complete" ? "var(--color-success, #68d391)" :
                                 j.status === "failed" ? "var(--color-danger)" : "var(--color-text-muted)",
                          fontWeight: 600,
                          textTransform: "capitalize",
                        }}
                      >
                        {j.status}
                      </span>
                      {j.file_size_bytes && <span style={{ color: "var(--color-text-muted)" }}> · {formatBytes(j.file_size_bytes)}</span>}
                      <span style={{ color: "var(--color-text-muted)" }}>
                        {" · "}{new Date(j.requested_at).toLocaleDateString()}
                      </span>
                    </span>
                    {j.download_token && (
                      <a
                        href={`/api/v1/account/export/${j.download_token}/download`}
                        className="btn btn-ghost"
                        style={{ fontSize: "0.8125rem", padding: "0.25rem 0.5rem" }}
                        download
                      >
                        Download
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* E2E key backup */}
          <section className="panel-section panel-section--bordered">
            <h3 className="panel-section-title">Encryption Keys</h3>
            {!hasKeys ? (
              <p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
                No E2E keys found on this device.
              </p>
            ) : (
              <>
                <p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)", marginBlockEnd: "0.75rem" }}>
                  Back up your encryption keys to restore them on a new device.
                </p>
                <div style={{ display: "flex", gap: "0.5rem", marginBlockEnd: "0.5rem" }}>
                  <input
                    className="input"
                    type="password"
                    placeholder="Backup passphrase"
                    value={backupPassphrase}
                    onChange={(e) => setBackupPassphrase(e.target.value)}
                    style={{ flex: 1 }}
                    aria-label="Backup passphrase"
                  />
                  <button
                    className="btn btn-primary"
                    style={{ width: "auto" }}
                    onClick={() => void handleExportKeys()}
                    disabled={!backupPassphrase}
                  >
                    Export
                  </button>
                </div>
              </>
            )}

            <p style={{ fontSize: "0.8125rem", color: "var(--color-text-muted)", marginBlockStart: "0.75rem", marginBlockEnd: "0.5rem" }}>
              Restore keys from a backup file:
            </p>
            <div style={{ display: "flex", gap: "0.5rem", marginBlockEnd: "0.5rem" }}>
              <input
                className="input"
                type="password"
                placeholder="Backup passphrase"
                value={importPassphrase}
                onChange={(e) => setImportPassphrase(e.target.value)}
                style={{ flex: 1 }}
                aria-label="Restore passphrase"
              />
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: "none" }}
              aria-label="Select backup file"
              onChange={(e) => void handleImportKeys(e)}
            />
            <button
              className="btn btn-ghost"
              style={{ width: "auto" }}
              onClick={() => fileInputRef.current?.click()}
              disabled={importBusy || !importPassphrase}
            >
              {importBusy ? "Restoring…" : "Select Backup File…"}
            </button>

            {(backupMsg || importMsg) && (
              <p
                role="status"
                style={{
                  fontSize: "0.8125rem",
                  marginBlockStart: "0.5rem",
                  color: (backupMsg || importMsg).includes("failed") || (backupMsg || importMsg).includes("wrong")
                    ? "var(--color-danger)"
                    : "var(--color-text-muted)",
                }}
              >
                {backupMsg || importMsg}
              </p>
            )}
          </section>

          {/* Sign out */}
          <section className="panel-section panel-section--bordered">
            <button
              className="btn btn-danger"
              style={{ width: "100%" }}
              onClick={() => { logout(); onClose(); }}
            >
              Sign Out
            </button>
          </section>
        </div>
      </aside>
    </>
  );
}
