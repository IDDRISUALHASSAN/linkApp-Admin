import { useState } from "react";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import { useAuth } from "../auth.jsx";

export default function Broadcast() {
  const { api, isAdmin } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [err, setErr] = useState("");
  const [sending, setSending] = useState("");

  const send = async () => {
    if (!title || !body) { setErr("Title and body required"); return; }
    setConfirmOpen(true);
  };

  const confirmSend = async () => {
    setSending("sending");
    setErr("");
    try {
      await api("/admin/broadcast", {
        method: "POST",
        body: JSON.stringify({ title, body, confirm: true }),
      });
      setTitle("");
      setBody("");
    } catch (e) { setErr(e.message); }
    finally { setSending(""); setConfirmOpen(false); }
  };

  return (
    <div style={{ fontFamily: "system-ui, sans-serif" }}>
      <h2>Broadcast</h2>
      <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
        Send a push notification to all active devices. Admin-only.
      </p>
      {!isAdmin && <p style={{ color: "#dc2626", marginBottom: 12 }}>Admin role required.</p>}
      <div style={{ background: "#fff", padding: 16, borderRadius: 8, border: "1px solid #e5e7eb", maxWidth: 700 }}>
        <label style={{ display: "block", fontSize: 13, marginBottom: 6, marginTop: 8 }}>Title</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" style={{ width: "100%", padding: 8, marginBottom: 10, boxSizing: "border-box" }} disabled={!isAdmin || sending} />
        <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Message</label>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Your message…" rows={4} style={{ width: "100%", padding: 8, marginBottom: 14, boxSizing: "border-box" }} disabled={!isAdmin || sending} />
        <button onClick={send} disabled={!isAdmin || sending || !title || !body} style={{ padding: "8px 16px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
          {sending ? "Sending…" : "Send broadcast"}
        </button>
      </div>
      {err && <p style={{ color: "#dc2626", marginTop: 10 }}>{err}</p>}
      <ConfirmDialog
        open={confirmOpen}
        title="Confirm broadcast"
        body="Send this message to all active devices? This cannot be undone."
        confirmLabel="Send"
        cancelLabel="Cancel"
        onConfirm={confirmSend}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}