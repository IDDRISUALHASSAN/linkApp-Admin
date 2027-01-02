import { useState } from "react";
import { normalizePhone, requestAdminAuth } from "../services/adminAuth.js";

const fieldStyle = {
  width: "100%",
  padding: 8,
  marginBottom: 10,
  boxSizing: "border-box",
};

const primaryButtonStyle = {
  width: "100%",
  padding: 10,
  background: "#2563eb",
  color: "#fff",
  border: "none",
  borderRadius: 6,
  cursor: "pointer",
};

const secondaryButtonStyle = {
  ...primaryButtonStyle,
  background: "#6b7280",
};

const linkButtonStyle = {
  padding: 0,
  border: "none",
  background: "transparent",
  color: "#2563eb",
  cursor: "pointer",
  textDecoration: "underline",
};

export default function PasswordResetPanel({ phone, setPhone, onBack }) {
  const [resetStep, setResetStep] = useState("request");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  const goBack = () => {
    setError("");
    setStatus("");
    onBack();
  };

  const requestResetCode = async () => {
    setError("");
    setStatus("");
    const normalizedPhone = normalizePhone(phone);
    if (!phone.trim()) {
      setError("Phone number is required");
      return;
    }

    setLoading(true);
    try {
      await requestAdminAuth("/admin/password-reset-request", {
        PhoneNumber: normalizedPhone,
      });
      setPhone(normalizedPhone);
      setResetStep("form");
      setStatus("Reset code sent to your phone.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not send reset code");
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    setError("");
    setStatus("");
    if (!otp.trim()) {
      setError("OTP code is required");
      return;
    }
    if (!newPassword) {
      setError("New password is required");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      await requestAdminAuth("/admin/password-reset", {
        PhoneNumber: normalizePhone(phone),
        otp: otp.trim(),
        newPassword,
      });
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setResetStep("success");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not reset password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section aria-labelledby="password-reset-heading">
      <h3 id="password-reset-heading" style={{ margin: "0 0 8px", fontSize: 18 }}>
        Reset admin password
      </h3>
      {error && <p role="alert" style={{ color: "#dc2626", margin: "0 0 12px" }}>{error}</p>}
      {status && <p role="status" aria-live="polite" style={{ color: "#166534", margin: "0 0 12px" }}>{status}</p>}

      {resetStep === "request" && (
        <form onSubmit={(event) => { event.preventDefault(); requestResetCode(); }}>
          <label htmlFor="reset-phone" style={{ display: "block", fontSize: 13, marginBottom: 6 }}>
            Phone number
          </label>
          <input
            id="reset-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0201886092"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            required
            style={fieldStyle}
          />
          <button type="submit" disabled={loading} style={primaryButtonStyle}>
            {loading ? "Sending reset code…" : "Send reset code"}
          </button>
          <button type="button" onClick={goBack} disabled={loading} style={{ ...linkButtonStyle, marginTop: 14 }}>
            Back to login
          </button>
        </form>
      )}

      {resetStep === "form" && (
        <form onSubmit={(event) => { event.preventDefault(); resetPassword(); }}>
          <p style={{ fontSize: 13, margin: "0 0 12px", color: "#4b5563" }}>
            Resetting the password for <strong>{phone}</strong>.
          </p>
          <label htmlFor="reset-otp" style={{ display: "block", fontSize: 13, marginBottom: 6 }}>
            OTP code
          </label>
          <input
            id="reset-otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={otp}
            onChange={(event) => setOtp(event.target.value)}
            required
            style={fieldStyle}
          />
          <label htmlFor="new-password" style={{ display: "block", fontSize: 13, marginBottom: 6 }}>
            New password
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
            style={fieldStyle}
          />
          <label htmlFor="confirm-password" style={{ display: "block", fontSize: 13, marginBottom: 6 }}>
            Confirm new password
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
            style={fieldStyle}
          />
          <button type="submit" disabled={loading} style={primaryButtonStyle}>
            {loading ? "Resetting password…" : "Reset password"}
          </button>
          <button type="button" onClick={goBack} disabled={loading} style={{ ...linkButtonStyle, marginTop: 14 }}>
            Back to login
          </button>
        </form>
      )}

      {resetStep === "success" && (
        <div>
          <p role="status" aria-live="polite" style={{ margin: "0 0 16px" }}>
            Password reset successful. You can now sign in with your new password.
          </p>
          <button type="button" onClick={goBack} style={secondaryButtonStyle}>
            Back to login
          </button>
        </div>
      )}
    </section>
  );
}
