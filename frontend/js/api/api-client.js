/**
 * Vastraa - Core API Client & Token Session Manager
 * Handles Fetch requests, JWT Bearer injection, 401 expiry recovery, and error normalization.
 */

export const AUTH_TOKEN_KEY = "vastraa_jwt_token_v1";
export const AUTH_USER_KEY = "vastraa_user_profile_v1";

export function getApiBaseUrl() {
  if (typeof window === "undefined") return "http://localhost:5000/api";
  if (window.VASTRAA_API_URL) return window.VASTRAA_API_URL.replace(/\/+$/, "");

  const { protocol, hostname, port } = window.location || {};
  if (protocol === "file:") {
    return "http://localhost:5000/api";
  }
  // When served by frontend dev server (port 3000) or backend server (port 5000), use same-origin /api
  if ((hostname === "localhost" || hostname === "127.0.0.1") && (port === "3000" || port === "5000")) {
    return "/api";
  }
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return "http://localhost:5000/api";
  }
  return "/api";
}

export function getAuthToken() {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser() {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token, user, { silent = false } = {}) {
  if (typeof window === "undefined" || !window.localStorage) return;
  if (token) {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  }
  if (user) {
    window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  }
  if (!silent) {
    window.dispatchEvent(
      new CustomEvent("vastraa:auth-changed", { detail: { user: user || getStoredUser(), authenticated: Boolean(token) } })
    );
  }
}

export function clearAuthSession(expired = false) {
  if (typeof window === "undefined" || !window.localStorage) return;
  window.localStorage.removeItem(AUTH_TOKEN_KEY);
  window.localStorage.removeItem(AUTH_USER_KEY);
  window.dispatchEvent(
    new CustomEvent("vastraa:auth-changed", { detail: { user: null, authenticated: false, expired } })
  );
}

export function isAuthenticated() {
  return Boolean(getAuthToken());
}

export async function apiRequest(endpoint, options = {}) {
  const baseUrl = getApiBaseUrl();
  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${baseUrl}${path}`;

  const headers = {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {})
  };

  const token = options.token !== undefined ? options.token : getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const fetchOptions = {
    method: options.method || "GET",
    headers,
    ...(options.body !== undefined
      ? { body: typeof options.body === "string" ? options.body : JSON.stringify(options.body) }
      : {})
  };

  const response = await fetch(url, fetchOptions);
  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = { success: response.ok, message: text || response.statusText };
  }

  if (response.status === 401 && !options.skipAuthReset) {
    const hadToken = Boolean(getAuthToken());
    clearAuthSession(hadToken);
  }

  if (!response.ok) {
    const err = new Error(data?.message || `Request failed with status ${response.status}`);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}
