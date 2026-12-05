import { apiRequest } from "./api-client.js";

export const cartApi = {
  async getCart() {
    return apiRequest("/cart");
  },

  async addItem({ productId, size, color, quantity = 1 }) {
    return apiRequest("/cart", {
      method: "POST",
      body: { productId, size, color, quantity }
    });
  },

  async updateQuantity(itemId, quantity) {
    return apiRequest(`/cart/${encodeURIComponent(itemId)}`, {
      method: "PUT",
      body: { quantity }
    });
  },

  async removeItem(itemId) {
    return apiRequest(`/cart/${encodeURIComponent(itemId)}`, {
      method: "DELETE"
    });
  },

  async clearCart() {
    return apiRequest("/cart", {
      method: "DELETE"
    });
  },

  async applyPromo(code) {
    return apiRequest("/cart/promo", {
      method: "POST",
      body: { code }
    });
  },

  async mergeGuestCart(items = [], promoCode = null) {
    return apiRequest("/cart/merge", {
      method: "POST",
      body: { items, promoCode }
    });
  }
};
