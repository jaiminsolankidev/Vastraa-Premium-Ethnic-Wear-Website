const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const Product = require("../src/models/Product");
const SEED_PRODUCTS = require("../src/utils/seedProductsData");
const { signToken } = require("../src/middleware/authMiddleware");

describe("Module 2: Product Catalogue, Search, Filtering & CRUD API", () => {
  let adminToken;
  let customerToken;

  beforeEach(async () => {
    await Product.insertMany(SEED_PRODUCTS);

    const admin = await User.create({
      name: "Admin",
      email: "admin@vastraa.in",
      password: "Password123",
      role: "admin"
    });
    const customer = await User.create({
      name: "Patron",
      email: "patron@vastraa.in",
      password: "Password123",
      role: "customer"
    });

    adminToken = signToken(admin);
    customerToken = signToken(customer);
  });

  test("GET /api/products filters by category, subcategory, price range, search query, and sorts", async () => {
    const womenRes = await request(app).get("/api/products?category=women");
    expect(womenRes.status).toBe(200);
    expect(womenRes.body.products.length).toBe(7);
    expect(womenRes.body.products.every((p) => p.category === "women")).toBe(true);

    const searchRes = await request(app).get("/api/products?q=kanjivaram");
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.products.length).toBe(1);
    expect(searchRes.body.products[0].sku).toBe("vas-w-001");

    const priceRes = await request(app).get(
      "/api/products?minPricePaise=5000000&sortBy=price_desc"
    );
    expect(priceRes.status).toBe(200);
    expect(priceRes.body.products.length).toBe(3);
    expect(priceRes.body.products[0].pricePaise).toBeGreaterThanOrEqual(
      priceRes.body.products[1].pricePaise
    );
  });

  test("GET /api/products/:id resolves SKU, slug, and Mongo _id, returning 404 when missing", async () => {
    const bySku = await request(app).get("/api/products/vas-w-001");
    expect(bySku.status).toBe(200);
    expect(bySku.body.product.name).toMatch(/Kanjivaram/i);

    const bySlug = await request(app).get(
      "/api/products/royal-crimson-kanjivaram-silk-saree"
    );
    expect(bySlug.status).toBe(200);
    expect(bySlug.body.product.sku).toBe("vas-w-001");

    const notFound = await request(app).get("/api/products/non-existent-sku");
    expect(notFound.status).toBe(404);
  });

  test("POST, PUT, DELETE /api/products require admin role and persist mutations", async () => {
    const payload = {
      name: "Royal Patola Silk Bridal Saree",
      category: "women",
      subcategory: "saree",
      description: "Double ikat Patan Patola silk heirloom weave.",
      pricePaise: 7200000,
      compareAtPricePaise: 8500000,
      stockQuantity: 4,
      image: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80",
      material: "Pure Patola Mulberry Silk"
    };

    const forbiddenCreate = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${customerToken}`)
      .send(payload);
    expect(forbiddenCreate.status).toBe(403);

    const createRes = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.product.id;

    const updateRes = await request(app)
      .put(`/api/products/${createdId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ stockQuantity: 2 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.product.availability).toBe("low_stock");

    const delRes = await request(app)
      .delete(`/api/products/${createdId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const checkMissing = await request(app).get(`/api/products/${createdId}`);
    expect(checkMissing.status).toBe(404);
  });
});
