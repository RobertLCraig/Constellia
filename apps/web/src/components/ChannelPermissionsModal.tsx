/**
 * Channel Permissions Modal (Phase 4).
 *
 * Allows community owners to configure per-role allow/deny lists for a channel.
 * Roles: member, moderator.  Owner is always implicitly granted all permissions.
 */

import { useState, useEffect, useRef } from "react";
import { api, type ApiResponse } from "../lib/api";

type ChannelPermission =
  | "SEND_MESSAGES"
  | "READ_MESSAGES"
  | "MANAGE_MESSAGES"
  | "MANAGE_CHANNEL"
  | "ATTACH_FILES";

type Role = "member" | "moderator";

const PERMISSION_LABELS: Record<ChannelPermission, string> = {
  SEND_MESSAGES: "Send Messages",
  READ_MESSAGES: "Read Messages",
  MANAGE_MESSAGES: "Manage Messages (edit/delete any)",
  MANAGE_CHANNEL: "Manage Channel Settings",
  ATTACH_FILES: "Attach Files (Phase 5)",
};

interface OverrideRow {
  role: Role;
  allow: ChannelPermission[];
  deny: ChannelPermission[];
  all_permissions: ChannelPermission[];
}

interface ChannelPermissionsModalProps {
  communityId: string;
  channelId: string;
  channelName: string;
  onClose: () => void;
}

function PermissionRow({
  permission,
  role,
  allow,
  deny,
  onToggle,
}: {
  permission: ChannelPermission;
  role: Role;
  allow: ChannelPermission[];
  deny: ChannelPermission[];
  onToggle: (role: Role, permission: ChannelPermission, state: "allow" | "deny" | "default") => void;
}) {
  const isAllow = allow.includes(permission);
  const isDeny = deny.includes(permission);
  const state: "allow" | "deny" | "default" = isAllow ? "allow" : isDeny ? "deny" : "default";

  const cycle = () => {
    const next: Record<typeof state, "allow" | "deny" | "default"> = {
      default: "allow",
      allow: "deny",
      deny: "default",
    };
    onToggle(role, permission, next[state]);
  };

  return (
    <div className="perm-row" key={permission}>
      <span className="perm-label">{PERMISSION_LABELS[permission]}</span>
      <button
        className={`perm-toggle perm-toggle--${state}`}
        onClick={cycle}
        aria-label={`${permission} is ${state}. Click to change.`}
        title={state === "allow" ? "Allowed" : state === "deny" ? "Denied" : "Default (inherited)"}
      >
        {state === "allow" ? "✓ Allow" : state === "deny" ? "✕ Deny" : "— Default"}
      </button>
    </div>
  );
}

export function ChannelPermissionsModal({
  communityId,
  channelId,
  channelName,
  onClose,
}: ChannelPermissionsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [overrides, setOverrides] = useState<OverrideRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<Role | null>(null);
  const [saved, setSaved] = useState<Role | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    dialogRef.current?.showModal();
    void api
      .get<ApiResponse<{ overrides: OverrideRow[] }>>(
        `/api/v1/communities/${communityId}/channels/${channelId}/permissions`,
      )
      .then((res) => setOverrides(res.data.overrides))
      .catch(() => setError("Failed to load permissions."))
      .finally(() => setLoading(false));
  }, [communityId, channelId]);

  const handleDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) onClose();
  };

  const handleToggle = (
    role: Role,
    permission: ChannelPermission,
    newState: "allow" | "deny" | "default",
  ) => {
    setOverrides((prev) =>
      prev.map((row) => {
        if (row.role !== role) return row;
        const allow = row.allow.filter((p) => p !== permission);
        const deny = row.deny.filter((p) => p !== permission);
        if (newState === "allow") allow.push(permission);
        if (newState === "deny") deny.push(permission);
        return { ...row, allow, deny };
      }),
    );
  };

  const handleSave = async (role: Role) => {
    const row = overrides.find((r) => r.role === role);
    if (!row) return;
    setSaving(role);
    setError("");
    try {
      await api.put<ApiResponse<unknown>>(
        `/api/v1/communities/${communityId}/channels/${channelId}/permissions`,
        { role, allow: row.allow, deny: row.deny },
      );
      setSaved(role);
      setTimeout(() => setSaved(null), 2000);
    } catch {
      setError("Failed to save permissions. Please try again.");
    } finally {
      setSaving(null);
    }
  };

  const allPermissions: ChannelPermission[] =
    overrides[0]?.all_permissions ?? (Object.keys(PERMISSION_LABELS) as ChannelPermission[]);

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={handleDialogClick}
      aria-label={`Channel permissions for #${channelName}`}
    >
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div className="modal-header">
          <h2 className="modal-title">Permissions — #{channelName}</h2>
          <button className="btn btn-ghost modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <p style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginBottom: "1rem" }}>
          Owner always has all permissions. Moderator defaults: Send, Read, Manage Messages.
          Member defaults: Send, Read.
        </p>

        {error && <p className="form-error" role="alert">{error}</p>}

        {loading ? (
          <p style={{ color: "var(--color-text-secondary)" }}>Loading…</p>
        ) : (
          overrides.map((row) => (
            <section key={row.role} className="perm-role-section">
              <h3 className="perm-role-title">
                {row.role === "moderator" ? "Moderator" : "Member"}
              </h3>
              <div className="perm-list">
                {allPermissions.map((p) => (
                  <PermissionRow
                    key={p}
                    permission={p}
                    role={row.role as Role}
                    allow={row.allow}
                    deny={row.deny}
                    onToggle={handleToggle}
                  />
                ))}
              </div>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginTop: "0.75rem" }}>
                <button
                  className="btn btn-primary"
                  onClick={() => void handleSave(row.role as Role)}
                  disabled={!!saving}
                >
                  {saving === row.role ? "Saving…" : "Save"}
                </button>
                {saved === row.role && (
                  <span style={{ color: "var(--color-success)", fontSize: "0.875rem" }}>
                    Saved!
                  </span>
                )}
              </div>
            </section>
          ))
        )}
      </div>
    </dialog>
  );
}
