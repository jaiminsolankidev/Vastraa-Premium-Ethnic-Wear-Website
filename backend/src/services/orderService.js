const Product = require("../models/Product");
const Cart = require("../models/Cart");
const Order = require("../models/Order");
const Payment = require("../models/Payment");
const ApiError = require("../utils/ApiError");
const { calculateOrderSummary } = require("./pricingService");
const { findProductByIdentifier } = require("./cartService");

const CANONICAL_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled"
];

const STATUS_ALIASES = {
  pending: "pending",
  confirmed: "confirmed",
  processing: "processing",
  quality_checked: "processing",
  shipped: "shipped",
  dispatched: "shipped",
  out_for_delivery: "shipped",
  delivered: "delivered",
  cancelled: "cancelled"
};

const STATUS_DESCRIPTIONS = {
  pending: "Pending Confirmation & Payment Verification",
  confirmed: "Order Confirmed & Preparing for Atelier Handcrafting",
  processing: "Artisan Quality Checked & Packaged",
  shipped: "Dispatched via Express Courier & In Transit",
  delivered: "Delivered to Patron",
  cancelled: "Order Cancelled"
};

function normalizeStatus(statusInput) {
  if (!statusInput) return null;
  const key = String(statusInput).trim().toLowerCase();
  return STATUS_ALIASES[key] || null;
}

function buildTimeline(status, prevTimeline = [], timestampStr) {
  const nowStr =
    timestampStr ||
    new Date().toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });

  const baseSteps = [
    { step: "Order Confirmed", date: prevTimeline[0]?.date || nowStr, completed: false },
    { step: "Artisan Quality Checked & Packaged", date: prevTimeline[1]?.date || "In progress", completed: false },
    { step: "Dispatched via BlueDart Express", date: prevTimeline[2]?.date || "Scheduled", completed: false },
    { step: "Out for Delivery", date: prevTimeline[3]?.date || "Pending", completed: false },
    { step: "Delivered", date: prevTimeline[4]?.date || "Pending", completed: false }
  ];

  switch (status) {
    case "pending":
      baseSteps[0].date = "Awaiting confirmation";
      break;
    case "confirmed":
      baseSteps[0].completed = true;
      baseSteps[0].date = prevTimeline[0]?.completed ? prevTimeline[0].date : nowStr;
      break;
    case "processing":
      baseSteps[0].completed = true;
      baseSteps[1].completed = true;
      baseSteps[1].date = nowStr;
      break;
    case "shipped":
      baseSteps[0].completed = true;
      baseSteps[1].completed = true;
      baseSteps[2].completed = true;
      baseSteps[2].date = nowStr;
      baseSteps[3].completed = true;
      baseSteps[3].date = "In transit";
      break;
    case "delivered":
      baseSteps.forEach((s, idx) => {
        s.completed = true;
        if (idx === 4 || !prevTimeline[idx]?.completed) {
          s.date = nowStr;
        }
      });
      break;
    case "cancelled":
      baseSteps[0].completed = prevTimeline[0]?.completed || false;
      return [
        ...baseSteps.slice(0, 1),
        { step: "Order Cancelled", date: nowStr, completed: true }
      ];
    default:
      break;
  }

  return baseSteps;
}

function syncProductAvailabilityFields(stockQuantity) {
  if (stockQuantity <= 0) return "out_of_stock";
  if (stockQuantity <= 3) return "low_stock";
  return "in_stock";
}

function generateOrderNumber() {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  const suffix = Date.now().toString().slice(-2);
  return `VAS-${year}-${rand}${suffix}`;
}

function normalizePaymentMethodCode(rawMethod) {
  const lower = String(rawMethod || "").toLowerCase();
  if (lower.includes("cash") || lower.includes("cod")) return "cod";
  if (lower.includes("upi")) return "upi";
  if (lower.includes("net")) return "netbanking";
  return "card";
}

