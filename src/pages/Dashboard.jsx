import { useState, useEffect, useRef } from "react";
import { useAuth } from "../auth.jsx";

export default function Dashboard() {
  const { api } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const canvasRef = useRef(null);

  useEffect(() => {
    api("/admin/stats")
      .then((r) => setData(r.data))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [api]);

  useEffect(() => {
    if (!data || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const rect = canvasRef.current.getBoundingClientRect();
    canvasRef.current.width = rect.width * dpr;
    canvasRef.current.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const daily = data.daily || [];
    if (daily.length === 0) return;
    const w = rect.width;
    const h = rect.height;
    const pad = 40;
    const maxU = Math.max(...daily.map((d) => d.uploads), 1);
    const maxR = Math.max(...daily.map((d) => d.reports), 1);
    const maxV = Math.max(maxU, maxR);

    // Grid + axes
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = h - pad - ((h - pad * 2) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();
      ctx.fillStyle = "#9ca3af";
      ctx.font = "10px system-ui";
      ctx.fillText(Math.round((maxV * i) / 4), 5, y + 3);
    }

    // Reports line
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 2;
    ctx.beginPath();
    daily.forEach((d, i) => {
      const x = pad + ((w - pad * 2) * i) / Math.max(daily.length - 1, 1);
      const y = h - pad - ((h - pad * 2) * d.reports) / maxV;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // X labels
    ctx.fillStyle = "#6b7281";
    ctx.font = "10px system-ui";
    ctx.textAlign = "center";
    daily.forEach((d, i) => {
      const x = pad + ((w - pad * 2) * i) / Math.max(daily.length - 1, 1);
      ctx.fillText(d.date.slice(5), x, h - 8);
    });

    // Legend
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(w - 120, 10, 12, 12);
    ctx.fillStyle = "#374151";
    ctx.font = "12px system-ui";
    ctx.fillText("Reports", w - 100, 20);
  }, [data]);

  if (loading) return <p>Loading stats…</p>;
  if (err) return <p style={{ color: "#dc2626" }}>Error loading stats: {err}</p>;
  if (!data) return null;

  const t = data.totals || {};

  return (
    <div style={{ fontFamily: "system-ui, sans-serif" }}>
      <h2>Dashboard</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Users", value: t.users },
          { label: "Videos", value: t.videos },
          { label: "Comments", value: t.comments },
          { label: "Reports", value: t.reports },
        ].map((c) => (
          <div key={c.label} style={{ background: "#fff", padding: 16, borderRadius: 8, border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: 12, color: "#6b7280" }}>{c.label}</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{c.value}</div>
          </div>
        ))}
      </div>

      <div style={{ background: "#fff", padding: 20, borderRadius: 8, border: "1px solid #e5e7eb" }}>
        <h3 style={{ marginTop: 0, fontSize: 16 }}>Activity — last 30 days</h3>
        <canvas ref={canvasRef} height="200"></canvas>
      </div>
    </div>
  );
}