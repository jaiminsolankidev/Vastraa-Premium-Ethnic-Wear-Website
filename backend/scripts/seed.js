const { connectDB, disconnectDB } = require("../src/config/db");
const env = require("../src/config/env");
const User = require("../src/models/User");
const Product = require("../src/models/Product");
const Order = require("../src/models/Order");
const Payment = require("../src/models/Payment");
const SEED_PRODUCTS = require("../src/utils/seedProductsData");

async function seedDatabase() {
  await connectDB();
  console.log("[Vastraa Seeder] Connected to MongoDB. Beginning idempotent seed...");

  // 1. Seed Initial Admin (idempotent)
  let adminUser = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
  if (!adminUser) {
    adminUser = await User.create({
      name: env.ADMIN_NAME,
      email: env.ADMIN_EMAIL.toLowerCase(),
      password: env.ADMIN_PASSWORD,
      phone: env.ADMIN_PHONE,
      role: "admin"
    });
    console.log(`[Vastraa Seeder] Created initial Admin user: ${adminUser.email}`);
  } else {
    console.log(`[Vastraa Seeder] Admin user already exists: ${adminUser.email}`);
  }

  // 2. Seed Demo Customer (Ananya Sharma)
  const demoEmail = "ananya.sharma@example.com";
  let demoCustomer = await User.findOne({ email: demoEmail });
  if (!demoCustomer) {
    demoCustomer = await User.create({
      name: "Ananya Sharma",
      email: demoEmail,
      password: "VastraaPatron@2026",
      phone: "+91 98765 43210",
      role: "customer",
      address: {
        street: "B-402, Heritage Palms, MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        country: "India"
      }
    });
    console.log(`[Vastraa Seeder] Created demo customer: ${demoCustomer.email}`);
  } else {
    console.log(`[Vastraa Seeder] Demo customer already exists: ${demoCustomer.email}`);
  }

  // 3. Upsert all 17 Vastraa Products without duplicates
  let insertedCount = 0;
  let existingCount = 0;
  for (const item of SEED_PRODUCTS) {
    const exists = await Product.findOne({ sku: item.sku });
    if (!exists) {
      await Product.create(item);
      insertedCount++;
    } else {
      existingCount++;
    }
  }
  console.log(
    `[Vastraa Seeder] Products checked: ${SEED_PRODUCTS.length} total (${insertedCount} inserted, ${existingCount} already present)`
  );

  // 4. Seed Sample Order VAS-2026-8841 for tracking demonstration
  const existingOrder = await Order.findOne({ orderId: "VAS-2026-8841" });
  if (!existingOrder) {
    const sampleProd = await Product.findOne({ sku: "vas-w-001" });
    if (sampleProd) {
      const order = await Order.create({
        orderId: "VAS-2026-8841",
        user: demoCustomer._id,
        customer: {
          fullName: "Ananya Sharma",
          email: "ananya.sharma@example.com",
          phone: "+91 98765 43210",
          address: "B-402, Heritage Palms, MG Road",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001",
          country: "India"
        },
        items: [
          {
            product: sampleProd._id,
            productId: sampleProd.sku,
            slug: sampleProd.slug,
            name: sampleProd.name,
            image: sampleProd.image,
            size: "Free Size (Unstitched Blouse)",
            color: "Crimson Red",
            quantity: 1,
            pricePaise: sampleProd.pricePaise,
            lineTotalPaise: sampleProd.pricePaise
          }
        ],
        summary: {
          subtotalPaise: 2850000,
          discountPaise: 0,
          shippingPaise: 0,
          gstPaise: Math.round(2850000 - 2850000 / 1.12),
          totalPaise: 2850000,
          promoCode: null,
          formattedSubtotal: "₹28,500",
          formattedDiscount: "₹0",
          formattedShipping: "FREE",
          formattedGst: "₹3,054",
          formattedTotal: "₹28,500"
        },
        shippingMethod: "standard",
        paymentMethod: "Instant UPI / QR Simulation",
        paymentStatus: "paid",
        paymentRef: "TXN-SEED-884101",
        status: "shipped",
        statusText: "Dispatched via Express Courier & In Transit",
        timeline: [
          { step: "Order Confirmed", date: "10 Oct 2026, 14:30", completed: true },
          { step: "Artisan Quality Checked & Packaged", date: "11 Oct 2026, 09:15", completed: true },
          { step: "Dispatched via BlueDart Express", date: "11 Oct 2026, 11:00", completed: true },
          { step: "Out for Delivery", date: "Expected 13 Oct 2026", completed: false },
          { step: "Delivered", date: "Pending", completed: false }
        ],
        estimatedDelivery: "13 Oct 2026",
        trackingNumber: "BD-90481726IN"
      });

      await Payment.create({
        order: order._id,
        orderId: order.orderId,
        user: demoCustomer._id,
        method: "upi",
        methodLabel: "Instant UPI / QR Simulation",
        amountPaise: 2850000,
        currency: "INR",
        status: "success",
        transactionRef: "TXN-SEED-884101",
        gatewayResponse: { simulated: true, seeded: true }
      });
      console.log("[Vastraa Seeder] Created sample order VAS-2026-8841 & payment record.");
    }
  } else {
    console.log("[Vastraa Seeder] Sample order VAS-2026-8841 already present.");
  }

  console.log("[Vastraa Seeder] Seed complete!");
  await disconnectDB();
}

seedDatabase().catch(async (err) => {
  console.error("[Vastraa Seeder] Error:", err);
  try {
    await disconnectDB();
  } catch (_e) {}
  process.exit(1);
});
