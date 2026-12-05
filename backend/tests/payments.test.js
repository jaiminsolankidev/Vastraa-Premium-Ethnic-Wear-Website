const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const Product = require("../src/models/Product");
const SEED_PRODUCTS = require("../src/utils/seedProductsData");
const { signToken } = require("../src/middleware/authMiddleware");

describe("Module 5: Payment Simulation API", () => {
  let token;
  let orderId;

  beforeEach(async () => {
    await Product.insertMany(SEED_PRODUCTS);
    const user = await User.create({
      name: "Pay Tester",
      email: "pay@vastraa.in",
      password: "Password123"
    });
    token = signToken(user);

    const checkout = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${token}`)
      .send({
        customer: {
          fullName: "Pay Tester",
          email: "pay@vastraa.in",
          phone: "+91 98765 43210",
          address: "12 MG Road",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001"
        },
        items: [{ productId: "vas-w-001", size: "Free Size", quantity: 1 }],
        paymentMethod: "UPI (Demo)"
      });
    orderId = checkout.body.order.orderId;
  });

  test("POST /api/payments/simulate handles failure and subsequent success with transactionRef", async () => {
    const failRes = await request(app)
      .post("/api/payments/simulate")
      .set("Authorization", `Bearer ${token}`)
      .send({ orderId, method: "card", outcome: "failure" });

    expect(failRes.status).toBe(402);
    expect(failRes.body.payment.status).toBe("failed");
    expect(failRes.body.order.paymentStatus).toBe("failed");

    const okRes = await request(app)
      .post("/api/payments/simulate")
      .set("Authorization", `Bearer ${token}`)
      .send({ orderId, method: "upi", outcome: "success" });

    expect(okRes.status).toBe(200);
    expect(okRes.body.payment.status).toBe("success");
    expect(okRes.body.payment.transactionRef).toMatch(/^TXN-/);
    expect(okRes.body.order.paymentStatus).toBe("paid");
    expect(okRes.body.order.status).toBe("confirmed");

    const fetchPayment = await request(app)
      .get(`/api/payments/${okRes.body.payment.transactionRef}`)
      .set("Authorization", `Bearer ${token}`);
    expect(fetchPayment.status).toBe(200);
    expect(fetchPayment.body.payment.amountPaise).toBe(2850000);
  });
});
