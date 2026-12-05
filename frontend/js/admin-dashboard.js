/**
 * Vastraa - Atelier Executive Suite (Admin Dashboard Controller)
 * Connected to Node.js / Express / MongoDB REST APIs with JWT role-based authentication.
 */

import { authApi } from "./api/auth-api.js";
import { productApi } from "./api/product-api.js";
import { orderApi } from "./api/order-api.js";
import { paymentApi } from "./api/payment-api.js";
import { adminApi } from "./api/admin-api.js";
import { getAuthToken, getStoredUser, isAuthenticated, clearAuthSession } from "./api/api-client.js";

let PRODUCTS = [];
let ORDERS = [];
let USERS = [];
let DASHBOARD_STATS = null;

let currentInventoryFilter = "all";
let currentOrderFilter = "all";
let currentEditingProductId = null;
let editModalGallery = [];

// Price Formatter
function formatPrice(paise) {
  if (typeof paise !== "number" || Number.isNaN(paise)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Math.round(paise / 100));
}

// Toast Helper
function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = "toast toast--" + type;
  el.style.cssText =
    "background: #292521; color: #FFF; padding: 12px 18px; border-radius: 6px; border-left: 4px solid #C5A15B; box-shadow: 0 4px 14px rgba(0,0,0,0.25); font-size: 0.875rem; animation: fadeIn 0.2s;";
  if (type === "success") el.style.borderLeftColor = "#2E7D32";
  if (type === "error") el.style.borderLeftColor = "#C62828";
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.3s";
    setTimeout(() => el.remove(), 300);
  }, 3500);
}

// -----------------------------------------------------------------------------
// 1. AUTHENTICATION GATE (JWT + ROLE CHECK)
// -----------------------------------------------------------------------------
const loginGate = document.getElementById("login-gate");
const loginForm = document.getElementById("login-gate-form");
const emailInput = document.getElementById("admin-email");
const passInput = document.getElementById("admin-passcode");
const loginError = document.getElementById("login-error");
const logoutBtn = document.getElementById("admin-logout-btn");
const quickDemoBtn = document.getElementById("quick-demo-login-btn");

async function checkAuth() {
  if (!isAuthenticated()) {
    loginGate.style.display = "flex";
    return;
  }
  try {
    const user = await authApi.getMe();
    if (!user || user.role !== "admin") {
      clearAuthSession(false);
      loginGate.style.display = "flex";
      if (loginError) {
        loginError.textContent = "Administrator account required to access Atelier Suite.";
        loginError.style.display = "block";
      }
      return;
    }
    loginGate.style.display = "none";
    await renderAllDashboard();
  } catch {
    loginGate.style.display = "flex";
  }
}

async function performAdminLogin(email, password) {
  if (loginError) loginError.style.display = "none";
  try {
    const res = await authApi.login({ email, password });
    if (!res.user || res.user.role !== "admin") {
      clearAuthSession(false);
      if (loginError) {
        loginError.textContent = "Access denied: This user does not have administrator privileges.";
        loginError.style.display = "block";
      }
      return;
    }
    loginGate.style.display = "none";
    showToast(`✨ Welcome, ${res.user.name} (MongoDB Admin Connected)`, "success");
    await renderAllDashboard();
  } catch (err) {
    if (loginError) {
      loginError.textContent = err.message || "Invalid administrator credentials.";
      loginError.style.display = "block";
    }
  }
}

loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = (emailInput?.value || "admin@vastraa.in").trim();
  const password = passInput?.value || "";
  await performAdminLogin(email, password);
});

quickDemoBtn?.addEventListener("click", async () => {
  if (emailInput) emailInput.value = "admin@vastraa.in";
  if (passInput) passInput.value = "VastraaAdmin@2026";
  await performAdminLogin("admin@vastraa.in", "VastraaAdmin@2026");
});

function closeAllAdminModals() {
  const editM = document.getElementById("product-edit-modal");
  const orderM = document.getElementById("order-details-modal");
  [editM, orderM].forEach((m) => {
    if (m) {
      try {
        if (m.open) m.close();
      } catch {}
      m.removeAttribute("open");
      m.style.removeProperty("display");
    }
  });
  currentEditingProductId = null;
}

logoutBtn?.addEventListener("click", async () => {
  closeAllAdminModals();
  await authApi.logout();
  loginGate.style.display = "flex";
  showToast("Administrative console session locked", "info");
});

window.addEventListener("vastraa:auth-changed", (e) => {
  if (!e.detail?.authenticated) {
    closeAllAdminModals();
    if (loginGate) loginGate.style.display = "flex";
  }
});

// -----------------------------------------------------------------------------
// 2. TAB SWITCHING
// -----------------------------------------------------------------------------
const tabButtons = document.querySelectorAll(".admin-page__tabs .tab-btn");
const tabPanes = document.querySelectorAll(".tab-pane");

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    closeAllAdminModals();
    const targetId = btn.getAttribute("aria-controls");
    tabButtons.forEach((b) => {
      b.classList.remove("is-active");
      b.setAttribute("aria-selected", "false");
    });
    tabPanes.forEach((p) => p.classList.remove("is-active"));

    btn.classList.add("is-active");
    btn.setAttribute("aria-selected", "true");
    const activePane = document.getElementById(targetId);
    if (activePane) activePane.classList.add("is-active");
  });
});

// -----------------------------------------------------------------------------
// 3. DATA LOADING FROM MONGODB BACKEND
// -----------------------------------------------------------------------------
async function fetchBackendData() {
  const [dashRes, prodRes, ordersRes, usersRes] = await Promise.all([
    adminApi.getDashboard(),
    productApi.getProducts({ limit: 100 }),
    orderApi.adminGetAllOrders(),
    adminApi.getUsers()
  ]);

  DASHBOARD_STATS = dashRes.stats || null;
  PRODUCTS = prodRes.products || [];
  ORDERS = ordersRes.orders || [];
  USERS = usersRes.users || [];
  window.PRODUCTS = PRODUCTS;
}

function updateKPIs() {
  if (DASHBOARD_STATS) {
    const s = DASHBOARD_STATS;
    document.getElementById("kpi-total-products").textContent = String(s.totalProducts);
    document.getElementById("kpi-products-breakdown").textContent =
      `${s.categoryBreakdown?.women || 0} Women • ${s.categoryBreakdown?.men || 0} Men • ${s.categoryBreakdown?.kids || 0} Kids`;
    document.getElementById("badge-tab-inventory").textContent = String(s.totalProducts);

    document.getElementById("kpi-stock-valuation").textContent =
      s.formattedStockValuation || formatPrice(s.stockValuationPaise || 0);
    document.getElementById("kpi-units-count").textContent =
      `${s.totalUnits || 0} Handcrafted Pieces on Hand`;

    document.getElementById("kpi-low-stock").textContent = String(s.lowStockCount || 0);
    document.getElementById("kpi-stock-health-sub").textContent =
      s.lowStockCount > 0 ? `${s.lowStockCount} items need replenishment` : "All ensembles well-stocked";

    document.getElementById("kpi-total-orders").textContent = String(s.totalOrders || 0);
    document.getElementById("kpi-total-revenue").textContent =
      `Gross: ${s.formattedTotalRevenue || formatPrice(s.totalRevenuePaise || 0)} • ${s.totalCustomers || 0} Patrons`;
    document.getElementById("badge-tab-orders").textContent = String(s.totalOrders || 0);
    const usersBadge = document.getElementById("badge-tab-users");
    if (usersBadge) usersBadge.textContent = String(USERS.length);
    return;
  }
}

