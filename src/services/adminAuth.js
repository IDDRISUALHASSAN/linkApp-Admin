const DEFAULT_API_URL = "http://localhost:3000";

export const getApiUrl = () =>
  (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/$/, "");

export const normalizePhone = (value) => {
  const compact = String(value || "").trim().replace(/\s/g, "");
  if (compact.startsWith("+")) return compact;
  if (compact.startsWith("0")) return "+233" + compact.slice(1);
  if (compact.startsWith("233")) return "+" + compact;
  return "+233" + compact;
};

export const requestAdminAuth = async (path, body) => {
  let response;
  try {
    response = await fetch(`${getApiUrl()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      `Cannot reach the API at ${getApiUrl()}. Check that the backend is running and VITE_API_URL is correct.`,
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || data.error || response.statusText || "Request failed");
  }
  return data;
};
