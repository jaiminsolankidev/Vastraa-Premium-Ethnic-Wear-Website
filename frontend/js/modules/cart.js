/**
 * Vastraa - Shopping Cart Management Module
 * Uses integer-paise arithmetic for exact monetary math, syncs with MongoDB backend when authenticated,
 * supports temporary local guest cart, and merges guest cart automatically upon login.
 */

import { getStorageItem, setStorageItem, STORAGE_KEYS } from "./storage.js";
import { formatPrice, getProductById } from "./product-data.js";
import { toast } from "./toast.js";
import { isAuthenticated } from "../api/api-client.js";
import { cartApi } from "../api/cart-api.js";

// Free shipping threshold: ₹2,999 (299900 paise)
export const FREE_SHIPPING_THRESHOLD_PAISE = 299900;
// Standard flat shipping charge: ₹199 (19900 paise)
export const STANDARD_SHIPPING_PAISE = 19900;

export class CartService {
  constructor() {
    this.items = this.loadCart();
    this.promoCode = getStorageItem(STORAGE_KEYS.PROMO, null);
    this.serverSummary = null;
    this.isSyncing = false;
  }

  loadCart() {
    const raw = getStorageItem(STORAGE_KEYS.CART, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(item => item && item.productId && item.quantity > 0);
  }

  saveCart() {
    if (!isAuthenticated()) {
      setStorageItem(STORAGE_KEYS.CART, this.items);
    }
    this.broadcast();
  }

  applyServerCartPayload(serverCart) {
    if (!serverCart) return;
    this.items = Array.isArray(serverCart.items) ? serverCart.items : [];
    this.promoCode = serverCart.summary?.promo || (serverCart.promoCode ? { code: serverCart.promoCode } : null);
    this.serverSummary = serverCart.summary || null;
    this.broadcast();
  }

  async syncFromServer() {
    if (!isAuthenticated()) {
      this.items = this.loadCart();
      this.promoCode = getStorageItem(STORAGE_KEYS.PROMO, null);
      this.serverSummary = null;
      this.broadcast();
      return this.items;
    }

    try {
      this.isSyncing = true;
      const res = await cartApi.getCart();
      if (res && res.cart) {
        this.applyServerCartPayload(res.cart);
      }
      return this.items;
    } catch (err) {
      console.warn("[Vastraa Cart] Failed to sync from backend:", err.message);
      return this.items;
    } finally {
      this.isSyncing = false;
    }
  }

  async mergeGuestCartOnLogin() {
    if (!isAuthenticated()) return;
    if (this.mergePromise) return this.mergePromise;

    this.mergePromise = (async () => {
      const guestItems = getStorageItem(STORAGE_KEYS.CART, []);
      const guestPromo = getStorageItem(STORAGE_KEYS.PROMO, null);
      const hasGuestItems = Array.isArray(guestItems) && guestItems.length > 0;
      const promoStr = guestPromo?.code || null;

      if (hasGuestItems || promoStr) {
        // Consume guest cart immediately to prevent duplicate concurrent merges
        setStorageItem(STORAGE_KEYS.CART, []);
        setStorageItem(STORAGE_KEYS.PROMO, null);
        try {
          const res = await cartApi.mergeGuestCart(guestItems, promoStr);
          if (res && res.cart) {
            this.applyServerCartPayload(res.cart);
            return res.cart;
          }
        } catch (err) {
          console.warn("[Vastraa Cart] Guest cart merge warning:", err.message);
        }
      }
      return this.syncFromServer();
    })();

    try {
      return await this.mergePromise;
    } finally {
      this.mergePromise = null;
    }
  }

  broadcast() {
    if (typeof window !== "undefined") {
      const event = new CustomEvent("vastraa:cart-updated", {
        detail: {
          items: this.items,
          count: this.getItemCount(),
          summary: this.getSummary()
        }
      });
      window.dispatchEvent(event);
    }
  }

  getItemCount() {
    return this.items.reduce((total, item) => total + (item.quantity || 0), 0);
  }

  /**
   * Synchronous addItem (preserved for unit tests & guest local storage)
   */
  addItem(productId, size, color, quantity = 1) {
    const product = getProductById(productId);
    if (!product) {
      toast.show("Product not found.", "error");
      return false;
    }

    if (!size) {
      toast.show("Please select a size before adding to bag.", "error");
      return false;
    }

    const maxStock = product.stockQuantity ?? 10;
    if (maxStock <= 0) {
      toast.show(`"${product.name}" is currently sold out.`, "error");
      return false;
    }

    const existingIndex = this.items.findIndex(
      item => item.productId === productId && item.size === size && item.color === color
    );

    if (existingIndex > -1) {
      const newQty = this.items[existingIndex].quantity + quantity;
      if (newQty > maxStock) {
        toast.show(`Cannot add more. Maximum available stock is ${maxStock}.`, "error");
        return false;
      }
      this.items[existingIndex].quantity = newQty;
    } else {
      if (quantity > maxStock) {
        toast.show(`Only ${maxStock} items available in stock.`, "error");
        return false;
      }
      this.items.push({
        id: `${productId}-${size}-${color || "default"}`.replace(/\s+/g, "-"),
        productId,
        slug: product.slug,
        name: product.name,
        image: product.image,
        size,
        color: color || (product.availableColors?.[0]?.name || ""),
        quantity,
        pricePaise: product.pricePaise,
        addedAt: new Date().toISOString()
      });
    }

    this.saveCart();
    toast.show(`Added "${product.name}" to your shopping bag.`, "success");

    if (isAuthenticated()) {
      cartApi.addItem({ productId, size, color, quantity })
        .then(res => res?.cart && this.applyServerCartPayload(res.cart))
        .catch(err => toast.show(err.message, "error"));
    }

    return true;
  }

  /**
   * Async backend-authoritative addItem for UI interactions
   */
  async addItemAsync(productId, size, color, quantity = 1) {
    if (!isAuthenticated()) {
      return this.addItem(productId, size, color, quantity);
    }
    if (!size) {
      toast.show("Please select a size before adding to bag.", "error");
      return false;
    }
    try {
      const res = await cartApi.addItem({ productId, size, color, quantity });
      if (res && res.cart) {
        this.applyServerCartPayload(res.cart);
        const product = getProductById(productId);
        toast.show(`Added "${product?.name || "ensemble"}" to your shopping bag.`, "success");
        return true;
      }
      return false;
    } catch (err) {
      toast.show(err.message || "Could not add item to bag.", "error");
      return false;
    }
  }

  updateQuantity(cartItemId, newQuantity) {
    const qty = parseInt(newQuantity, 10);
    if (isNaN(qty)) return false;

    const index = this.items.findIndex(item => item.id === cartItemId);
    if (index === -1) return false;

    if (qty <= 0) {
      return this.removeItem(cartItemId);
    }

    const item = this.items[index];
    const product = getProductById(item.productId);
    const maxStock = product ? (product.stockQuantity ?? 10) : 10;

    if (qty > maxStock) {
      toast.show(`Maximum available quantity is ${maxStock}.`, "error");
      item.quantity = maxStock;
    } else {
      item.quantity = qty;
    }

    this.saveCart();

    if (isAuthenticated()) {
      cartApi.updateQuantity(cartItemId, item.quantity)
        .then(res => res?.cart && this.applyServerCartPayload(res.cart))
        .catch(err => toast.show(err.message, "error"));
    }

    return true;
  }

  async updateQuantityAsync(cartItemId, newQuantity) {
    if (!isAuthenticated()) {
      return this.updateQuantity(cartItemId, newQuantity);
    }
    const qty = parseInt(newQuantity, 10);
    if (isNaN(qty)) return false;
    try {
      const res = await cartApi.updateQuantity(cartItemId, qty);
      if (res && res.cart) {
        this.applyServerCartPayload(res.cart);
      }
      return true;
    } catch (err) {
      toast.show(err.message || "Could not update quantity.", "error");
      await this.syncFromServer();
      return false;
    }
  }

  removeItem(cartItemId) {
    const initialLen = this.items.length;
    this.items = this.items.filter(item => item.id !== cartItemId);
    if (this.items.length !== initialLen) {
      this.saveCart();
      toast.show("Item removed from your shopping bag.", "success");
      if (isAuthenticated()) {
        cartApi.removeItem(cartItemId)
          .then(res => res?.cart && this.applyServerCartPayload(res.cart))
          .catch(err => toast.show(err.message, "error"));
      }
      return true;
    }
    return false;
  }

  async removeItemAsync(cartItemId) {
    if (!isAuthenticated()) {
      return this.removeItem(cartItemId);
    }
    try {
      const res = await cartApi.removeItem(cartItemId);
      if (res && res.cart) {
        this.applyServerCartPayload(res.cart);
      }
      toast.show("Item removed from your shopping bag.", "success");
      return true;
    } catch (err) {
      toast.show(err.message || "Could not remove item.", "error");
      return false;
    }
  }

  clear() {
    this.items = [];
    this.promoCode = null;
    this.serverSummary = null;
    setStorageItem(STORAGE_KEYS.PROMO, null);
    this.saveCart();

    if (isAuthenticated()) {
      cartApi.clearCart()
        .then(res => res?.cart && this.applyServerCartPayload(res.cart))
        .catch(() => {});
    }
  }

  async clearAsync() {
    if (!isAuthenticated()) {
      this.clear();
      return;
    }
    try {
      const res = await cartApi.clearCart();
      if (res && res.cart) {
        this.applyServerCartPayload(res.cart);
      }
    } catch (err) {
      toast.show(err.message || "Could not clear shopping bag.", "error");
    }
  }

  applyPromo(code) {
    if (!code) return { success: false, message: "Please enter a promo code." };
    const normalized = code.trim().toUpperCase();
    if (normalized === "VASTRAA10") {
      this.promoCode = { code: "VASTRAA10", discountPercent: 10 };
      setStorageItem(STORAGE_KEYS.PROMO, this.promoCode);
      this.broadcast();
      return { success: true, message: "Code VASTRAA10 applied! 10% privilege discount added." };
    }
    if (normalized === "FESTIVE500") {
      this.promoCode = { code: "FESTIVE500", flatDiscountPaise: 50000 };
      setStorageItem(STORAGE_KEYS.PROMO, this.promoCode);
      this.broadcast();
      return { success: true, message: "Code FESTIVE500 applied! Flat ₹500 discount added." };
    }
    return { success: false, message: "Invalid or expired promo code." };
  }

  async applyPromoAsync(code) {
    if (!isAuthenticated()) {
      return this.applyPromo(code);
    }
    try {
      const res = await cartApi.applyPromo(code);
      if (res && res.cart) {
        this.applyServerCartPayload(res.cart);
      }
      return { success: true, message: res.message || "Promo code applied." };
    } catch (err) {
      return { success: false, message: err.message || "Invalid or expired promo code." };
    }
  }

  removePromo() {
    this.promoCode = null;
    setStorageItem(STORAGE_KEYS.PROMO, null);
    this.broadcast();
  }

  async removePromoAsync() {
    if (!isAuthenticated()) {
      this.removePromo();
      return;
    }
    try {
      const res = await cartApi.applyPromo(null);
      if (res && res.cart) {
        this.applyServerCartPayload(res.cart);
      }
    } catch (err) {
      toast.show(err.message, "error");
    }
  }

  getSummary() {
    if (isAuthenticated() && this.serverSummary && this.items.length >= 0) {
      return {
        ...this.serverSummary,
        promo: this.promoCode
      };
    }

    const subtotalPaise = this.items.reduce((acc, item) => {
      const product = getProductById(item.productId);
      const price = product ? product.pricePaise : item.pricePaise;
      return acc + (price * item.quantity);
    }, 0);

    let discountPaise = 0;
    if (this.promoCode) {
      if (this.promoCode.discountPercent) {
        discountPaise = Math.round((subtotalPaise * this.promoCode.discountPercent) / 100);
      } else if (this.promoCode.flatDiscountPaise) {
        discountPaise = Math.min(this.promoCode.flatDiscountPaise, subtotalPaise);
      }
    }

    const netSubtotalPaise = Math.max(0, subtotalPaise - discountPaise);

    let shippingPaise = 0;
    if (this.items.length > 0) {
      shippingPaise = netSubtotalPaise >= FREE_SHIPPING_THRESHOLD_PAISE ? 0 : STANDARD_SHIPPING_PAISE;
    }

    const totalPaise = netSubtotalPaise + shippingPaise;
    const gstPaise = Math.round(netSubtotalPaise - (netSubtotalPaise / 1.12));

    return {
      subtotalPaise,
      discountPaise,
      shippingPaise,
      gstPaise,
      totalPaise,
      promo: this.promoCode,
      isFreeShipping: shippingPaise === 0,
      freeShippingThresholdRemainingPaise: Math.max(0, FREE_SHIPPING_THRESHOLD_PAISE - netSubtotalPaise),
      formattedSubtotal: formatPrice(subtotalPaise),
      formattedDiscount: formatPrice(discountPaise),
      formattedShipping: shippingPaise === 0 ? "FREE" : formatPrice(shippingPaise),
      formattedGst: formatPrice(gstPaise),
      formattedTotal: formatPrice(totalPaise)
    };
  }
}

export const cart = new CartService();