// -----------------------------------------------------------------------------
// 4. INVENTORY RENDERING & LIVE MONGODB STOCK MUTATIONS
// -----------------------------------------------------------------------------
const inventorySearchInput = document.getElementById("inventory-search");

function renderInventoryTable() {
  const tbody = document.getElementById("inventory-tbody");
  if (!tbody) return;

  const q = (inventorySearchInput?.value || "").toLowerCase().trim();

  const filtered = PRODUCTS.filter((p) => {
    if (q) {
      const matchName = p.name.toLowerCase().includes(q);
      const matchSku = (p.id || "").toLowerCase().includes(q);
      const matchFab = (p.material || "").toLowerCase().includes(q);
      const matchOcc = (p.occasion || "").toLowerCase().includes(q);
      if (!matchName && !matchSku && !matchFab && !matchOcc) return false;
    }

    const qty = p.stockQuantity ?? 0;
    if (currentInventoryFilter === "low-stock") return qty > 0 && qty <= 3;
    if (currentInventoryFilter === "out-of-stock") return qty === 0;
    if (currentInventoryFilter === "women") return p.category === "women";
    if (currentInventoryFilter === "men") return p.category === "men";
    if (currentInventoryFilter === "kids") return p.category === "kids";
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="8" style="text-align: center; padding: 2.5rem; color: #6B635B;">No ensembles match your filter criteria.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((p) => {
      const isCustom = String(p.id).startsWith("vas-custom-");
      const qty = p.stockQuantity ?? 0;
      let badgeStyle = "background: #E8F5E9; color: #2E7D32; border: 1px solid #A5D6A7;";
      let badgeLabel = "In Stock";
      let fillClass = "stock-bar-fill--healthy";
      let fillWidth = Math.min(100, (qty / 10) * 100);

      if (qty === 0) {
        badgeStyle = "background: #FFEBEE; color: #C62828; border: 1px solid #EF9A9A;";
        badgeLabel = "Out of Stock";
        fillClass = "stock-bar-fill--out";
        fillWidth = 0;
      } else if (qty <= 3) {
        badgeStyle = "background: #FFF3E0; color: #E65100; border: 1px solid #FFCC80;";
        badgeLabel = "Low (" + qty + ")";
        fillClass = "stock-bar-fill--low";
        fillWidth = 25;
      }

      const thumb = p.image || "assets/images/products/fallback-women.svg";

      return `
        <tr data-product-id="${p.id}">
          <td>
            <img src="${thumb}" alt="${p.name}" class="product-thumb" loading="lazy" onerror="this.src='assets/images/products/fallback-women.svg'">
          </td>
          <td>
            <div class="product-meta">
              <span class="product-meta__title">
                ${p.name}
                ${isCustom ? '<span style="color: #C5A15B; font-size: 0.75rem; font-weight: 700;">(Atelier Custom)</span>' : ""}
              </span>
              <span class="product-meta__sku">${p.id} • ${p.material ? p.material.slice(0, 35) + "..." : ""}</span>
            </div>
          </td>
          <td style="text-transform: capitalize; font-size: 0.85rem;">
            <span style="font-weight: 600;">${p.category}</span><br>
            <span style="font-size: 0.75rem; color: #6B635B;">${p.subcategory || "Ensemble"}</span>
          </td>
          <td style="font-weight: 700; color: #641E2B; font-size: 0.95rem;">${formatPrice(p.pricePaise)}</td>
          <td>
            <div class="stock-meter-cell">
              <div style="display: flex; justify-content: space-between; font-size: 0.75rem; font-weight: 600;">
                <span>${qty} units</span>
                <span>${qty > 3 ? "Healthy" : qty > 0 ? "Low" : "Empty"}</span>
              </div>
              <div class="stock-bar-bg">
                <div class="stock-bar-fill ${fillClass}" style="width: ${fillWidth}%;"></div>
              </div>
            </div>
          </td>
          <td>
            <div class="stock-control">
              <button type="button" class="btn-qty-minus" aria-label="Decrease stock">-</button>
              <input type="number" class="input-stock-qty" value="${qty}" min="0" max="999">
              <button type="button" class="btn-qty-plus" aria-label="Increase stock">+</button>
              <button type="button" class="action-btn action-btn--primary btn-save-stock" title="Save Stock">Save</button>
            </div>
          </td>
          <td>
            <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; ${badgeStyle}">${badgeLabel}</span>
          </td>
          <td style="text-align: right; white-space: nowrap;">
            <button type="button" class="action-btn action-btn--edit btn-edit-product" data-product-id="${p.id}" title="Edit Ensemble Details, Photos & Pricing">Edit ✎</button>
            <a href="product.html?slug=${p.slug}" class="action-btn" target="_blank" rel="noopener" title="View on Live Storefront">View ↗</a>
            <button type="button" class="action-btn action-btn--danger btn-del-product" data-product-id="${p.id}" title="Archive / Delete Ensemble">Archive ✕</button>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("tr").forEach((row) => {
    const prodId = row.dataset.productId;
    const input = row.querySelector(".input-stock-qty");
    const minusBtn = row.querySelector(".btn-qty-minus");
    const plusBtn = row.querySelector(".btn-qty-plus");
    const saveBtn = row.querySelector(".btn-save-stock");
    const editBtn = row.querySelector(".btn-edit-product");
    const delBtn = row.querySelector(".btn-del-product");

    minusBtn?.addEventListener("click", async (e) => {
      e.preventDefault();
      const val = parseInt(input.value, 10) || 0;
      if (val > 0) {
        input.value = val - 1;
        await saveStockRow(prodId, input.value, true);
      }
    });

    plusBtn?.addEventListener("click", async (e) => {
      e.preventDefault();
      const val = parseInt(input.value, 10) || 0;
      input.value = val + 1;
      await saveStockRow(prodId, input.value, true);
    });

    input?.addEventListener("change", async () => {
      await saveStockRow(prodId, input.value, true);
    });

    input?.addEventListener("keydown", async (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        await saveStockRow(prodId, input.value, true);
      }
    });

    saveBtn?.addEventListener("click", async (e) => {
      e.preventDefault();
      await saveStockRow(prodId, input.value, true);
    });

    editBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      openEditProductModal(prodId);
    });

    delBtn?.addEventListener("click", async (e) => {
      e.preventDefault();
      await deleteOrArchiveProduct(prodId);
    });
  });
}

async function saveStockRow(prodId, newQtyStr, showNotification = true) {
  const newQty = Math.max(0, parseInt(newQtyStr, 10) || 0);
  const status = newQty > 0 ? (newQty <= 3 ? "low_stock" : "in_stock") : "out_of_stock";

  try {
    await productApi.updateProduct(prodId, {
      stockQuantity: newQty,
      availability: status
    });
    if (showNotification) {
      showToast(`⚡ MongoDB stock updated: ${newQty} units (${prodId})`, "success");
    }
    await renderAllDashboard();
  } catch (err) {
    showToast(err.message || "Failed to update stock.", "error");
  }
}

document.querySelectorAll("#inventory-filters .filter-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#inventory-filters .filter-pill").forEach((p) => p.classList.remove("is-active"));
    pill.classList.add("is-active");
    currentInventoryFilter = pill.dataset.filter;
    renderInventoryTable();
  });
});

inventorySearchInput?.addEventListener("input", renderInventoryTable);

document.getElementById("btn-restock-all")?.addEventListener("click", async () => {
  try {
    const res = await adminApi.restockLowStock();
    showToast(`⚡ ${res.message}`, "success");
    await renderAllDashboard();
  } catch (err) {
    showToast(err.message || "Bulk restock failed.", "error");
  }
});

// -----------------------------------------------------------------------------
// 5. ORDERS MANAGEMENT & INVOICE MODAL
// -----------------------------------------------------------------------------
const ordersSearchInput = document.getElementById("orders-search");

function renderOrdersTable() {
  const tbody = document.getElementById("orders-tbody");
  if (!tbody) return;

  const q = (ordersSearchInput?.value || "").toLowerCase().trim();

  const filtered = ORDERS.filter((o) => {
    if (q) {
      const matchId = o.orderId.toLowerCase().includes(q);
      const matchName = (o.customer?.fullName || "").toLowerCase().includes(q);
      const matchPhone = (o.customer?.phone || "").toLowerCase().includes(q);
      const matchCity = (o.customer?.city || "").toLowerCase().includes(q);
      if (!matchId && !matchName && !matchPhone && !matchCity) return false;
    }

    if (currentOrderFilter === "all") return true;
    return o.status === currentOrderFilter;
  });

  if (filtered.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="7" style="text-align: center; padding: 2.5rem; color: #6B635B;">No customer orders found.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((o) => {
      const dateStr = o.createdAt
        ? new Date(o.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
        : "Today";
      const totalStr = o.summary?.formattedTotal || formatPrice(o.summary?.totalPaise || 0);
      const itemsCount = (o.items || []).reduce((sum, i) => sum + (i.quantity || 1), 0);
      const firstItem = o.items?.[0]?.name || "Heritage Ensemble";

      return `
        <tr data-order-id="${o.orderId}">
          <td>
            <strong style="color: #641E2B; font-family: monospace; font-size: 0.95rem;">${o.orderId}</strong>
            <div style="font-size: 0.72rem; color: #6B635B;">${o.paymentMethod || ""} (${o.paymentStatus || "pending"})</div>
          </td>
          <td style="font-size: 0.85rem; color: #6B635B;">${dateStr}</td>
          <td>
            <div style="font-weight: 600; color: #292521;">${o.customer?.fullName || "Patron"}</div>
            <div style="font-size: 0.775rem; color: #6B635B;">${o.customer?.city || ""}, ${o.customer?.state || "India"} • ${o.customer?.phone || ""}</div>
          </td>
          <td>
            <div style="font-size: 0.85rem;">${firstItem}</div>
            <div style="font-size: 0.75rem; color: #6B635B;">${itemsCount} item(s) total</div>
          </td>
          <td style="font-weight: 700; color: #641E2B; font-size: 1rem;">${totalStr}</td>
          <td>
            <select class="order-status-select" data-order-id="${o.orderId}" style="padding: 6px 10px; border: 1px solid #E4D8C7; border-radius: 4px; font-size: 0.825rem; font-weight: 600; background: #FFFFFF; color: #292521; cursor: pointer;">
              <option value="pending" ${o.status === "pending" ? "selected" : ""}>Pending</option>
              <option value="confirmed" ${o.status === "confirmed" ? "selected" : ""}>Confirmed</option>
              <option value="processing" ${o.status === "processing" ? "selected" : ""}>Processing</option>
              <option value="shipped" ${o.status === "shipped" ? "selected" : ""}>Shipped</option>
              <option value="delivered" ${o.status === "delivered" ? "selected" : ""}>Delivered</option>
              <option value="cancelled" ${o.status === "cancelled" ? "selected" : ""}>Cancelled</option>
            </select>
          </td>
          <td style="text-align: right; white-space: nowrap;">
            <button type="button" class="action-btn btn-view-invoice" data-order-id="${o.orderId}" title="View Packing Slip">Slip / Invoice</button>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll(".order-status-select").forEach((sel) => {
    sel.addEventListener("change", async (e) => {
      const ordId = sel.dataset.orderId;
      const newStatus = e.target.value;
      try {
        const res = await orderApi.adminUpdateStatus(ordId, newStatus);
        showToast(`Order ${ordId} updated to '${res.order.statusText}'`, "success");
        await renderAllDashboard();
      } catch (err) {
        showToast(err.message || "Failed to update order status.", "error");
      }
    });
  });
}

document.querySelectorAll("#orders-filters .filter-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#orders-filters .filter-pill").forEach((p) => p.classList.remove("is-active"));
    pill.classList.add("is-active");
    currentOrderFilter = pill.dataset.status;
    renderOrdersTable();
  });
});

