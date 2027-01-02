import { useState, useEffect } from "react";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import { useAuth } from "../auth.jsx";

export default function Videos() {
  const { api } = useAuth();
  const [list, setList] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (nextCursor) qs.set("cursor", nextCursor);
      const r = await api("/admin/videos?" + qs.toString());
      setList((prev) => nextCursor ? [...prev, ...r.data] : r.data);
      setNextCursor(r.nextCursor || null);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { setNextCursor(null); setList([]); load(); }, [search]);

  const loadMore = () => { if (nextCursor) load(); };

  const removeVideo = async () => {
    setSaving(true);
    try {
      await api(`/admin/videos/${confirmTarget._id}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      });
      setList(list.filter((v) => v._id !== confirmTarget._id));
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); setConfirmOpen(false); setConfirmTarget(null); setReason(""); }
  };

  return (
    <div style={{ fontFamily: "system-ui, sans-serif" }}>
      <h2>Videos</h2>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <input placeholder="Search title / description" value={search} onChange={(e) => setSearch(e.target.value)} style={{ padding: 6, minWidth: 260 }} />
        <button onClick={() => { setNextCursor(null); setList([]); load(); }} style={{ padding: "6px 12px" }}>Go</button>
      </div>
      {err && <p style={{ color: "#dc2626" }}>{err}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", background: "#fff", borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb" }}>
          <thead>
            <tr style={{ background: "#f9fafb" }}>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Title</th>
              <th style={{ textAlign: "left", padding: 10, fontSize: 13 }}>Owner</th>
              <th style={{ textAlign: "right", padding: 10, fontSize: 13 }}></th>
            </tr>
          </thead>
          <tbody>
            {list.map((v) => (
              <tr key={v._id} style={{ borderBottom: "1px solid #e5e7eb" }}>
                <td style={{ padding: 10, fontSize: 13 }}>{v.title || "Untitled"}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{String(v.userId || "—").slice(-6)}</td>
                <td style={{ padding: 10, textAlign: "right" }}>
                  <button onClick={() => { setConfirmTarget(v); setConfirmOpen(true); }} style={{ padding: "6px 10px", fontSize: 13, border: "1px solid #dc2626", borderRadius: 6, background: "#fff", color: "#dc2626", cursor: "pointer" }}>Remove</button>
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr><td colSpan={3} style={{ padding: 20, textAlign: "center", color: "#6b7280" }}>No videos</td></tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <button onClick={loadMore} disabled={loading} style={{ marginTop: 10, padding: "6px 12px" }}>{loading ? "Loading…" : "Load more"}</button>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Remove video"
        body="Soft-delete this video? It will be purged after 30 days. A reason is required."
        confirmLabel="Remove"
        cancelLabel="Cancel"
        onConfirm={removeVideo}
        onCancel={() => { setConfirmOpen(false); setConfirmTarget(null); setReason(""); }}
      />
      {confirmOpen && (
        <div style={{ marginTop: 10 }}>
          <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Reason</label>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: "100%", padding: 8 }} />
        </div>
      )}
    </div>
  );
}