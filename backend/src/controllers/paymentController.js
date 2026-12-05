const mongoose = require("mongoose");
const Order = require("../models/Order");
const Payment = require("../models/Payment");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { buildTimeline, STATUS_DESCRIPTIONS } = require("../services/orderService");

const METHOD_LABELS = {
  cod: "Cash on Delivery (COD)",
  upi: "Instant UPI / QR Simulation",
  card: "Credit / Debit Card (Simulated)",
  netbanking: "Net Banking (Simulated)"
};

const simulatePayment = asyncHandler(async (req, res) => {
  const { orderId, method = "upi", outcome = "success" } = req.body;

  const order = mongoose.Types.ObjectId.isValid(orderId)
    ? await Order.findById(orderId)
    : await Order.findOne({ orderId: String(orderId).trim().toUpperCase() });

  if (!order) {
    throw new ApiError(404, "Order not found for payment.");
  }

  if (!order.user.equals(req.user._id) && req.user.role !== "admin") {
    throw new ApiError(403, "Not authorized to process payment for this order.");
  }

  if (order.status === "cancelled") {
    throw new ApiError(400, "Cannot process payment for a cancelled order.");
  }

  const normalizedMethod = String(method).toLowerCase();
  const txRef = `TXN-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  let paymentStatus = "success";
  let orderPaymentStatus = "paid";
  let failureReason = null;

  if (normalizedMethod === "cod" && outcome !== "failure") {
    paymentStatus = "pending";
    orderPaymentStatus = "cod_pending";
    order.status = "confirmed";
    order.statusText = STATUS_DESCRIPTIONS.confirmed;
    order.timeline = buildTimeline("confirmed", order.timeline);
  } else if (outcome === "failure") {
    paymentStatus = "failed";
    orderPaymentStatus = "failed";
    failureReason = "Simulated gateway decline for testing";
    order.status = "pending";
    order.statusText = "Payment Failed — Awaiting Retry";
  } else {
    paymentStatus = "success";
    orderPaymentStatus = "paid";
    order.status = "confirmed";
    order.statusText = STATUS_DESCRIPTIONS.confirmed;
    order.timeline = buildTimeline("confirmed", order.timeline);
  }

  const payment = await Payment.create({
    order: order._id,
    orderId: order.orderId,
    user: order.user,
    method: normalizedMethod,
    methodLabel: METHOD_LABELS[normalizedMethod] || METHOD_LABELS.upi,
    amountPaise: order.summary.totalPaise,
    currency: "INR",
    status: paymentStatus,
    transactionRef: txRef,
    failureReason,
    gatewayResponse: {
      simulated: true,
      outcome,
      processedAt: new Date().toISOString()
    }
  });

  order.paymentMethod = payment.methodLabel;
  order.paymentStatus = orderPaymentStatus;
  order.paymentRef = payment.transactionRef;
  await order.save();

  res.status(outcome === "failure" ? 402 : 200).json({
    success: outcome !== "failure",
    message:
      outcome === "failure"
        ? "Simulated payment declined. You may retry payment."
        : normalizedMethod === "cod"
          ? "Cash on Delivery confirmed."
          : "Simulated payment completed successfully.",
    payment: payment.toJSON(),
    order: order.toJSON()
  });
});

const getPaymentById = asyncHandler(async (req, res) => {
  const clean = String(req.params.id).trim();
  let payment = null;

  if (mongoose.Types.ObjectId.isValid(clean)) {
    payment = await Payment.findById(clean);
  }
  if (!payment) {
    payment = await Payment.findOne({
      $or: [{ transactionRef: clean }, { orderId: clean.toUpperCase() }]
    }).sort({ createdAt: -1 });
  }

  if (!payment) {
    throw new ApiError(404, "Payment record not found.");
  }

  if (!payment.user.equals(req.user._id) && req.user.role !== "admin") {
    throw new ApiError(403, "Not authorized to view this payment record.");
  }

  res.status(200).json({
    success: true,
    payment: payment.toJSON()
  });
});

module.exports = {
  simulatePayment,
  getPaymentById
};
