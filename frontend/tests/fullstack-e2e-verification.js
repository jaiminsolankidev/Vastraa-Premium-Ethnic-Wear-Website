/**
 * Vastraa Full-Stack E2E Integration Audit (MongoDB + Express API + Vanilla JS Frontend + Headless Chrome CDP)
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, "..");
const ROOT_DIR = path.resolve(FRONTEND_DIR, "..");
const BACKEND_DIR = path.join(ROOT_DIR, "backend");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const require = createRequire(path.join(BACKEND_DIR, "package.json"));
const { MongoMemoryServer } = require("mongodb-memory-server");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runFullStackE2E() {
  console.log("=================================================================");
  console.log("   VASTRAA MONTH 3 FULL-STACK E2E INTEGRATION AUDIT");
  console.log("=================================================================\n");

  process.env.MONGOMS_SYSTEM_BINARY = "C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe";
  const mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  console.log(`[1/5] Started isolated MongoDB instance at ${mongoUri}`);

  // Seed database with real seed script
  const seedProc = spawn("node", ["scripts/seed.js"], {
    cwd: BACKEND_DIR,
    env: { ...process.env, MONGODB_URI: mongoUri },
    stdio: "inherit"
  });
  await new Promise((resolve, reject) => {
    seedProc.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`Seed exited with ${code}`))));
  });
  console.log("[2/5] Seeded MongoDB with 17 products, Admin, Patron & VAS-2026-8841");

  // Start Express Backend on port 5000
  const backendProc = spawn("node", ["src/server.js"], {
    cwd: BACKEND_DIR,
    env: { ...process.env, PORT: "5000", MONGODB_URI: mongoUri, NODE_ENV: "development" },
    stdio: "pipe"
  });

  // Start Frontend Dev Server + Proxy on port 3000
  const frontendProc = spawn("node", ["scripts/serve.js"], {
    cwd: FRONTEND_DIR,
    env: { ...process.env, PORT: "3000", BACKEND_HOST: "127.0.0.1", BACKEND_PORT: "5000" },
    stdio: "pipe"
  });

  let chromeProc = null;

  try {
    // Wait for /api/health
    let healthy = false;
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch("http://127.0.0.1:3000/api/health");
        if (res.ok) {
          healthy = true;
          break;
        }
      } catch {}
      await sleep(500);
    }
    if (!healthy) throw new Error("Full-stack server did not become healthy on port 3000 -> 5000");
    console.log("[3/5] Express API (5000) & Frontend Proxy (3000) healthy");

    // Verify Swagger docs endpoint
    const swaggerRes = await fetch("http://127.0.0.1:3000/api-docs.json");
    const swaggerJson = await swaggerRes.json();
    if (!swaggerJson.paths || !swaggerJson.paths["/api/products"]) {
      throw new Error("Swagger OpenAPI JSON missing expected paths");
    }
    console.log("  ✅ Swagger OpenAPI /api-docs.json verified");

    // Launch Chrome Headless
    chromeProc = spawn(CHROME, [
      "--headless=new",
      "--remote-debugging-port=9239",
      "--no-sandbox",
      "--disable-gpu",
      "--window-size=1440,900"
    ]);
    await sleep(2000);

    const targetsRes = await fetch("http://127.0.0.1:9239/json");
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = rej;
    });

    let msgId = 1;
    const consoleErrors = [];
    const pageErrors = [];

    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === "Runtime.exceptionThrown") {
        pageErrors.push(msg.params.exceptionDetails?.text || "Runtime exception");
      }
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        const text = (msg.params.args || []).map((a) => a.value || a.description || "").join(" ");
        // Ignore intentional 402 payment failure test message if triggered cleanly
        if (!text.includes("402")) {
          consoleErrors.push(text);
        }
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const cur = msgId++;
        const h = (event) => {
          const data = JSON.parse(event.data);
          if (data.id === cur) {
            ws.removeEventListener("message", h);
            if (data.error) reject(new Error(`${method}: ${JSON.stringify(data.error)}`));
            else resolve(data.result);
          }
        };
        ws.addEventListener("message", h);
        ws.send(JSON.stringify({ id: cur, method, params }));
      });

    const evalJS = async (expression) => {
      const r = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true
      });
      if (r.exceptionDetails) {
        throw new Error(`Browser eval error: ${JSON.stringify(r.exceptionDetails)}`);
      }
      return r.result?.value;
    };

    await send("Page.enable");
    await send("Runtime.enable");

    console.log("[4/5] Running Chrome Headless full-stack browser journeys...");

    // 1. Homepage & Account Icon
    await send("Page.navigate", { url: "http://127.0.0.1:3000/index.html" });
    await sleep(1000);
    await evalJS(`localStorage.clear(); sessionStorage.clear();`);
    await send("Page.navigate", { url: "http://127.0.0.1:3000/index.html" });
    await sleep(1500);
    const homeInfo = await evalJS(`({
      featuredCount: document.querySelectorAll("#home-featured-grid .product-card").length,
      newCount: document.querySelectorAll("#home-new-arrivals-grid .product-card").length,
      hasAccountBtn: Boolean(document.getElementById("header-account-link"))
    })`);
    console.log("  Homepage:", homeInfo);
    if (homeInfo.featuredCount < 4 || !homeInfo.hasAccountBtn) {
      throw new Error("Homepage failed to hydrate from MongoDB API");
    }

    // 2. Shop Category Filter (MongoDB query)
    await send("Page.navigate", { url: "http://127.0.0.1:3000/shop.html?category=women" });
    await sleep(1500);
    const shopCount = await evalJS(`document.querySelectorAll("#catalogue-product-grid .product-card").length`);
    console.log("  Shop Women count (from MongoDB):", shopCount);
    if (shopCount !== 7) throw new Error(`Expected 7 women products, got ${shopCount}`);

    // 3. Search Page
    await send("Page.navigate", { url: "http://127.0.0.1:3000/search.html?q=kanjivaram" });
    await sleep(1200);
    const searchCount = await evalJS(`document.querySelectorAll("#search-results-grid .product-card").length`);
    console.log("  Search 'kanjivaram' count (from MongoDB):", searchCount);
    if (searchCount !== 1) throw new Error(`Expected 1 search result, got ${searchCount}`);

    // 4. PDP Add to Guest Bag -> Account Registration -> Auto Guest Cart Merge -> Checkout -> Payment Sim -> Confirmation
    await send("Page.navigate", { url: "http://127.0.0.1:3000/product.html?slug=royal-crimson-kanjivaram-silk-saree" });
    await sleep(1200);
    await evalJS(`document.getElementById("add-to-bag-btn").click()`);
    await sleep(500);

    // Navigate to account.html and register a new customer
    await send("Page.navigate", { url: "http://127.0.0.1:3000/account.html" });
    await sleep(1000);
    await evalJS(`
      document.getElementById("tab-register").click();
      document.getElementById("reg-name").value = "Diya Sengupta";
      document.getElementById("reg-email").value = "diya.sengupta@example.com";
      document.getElementById("reg-phone").value = "9876543210";
      document.getElementById("reg-password").value = "Heritage@2026";
      document.getElementById("btn-register-submit").click();
    `);
    await sleep(1500);
    const accountInfo = await evalJS(`({
      welcome: document.getElementById("account-welcome-name")?.textContent,
      cartBadge: document.querySelector(".badge-count[data-type='cart']")?.textContent
    })`);
    console.log("  Registered Patron & Guest Cart Merged:", accountInfo);
    if (!accountInfo.welcome?.includes("Diya") || accountInfo.cartBadge !== "1") {
      throw new Error("Customer registration or guest cart merge failed");
    }

    // 5. Cart page with VASTRAA10 promo
    await send("Page.navigate", { url: "http://127.0.0.1:3000/cart.html" });
    await sleep(1200);
    await evalJS(`
      document.getElementById("promo-input").value = "VASTRAA10";
      document.getElementById("apply-promo-btn").click();
    `);
    await sleep(1000);
    const cartTotal = await evalJS(`document.getElementById("cart-total-val")?.textContent`);
    console.log("  Cart Total after VASTRAA10 (MongoDB):", cartTotal);
    if (cartTotal !== "₹25,650") throw new Error(`Expected ₹25,650, got ${cartTotal}`);

    // 6. Checkout + Payment Simulation (Failure -> Success)
    await send("Page.navigate", { url: "http://127.0.0.1:3000/checkout.html" });
    await sleep(1200);
    await evalJS(`
      document.getElementById("address").value = "42 Park Street, Ballygunge";
      document.getElementById("city").value = "Kolkata";
      document.getElementById("state").value = "West Bengal";
      document.getElementById("postalCode").value = "700019";
      document.getElementById("termsConsent").checked = true;
      document.getElementById("submit-order-btn").click();
    `);
    await sleep(1200);
    const simModalOpen = await evalJS(`Boolean(document.getElementById("payment-sim-modal")?.open)`);
    if (!simModalOpen) throw new Error("Payment simulation dialog did not open");

    // Simulate failure first, then success
    await evalJS(`document.getElementById("btn-sim-pay-fail").click()`);
    await sleep(800);
    const failMsg = await evalJS(`document.getElementById("pay-sim-status")?.textContent`);
    console.log("  Payment Failure Simulation Message:", failMsg);

    await evalJS(`document.getElementById("btn-sim-pay-success").click()`);
    await sleep(1500);
    const confInfo = await evalJS(`({
      url: window.location.href,
      orderId: document.getElementById("conf-order-id")?.textContent,
      total: document.getElementById("conf-total")?.textContent,
      payment: document.getElementById("conf-payment")?.textContent
    })`);
    console.log("  Order Confirmation (MongoDB):", confInfo);
    if (!confInfo.orderId?.startsWith("VAS-") || confInfo.total !== "₹25,650") {
      throw new Error("Order confirmation failed");
    }

    // 7. Public Order Tracking (seeded VAS-2026-8841)
    await send("Page.navigate", { url: "http://127.0.0.1:3000/track-order.html?orderId=VAS-2026-8841" });
    await sleep(1200);
    const trackSteps = await evalJS(`document.querySelectorAll("#t-steps-list .timeline-step").length`);
    console.log("  Track Order VAS-2026-8841 milestones:", trackSteps);
    if (trackSteps !== 5) throw new Error("Tracking page did not load 5 milestones");

    // 8. Admin Dashboard (Clear customer JWT, Sign in as Admin JWT, Verify KPIs, Stock Edit, File Upload Modal)
    await evalJS(`localStorage.clear();`);
    await send("Page.navigate", { url: "http://127.0.0.1:3000/admin.html" });
    await sleep(1200);
    await evalJS(`document.getElementById("quick-demo-login-btn").click()`);
    await sleep(1800);

    const adminKPIs = await evalJS(`({
      totalProducts: document.getElementById("kpi-total-products")?.textContent,
      totalOrders: document.getElementById("kpi-total-orders")?.textContent,
      usersCount: document.getElementById("badge-tab-users")?.textContent,
      inventoryRows: document.querySelectorAll("#inventory-tbody tr").length
    })`);
    console.log("  Admin Dashboard KPIs (MongoDB):", adminKPIs);
    if (adminKPIs.totalProducts !== "17" || Number(adminKPIs.totalOrders) < 2) {
      throw new Error("Admin KPIs mismatch");
    }

    // Test Edit Product modal + "Upload from PC" stays open
    await evalJS(`document.querySelector("#inventory-tbody .btn-edit-product").click()`);
    await sleep(400);
    await evalJS(`document.getElementById("btn-edit-browse-file").click()`);
    await sleep(300);
    const editModalStillOpen = await evalJS(`Boolean(document.getElementById("product-edit-modal")?.open)`);
    if (!editModalStillOpen) throw new Error("Edit modal closed on Upload from PC click!");
    console.log("  Admin Edit Modal + Upload from PC persistence verified ✅");

    if (pageErrors.length > 0 || consoleErrors.length > 0) {
      throw new Error(`Console/Page errors detected: pageErrors=${JSON.stringify(pageErrors)}, consoleErrors=${JSON.stringify(consoleErrors)}`);
    }

    console.log("\n[5/5] ✅ ALL FULL-STACK E2E CHECKS PASSED WITH ZERO CONSOLE ERRORS!");
    ws.close();
  } finally {
    if (chromeProc) chromeProc.kill("SIGKILL");
    frontendProc.kill("SIGKILL");
    backendProc.kill("SIGKILL");
    await mongoServer.stop();
  }
}

runFullStackE2E().catch((err) => {
  console.error("FULL-STACK E2E FAILED:", err);
  process.exit(1);
});