ordersSearchInput?.addEventListener("input", renderOrdersTable);

async function createSimulatedOrder() {
  const inStockProd = PRODUCTS.find((p) => (p.stockQuantity || 0) > 0) || PRODUCTS[0];
  if (!inStockProd) {
    showToast("No in-stock product available to create test order.", "error");
    return;
  }

  const demoCusts = [
    { fullName: "Pooja Hegde", city: "Mumbai", phone: "+91 98200 11223", state: "Maharashtra", postalCode: "400050" },
    { fullName: "Devika Chauhan", city: "Udaipur", phone: "+91 97840 55667", state: "Rajasthan", postalCode: "313001" },
    { fullName: "Siddharth Malhotra", city: "New Delhi", phone: "+91 99100 88990", state: "Delhi", postalCode: "110001" }
  ];
  const cust = demoCusts[Math.floor(Math.random() * demoCusts.length)];

  try {
    const res = await orderApi.checkout({
      customer: {
        ...cust,
        email: cust.fullName.toLowerCase().replace(/\s+/g, ".") + "@example.com",
        address: "Royal Heritage Enclave, Sector 4"
      },
      items: [
        {
          productId: inStockProd.id,
          size: inStockProd.availableSizes?.[0] || "Free Size",
          color: inStockProd.availableColors?.[0]?.name || "Crimson",
          quantity: 1
        }
      ],
      shippingMethod: "standard",
      paymentMethod: "Instant UPI / QR Simulation"
    });
    await paymentApi.simulatePayment({ orderId: res.order.orderId, method: "upi", outcome: "success" });
    showToast(`🎉 Created MongoDB Order ${res.order.orderId} for ${cust.fullName}!`, "success");
    await renderAllDashboard();
    document.getElementById("tab-orders")?.click();
  } catch (err) {
    showToast(err.message || "Could not create simulated order.", "error");
  }
}

