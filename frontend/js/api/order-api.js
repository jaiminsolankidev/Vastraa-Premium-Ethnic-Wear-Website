import { apiRequest } from "./api-client.js";

export const orderApi = {
  async checkout(payload) {
    return apiRequest("/orders/checkout", {
      method: "POST",
      body: payload
    });
  },

  async getMyOrders() {
    return apiRequest("/orders");
  },

  async getOrder(orderId) {
    return apiRequest(`/orders/${encodeURIComponent(orderId)}`);
  },

  async trackOrder(orderId) {
    return apiRequest(`/orders/track/${encodeURIComponent(orderId)}`);
  },

  async cancelOrder(orderId, reason = "Cancelled by customer") {
    return apiRequest(`/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "PUT",
      body: { reason }
    });
  },

  async adminGetAllOrders(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== "all") {
        query.set(k, String(v));
      }
    });
    const qs = query.toString();
    return apiRequest(`/orders/admin/all${qs ? `?${qs}` : ""}`);
  },

  async adminUpdateStatus(orderId, status) {
    return apiRequest(`/orders/admin/${encodeURIComponent(orderId)}/status`, {
      method: "PUT",
      body: { status }
    });
  }
};
