const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const Product = require("../src/models/Product");
const SEED_PRODUCTS = require("../src/utils/seedProductsData");
const { signToken } = require("../src/middleware/authMiddleware");

describe("Module 4: Checkout, Atomic Inventory, Order Tracking & Admin Status API", () => {
  let customerToken;
  let adminToken;

  beforeEach(async () => {
    await Product.insertMany(SEED_PRODUCTS);
    const customer = await User.create({
      name: "Ananya Sharma",
      email: "ananya@vastraa.in",
      password: "Password123",
      role: "customer"
    });
    const admin = await User.create({
      name: "Admin",
      email: "admin@vastraa.in",
      password: "Password123",
      role: "admin"
    });
    customerToken = signToken(customer);
    adminToken = signToken(admin);
  });

  const validCustomerDetails = {
    fullName: "Ananya Sharma",
    email: "ananya@vastraa.in",
    phone: "+91 98765 43210",
    address: "B-402, Heritage Palms, MG Road",
    city: "Bengaluru",
    state: "Karnataka",
    postalCode: "560001"
  };

  test("Checkout validates PIN code, recalculates totals server-side, decrements stock, and clears cart", async () => {
    // Add 2 units of vas-w-001 (initial stock 6, price ₹28,500)
    await request(app)
      .post("/api/cart")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: "vas-w-001", quantity: 2 });

    // Invalid PIN code rejected
    const badPin = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        customer: { ...validCustomerDetails, postalCode: "000123" },
        paymentMethod: "Cash on Delivery (Demo)"
      });
    expect(badPin.status).toBe(400);

    // Valid checkout with tampered client total (should be ignored!)
    const res = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        customer: validCustomerDetails,
        shippingMethod: "standard",
        paymentMethod: "Cash on Delivery (Demo)",
        promoCode: "VASTRAA10",
        summary: { totalPaise: 100 } // Attempted tampering
      });

    expect(res.status).toBe(201);
    expect(res.body.order.orderId).toMatch(/^VAS-\d{4}-\d+$/);
    // 2 * 2850000 = 5700000; 10% VASTRAA10 = 570000 -> total = 5130000
    expect(res.body.order.summary.totalPaise).toBe(5130000);
    expect(res.body.order.status).toBe("confirmed");

    // Verify stock decremented 6 -> 4
    const prodRes = await request(app).get("/api/products/vas-w-001");
    expect(prodRes.body.product.stockQuantity).toBe(4);

    // Verify cart cleared
    const cartRes = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(cartRes.body.cart.items.length).toBe(0);

    // Track public order status
    const orderId = res.body.order.orderId;
    const trackRes = await request(app).get(`/api/orders/track/${orderId}`);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.order.timeline.length).toBe(5);

    // Admin updates status to processing -> shipped
    const statusRes = await request(app)
      .put(`/api/orders/admin/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "processing" });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.order.status).toBe("processing");

    // Customer cancels order before shipping -> restores stock 4 -> 6!
    const cancelRes = await request(app)
      .put(`/api/orders/${orderId}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ reason: "Changed event date" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.order.status).toBe("cancelled");

    const restoredProd = await request(app).get("/api/products/vas-w-001");
    expect(restoredProd.body.product.stockQuantity).toBe(6);
  });

  test("Oversell guard blocks concurrent/excess checkout requests", async () => {
    // vas-w-006 has stockQuantity 2
    const oversellRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        customer: validCustomerDetails,
        items: [{ productId: "vas-w-006", size: "M", quantity: 5 }],
        paymentMethod: "UPI (Demo)"
      });

    expect(oversellRes.status).toBe(400);
    expect(oversellRes.body.message).toMatch(/Insufficient stock/i);
  });
});
