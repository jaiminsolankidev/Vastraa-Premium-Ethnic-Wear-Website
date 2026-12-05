const mongoose = require("mongoose");
const Order = require("../models/Order");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { escapeRegex } = require("../utils/sanitize");
const {
  STATUS_DESCRIPTIONS,
  normalizeStatus,
  buildTimeline,
  createCheckoutOrder,
  cancelUserOrder
} = require("../services/orderService");

async function findOrderByIdentifier(identifier) {
  if (!identifier) return null;
  const clean = String(identifier).trim();
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const byMongoId = await Order.findById(clean);
    if (byMongoId) return byMongoId;
  }
  return Order.findOne({ orderId: clean.toUpperCase() });
}

const checkout = asyncHandler(async (req, res) => {
  const { order, payment } = await createCheckoutOrder({
    user: req.user,
    payload: req.body
  });

  res.status(201).json({
    success: true,
    message: `Order ${order.orderId} placed successfully.`,
    order: order.toJSON(),
    payment: payment.toJSON()
  });
});

const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.status(200).json({
    success: true,
    orders: orders.map((o) => o.toJSON())
  });
});

const getOrderById = asyncHandler(async (req, res) => {
  const order = await findOrderByIdentifier(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  const isOwner = order.user.equals(req.user._id);
  const isAdmin = req.user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, "You are not authorized to view this order.");
  }

  res.status(200).json({
    success: true,
    order: order.toJSON()
  });
});

const trackOrderPublic = asyncHandler(async (req, res) => {
  const order = await findOrderByIdentifier(req.params.orderId);
  if (!order) {
    throw new ApiError(404, "No order found matching that order number.");
  }

  const isPrivileged =
    req.user && (order.user.equals(req.user._id) || req.user.role === "admin");

  if (isPrivileged) {
    return res.status(200).json({
      success: true,
      order: order.toJSON()
    });
  }

  // Return non-sensitive courier milestone snapshot for public order tracking lookup
  res.status(200).json({
    success: true,
    order: {
      orderId: order.orderId,
      customer: {
        fullName: order.customer.fullName,
        city: order.customer.city,
        state: order.customer.state
      },
      summary: {
        formattedTotal: order.summary.formattedTotal,
        totalPaise: order.summary.totalPaise
      },
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      status: order.status,
      statusText: order.statusText,
      timeline: order.timeline,
      estimatedDelivery: order.estimatedDelivery,
      trackingNumber: order.trackingNumber,
      createdAt: order.createdAt
    }
  });
});

const cancelOrder = asyncHandler(async (req, res) => {
  const order = await findOrderByIdentifier(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  const isOwner = order.user.equals(req.user._id);
  const isAdmin = req.user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, "You are not authorized to cancel this order.");
  }

  const cancelled = await cancelUserOrder(order, req.body.reason || "Cancelled by customer");

  res.status(200).json({
    success: true,
    message: `Order ${cancelled.orderId} has been cancelled and stock restored.`,
    order: cancelled.toJSON()
  });
});

const adminGetAllOrders = asyncHandler(async (req, res) => {
  const { status, q, search } = req.query;
  const query = {};

  if (status && status !== "all") {
    const normalized = normalizeStatus(status);
    if (normalized) query.status = normalized;
  }

  const term = (q || search || "").trim();
  if (term) {
    const regex = new RegExp(escapeRegex(term), "i");
    query.$or = [
      { orderId: regex },
      { "customer.fullName": regex },
      { "customer.email": regex },
      { "customer.city": regex },
      { trackingNumber: regex }
    ];
  }

  const orders = await Order.find(query).sort({ createdAt: -1 });
  res.status(200).json({
    success: true,
    orders: orders.map((o) => o.toJSON())
  });
});

const adminUpdateOrderStatus = asyncHandler(async (req, res) => {
  const order = await findOrderByIdentifier(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  const normalized = normalizeStatus(req.body.status);
  if (!normalized) {
    throw new ApiError(400, "Invalid order status.");
  }

  if (normalized === "cancelled" && order.status !== "cancelled") {
    const cancelled = await cancelUserOrder(order, req.body.reason || "Cancelled by administrator");
    return res.status(200).json({
      success: true,
      message: `Order ${cancelled.orderId} cancelled.`,
      order: cancelled.toJSON()
    });
  }

  order.status = normalized;
  order.statusText = STATUS_DESCRIPTIONS[normalized];
  order.timeline = buildTimeline(normalized, order.timeline);
  await order.save();

  res.status(200).json({
    success: true,
    message: `Order ${order.orderId} updated to ${normalized}.`,
    order: order.toJSON()
  });
});

module.exports = {
  checkout,
  getMyOrders,
  getOrderById,
  trackOrderPublic,
  cancelOrder,
  adminGetAllOrders,
  adminUpdateOrderStatus
};
