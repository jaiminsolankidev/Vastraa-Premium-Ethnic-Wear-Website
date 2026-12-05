import { apiRequest, setAuthSession, clearAuthSession, getAuthToken, getStoredUser } from "./api-client.js";

export const authApi = {
  async register({ name, email, password, phone }) {
    const data = await apiRequest("/auth/register", {
      method: "POST",
      body: { name, email, password, phone }
    });
    if (data.token && data.user) {
      setAuthSession(data.token, data.user);
    }
    return data;
  },

  async login({ email, password }) {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: { email, password },
      skipAuthReset: true
    });
    if (data.token && data.user) {
      setAuthSession(data.token, data.user);
    }
    return data;
  },

  async logout() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Stateless fallback
    }
    clearAuthSession(false);
  },

  async getMe() {
    if (!getAuthToken()) return null;
    const data = await apiRequest("/auth/me");
    if (data.user) {
      // Refresh cached profile without re-emitting auth state transitions
      setAuthSession(getAuthToken(), data.user, { silent: true });
    }
    return data.user;
  },

  async updateProfile(profileData) {
    const data = await apiRequest("/auth/profile", {
      method: "PUT",
      body: profileData
    });
    if (data.user) {
      setAuthSession(getAuthToken(), data.user, { silent: true });
    }
    return data;
  },

  async changePassword({ currentPassword, newPassword }) {
    const data = await apiRequest("/auth/change-password", {
      method: "PUT",
      body: { currentPassword, newPassword }
    });
    if (data.token) {
      setAuthSession(data.token, getStoredUser(), { silent: true });
    }
    return data;
  }
};
