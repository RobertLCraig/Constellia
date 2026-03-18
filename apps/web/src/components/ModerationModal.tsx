/**
 * Moderation Modal (Phase 7).
 *
 * Tabbed interface for community owners:
 *   - Reports    — view and action content reports
 *   - Members    — member list with role assignment
 *   - Roles      — custom role CRUD
 *   - Audit Log  — append-only event history
 */

import { useState, useEffect, useCallback } from "react";
import { Modal } from "./Modal";
import { api, type ApiResponse } from "../lib/api";

// ── Shared types ─────────────────────────────────────────────────────────────

interface Role {
  id: string;
  name: string;
  color: string | null;
  hoist: boolean;
  mentionable: boolean;
  position: number;
  permissions: string[];
}

interface Member {
  user_id: string;
  role: string;
  joined_at: string;
  user: { id: string; username: string; display_name: string | null; avatar_url: string | null };
  custom_roles: Array<{ id: string; name: string; color: string | null }>;
}

interface ContentReport {
  id: string;
  created_at: string;
  reporter: { id: string; username: string; display_name: string | null };
  message: {
    id: string;
    content: string | null;
    channel_id: string;
    created_at: string;
    author: { id: string; username: string };
  };
}

interface AuditEntry {
  id: string;
  actor_id: string | null;
  actor: { id: string; username: string; display_name: string | null } | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  reason: string | null;
  created_at: string;
}

interface CommunityStats {
  member_count: number;
  online_count: number;
  channel_count: number;
  message_count_24h: number;
  message_count_7d: number;
  top_channels: Array<{ id: string; name: string; type: string; message_count_7d: number }>;
}

type Tab = "stats" | "reports" | "members" | "roles" | "audit";

const ALL_PERMISSIONS = [
  "SEND_MESSAGES",
  "READ_MESSAGES",
  "MANAGE_MESSAGES",
  "MANAGE_CHANNEL",
  "ATTACH_FILES",
  "MANAGE_ROLES",
  "VIEW_AUDIT_LOG",
  "MANAGE_MEMBERS",
];

// ── Sub-components ────────────────────────────────────────────────────────────

// ── Reports tab ──

