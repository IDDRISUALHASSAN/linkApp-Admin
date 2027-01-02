import { useState, useEffect } from "react";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import { useAuth } from "../auth.jsx";

const ACTIONS = [
  { value: "dismiss", label: "Dismiss report" },
  { value: "remove_content", label: "Remove content", reasonRequired: true },
  { value: "warn", label: "Warn user", reasonRequired: true },
  { value: "suspend", label: "Suspend user", reasonRequired: true, days: true },
  { value: "ban", label: "Ban user", reasonRequired: true },
];

export default function Reports() {
  const { api } = useAuth();
  const [list, setList] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({ status: "", type: "" });
  const [detail, setDetail] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [action, setAction] = useState("");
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
      if (filter.status) qs.set("status", filter.status);
      if (filter.type) qs.set("type", filter.type);
      if (nextCursor) qs.set("cursor", nextCursor);
      const r = await api("/admin/reports?" + qs.toString());
      setList((prev) => nextCursor ? [...prev, ...r.data] : r.data);
      setNextCursor(r.nextCursor || null);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [filter.status, filter.type]);

  const loadMore = () => { if (nextCursor) load(); };

  const openDetail = (r) => { setDetail(r); setDetailOpen(true); };
  const closeDetail = () => { setDetail(null); setDetailOpen(false); };

  const prepareAction = (act) => {
    setAction(act);
    setReason("");
    setDays("7");
    setConfirmOpen(true);
  };

  const confirmAction = async () => {
    const target = confirmTarget;
    if (!target) return;
    setSaving(true);
    try {
      const body = { action, reason };
      if (action === "suspend" || action === "ban") body.days = parseInt(days) || 7;
      await api(`/admin/reports/${target._id}/resolve`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setList(list.map((r) => r._id === target._id ? { ...r, status: action === "dismiss" ? "dismissed" : "resolved", resolution: action } : r));
      closeDetail();
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); setConfirmOpen(false); setConfirmTarget(null); setAction(""); setReason(""); setDays("7"); }
  };

  const req = ACTIONS.find((a) => a.value === action);
  const needsReason = req ? req.reasonRequired : false;

  return (
    <div style={{ fontFamily: "system-ui, sans-serif" }}>
      <h2>Reports</h2>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <select value={filter.status} onChange={(e) => { setFilter({ ...filter, status: e.target.value }); setNextCursor(null); setList([]); }} style={{ padding: 6 }}>
          <option value="">All status</option>
          <option value="pending">Pending</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
        </select>
        <select value={filter.type} onChange={(e) => { setFilter({ ...filter, type: e.target.value }); setNextCursor(null); setList([]); }} style={{ padding: 6 }}>
          <option value="">All types</option>
          <option value="video">Video</option>
          <option value="comment">Comment</option>
          <option value="user">User</option>
          <option value="inquiry_message">Inquiry message</option>
        </select>
        <button onClick={() => { setNextCursor(null); setList([]); load(); }} style={{ padding: "6px 12px" }}>Refresh</button>
      </div>
      {err && <p style={{ color: "#dc2626" }}>{err}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", background: "#fff", borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb" }}>
          <thead>
            <tr style={{ background: "#f9fafb" }}>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Target</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Type</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Status</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Reason</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Reporter</th>
              <th style={{ textAlign: "right", padding: 10, fontSize: 13 }}></th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r._id} style={{ borderBottom: "1px solid #e5e7eb" }}>
                <td style={{ padding: 10, fontSize: 13 }}>{r.targetType} #{String(r.targetId).slice(-6)}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{r.targetType}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{r.status || "pending"}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{(r.details || "").slice(0, 60)}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{String(r.reporterId || "—").slice(-6)}</td>
                <td style={{ padding: 10, textAlign: "right" }}>
                  <button onClick={() => openDetail(r)} style={{ padding: "6px 10px", fontSize: 13 }}>View</button>
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 20, textAlign: "center", color: "#6b7280" }}>No reports</td></tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <button onClick={loadMore} disabled={loading} style={{ marginTop: 10, padding: "6px 12px" }}>{loading ? "Loading…" : "Load more"}</button>
        )}
      </div>

      {detailOpen && detail && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "#fff", borderRadius: 8, padding: 24, minWidth: 420, maxWidth: 700, maxHeight: "80vh", overflow: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Report detail</h3>
              <button onClick={closeDetail} style={{ background: "none", border: "none", fontSize: 24, cursor: "pointer" }}>&times;</button>
            </div>
            <p><strong>Type:</strong> {detail.targetType}</p>
            <p><strong>Target ID:</strong> {detail.targetId}</p>
            <p><strong>Status:</strong> {detail.status || "pending"}</p>
            <p><strong>Details:</strong> {detail.details || "—"}</p>
            <p><strong>Created:</strong> {detail.createdAt}</p>
            <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
              {ACTIONS.map((a) => (
                <button key={a.value}
                  onClick={() => { setConfirmTarget(detail); prepareAction(a.value); }}
                  disabled={saving}
                  style={{ padding: "8px 12px", fontSize: 13, border: "1px solid #d1d5db", borderRadius: 6, background: "#fff", cursor: "pointer" }}>
                  {a.label}
                </button>
              ))}
              <button onClick={closeDetail} style={{ padding: "8px 12px", fontSize: 13, border: "none", borderRadius: 6, background: "#6b7280", color: "#fff", cursor: "pointer" }}>Close</button>
            </div>
            {needsReason && (
              <div style={{ marginTop: 12 }}>
                <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Reason (required)</label>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: "100%", padding: 8 }} />
                {action === "suspend" && (
                  <div style={{ marginTop: 8 }}>
                    <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Days to suspend</label>
                    <input value={days} onChange={(e) => setDays(e.target.value)} style={{ width: 80, padding: 6 }} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm action"
        body={`Are you sure you want to ${req?.label || action} this report?${needsReason ? " A reason is required." : ""}`}
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        onConfirm={confirmAction}
        onCancel={() => { setConfirmOpen(false); setConfirmTarget(null); setAction(""); setReason(""); setDays("7"); }}
      />
    </div>
  );
}