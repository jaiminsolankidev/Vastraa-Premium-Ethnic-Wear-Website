const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const Product = require("../src/models/Product");
const SEED_PRODUCTS = require("../src/utils/seedProductsData");
const { signToken } = require("../src/middleware/authMiddleware");

describe("Module 6: Admin Dashboard Analytics & Security API", () => {
  let customerToken;
  let adminToken;

  beforeEach(async () => {
    await Product.insertMany(SEED_PRODUCTS);
    const customer = await User.create({
      name: "Customer",
      email: "cust@vastraa.in",
      password: "Password123",
      role: "customer"
    });
    const admin = await User.create({
      name: "Director",
      email: "admin@vastraa.in",
      password: "Password123",
      role: "admin"
    });
    customerToken = signToken(customer);
    adminToken = signToken(admin);
  });

  test("Admin endpoints enforce admin role (401 unauth, 403 customer, 200 admin)", async () => {
    const unauth = await request(app).get("/api/admin/dashboard");
    expect(unauth.status).toBe(401);

    const forbid = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(forbid.status).toBe(403);

    const dash = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.stats.totalProducts).toBe(17);
    expect(dash.body.stats.totalCustomers).toBe(1);
    expect(dash.body.lowStockProducts.length).toBeGreaterThanOrEqual(2);

    const usersRes = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.users.length).toBe(2);

    const lowRes = await request(app)
      .get("/api/admin/products/low-stock")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(lowRes.status).toBe(200);
    expect(lowRes.body.products.some((p) => p.sku === "vas-w-006")).toBe(true);
  });
});