async function createCheckoutOrder({ user, payload }) {
  const {
    customer,
    shippingMethod = "standard",
    paymentMethod = "Cash on Delivery (Demo)",
    promoCode = null,
    items: requestedItems = null
  } = payload;

  // Load user's database cart unless explicit items are passed and DB cart is empty
  const dbCart = await Cart.findOne({ user: user._id });
  let sourceItems = [];
  let effectivePromo = promoCode || (dbCart?.promoCode ? dbCart.promoCode.code : null);

  if (dbCart && dbCart.items.length > 0) {
    sourceItems = dbCart.items.map((i) => ({
      productId: i.productId || i.product.toString(),
      size: i.size,
      color: i.color,
      quantity: i.quantity
    }));
  } else if (Array.isArray(requestedItems) && requestedItems.length > 0) {
    sourceItems = requestedItems;
  }

  if (sourceItems.length === 0) {
    throw new ApiError(400, "Your shopping bag is empty. Please add items before checking out.");
  }

  // Resolve and validate every item from MongoDB (NEVER trust client prices)
  const resolvedItems = [];
  for (const reqItem of sourceItems) {
    const product = await findProductByIdentifier(reqItem.productId);
    if (!product) {
      throw new ApiError(404, `Product "${reqItem.productId}" was not found.`);
    }
    const qty = parseInt(reqItem.quantity, 10);
    if (Number.isNaN(qty) || qty < 1) {
      throw new ApiError(400, `Invalid quantity for "${product.name}".`);
    }
    if (product.stockQuantity < qty) {
      throw new ApiError(
        400,
        `Insufficient stock for "${product.name}". Requested ${qty}, available ${product.stockQuantity}.`
      );
    }

    resolvedItems.push({
      product,
      size: (reqItem.size || product.availableSizes?.[0] || "Free Size").trim(),
      color: (reqItem.color || product.availableColors?.[0]?.name || "").trim(),
      quantity: qty
    });
  }

  // Atomically decrement stock with optimistic concurrency guard & rollback on partial failure
  const decremented = [];
  try {
    for (const entry of resolvedItems) {
      const updatedProd = await Product.findOneAndUpdate(
        {
          _id: entry.product._id,
          isActive: true,
          stockQuantity: { $gte: entry.quantity }
        },
        {
          $inc: { stockQuantity: -entry.quantity }
        },
        { new: true }
      );

      if (!updatedProd) {
        throw new ApiError(
          409,
          `Insufficient stock for "${entry.product.name}" during checkout. Please review your bag.`
        );
      }

      updatedProd.availability = syncProductAvailabilityFields(updatedProd.stockQuantity);
      await updatedProd.save();
      decremented.push({ productId: updatedProd._id, quantity: entry.quantity });
    }
  } catch (err) {
    // Rollback any decrements completed before failure
    for (const roll of decremented) {
      const restored = await Product.findByIdAndUpdate(
        roll.productId,
        { $inc: { stockQuantity: roll.quantity } },
        { new: true }
      );
      if (restored) {
        restored.availability = syncProductAvailabilityFields(restored.stockQuantity);
        await restored.save();
      }
    }
    throw err;
  }

  // Build authoritative order items & financial summary
  const orderItems = resolvedItems.map((entry) => ({
    product: entry.product._id,
    productId: entry.product.sku,
    slug: entry.product.slug,
    name: entry.product.name,
    image: entry.product.image,
    size: entry.size,
    color: entry.color,
    quantity: entry.quantity,
    pricePaise: entry.product.pricePaise,
    lineTotalPaise: entry.product.pricePaise * entry.quantity
  }));

  const summary = calculateOrderSummary(orderItems, effectivePromo, shippingMethod);
  const methodCode = normalizePaymentMethodCode(paymentMethod);
  const isCOD = methodCode === "cod";

  // Ensure unique orderId
  let orderId = generateOrderNumber();
  while (await Order.exists({ orderId })) {
    orderId = generateOrderNumber();
  }

  const initialStatus = isCOD ? "confirmed" : "pending";
  const initialPaymentStatus = isCOD ? "cod_pending" : "pending";

  const order = await Order.create({
    orderId,
    user: user._id,
    customer: {
      fullName: customer.fullName,
      email: customer.email,
      phone: customer.phone,
      address: customer.address,
      apartment: customer.apartment || "",
      city: customer.city,
      state: customer.state,
      postalCode: customer.postalCode,
      country: "India"
    },
    items: orderItems,
    summary: {
      subtotalPaise: summary.subtotalPaise,
      discountPaise: summary.discountPaise,
      shippingPaise: summary.shippingPaise,
      gstPaise: summary.gstPaise,
      totalPaise: summary.totalPaise,
      promoCode: summary.promoCode,
      formattedSubtotal: summary.formattedSubtotal,
      formattedDiscount: summary.formattedDiscount,
      formattedShipping: summary.formattedShipping,
      formattedGst: summary.formattedGst,
      formattedTotal: summary.formattedTotal
    },
    shippingMethod,
    paymentMethod,
    paymentStatus: initialPaymentStatus,
    status: initialStatus,
    statusText: STATUS_DESCRIPTIONS[initialStatus],
    timeline: buildTimeline(initialStatus),
    estimatedDelivery: shippingMethod === "expedited" ? "1–2 Business Days" : "3–5 Business Days",
    trackingNumber: `BD-${Math.floor(10000000 + Math.random() * 90000000)}IN`
  });

  // Create initial Payment record for COD automatically; online payments will be finalized via /api/payments/simulate (or created pending)
  const txRef = `TXN-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const payment = await Payment.create({
    order: order._id,
    orderId: order.orderId,
    user: user._id,
    method: methodCode,
    methodLabel: paymentMethod,
    amountPaise: order.summary.totalPaise,
    currency: "INR",
    status: "pending",
    transactionRef: txRef,
    gatewayResponse: {
      mode: "simulation",
      note: isCOD ? "Cash on Delivery scheduled" : "Awaiting payment simulation confirmation"
    }
  });

  order.paymentRef = payment.transactionRef;
  await order.save();

  // Clear database cart after successful checkout
  if (dbCart) {
    dbCart.items = [];
    dbCart.promoCode = null;
    await dbCart.save();
  }

  return { order, payment };
}

async function cancelUserOrder(order, reason = "Cancelled by customer") {
  if (order.status === "cancelled") {
    throw new ApiError(400, "Order is already cancelled.");
  }
  if (["shipped", "delivered"].includes(order.status)) {
    throw new ApiError(400, `Cannot cancel an order that is already ${order.status}.`);
  }

  // Restore stock atomically
  for (const item of order.items) {
    const restored = await Product.findByIdAndUpdate(
      item.product,
      { $inc: { stockQuantity: item.quantity } },
      { new: true }
    );
    if (restored) {
      restored.availability = syncProductAvailabilityFields(restored.stockQuantity);
      await restored.save();
    }
  }

  order.status = "cancelled";
  order.statusText = STATUS_DESCRIPTIONS.cancelled;
  order.cancellationReason = reason;
  order.cancelledAt = new Date();
  order.timeline = buildTimeline("cancelled", order.timeline);
  if (order.paymentStatus === "paid") {
    order.paymentStatus = "refunded";
    await Payment.updateMany({ order: order._id, status: "success" }, { status: "refunded" });
  }
  await order.save();

  return order;
}

module.exports = {
  CANONICAL_STATUSES,
  STATUS_DESCRIPTIONS,
  normalizeStatus,
  buildTimeline,
  syncProductAvailabilityFields,
  createCheckoutOrder,
  cancelUserOrder
};
