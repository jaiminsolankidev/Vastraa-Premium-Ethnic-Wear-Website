const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const Product = require("../src/models/Product");
const SEED_PRODUCTS = require("../src/utils/seedProductsData");
const { signToken } = require("../src/middleware/authMiddleware");

describe("Module 3: MongoDB Shopping Cart & Integer-Paise Calculation API", () => {
  let token;

  beforeEach(async () => {
    await Product.insertMany(SEED_PRODUCTS);
    const customer = await User.create({
      name: "Cart Tester",
      email: "cart@vastraa.in",
      password: "Password123",
      role: "customer"
    });
    token = signToken(customer);

    // Add an accessory-priced product (< ₹2,999) to verify shipping fee threshold
    await Product.create({
      sku: "vas-acc-001",
      slug: "zari-potli-bag",
      name: "Handcrafted Zari Potli",
      category: "women",
      subcategory: "saree",
      description: "Festive potli clutch.",
      pricePaise: 200000, // ₹2,000
      stockQuantity: 5,
      image: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=900",
      material: "Silk Velvet"
    });
  });

  test("Cart CRUD, stock validation, VASTRAA10 promo, and free-shipping threshold", async () => {
    // 1. Add item under free shipping threshold (₹2,000 -> ₹199 shipping)
    const addUnder = await request(app)
      .post("/api/cart")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId: "vas-acc-001", size: "Free Size", quantity: 1 });

    expect(addUnder.status).toBe(200);
    expect(addUnder.body.cart.summary.subtotalPaise).toBe(200000);
    expect(addUnder.body.cart.summary.shippingPaise).toBe(19900);
    expect(addUnder.body.cart.summary.totalPaise).toBe(219900);

    const itemId = addUnder.body.cart.items[0].id;

    // 2. Enforce max stock boundary (stockQuantity = 5)
    const exceedRes = await request(app)
      .put(`/api/cart/${itemId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ quantity: 99 });
    expect(exceedRes.status).toBe(400);

    // 3. Update quantity to 2 (₹4,000 -> FREE shipping unlocked!)
    const updateRes = await request(app)
      .put(`/api/cart/${itemId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ quantity: 2 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.cart.summary.subtotalPaise).toBe(400000);
    expect(updateRes.body.cart.summary.shippingPaise).toBe(0);

    // 4. Apply VASTRAA10 promo (10% discount on ₹4,000 = ₹400 -> ₹3,600)
    const promoRes = await request(app)
      .post("/api/cart/promo")
      .set("Authorization", `Bearer ${token}`)
      .send({ code: "VASTRAA10" });
    expect(promoRes.status).toBe(200);
    expect(promoRes.body.cart.summary.discountPaise).toBe(40000);
    expect(promoRes.body.cart.summary.totalPaise).toBe(360000);

    // 5. Remove item & clear cart
    const delRes = await request(app)
      .delete(`/api/cart/${itemId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.cart.items.length).toBe(0);

    // 6. Merge guest cart
    const mergeRes = await request(app)
      .post("/api/cart/merge")
      .set("Authorization", `Bearer ${token}`)
      .send({
        items: [{ productId: "vas-w-001", size: "Free Size (Unstitched Blouse)", quantity: 1 }],
        promoCode: "VASTRAA10"
      });
    expect(mergeRes.status).toBe(200);
    expect(mergeRes.body.cart.items.length).toBe(1);
    expect(mergeRes.body.cart.summary.discountPaise).toBe(285000);
    expect(mergeRes.body.cart.summary.totalPaise).toBe(2565000);
  });
});
