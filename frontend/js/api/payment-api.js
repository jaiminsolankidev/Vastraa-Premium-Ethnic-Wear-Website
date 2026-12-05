import { apiRequest } from "./api-client.js";

export const paymentApi = {
  async simulatePayment({ orderId, method = "upi", outcome = "success" }) {
    return apiRequest("/payments/simulate", {
      method: "POST",
      body: { orderId, method, outcome }
    });
  },

  async getPayment(idOrRef) {
    return apiRequest(`/payments/${encodeURIComponent(idOrRef)}`);
  }
};