function ReportsTab({ communityId }: { communityId: string }) {
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<ApiResponse<{ reports: ContentReport[] }>>(
        `/api/v1/communities/${communityId}/moderation/reports`,
      );
      setReports(res.data.reports);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [communityId]);

  useEffect(() => { void load(); }, [load]);

  const action = async (reportId: string, act: "dismiss" | "delete_message" | "escalate") => {
    setActioning(reportId);
    try {
      await api.post(`/api/v1/communities/${communityId}/moderation/reports/${reportId}/action`, { action: act });
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch { /* ignore */ }
    finally { setActioning(null); }
  };

  if (loading) return <p style={styles.muted}>Loading reports…</p>;
  if (!reports.length) return <p style={styles.muted}>No open reports.</p>;

  return (
    <ul style={styles.list}>
      {reports.map((r) => (
        <li key={r.id} style={styles.card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                Reported by <strong>{r.reporter.display_name ?? r.reporter.username}</strong>
                {" · "}{new Date(r.created_at).toLocaleString()}
              </p>
              <p style={{ marginBlock: "0.25rem", fontSize: "0.875rem" }}>
                Message by <strong>{r.message.author.username}</strong>
              </p>
              {r.message.content && (
                <p style={{ fontSize: "0.8125rem", color: "var(--color-text-secondary, #a0aec0)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "36rem" }}>
                  {r.message.content}
                </p>
              )}
            </div>
            <div style={{ display: "flex", gap: "0.375rem", flexShrink: 0 }}>
              <button
                className="btn btn-ghost"
                style={styles.actionBtn}
                disabled={actioning === r.id}
                onClick={() => void action(r.id, "dismiss")}
              >
                Dismiss
              </button>
              <button
                className="btn btn-ghost"
                style={{ ...styles.actionBtn, color: "var(--color-danger, #fc8181)" }}
                disabled={actioning === r.id}
                onClick={() => void action(r.id, "delete_message")}
              >
                Delete
              </button>
              <button
                className="btn btn-ghost"
                style={{ ...styles.actionBtn, color: "var(--color-warning, #f6ad55)" }}
                disabled={actioning === r.id}
                onClick={() => void action(r.id, "escalate")}
              >
                Escalate
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

// ── Members tab ──

function MembersTab({ communityId, roles }: { communityId: string; roles: Role[] }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [assigning, setAssigning] = useState<string | null>(null);

  const load = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const qs = q ? `?q=${encodeURIComponent(q)}` : "";
      const res = await api.get<ApiResponse<{ members: Member[] }>>(
        `/api/v1/communities/${communityId}/members${qs}`,
      );
      setMembers(res.data.members);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [communityId]);

  useEffect(() => { void load(); }, [load]);

  const assignRole = async (userId: string, roleId: string) => {
    setAssigning(userId);
    try {
      await api.put(`/api/v1/communities/${communityId}/members/${userId}/roles/${roleId}`, {});
      setMembers((prev) => prev.map((m) => {
        if (m.user_id !== userId) return m;
        const role = roles.find((r) => r.id === roleId);
        if (!role || m.custom_roles.some((cr) => cr.id === roleId)) return m;
        return { ...m, custom_roles: [...m.custom_roles, { id: role.id, name: role.name, color: role.color }] };
      }));
    } catch { /* ignore */ }
    finally { setAssigning(null); }
  };

  const removeRole = async (userId: string, roleId: string) => {
    setAssigning(userId);
    try {
      await api.delete(`/api/v1/communities/${communityId}/members/${userId}/roles/${roleId}`);
      setMembers((prev) => prev.map((m) =>
        m.user_id === userId ? { ...m, custom_roles: m.custom_roles.filter((r) => r.id !== roleId) } : m,
      ));
    } catch { /* ignore */ }
    finally { setAssigning(null); }
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    void load(e.target.value || undefined);
  };

  const availableRoles = (member: Member) =>
    roles.filter((r) => !member.custom_roles.some((cr) => cr.id === r.id));

  return (
    <div>
      <input
        className="form-input"
        placeholder="Search members…"
        value={search}
        onChange={handleSearch}
        style={{ marginBlockEnd: "0.75rem", fontSize: "0.875rem" }}
      />
      {loading ? (
        <p style={styles.muted}>Loading…</p>
      ) : (
        <ul style={styles.list}>
          {members.map((m) => (
            <li key={m.user_id} style={styles.card}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.625rem", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontWeight: 500, fontSize: "0.875rem" }}>
                    {m.user.display_name ?? m.user.username}
                    <span style={{ marginInlineStart: "0.375rem", fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                      @{m.user.username}
                    </span>
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem", marginBlockStart: "0.25rem" }}>
                    {m.custom_roles.map((cr) => (
                      <span
                        key={cr.id}
                        style={{
                          fontSize: "0.6875rem",
                          padding: "0.1rem 0.4rem",
                          borderRadius: "0.75rem",
                          background: cr.color ?? "var(--color-bg-tertiary)",
                          color: cr.color ? "#fff" : "var(--color-text-secondary)",
                          cursor: assigning === m.user_id ? "default" : "pointer",
                          userSelect: "none",
                        }}
                        title="Click to remove role"
                        onClick={() => assigning !== m.user_id && void removeRole(m.user_id, cr.id)}
                      >
                        {cr.name} ×
                      </span>
                    ))}
                  </div>
                </div>
                {roles.length > 0 && availableRoles(m).length > 0 && (
                  <select
                    style={styles.select}
                    disabled={assigning === m.user_id}
                    value=""
                    onChange={(e) => e.target.value && void assignRole(m.user_id, e.target.value)}
                  >
                    <option value="">+ Add role</option>
                    {availableRoles(m).map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                )}
              </div>
            </li>
          ))}
          {!members.length && <p style={styles.muted}>No members found.</p>}
        </ul>
      )}
    </div>
  );
}

// ── Roles tab ──

function RolesTab({ communityId, roles, onRolesChange }: {
  communityId: string;
  roles: Role[];
  onRolesChange: (roles: Role[]) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [formName, setFormName] = useState("");
  const [formColor, setFormColor] = useState("#7c6af7");
  const [formPerms, setFormPerms] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const openCreate = () => {
    setCreating(true);
    setEditing(null);
    setFormName("");
    setFormColor("#7c6af7");
    setFormPerms(new Set());
    setError("");
  };

  const openEdit = (role: Role) => {
    setEditing(role);
    setCreating(false);
    setFormName(role.name);
    setFormColor(role.color ?? "#7c6af7");
    setFormPerms(new Set(role.permissions));
    setError("");
  };

  const cancel = () => { setCreating(false); setEditing(null); setError(""); };

  const togglePerm = (perm: string) => {
    setFormPerms((prev) => {
      const next = new Set(prev);
      if (next.has(perm)) next.delete(perm); else next.add(perm);
      return next;
    });
  };

  const save = async () => {
    if (!formName.trim()) { setError("Name is required."); return; }
    setSaving(true);
    setError("");
    try {
      const body = { name: formName.trim(), color: formColor || null, permissions: Array.from(formPerms) };
      if (creating) {
        const res = await api.post<ApiResponse<{ role: Role }>>(
          `/api/v1/communities/${communityId}/roles`,
          body,
        );
        onRolesChange([...roles, res.data.role]);
      } else if (editing) {
        const res = await api.patch<ApiResponse<{ role: Role }>>(
          `/api/v1/communities/${communityId}/roles/${editing.id}`,
          body,
        );
        onRolesChange(roles.map((r) => r.id === editing.id ? res.data.role : r));
      }
      cancel();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save role.");
    } finally {
      setSaving(false);
    }
  };

  const deleteRole = async (roleId: string) => {
    if (!confirm("Delete this role? This will remove it from all members.")) return;
    try {
      await api.delete(`/api/v1/communities/${communityId}/roles/${roleId}`);
      onRolesChange(roles.filter((r) => r.id !== roleId));
      if (editing?.id === roleId) cancel();
    } catch { /* ignore */ }
  };

  const showForm = creating || !!editing;

  return (
    <div style={{ display: "flex", gap: "1rem", height: "100%" }}>
      {/* Role list */}
      <div style={{ flex: "0 0 14rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBlockEnd: "0.5rem" }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--color-text-muted)" }}>
            Roles
          </span>
          <button className="btn btn-ghost" style={styles.actionBtn} onClick={openCreate}>
            + New
          </button>
        </div>
        <ul style={{ ...styles.list, gap: "0.25rem" }}>
          {roles.map((r) => (
            <li
              key={r.id}
              style={{
                ...styles.card,
                cursor: "pointer",
                background: editing?.id === r.id ? "var(--color-bg-tertiary)" : undefined,
                padding: "0.375rem 0.5rem",
              }}
              onClick={() => openEdit(r)}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span style={{ width: "0.75rem", height: "0.75rem", borderRadius: "50%", background: r.color ?? "var(--color-text-muted)", flexShrink: 0, display: "inline-block" }} />
                <span style={{ flex: 1, fontSize: "0.875rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
                <button
                  className="btn btn-ghost"
                  style={{ padding: "0.1rem 0.25rem", fontSize: "0.75rem", opacity: 0.5, flexShrink: 0 }}
                  title="Delete role"
                  onClick={(e) => { e.stopPropagation(); void deleteRole(r.id); }}
                >
                  ×
                </button>
              </div>
            </li>
          ))}
          {!roles.length && <p style={styles.muted}>No custom roles yet.</p>}
        </ul>
      </div>

      {/* Edit / Create form */}
      {showForm && (
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--color-text-muted)", marginBlockEnd: "0.5rem" }}>
            {creating ? "New Role" : `Edit: ${editing!.name}`}
          </p>
          <div className="form-group" style={{ marginBlockEnd: "0.5rem" }}>
            <label className="form-label" style={{ fontSize: "0.75rem" }}>Name</label>
            <input className="form-input" style={{ fontSize: "0.875rem" }} value={formName} onChange={(e) => setFormName(e.target.value)} maxLength={50} />
          </div>
          <div className="form-group" style={{ marginBlockEnd: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <label className="form-label" style={{ fontSize: "0.75rem", marginBlock: 0 }}>Color</label>
            <input type="color" value={formColor} onChange={(e) => setFormColor(e.target.value)} style={{ width: "2rem", height: "1.5rem", border: "none", background: "none", cursor: "pointer", padding: 0 }} />
            <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>{formColor}</span>
          </div>
          <p style={{ fontSize: "0.75rem", fontWeight: 600, marginBlockEnd: "0.375rem" }}>Permissions</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.25rem 0.75rem", marginBlockEnd: "0.75rem" }}>
            {ALL_PERMISSIONS.map((perm) => (
              <label key={perm} style={{ display: "flex", alignItems: "center", gap: "0.375rem", fontSize: "0.75rem", cursor: "pointer" }}>
                <input type="checkbox" checked={formPerms.has(perm)} onChange={() => togglePerm(perm)} />
                {perm.replace(/_/g, " ")}
              </label>
            ))}
          </div>
          {error && <p className="form-error" role="alert" style={{ marginBlockEnd: "0.5rem" }}>{error}</p>}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button className="btn btn-primary" style={{ fontSize: "0.8125rem", width: "auto" }} disabled={saving} onClick={() => void save()}>
              {saving ? "Saving…" : "Save"}
            </button>
            <button className="btn btn-ghost" style={{ fontSize: "0.8125rem" }} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Audit Log tab ──

function AuditLogTab({ communityId }: { communityId: string }) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [before, setBefore] = useState<string | undefined>(undefined);

  const load = useCallback(async (cursor?: string, append = false) => {
    setLoading(true);
    try {
      const qs = cursor ? `?before=${cursor}` : "";
      const res = await api.get<ApiResponse<{ entries: AuditEntry[]; has_more: boolean }>>(
        `/api/v1/communities/${communityId}/audit-log${qs}`,
      );
      setEntries((prev) => append ? [...prev, ...res.data.entries] : res.data.entries);
      setHasMore(res.data.has_more);
      if (res.data.entries.length) setBefore(res.data.entries[res.data.entries.length - 1]!.id);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [communityId]);

  useEffect(() => { void load(); }, [load]);

  const actionLabel: Record<string, string> = {
    KICK_MEMBER: "Kicked member",
    BAN_MEMBER: "Banned member",
    UNBAN_MEMBER: "Unbanned member",
    DELETE_MESSAGE: "Deleted message",
    INVITE_CREATED: "Created invite",
    INVITE_REVOKED: "Revoked invite",
    CHANNEL_CREATED: "Created channel",
    CHANNEL_UPDATED: "Updated channel",
    CHANNEL_DELETED: "Deleted channel",
    ROLE_CREATED: "Created role",
    ROLE_UPDATED: "Updated role",
    ROLE_DELETED: "Deleted role",
    ROLE_ASSIGNED: "Assigned role",
    ROLE_REMOVED: "Removed role",
    COMMUNITY_UPDATED: "Updated community",
    PERMISSIONS_UPDATED: "Updated permissions",
    WEBHOOK_CREATED: "Created webhook",
    WEBHOOK_DELETED: "Deleted webhook",
    MESSAGE_PINNED: "Pinned message",
    MESSAGE_UNPINNED: "Unpinned message",
  };

  return (
    <div>
      {loading && !entries.length ? (
        <p style={styles.muted}>Loading…</p>
      ) : !entries.length ? (
        <p style={styles.muted}>No audit log entries.</p>
      ) : (
        <>
          <ul style={styles.list}>
            {entries.map((e) => (
              <li key={e.id} style={{ ...styles.card, padding: "0.375rem 0.625rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 600, fontSize: "0.8125rem" }}>
                      {actionLabel[e.action] ?? e.action}
                    </span>
                    {e.actor && (
                      <span style={{ marginInlineStart: "0.375rem", fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                        by {e.actor.display_name ?? e.actor.username}
                      </span>
                    )}
                    {e.reason && (
                      <span style={{ marginInlineStart: "0.375rem", fontSize: "0.75rem", color: "var(--color-text-secondary, #a0aec0)" }}>
                        — {e.reason}
                      </span>
                    )}
                  </div>
                  <time style={{ fontSize: "0.6875rem", color: "var(--color-text-muted)", flexShrink: 0 }} dateTime={e.created_at}>
                    {new Date(e.created_at).toLocaleString()}
                  </time>
                </div>
              </li>
            ))}
          </ul>
          {hasMore && (
            <button
              className="btn btn-ghost"
              style={{ width: "100%", marginBlockStart: "0.5rem", fontSize: "0.8125rem" }}
              disabled={loading}
              onClick={() => void load(before, true)}
            >
              {loading ? "Loading…" : "Load more"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ── Stats tab (Phase 12) ──

function StatsTab({ communityId }: { communityId: string }) {
  const [stats, setStats] = useState<CommunityStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get<ApiResponse<CommunityStats>>(`/api/v1/communities/${communityId}/stats`)
      .then((res) => setStats(res.data))
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [communityId]);

  if (loading) return <p style={styles.muted}>Loading stats...</p>;
  if (!stats) return <p style={styles.muted}>Failed to load stats.</p>;

  const statCards: { label: string; value: string | number }[] = [
    { label: "Members", value: stats.member_count },
    { label: "Online", value: stats.online_count },
    { label: "Channels", value: stats.channel_count },
    { label: "Messages (24h)", value: stats.message_count_24h },
    { label: "Messages (7d)", value: stats.message_count_7d },
  ];

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(8rem, 1fr))", gap: "0.75rem", marginBlockEnd: "1.25rem" }}>
        {statCards.map((s) => (
          <div key={s.label} style={{ ...styles.card, textAlign: "center", padding: "0.75rem" }}>
            <p style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.2 }}>{s.value}</p>
            <p style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBlockStart: "0.25rem" }}>{s.label}</p>
          </div>
        ))}
      </div>

      {stats.top_channels.length > 0 && (
        <>
          <p style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--color-text-muted)", marginBlockEnd: "0.5rem" }}>
            Most Active Channels (7d)
          </p>
          <ul style={styles.list}>
            {stats.top_channels.map((ch) => (
              <li key={ch.id} style={{ ...styles.card, padding: "0.375rem 0.625rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "0.875rem" }}>
                  {ch.type === "voice" ? "🔊" : "#"} {ch.name}
                </span>
                <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                  {ch.message_count_7d} messages
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// ── Main modal ────────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  onClose: () => void;
  communityId: string;
  communityName: string;
}

export function ModerationModal({ open, onClose, communityId, communityName }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>("stats");
  const [roles, setRoles] = useState<Role[]>([]);

  // Load roles once — shared between Members and Roles tabs
  useEffect(() => {
    if (!open) return;
    api
      .get<ApiResponse<{ roles: Role[] }>>(`/api/v1/communities/${communityId}/roles`)
      .then((res) => setRoles(res.data.roles))
      .catch(() => { });
  }, [open, communityId]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "stats",    label: "Stats" },
    { id: "reports",  label: "Reports" },
    { id: "members",  label: "Members" },
    { id: "roles",    label: "Roles" },
    { id: "audit",    label: "Audit Log" },
  ];

  return (
    <Modal open={open} onClose={onClose} title={`Moderation — ${communityName}`} maxWidth="56rem">
      {/* Tab bar */}
      <div role="tablist" style={{ display: "flex", gap: "0.125rem", borderBlockEnd: "1px solid var(--color-border, #2d2f45)", marginBlockEnd: "1rem" }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={activeTab === t.id}
            className="btn btn-ghost"
            style={{
              borderRadius: "0.25rem 0.25rem 0 0",
              borderBlockEnd: activeTab === t.id ? "2px solid var(--color-accent, #7c6af7)" : "2px solid transparent",
              fontWeight: activeTab === t.id ? 600 : 400,
              fontSize: "0.875rem",
              color: activeTab === t.id ? "var(--color-accent, #7c6af7)" : "var(--color-text-muted)",
              padding: "0.375rem 0.75rem",
            }}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ minHeight: "20rem", maxHeight: "calc(80dvh - 12rem)", overflowY: "auto" }}>
        {activeTab === "stats"   && <StatsTab communityId={communityId} />}
        {activeTab === "reports" && <ReportsTab communityId={communityId} />}
        {activeTab === "members" && <MembersTab communityId={communityId} roles={roles} />}
        {activeTab === "roles"   && <RolesTab communityId={communityId} roles={roles} onRolesChange={setRoles} />}
        {activeTab === "audit"   && <AuditLogTab communityId={communityId} />}
      </div>
    </Modal>
  );
}

// ── Shared inline styles ──────────────────────────────────────────────────────

const styles = {
  muted: {
    fontSize: "0.875rem",
    color: "var(--color-text-muted)",
    padding: "1rem 0",
  } as React.CSSProperties,
  list: {
    listStyle: "none",
    display: "flex",
    flexDirection: "column" as const,
    gap: "0.5rem",
  } as React.CSSProperties,
  card: {
    background: "var(--color-bg-secondary, #1e1f2e)",
    borderRadius: "0.375rem",
    padding: "0.625rem 0.75rem",
    border: "1px solid var(--color-border, #2d2f45)",
  } as React.CSSProperties,
  actionBtn: {
    fontSize: "0.75rem",
    padding: "0.2rem 0.5rem",
  } as React.CSSProperties,
  select: {
    background: "var(--color-bg-secondary, #1e1f2e)",
    border: "1px solid var(--color-border, #2d2f45)",
    borderRadius: "0.25rem",
    color: "var(--color-text-primary)",
    fontSize: "0.75rem",
    padding: "0.2rem 0.375rem",
    cursor: "pointer",
  } as React.CSSProperties,
};
