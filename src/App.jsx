import { useState } from "react";
import { AuthProvider, useAuth } from "./auth.jsx";
import PasswordResetPanel from "./components/PasswordResetPanel.jsx";
import { getApiUrl, normalizePhone as normalize } from "./services/adminAuth.js";
import Dashboard from "./pages/Dashboard.jsx";
import Reports from "./pages/Reports.jsx";
import Users from "./pages/Users.jsx";
import Videos from "./pages/Videos.jsx";
import Comments from "./pages/Comments.jsx";
import Broadcast from "./pages/Broadcast.jsx";
import Audit from "./pages/Audit.jsx";

const NAV = [
  { id: "dashboard", label: "Dashboard", comp: Dashboard },
  { id: "reports", label: "Reports", comp: Reports },
  { id: "users", label: "Users", comp: Users },
  { id: "videos", label: "Videos", comp: Videos },
  { id: "comments", label: "Comments", comp: Comments },
  { id: "broadcast", label: "Broadcast", comp: Broadcast, adminOnly: true },
  { id: "audit", label: "Audit log", comp: Audit },
];

function Login() {
  const { login } = useAuth();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState("credentials");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const doLogin = async () => {
    setErr(""); setLoading(true);
    try {
      if (!phone.trim()) throw new Error("Phone number is required");
      if (!password) throw new Error("Password is required");

      const apiUrl = getApiUrl();
      let res;
      let data;

      for (const path of ["/admin/login", "/login"]) {
        try {
          res = await fetch(apiUrl + path, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ PhoneNumber: normalize(phone), password }),
          });
          data = await res.json().catch(() => ({}));
          if (res.ok) break;
          if (res.status !== 404 && res.status !== 405) {
            throw new Error(data.message || data.error || "Login failed");
          }
        } catch (e) {
          if (e instanceof TypeError) throw new Error(`Cannot reach the API at ${apiUrl}. Check that the backend is running and VITE_API_URL is correct.`);
          throw e;
        }
      }

      if (!res?.ok) throw new Error(data?.message || data?.error || "Login endpoint not found");

      const regularToken = data.token || data.authToken;
      const directAdminToken = data.adminToken;
      const user = data.user || {};

      if (regularToken) {
        sessionStorage.setItem("authToken", regularToken);
        sessionStorage.setItem("adminUser", JSON.stringify({
          id: user._id || user.id || "",
          name: user.name || "",
          PhoneNumber: user.PhoneNumber || normalize(phone),
          role: user.role || "admin",
        }));
      }

      if (directAdminToken) {
        login(directAdminToken, {
          id: user._id || user.id || "",
          name: user.name || "",
          PhoneNumber: user.PhoneNumber || normalize(phone),
          role: user.role || "admin",
        });
      } else if (regularToken) {
        setStep("otp");
        await requestOtp();
      } else {
        throw new Error("No login token returned");
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const requestOtp = async () => {
    setErr(""); setLoading(true);
    try {
      const token = sessionStorage.getItem("authToken");
      if (!token) throw new Error("Please sign in again");
      const apiUrl = getApiUrl();
      const res = await fetch(apiUrl + "/admin/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to send OTP");
      setOtp("");
      setStep("verify");
    } catch (e) {
      setErr(e instanceof TypeError ? "Cannot reach the API. Check that the backend is running." : e.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    setErr(""); setLoading(true);
    try {
      const token = sessionStorage.getItem("authToken");
      if (!token) throw new Error("Please sign in again");
      if (!otp.trim()) throw new Error("OTP code is required");
      const apiUrl = getApiUrl();
      const res = await fetch(apiUrl + "/admin/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ otp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Invalid OTP");
      const adminToken = [data.adminToken, data.data?.adminToken, data.token]
        .find((candidate) => typeof candidate === "string" && candidate.trim())
        ?.trim();
      if (!adminToken) throw new Error("No admin token returned from verification");
      const savedUser = sessionStorage.getItem("adminUser");
      let user = { PhoneNumber: normalize(phone), role: "admin" };
      try { if (savedUser) user = { ...user, ...JSON.parse(savedUser) }; } catch {}
      if (data.user) user = { ...user, ...data.user };
      if (!login(adminToken, user)) throw new Error("Could not store admin verification token");
    } catch (e) {
      setErr(e instanceof TypeError ? "Cannot reach the API. Check that the backend is running." : e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 400, margin: "80px auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h2 style={{ textAlign: "center" }}>Admin Login</h2>
      {err && <p style={{ color: "#dc2626", textAlign: "center", marginBottom: 12 }}>{err}</p>}
      {step === "credentials" && (
        <form onSubmit={(e) => { e.preventDefault(); doLogin(); }}>
          <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Phone number</label>
          <input placeholder="0201886092" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, boxSizing: "border-box" }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 14, boxSizing: "border-box" }} />
          <button type="submit" disabled={loading} style={{ width: "100%", padding: 10, background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => { setErr(""); setPassword(""); setStep("reset"); }}
            disabled={loading}
            style={{ display: "block", margin: "14px auto 0", padding: 0, border: "none", background: "transparent", color: "#2563eb", cursor: "pointer", textDecoration: "underline" }}
          >
            Forgot password?
          </button>
        </form>
      )}
      {step === "reset" && (
        <PasswordResetPanel
          phone={phone}
          setPhone={setPhone}
          onBack={() => { setErr(""); setPassword(""); setStep("credentials"); }}
        />
      )}
      {step === "otp" && (
        <form onSubmit={(e) => { e.preventDefault(); requestOtp(); }}>
          <p style={{ fontSize: 13, marginBottom: 8 }}>Send a verification code to your phone to continue.</p>
          <button type="submit" disabled={loading} style={{ width: "100%", padding: 10, background: "#6b7280", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", marginBottom: 10 }}>
            {loading ? "Sending..." : "Send OTP"}
          </button>
        </form>
      )}
      {step === "verify" && (
        <>
          <p style={{ fontSize: 13, marginBottom: 8 }}>OTP sent to your phone. Enter it below.</p>
          <form onSubmit={(e) => { e.preventDefault(); verifyOtp(); }}>
            <label style={{ display: "block", fontSize: 13, marginBottom: 6 }} htmlFor="admin-otp">OTP code</label>
            <input id="admin-otp" value={otp} onChange={(e) => setOtp(e.target.value)} autoComplete="one-time-code" inputMode="numeric" style={{ width: "100%", padding: 8, marginBottom: 14, boxSizing: "border-box" }} />
            <button type="submit" disabled={loading} style={{ width: "100%", padding: 10, background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              {loading ? "Verifying..." : "Verify OTP"}
            </button>
          </form>
          <button type="button" onClick={requestOtp} disabled={loading} style={{ display: "block", margin: "14px auto 0", padding: 0, border: "none", background: "transparent", color: "#2563eb", cursor: "pointer", textDecoration: "underline" }}>
            {loading ? "Sending..." : "Resend OTP"}
          </button>
        </>
      )}
    </div>
  );
}

function Shell() {
  const { user, logout, isAdmin } = useAuth();
  const [page, setPage] = useState("dashboard");
  const nav = NAV.filter((n) => !(n.adminOnly && !isAdmin));
  const Page = nav.find((n) => n.id === page)?.comp || Dashboard;
  return (
    <div style={{ display: "flex", height: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <aside style={{ width: 200, background: "#1f2937", color: "#fff", padding: 16, boxSizing: "border-box" }}>
        <h3 style={{ margin: "0 0 12px", fontSize: 18 }}>Admin</h3>
        <p style={{ fontSize: 12, marginBottom: 16, opacity: 0.8 }}>{user?.name || user?.PhoneNumber}</p>
        <p style={{ fontSize: 11, opacity: 0.6, marginBottom: 20 }}>{user?.role}</p>
        {nav.map((n) => (
          <button key={n.id} onClick={() => setPage(n.id)}
            style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 6px", background: page === n.id ? "#374151" : "transparent", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 14, marginBottom: 6 }}>
            {n.label}
          </button>
        ))}
        <div style={{ marginTop: 20, borderTop: "1px solid #374151", paddingTop: 12 }}>
          <button onClick={logout} style={{ width: "100%", padding: 8, background: "transparent", color: "#fca5a5", border: "none", borderRadius: 4, cursor: "pointer" }}>Logout</button>
        </div>
      </aside>
      <main style={{ flex: 1, padding: 24, overflow: "auto", background: "#f9fafb" }}>
        <Page />
      </main>
    </div>
  );
}

export default function App() {
  const { token } = useAuth();
  return token ? <Shell /> : <Login />;
}

export function Root() {
  return <AuthProvider><App /></AuthProvider>;
}