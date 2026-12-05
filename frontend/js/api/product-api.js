import { apiRequest } from "./api-client.js";

export const productApi = {
  async getProducts(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== "" && val !== "all") {
        query.set(key, String(val));
      }
    });
    const qs = query.toString();
    return apiRequest(`/products${qs ? `?${qs}` : ""}`);
  },

  async getCategories() {
    return apiRequest("/products/categories");
  },

  async getProductById(idOrSlug) {
    return apiRequest(`/products/${encodeURIComponent(idOrSlug)}`);
  },

  async createProduct(productPayload) {
    return apiRequest("/products", {
      method: "POST",
      body: productPayload
    });
  },

  async updateProduct(idOrSlug, updates) {
    return apiRequest(`/products/${encodeURIComponent(idOrSlug)}`, {
      method: "PUT",
      body: updates
    });
  },

  async deleteProduct(idOrSlug) {
    return apiRequest(`/products/${encodeURIComponent(idOrSlug)}`, {
      method: "DELETE"
    });
  }
};
