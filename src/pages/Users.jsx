import { useState, useEffect } from "react";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import { useAuth } from "../auth.jsx";

export default function Users() {
  const { api, isModerator } = useAuth();
  const [list, setList] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [detail, setDetail] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [actionType, setActionType] = useState("");
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("7");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (statusFilter) qs.set("status", statusFilter);
      if (nextCursor) qs.set("cursor", nextCursor);
      const r = await api("/admin/users?" + qs.toString());
      setList((prev) => nextCursor ? [...prev, ...r.data] : r.data);
      setNextCursor(r.nextCursor || null);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { setNextCursor(null); setList([]); load(); }, [search, statusFilter]);

  const loadMore = () => { if (nextCursor) load(); };

  const openDetail = (u) => { setDetail(u); setDetailOpen(true); };
  const closeDetail = () => { setDetail(null); setDetailOpen(false); };

  const prepare = (t, act) => { setConfirmTarget(t); setActionType(act); setReason(""); setDays("7"); setConfirmOpen(true); };

  const runAction = async () => {
    const t = confirmTarget;
    if (!t) return;
    setSaving(true);
    try {
      let path, body;
      if (actionType === "suspend") { path = `/admin/users/${t._id}/suspend`; body = { reason, days: parseInt(days) || 7 }; }
      else if (actionType === "ban") { path = `/admin/users/${t._id}/ban`; body = { reason }; }
      else if (actionType === "restore") { path = `/admin/users/${t._id}/restore`; body = { reason }; }
      else if (actionType === "force-logout") { path = `/admin/users/${t._id}/force-logout`; body = { reason }; }
      else if (actionType === "role") { path = `/admin/users/${t._id}/role`; body = { role: reason, reason }; } // reuse reason field as role input hack? no — separate below
      await api(path, { method: "POST", body: JSON.stringify(body) });
      setList(list.map((u) => u._id === t._id ? { ...u, status: actionType === "restore" ? "active" : actionType } : u));
      closeDetail();
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); setConfirmOpen(false); setConfirmTarget(null); setActionType(""); setReason(""); setDays("7"); }
  };

  return (
    <div style={{ fontFamily: "system-ui, sans-serif" }}>
      <h2>Users</h2>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <input placeholder="Search name / phone / username" value={search} onChange={(e) => setSearch(e.target.value)} style={{ padding: 6, minWidth: 220 }} />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: 6 }}>
          <option value="">All status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="banned">Banned</option>
        </select>
        <button onClick={() => { setNextCursor(null); setList([]); load(); }} style={{ padding: "6px 12px" }}>Go</button>
      </div>
      {err && <p style={{ color: "#dc2626" }}>{err}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", background: "#fff", borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb" }}>
          <thead>
            <tr style={{ background: "#f9fafb" }}>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Name</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Phone</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Role</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Status</th>
              <th style={{ textAlign: "right", padding: 10, fontSize: 13 }}></th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => (
              <tr key={u._id} style={{ borderBottom: "1px solid #e5e7eb" }}>
                <td style={{ padding: 10, fontSize: 13 }}>{u.name || "—"}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{u.PhoneNumber}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{u.role || "user"}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{u.status || "active"}</td>
                <td style={{ padding: 10, textAlign: "right" }}>
                  <button onClick={() => openDetail(u)} style={{ padding: "6px 10px", fontSize: 13 }}>View</button>
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr><td colSpan={5} style={{ padding: 20, textAlign: "center", color: "#6b7280" }}>No users</td></tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <button onClick={loadMore} disabled={loading} style={{ marginTop: 10, padding: "6px 12px" }}>{loading ? "Loading…" : "Load more"}</button>
        )}
      </div>

      {detailOpen && detail && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "#fff", borderRadius: 8, padding: 24, minWidth: 420, maxHeight: "80vh", overflow: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>User detail</h3>
              <button onClick={closeDetail} style={{ background: "none", border: "none", fontSize: 24, cursor: "pointer" }}>&times;</button>
            </div>
            <p><strong>Name:</strong> {detail.name || "—"}</p>
            <p><strong>Phone:</strong> {detail.PhoneNumber}</p>
            <p><strong>Role:</strong> {detail.role || "user"}</p>
            <p><strong>Status:</strong> {detail.status || "active"} {detail.suspendedUntil ? `(until ${new Date(detail.suspendedUntil).toLocaleString()})` : ""}</p>
            <p><strong>Reason:</strong> {detail.statusReason || "—"}</p>
            <p><strong>Created:</strong> {detail.createdAt}</p>
            <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {detail.status === "active" && !isModerator && (
                <button onClick={() => prepare(detail, "suspend")} style={{ padding: "8px 12px", fontSize: 13, border: "1px solid #d1d5db", borderRadius: 6, background: "#fff", cursor: "pointer" }}>Suspend</button>
              )}
              {detail.status === "active" && isModerator && (
                <>
                  <button onClick={() => prepare(detail, "suspend")} style={{ padding: "8px 12px", fontSize: 13, border: "1px solid #d1d5db", borderRadius: 6, background: "#fff", cursor: "pointer" }}>Suspend</button>
                  <button onClick={() => prepare(detail, "ban")} style={{ padding: "8px 12px", fontSize: 13, border: "1px solid #dc2626", borderRadius: 6, background: "#fff", color: "#dc2626", cursor: "pointer" }}>Ban</button>
                </>
              )}
              {(detail.status === "suspended" || detail.status === "banned") && (
                <button onClick={() => prepare(detail, "restore")} style={{ padding: "8px 12px", fontSize: 13, border: "1px solid #15803d", borderRadius: 6, background: "#fff", color: "#15803d", cursor: "pointer" }}>Restore</button>
              )}
              <button onClick={() => prepare(detail, "force-logout")} style={{ padding: "8px 12px", fontSize: 13, border: "1px solid #d1d5db", borderRadius: 6, background: "#fff", cursor: "pointer" }}>Force logout</button>
              {!isModerator && (
                <button onClick={() => { setConfirmTarget(detail); setActionType("role"); setConfirmOpen(true); }} style={{ padding: "8px 12px", fontSize: 13, border: "1px solid #2563eb", borderRadius: 6, background: "#fff", color: "#2563eb", cursor: "pointer" }}>Change role</button>
              )}
              <button onClick={closeDetail} style={{ padding: "8px 12px", fontSize: 13, border: "none", borderRadius: 6, background: "#6b7280", color: "#fff", cursor: "pointer" }}>Close</button>
            </div>
            {actionType === "suspend" && (
              <div style={{ marginTop: 12 }}>
                <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Reason</label>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: "100%", padding: 8 }} />
                <div style={{ marginTop: 8 }}>
                  <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Days</label>
                  <input value={days} onChange={(e) => setDays(e.target.value)} style={{ width: 80, padding: 6 }} />
                </div>
              </div>
            )}
            {actionType === "ban" && (
              <div style={{ marginTop: 12 }}>
                <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Reason</label>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: "100%", padding: 8 }} />
              </div>
            )}
            {actionType === "role" && (
              <div style={{ marginTop: 12 }}>
                <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>New role</label>
                <select value={reason || "user"} onChange={(e) => setReason(e.target.value)} style={{ width: "100%", padding: 8 }}>
                  <option value="user">User</option>
                  <option value="moderator">Moderator</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={`Confirm ${actionType}`}
        body={`Are you sure you want to ${actionType} "${confirmTarget?.name || confirmTarget?.PhoneNumber}"?${actionType === "suspend" ? " Reason required." : ""}`}
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        onConfirm={runAction}
        onCancel={() => { setConfirmOpen(false); setConfirmTarget(null); setActionType(""); setReason(""); setDays("7"); }}
      />
    </div>
  );
}