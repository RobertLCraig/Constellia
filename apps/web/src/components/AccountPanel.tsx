/**
 * Account settings slide-out panel.
 *
 * Shows: user info, data export, email verification status, sign out.
 */

import { useState, useEffect } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp, useCurrentUser } from "../context/AppContext";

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

export function AccountPanel({ open, onClose }: Props) {
  const { logout } = useApp();
  const user = useCurrentUser();
  const [exportJobs, setExportJobs] = useState<ExportJob[]>([]);
  const [requesting, setRequesting] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const [sendingVerify, setSendingVerify] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    api
      .get<ApiResponse<{ export_jobs: ExportJob[] }>>("/api/v1/account/export")
      .then((res) => setExportJobs(res.data.export_jobs))
      .catch(() => { });
  }, [open]);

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
