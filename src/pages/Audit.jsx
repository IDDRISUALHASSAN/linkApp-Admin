import { useState, useEffect } from "react";
import { useAuth } from "../auth.jsx";

export default function Audit() {
  const { api } = useAuth();
  const [list, setList] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [adminFilter, setAdminFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [err, setErr] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (nextCursor) qs.set("cursor", nextCursor);
      const r = await api("/admin/audit?" + qs.toString());
      setList((prev) => nextCursor ? [...prev, ...r.data] : r.data);
      setNextCursor(r.nextCursor || null);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { setNextCursor(null); setList([]); load(); }, []);

  const loadMore = () => { if (nextCursor) load(); };

  return (
    <div style={{ fontFamily: "system-ui, sans-serif" }}>
      <h2>Audit log</h2>
      <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 12 }}>Read-only. Filter results client-side after load.</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <input placeholder="Filter by admin name" value={adminFilter} onChange={(e) => setAdminFilter(e.target.value)} style={{ padding: 6, minWidth: 200 }} />
        <input placeholder="Filter by action" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} style={{ padding: 6, minWidth: 180 }} />
        <button onClick={loadMore} disabled={loading} style={{ padding: "6px 12px" }}>{loading ? "Loading…" : "Load more"}</button>
      </div>
      {err && <p style={{ color: "#dc2626" }}>{err}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", background: "#fff", borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb" }}>
          <thead>
            <tr style={{ background: "#f9fafb" }}>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Time</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Admin</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Action</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Target</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Reason</th>
            </tr>
          </thead>
          <tbody>
            {list.filter((l) => {
              const adminName = (l.admin && l.admin.name) || String(l.admin || "—");
              const af = adminFilter.toLowerCase();
              const ac = actionFilter.toLowerCase();
              return (!af || adminName.toLowerCase().includes(af)) && (!ac || String(l.action || "").toLowerCase().includes(ac));
            }).map((l) => (
              <tr key={l._id} style={{ borderBottom: "1px solid #e5e7eb" }}>
                <td style={{ padding: 10, fontSize: 13 }}>{new Date(l.createdAt).toLocaleString()}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{(l.admin && l.admin.name) || String(l.admin || "—")}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{l.action}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{l.targetType} #{String(l.targetId || "—").slice(-6)}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{l.reason || "—"}</td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr><td colSpan={5} style={{ padding: 20, textAlign: "center", color: "#6b7280" }}>No audit logs</td></tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <button onClick={loadMore} disabled={loading} style={{ marginTop: 10, padding: "6px 12px" }}>{loading ? "Loading…" : "Load more"}</button>
        )}
      </div>
    </div>
  );
}