document.getElementById("btn-quick-create-demo-order")?.addEventListener("click", createSimulatedOrder);
document.getElementById("btn-create-order-toolbar")?.addEventListener("click", createSimulatedOrder);

function closeOrderModal() {
  const modal = document.getElementById("order-details-modal");
  if (!modal) return;
  try {
    if (modal.open) modal.close();
  } catch {}
  modal.removeAttribute("open");
  modal.style.removeProperty("display");
}

function openOrderModal(orderId) {
  closeAllAdminModals();
  const modal = document.getElementById("order-details-modal");
  if (!modal) return;

  const cleanId = String(orderId || "").trim().toLowerCase();
  const order = ORDERS.find((o) => String(o.orderId || "").trim().toLowerCase() === cleanId) || ORDERS[0];
  if (!order) {
    showToast("Order not found: " + orderId, "error");
    return;
  }

  document.getElementById("order-modal-id").textContent = order.orderId;
  const modalBody = document.getElementById("order-modal-body");
  const trackLink = document.getElementById("modal-track-link");

  if (trackLink) {
    trackLink.href = `track-order.html?orderId=${encodeURIComponent(order.orderId)}`;
  }

  const itemsHtml = (order.items || [])
    .map(
      (item) => `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid #EFE7DC;">
        <div>
          <strong style="color: #292521;">${item.name || "Handcrafted Heritage Ensemble"}</strong>
          <div style="font-size: 0.8rem; color: #6B635B;">Size: ${item.size || "Free Size"} • Color: ${item.color || "Artisan Special"} • Qty: ${item.quantity || 1}</div>
        </div>
        <span style="font-weight: 700; color: #641E2B;">${formatPrice((item.pricePaise || 0) * (item.quantity || 1))}</span>
      </div>
    `
    )
    .join("");

  modalBody.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.5rem; border-bottom: 2px solid #C5A15B; padding-bottom: 1rem;">
      <div>
        <h3 style="font-family: 'Cormorant Garamond', Georgia, serif; font-size: 1.6rem; color: #641E2B; margin: 0; font-weight: 700;">VASTRAA ATELIER</h3>
        <p style="font-size: 0.8rem; color: #6B635B; margin: 2px 0 0;">Certified Handloom & Heritage Ethnic Couture</p>
        <p style="font-size: 0.775rem; color: #8A7E72; margin: 2px 0 0;">GSTIN: 29AABCV1234F1Z8 • Pan-India Atelier Dispatch</p>
      </div>
      <div style="text-align: right;">
        <div style="font-weight: 700; font-size: 1rem; color: #641E2B; letter-spacing: 0.05em;">TAX INVOICE & PACKING SLIP</div>
        <div style="font-family: monospace; font-size: 0.875rem; font-weight: 700; color: #292521;">${order.orderId}</div>
        <div style="font-size: 0.775rem; color: #6B635B;">Date: ${new Date(order.createdAt || Date.now()).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</div>
        <div style="font-size: 0.775rem; color: #6B635B;">AWB: ${order.trackingNumber || "BD-77341908IN"}</div>
      </div>
    </div>

    <div style="margin-bottom: 1.25rem;">
      <h4 style="font-size: 0.8rem; text-transform: uppercase; color: #6B635B; margin-bottom: 0.35rem; letter-spacing: 0.05em; font-family: Inter, sans-serif; font-weight: 600;">Dispatch Destination</h4>
      <div style="background: #FAF6F0; border: 1px solid #E4D8C7; border-radius: 4px; padding: 0.85rem 1rem; font-size: 0.875rem; line-height: 1.5;">
        <strong style="color: #292521;">${order.customer?.fullName || "Valued Patron"}</strong><br>
        ${order.customer?.address || ""}<br>
        ${order.customer?.city || ""}, ${order.customer?.state || ""} - ${order.customer?.postalCode || ""}<br>
        <span style="color: #6B635B;">Phone: ${order.customer?.phone || ""} • Email: ${order.customer?.email || ""}</span>
      </div>
    </div>

    <div style="margin-bottom: 1.25rem;">
      <h4 style="font-size: 0.8rem; text-transform: uppercase; color: #6B635B; margin-bottom: 0.35rem; letter-spacing: 0.05em; font-family: Inter, sans-serif; font-weight: 600;">Curated Ensembles</h4>
      <div style="background: #FFFFFF; border: 1px solid #E4D8C7; border-radius: 4px; padding: 0.5rem 1rem;">
        ${itemsHtml || '<p style="color: #6B635B; font-size: 0.85rem;">No item records found.</p>'}
      </div>
    </div>

    <div style="background: #FAF6F0; border: 1px solid #E4D8C7; border-radius: 4px; padding: 0.75rem 1rem; margin-bottom: 0.5rem;">
      <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: #6B635B; margin-bottom: 0.25rem;">
        <span>Subtotal (Paise Value)</span>
        <span>${order.summary?.formattedSubtotal || formatPrice(order.summary?.subtotalPaise || order.summary?.totalPaise || 0)}</span>
      </div>
      ${order.summary?.discountPaise > 0 ? `<div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: #2E7D32; margin-bottom: 0.25rem;"><span>Discount (${order.summary?.promoCode || "PROMO"})</span><span>-${order.summary?.formattedDiscount || formatPrice(order.summary.discountPaise)}</span></div>` : ""}
      <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: #6B635B; margin-bottom: 0.25rem;">
        <span>Insured Courier & Handling</span>
        <span>${order.summary?.formattedShipping || "FREE"}</span>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: #6B635B; margin-bottom: 0.25rem;">
        <span>Integrated GST (12% Inclusive)</span>
        <span>${order.summary?.formattedGst || "Included in price"}</span>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 1.15rem; font-weight: 700; color: #641E2B; padding-top: 0.5rem; border-top: 1px solid #E4D8C7; margin-top: 0.25rem;">
        <span>Invoice Grand Total</span>
        <span>${order.summary?.formattedTotal || formatPrice(order.summary?.totalPaise || 0)}</span>
      </div>
    </div>
  `;

  modal.style.removeProperty("display");
  try {
    modal.showModal();
  } catch {
    modal.setAttribute("open", "");
  }
}

document.getElementById("order-modal-close")?.addEventListener("click", (e) => {
  e.preventDefault();
  closeOrderModal();
});
document.getElementById("print-invoice-btn")?.addEventListener("click", () => window.print());

const orderModalElem = document.getElementById("order-details-modal");
orderModalElem?.addEventListener("click", (e) => {
  if (e.target !== orderModalElem) return;
  const rect = orderModalElem.getBoundingClientRect();
  const isOutside =
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom;
  if (isOutside) closeOrderModal();
});
orderModalElem?.addEventListener("cancel", () => closeOrderModal());

document.getElementById("orders-tbody")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".btn-view-invoice");
  if (btn) {
    e.preventDefault();
    e.stopPropagation();
    openOrderModal(btn.dataset.orderId);
  }
});

// -----------------------------------------------------------------------------
// 6. PATRONS & CUSTOMERS DIRECTORY
// -----------------------------------------------------------------------------
const usersSearchInput = document.getElementById("users-search");

function renderUsersTable() {
  const tbody = document.getElementById("users-tbody");
  if (!tbody) return;

  const q = (usersSearchInput?.value || "").toLowerCase().trim();
  const filtered = USERS.filter((u) => {
    if (!q) return true;
    return (
      (u.name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.phone || "").toLowerCase().includes(q)
    );
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:2rem; color:#6B635B;">No registered patrons found.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (u) => `
      <tr>
        <td><strong>${u.name}</strong></td>
        <td>${u.email}</td>
        <td>${u.phone || "—"}</td>
        <td><span class="badge ${u.role === "admin" ? "badge--dispatched" : "badge--in-stock"}">${u.role}</span></td>
        <td>${u.orderCount || 0}</td>
        <td style="font-weight:700; color:#641E2B;">${u.formattedTotalSpent || formatPrice(u.totalSpentPaise || 0)}</td>
        <td style="font-size:0.8rem; color:#6B635B;">${new Date(u.createdAt).toLocaleDateString("en-IN")}</td>
      </tr>
    `
    )
    .join("");
}

usersSearchInput?.addEventListener("input", renderUsersTable);

// -----------------------------------------------------------------------------
// 7. ATELIER PRODUCT STUDIO (CREATE NEW PRODUCT IN MONGODB)
// -----------------------------------------------------------------------------
const studioForm = document.getElementById("studio-product-form");
const studioNameInput = document.getElementById("studio-name");
const studioCatSelect = document.getElementById("studio-category");
const studioSubcatSelect = document.getElementById("studio-subcategory");
const studioPriceInput = document.getElementById("studio-price");
const studioComparePriceInput = document.getElementById("studio-compare-price");
const studioStockInput = document.getElementById("studio-stock");
const studioImgUrlInput = document.getElementById("studio-img-url");
const studioFlagNew = document.getElementById("studio-flag-new");

const previewCardName = document.getElementById("preview-card-name");
const previewCardCat = document.getElementById("preview-card-cat");
const previewCardPrice = document.getElementById("preview-card-price");
const previewCardMrp = document.getElementById("preview-card-mrp");
const previewCardDiscount = document.getElementById("preview-card-discount");
const previewCardImg = document.getElementById("preview-card-img");
const previewCardStock = document.getElementById("preview-card-stock");

function updateStudioLivePreview() {
  const name = studioNameInput?.value.trim() || "Handcrafted Heritage Ensemble";
  const cat = (studioCatSelect?.value || "women").toUpperCase();
  const subcat = (studioSubcatSelect?.value || "saree").toUpperCase();
  const priceRupees = parseFloat(studioPriceInput?.value) || 0;
  const comparePriceRupees = parseFloat(studioComparePriceInput?.value) || 0;
  const stock = parseInt(studioStockInput?.value, 10) || 5;
  const imgUrl = studioImgUrlInput?.value.trim() || "assets/images/products/fallback-women.svg";

  if (previewCardName) previewCardName.textContent = name;
  if (previewCardCat) previewCardCat.textContent = `${cat} • ${subcat}`;
  if (previewCardPrice) previewCardPrice.textContent = formatPrice(priceRupees * 100);

  if (comparePriceRupees > priceRupees) {
    if (previewCardMrp) {
      previewCardMrp.style.display = "inline";
      previewCardMrp.textContent = formatPrice(comparePriceRupees * 100);
    }
    const discount = Math.round(((comparePriceRupees - priceRupees) / comparePriceRupees) * 100);
    if (previewCardDiscount) {
      previewCardDiscount.style.display = "inline";
      previewCardDiscount.textContent = `${discount}% off`;
    }
    const savingsEl = document.getElementById("studio-discount-preview");
    if (savingsEl) {
      savingsEl.style.display = "inline-flex";
      savingsEl.textContent = `🎉 Patron Savings: ${formatPrice((comparePriceRupees - priceRupees) * 100)} (${discount}% off)`;
    }
  } else {
    if (previewCardMrp) previewCardMrp.style.display = "none";
    if (previewCardDiscount) previewCardDiscount.style.display = "none";
    const savingsEl = document.getElementById("studio-discount-preview");
    if (savingsEl) savingsEl.style.display = "none";
  }

  if (previewCardImg && imgUrl) previewCardImg.src = imgUrl;
  if (previewCardStock) {
    previewCardStock.textContent = `● ${stock} units ready for bespoke dispatch`;
  }
}

[studioNameInput, studioCatSelect, studioSubcatSelect, studioPriceInput, studioComparePriceInput, studioStockInput, studioImgUrlInput].forEach((inp) => {
  inp?.addEventListener("input", updateStudioLivePreview);
  inp?.addEventListener("change", updateStudioLivePreview);
});

studioFlagNew?.addEventListener("change", () => {
  const badge = document.getElementById("preview-card-badge");
  if (badge) badge.style.display = studioFlagNew.checked ? "inline-block" : "none";
});

document.querySelectorAll(".preset-buttons-row .preset-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    studioImgUrlInput.value = btn.dataset.url;
    updateStudioLivePreview();
  });
});

const studioImgFileInput = document.getElementById("studio-img-file");
studioImgFileInput?.addEventListener("click", (e) => e.stopPropagation());
document.getElementById("btn-studio-browse-file")?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  studioImgFileInput?.click();
});

studioImgFileInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    showToast("Please choose an image file (PNG, JPG, WEBP)", "error");
    return;
  }
  const reader = new FileReader();
  reader.onload = (ev) => {
    studioImgUrlInput.value = ev.target.result;
    updateStudioLivePreview();
    showToast(`📁 Image '${file.name}' loaded from your computer!`, "success");
  };
  reader.readAsDataURL(file);
});

document.getElementById("btn-studio-add-custom-size")?.addEventListener("click", () => {
  const input = document.getElementById("studio-custom-size-input");
  const sizeVal = input?.value.trim();
  if (!sizeVal) return;
  const chipsWrap = document.getElementById("studio-size-chips");
  if (chipsWrap) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "size-chip-btn is-selected";
    btn.dataset.size = sizeVal;
    btn.textContent = sizeVal;
    btn.addEventListener("click", () => btn.classList.toggle("is-selected"));
    chipsWrap.appendChild(btn);
    input.value = "";
    showToast(`Added custom size '${sizeVal}'`, "info");
  }
});

document.querySelectorAll("#studio-size-chips .size-chip-btn").forEach((btn) => {
  btn.addEventListener("click", () => btn.classList.toggle("is-selected"));
});

studioForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = studioNameInput.value.trim();
  const category = studioCatSelect.value;
  const subcategory = studioSubcatSelect.value;
  const occasion = document.getElementById("studio-occasion").value;
  const priceRupees = parseFloat(studioPriceInput.value) || 0;
  const comparePriceRupees = parseFloat(studioComparePriceInput.value) || 0;
  const stock = parseInt(studioStockInput.value, 10) || 5;
  const colorName = document.getElementById("studio-color-name").value.trim();
  const colorHex = document.getElementById("studio-color-hex").value;
  const material = document.getElementById("studio-material").value.trim();
  const imageUrl = studioImgUrlInput.value.trim();
  const desc = document.getElementById("studio-desc").value.trim();
  const isFeatured = document.getElementById("studio-flag-featured").checked;
  const isNew = studioFlagNew.checked;
  const isBestseller = document.getElementById("studio-flag-bestseller").checked;

  if (!name || priceRupees <= 0 || !imageUrl) {
    showToast("Please provide ensemble title, price, and image URL", "error");
    return;
  }

  const selectedSizes = Array.from(document.querySelectorAll("#studio-size-chips .size-chip-btn.is-selected")).map(
    (b) => b.dataset.size
  );
  if (selectedSizes.length === 0) selectedSizes.push("Free Size (Unstitched Blouse)");

  try {
    await productApi.createProduct({
      name,
      category,
      subcategory,
      description: desc || "Handcrafted heritage ensemble.",
      pricePaise: Math.round(priceRupees * 100),
      compareAtPricePaise: comparePriceRupees > 0 ? Math.round(comparePriceRupees * 100) : null,
      image: imageUrl,
      gallery: [imageUrl],
      availableSizes: selectedSizes,
      availableColors: [{ name: colorName || "Emerald", hex: colorHex || "#641E2B" }],
      stockQuantity: stock,
      material: material || "Pure Handloom Silk",
      occasion,
      featured: isFeatured,
      newArrival: isNew,
      bestseller: isBestseller
    });
    showToast(`✨ Published '${name}' to MongoDB catalogue!`, "success");
    await renderAllDashboard();
    document.getElementById("tab-inventory")?.click();
  } catch (err) {
    showToast(err.message || "Failed to publish product.", "error");
  }
});

// -----------------------------------------------------------------------------
// 8. PRODUCT EDIT MODAL & VISUAL ASSET MANAGEMENT
// -----------------------------------------------------------------------------
const editModal = document.getElementById("product-edit-modal");
const editModalClose = document.getElementById("product-edit-modal-close");
const editModalCancelBtn = document.getElementById("edit-modal-cancel-btn");
const editModalDeleteBtn = document.getElementById("edit-modal-delete-btn");
const editForm = document.getElementById("product-edit-form");

const editTitleInput = document.getElementById("edit-title");
const editCatSelect = document.getElementById("edit-category");
const editSubcatSelect = document.getElementById("edit-subcategory");
const editPriceInput = document.getElementById("edit-price");
const editComparePriceInput = document.getElementById("edit-compare-price");
const editStockInput = document.getElementById("edit-stock");
const editStatusSelect = document.getElementById("edit-status");
const editOccasionSelect = document.getElementById("edit-occasion");
const editMaterialInput = document.getElementById("edit-material");
const editCareInput = document.getElementById("edit-care");
const editDescInput = document.getElementById("edit-desc");
const editImgUrlInput = document.getElementById("edit-img-url");
const editImgFileInput = document.getElementById("edit-img-file");
const btnEditBrowseFile = document.getElementById("btn-edit-browse-file");
const editColorNameInput = document.getElementById("edit-color-name");
const editColorHexInput = document.getElementById("edit-color-hex");
const editFlagFeatured = document.getElementById("edit-flag-featured");
const editFlagNew = document.getElementById("edit-flag-new");
const editFlagBestseller = document.getElementById("edit-flag-bestseller");

const editPreviewImg = document.getElementById("edit-preview-img");
const editPreviewBadge = document.getElementById("edit-preview-badge");
const editPreviewCat = document.getElementById("edit-preview-cat");
const editPreviewTitle = document.getElementById("edit-preview-title");
const editPreviewPrice = document.getElementById("edit-preview-price");
const editPreviewMrp = document.getElementById("edit-preview-mrp");
const editPreviewDiscount = document.getElementById("edit-preview-discount");
const editPreviewStock = document.getElementById("edit-preview-stock");

function updateEditLivePreview() {
  const name = editTitleInput?.value.trim() || "Handcrafted Heritage Ensemble";
  const cat = (editCatSelect?.value || "women").toUpperCase();
  const subcat = (editSubcatSelect?.value || "saree").toUpperCase();
  const priceRupees = parseFloat(editPriceInput?.value) || 0;
  const comparePriceRupees = parseFloat(editComparePriceInput?.value) || 0;
  const stock = parseInt(editStockInput?.value, 10) || 0;
  const imgUrl = editImgUrlInput?.value.trim() || "assets/images/products/fallback-women.svg";
  const isNew = editFlagNew?.checked;

  if (editPreviewTitle) editPreviewTitle.textContent = name;
  if (editPreviewCat) editPreviewCat.textContent = `${cat} • ${subcat}`;
  if (editPreviewPrice) editPreviewPrice.textContent = formatPrice(priceRupees * 100);

  if (comparePriceRupees > priceRupees) {
    if (editPreviewMrp) {
      editPreviewMrp.style.display = "inline";
      editPreviewMrp.textContent = formatPrice(comparePriceRupees * 100);
    }
    if (editPreviewDiscount) {
      const discount = Math.round(((comparePriceRupees - priceRupees) / comparePriceRupees) * 100);
      editPreviewDiscount.style.display = "inline";
      editPreviewDiscount.textContent = `${discount}% off`;
    }
  } else {
    if (editPreviewMrp) editPreviewMrp.style.display = "none";
    if (editPreviewDiscount) editPreviewDiscount.style.display = "none";
  }

  if (editPreviewBadge) editPreviewBadge.style.display = isNew ? "inline-block" : "none";
  if (editPreviewImg && imgUrl) editPreviewImg.src = imgUrl;
  if (editPreviewStock) {
    if (stock === 0) {
      editPreviewStock.textContent = "● Out of Stock";
      editPreviewStock.style.color = "#C62828";
    } else if (stock <= 3) {
      editPreviewStock.textContent = `● Low Stock (${stock} pieces remaining)`;
      editPreviewStock.style.color = "#E65100";
    } else {
      editPreviewStock.textContent = `● In Stock (${stock} pieces available)`;
      editPreviewStock.style.color = "#2E7D32";
    }
  }
}

[editTitleInput, editCatSelect, editSubcatSelect, editPriceInput, editComparePriceInput, editStockInput, editImgUrlInput, editFlagNew].forEach((inp) => {
  inp?.addEventListener("input", updateEditLivePreview);
  inp?.addEventListener("change", updateEditLivePreview);
});

function renderEditGallery() {
  const container = document.getElementById("edit-gallery-container");
  if (!container) return;
  const primaryUrl = editImgUrlInput?.value.trim();

  if (editModalGallery.length === 0) {
    container.innerHTML =
      '<span style="font-size: 0.75rem; color: #6B635B; align-self: center;">No additional gallery photos. Click \'+ Add\' or \'Add Photo from PC\'.</span>';
    return;
  }

  container.innerHTML = editModalGallery
    .map((url, index) => {
      const isPrimary = url === primaryUrl || (index === 0 && !primaryUrl);
      return `
        <div class="gallery-thumb-item" title="Photo #${index + 1}">
          <img src="${url}" alt="Angle ${index + 1}" onerror="this.src='assets/images/products/fallback-women.svg'">
          <button type="button" class="thumb-del-btn" data-index="${index}" title="Remove photo">&times;</button>
          ${isPrimary ? '<div class="thumb-is-primary">PRIMARY</div>' : `<button type="button" class="thumb-primary-btn" data-index="${index}">SET MAIN</button>`}
        </div>
      `;
    })
    .join("");

  container.querySelectorAll(".thumb-del-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.index, 10);
      editModalGallery.splice(idx, 1);
      renderEditGallery();
    });
  });

  container.querySelectorAll(".thumb-primary-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.index, 10);
      const chosen = editModalGallery[idx];
      if (chosen) {
        editImgUrlInput.value = chosen;
        updateEditLivePreview();
        renderEditGallery();
        showToast("Primary portrait image updated!", "success");
      }
    });
  });
}

function renderEditSizeChips(activeSizes = []) {
  const container = document.getElementById("edit-size-chips");
  if (!container) return;
  const allStandard = [
    "Free Size (Unstitched Blouse)",
    "XS",
    "S",
    "M",
    "L",
    "XL",
    "XXL",
    "38",
    "40",
    "42",
    "44",
    "46",
    "Custom Tailored"
  ];
  const activeSet = new Set(activeSizes || []);
  const mergedSizes = Array.from(new Set([...allStandard, ...activeSet]));

  container.innerHTML = mergedSizes
    .map((sz) => {
      const isSelected = activeSet.has(sz);
      return `<button type="button" class="size-chip-btn ${isSelected ? "is-selected" : ""}" data-size="${sz}">${sz}</button>`;
    })
    .join("");

  container.querySelectorAll(".size-chip-btn").forEach((btn) => {
    btn.addEventListener("click", () => btn.classList.toggle("is-selected"));
  });
}

function closeEditProductModal() {
  const modal = document.getElementById("product-edit-modal");
  if (!modal) return;
  try {
    if (modal.open) modal.close();
  } catch {}
  modal.removeAttribute("open");
  modal.style.removeProperty("display");
  currentEditingProductId = null;
}

function openEditProductModal(productId) {
  closeAllAdminModals();
  const p = PRODUCTS.find((item) => item.id === productId);
  if (!p) {
    showToast("Product not found: " + productId, "error");
    return;
  }
  currentEditingProductId = productId;
  document.getElementById("product-edit-modal-id").textContent = `${p.id} • ${(p.category || "couture").toUpperCase()}`;

  editTitleInput.value = p.name || "";
  editCatSelect.value = p.category || "women";
  editSubcatSelect.value = p.subcategory || "ensemble";
  editPriceInput.value = p.pricePaise ? Math.round(p.pricePaise / 100) : "";
  editComparePriceInput.value = p.compareAtPricePaise ? Math.round(p.compareAtPricePaise / 100) : "";
  editStockInput.value = p.stockQuantity ?? 5;
  editStatusSelect.value = p.availability || "in_stock";
  editOccasionSelect.value = p.occasion || "Festive Celebration";
  editMaterialInput.value = p.material || "";
  editCareInput.value = p.careInstructions || "";
  editDescInput.value = p.description || "";
  editImgUrlInput.value = p.image || "";
  editColorNameInput.value = p.availableColors?.[0]?.name || "Crimson Red";
  editColorHexInput.value = p.availableColors?.[0]?.hex || "#641E2B";
  editFlagFeatured.checked = Boolean(p.featured);
  editFlagNew.checked = Boolean(p.newArrival);
  editFlagBestseller.checked = Boolean(p.bestseller);

  editModalGallery = Array.isArray(p.gallery) && p.gallery.length > 0 ? [...p.gallery] : p.image ? [p.image] : [];

  renderEditGallery();
  renderEditSizeChips(p.availableSizes || []);
  updateEditLivePreview();

  if (editModal) {
    editModal.style.removeProperty("display");
    try {
      editModal.showModal();
    } catch {
      editModal.setAttribute("open", "");
    }
  }
}

editModalClose?.addEventListener("click", (e) => {
  e.preventDefault();
  closeEditProductModal();
});
editModalCancelBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  closeEditProductModal();
});
editModal?.addEventListener("click", (e) => {
  if (e.target !== editModal) return;
  const rect = editModal.getBoundingClientRect();
  const isOutside =
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom;
  if (isOutside) closeEditProductModal();
});
editModal?.addEventListener("cancel", () => closeEditProductModal());

editImgFileInput?.addEventListener("click", (e) => e.stopPropagation());
btnEditBrowseFile?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  editImgFileInput?.click();
});

editImgFileInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    showToast("Please choose an image file (PNG, JPG, WEBP)", "error");
    return;
  }
  const reader = new FileReader();
  reader.onload = (ev) => {
    const dataUrl = ev.target.result;
    editImgUrlInput.value = dataUrl;
    if (!editModalGallery.includes(dataUrl)) {
      editModalGallery.unshift(dataUrl);
    }
    updateEditLivePreview();
    renderEditGallery();
    showToast(`📁 Loaded '${file.name}' from your computer!`, "success");
  };
  reader.readAsDataURL(file);
});

document.querySelectorAll(".edit-preset-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const url = btn.dataset.url;
    editImgUrlInput.value = url;
    if (!editModalGallery.includes(url)) {
      editModalGallery.unshift(url);
    }
    updateEditLivePreview();
    renderEditGallery();
  });
});

document.getElementById("btn-edit-gallery-add-url")?.addEventListener("click", () => {
  const input = document.getElementById("edit-gallery-new-url");
  const url = input?.value.trim();
  if (url) {
    editModalGallery.push(url);
    input.value = "";
    renderEditGallery();
    showToast("Photo added to ensemble gallery!", "success");
  }
});

const editGalleryFileInput = document.getElementById("edit-gallery-file");
editGalleryFileInput?.addEventListener("click", (e) => e.stopPropagation());
document.getElementById("btn-edit-gallery-upload")?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  editGalleryFileInput?.click();
});

editGalleryFileInput?.addEventListener("change", (e) => {
  const files = Array.from(e.target.files || []);
  if (files.length === 0) return;
  let count = 0;
  files.forEach((file) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      editModalGallery.push(ev.target.result);
      count++;
      if (count === files.length) {
        renderEditGallery();
        showToast(`📁 Added ${files.length} photo(s) from PC to gallery!`, "success");
      }
    };
    reader.readAsDataURL(file);
  });
});

document.getElementById("btn-edit-add-custom-size")?.addEventListener("click", () => {
  const input = document.getElementById("edit-custom-size-input");
  const sizeVal = input?.value.trim();
  if (!sizeVal) return;
  const container = document.getElementById("edit-size-chips");
  if (container) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "size-chip-btn is-selected";
    btn.dataset.size = sizeVal;
    btn.textContent = sizeVal;
    btn.addEventListener("click", () => btn.classList.toggle("is-selected"));
    container.appendChild(btn);
    input.value = "";
    showToast(`Added size '${sizeVal}'`, "info");
  }
});

editForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentEditingProductId) return;

  const title = editTitleInput.value.trim();
  const category = editCatSelect.value;
  const subcategory = editSubcatSelect.value;
  const occasion = editOccasionSelect.value;
  const priceRupees = parseFloat(editPriceInput.value) || 0;
  const comparePriceRupees = parseFloat(editComparePriceInput.value) || 0;
  const stock = parseInt(editStockInput.value, 10) || 0;
  const status = editStatusSelect.value;
  const material = editMaterialInput.value.trim();
  const care = editCareInput.value.trim();
  const desc = editDescInput.value.trim();
  const primaryImg = editImgUrlInput.value.trim();
  const colorName = editColorNameInput.value.trim();
  const colorHex = editColorHexInput.value;
  const isFeatured = editFlagFeatured.checked;
  const isNew = editFlagNew.checked;
  const isBestseller = editFlagBestseller.checked;

  if (!title || priceRupees <= 0 || !primaryImg) {
    showToast("Please provide ensemble title, price, and primary image", "error");
    return;
  }

  const selectedSizes = Array.from(document.querySelectorAll("#edit-size-chips .size-chip-btn.is-selected")).map(
    (b) => b.dataset.size
  );
  if (selectedSizes.length === 0) selectedSizes.push("Free Size (Unstitched Blouse)");

  const updatedFields = {
    name: title,
    category,
    subcategory,
    occasion,
    pricePaise: Math.round(priceRupees * 100),
    compareAtPricePaise: comparePriceRupees > 0 ? Math.round(comparePriceRupees * 100) : null,
    stockQuantity: stock,
    availability: status,
    material,
    careInstructions: care,
    description: desc,
    image: primaryImg,
    gallery: editModalGallery.length > 0 ? editModalGallery : [primaryImg],
    availableSizes: selectedSizes,
    availableColors: [{ name: colorName, hex: colorHex }],
    featured: isFeatured,
    newArrival: isNew,
    bestseller: isBestseller
  };

  try {
    await productApi.updateProduct(currentEditingProductId, updatedFields);
    showToast(`✨ Saved MongoDB changes for '${title}'!`, "success");
    closeEditProductModal();
    await renderAllDashboard();
  } catch (err) {
    showToast(err.message || "Failed to save product updates.", "error");
  }
});

editModalDeleteBtn?.addEventListener("click", async () => {
  if (!currentEditingProductId) return;
  const targetId = currentEditingProductId;
  closeEditProductModal();
  await deleteOrArchiveProduct(targetId);
});

async function deleteOrArchiveProduct(prodId) {
  const target = PRODUCTS.find((p) => p.id === prodId);
  const name = target ? target.name : prodId;
  if (confirm(`Are you sure you want to delete '${name}' (${prodId}) from MongoDB catalogue?`)) {
    try {
      await productApi.deleteProduct(prodId);
      showToast(`'${name}' deleted from catalogue.`, "info");
      await renderAllDashboard();
    } catch (err) {
      showToast(err.message || "Failed to delete product.", "error");
    }
  }
}

// -----------------------------------------------------------------------------
// 9. DATA EXPORT & BOOTSTRAP
// -----------------------------------------------------------------------------
document.getElementById("copy-js-export-btn")?.addEventListener("click", () => {
  const code = `export const PRODUCTS = ${JSON.stringify(PRODUCTS, null, 2)};`;
  navigator.clipboard
    .writeText(code)
    .then(() => showToast("Complete JavaScript catalogue code copied to clipboard!", "success"))
    .catch(() => showToast("Please copy manually from browser console", "info"));
});

document.getElementById("download-json-btn")?.addEventListener("click", () => {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(PRODUCTS, null, 2));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `vastraa-catalogue-${Date.now()}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  showToast("Catalogue JSON downloaded successfully", "success");
});

document.getElementById("reset-catalogue-btn")?.addEventListener("click", () => {
  showToast("Run 'npm run seed' inside backend/ to re-seed factory MongoDB defaults.", "info");
});

async function renderAllDashboard() {
  try {
    await fetchBackendData();
    updateKPIs();
    renderInventoryTable();
    renderOrdersTable();
    renderUsersTable();
    updateStudioLivePreview();
  } catch (err) {
    showToast(err.message || "Could not load admin dashboard data from backend.", "error");
  }
}

window.checkAuth = checkAuth;
window.renderAllDashboard = renderAllDashboard;
window.PRODUCTS = PRODUCTS;
window.openEditProductModal = openEditProductModal;
window.deleteOrArchiveProduct = deleteOrArchiveProduct;
window.openOrderModal = openOrderModal;
window.closeOrderModal = closeOrderModal;
window.saveStockRow = saveStockRow;

checkAuth();
