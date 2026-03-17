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

interface ExportJob {
  id: string;
  status: string;
  requested_at: string;
  completed_at: string | null;
  file_size_bytes: string | null;
  expires_at: string | null;
  download_token: string | null;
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
    void hasKeyBundle().then(setHasKeys);
  }, [open]);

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
            <div>
              <div style={{ fontWeight: 700 }}>{user?.display_name ?? user?.username}</div>
              <div style={{ fontSize: "0.8125rem", color: "var(--color-text-muted)" }}>
                @{user?.username}
              </div>
            </div>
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
