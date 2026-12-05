import { apiRequest } from "./api-client.js";

export const adminApi = {
  async getDashboard() {
    return apiRequest("/admin/dashboard");
  },

  async getUsers() {
    return apiRequest("/admin/users");
  },

  async getLowStockProducts(threshold = 3) {
    return apiRequest(`/admin/products/low-stock?threshold=${threshold}`);
  },

  async restockLowStock() {
    return apiRequest("/admin/products/restock-low", {
      method: "POST"
    });
  }
};
