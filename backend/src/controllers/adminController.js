const Product = require("../models/Product");
const User = require("../models/User");
const Order = require("../models/Order");
const asyncHandler = require("../utils/asyncHandler");
const { formatPrice } = require("../services/pricingService");

const getDashboardStats = asyncHandler(async (_req, res) => {
  const [products, totalCustomers, totalAdmins, orders] = await Promise.all([
    Product.find({ isActive: true }),
    User.countDocuments({ role: "customer" }),
    User.countDocuments({ role: "admin" }),
    Order.find().sort({ createdAt: -1 })
  ]);

  let stockValuationPaise = 0;
  let totalUnits = 0;
  let lowStockCount = 0;
  const categoryBreakdown = { women: 0, men: 0, kids: 0 };

  for (const p of products) {
    const qty = p.stockQuantity ?? 0;
    totalUnits += qty;
    stockValuationPaise += p.pricePaise * qty;
    if (qty < 3) lowStockCount++;
    if (categoryBreakdown[p.category] !== undefined) {
      categoryBreakdown[p.category]++;
    }
  }

  const activeOrders = orders.filter((o) => o.status !== "cancelled");
  const totalRevenuePaise = activeOrders.reduce(
    (sum, o) => sum + (o.summary?.totalPaise || 0),
    0
  );

  const lowStockProducts = products
    .filter((p) => p.stockQuantity <= 3)
    .map((p) => p.toJSON());

  res.status(200).json({
    success: true,
    stats: {
      totalProducts: products.length,
      totalCustomers,
      totalUsers: totalCustomers + totalAdmins,
      totalOrders: orders.length,
      totalRevenuePaise,
      formattedTotalRevenue: formatPrice(totalRevenuePaise),
      stockValuationPaise,
      formattedStockValuation: formatPrice(stockValuationPaise),
      totalUnits,
      lowStockCount,
      categoryBreakdown
    },
    recentOrders: orders.slice(0, 8).map((o) => o.toJSON()),
    lowStockProducts
  });
});

const getUsers = asyncHandler(async (_req, res) => {
  const [users, orderAgg] = await Promise.all([
    User.find().sort({ createdAt: -1 }),
    Order.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: "$user",
          orderCount: { $sum: 1 },
          totalSpentPaise: { $sum: "$summary.totalPaise" }
        }
      }
    ])
  ]);

  const aggMap = new Map(orderAgg.map((entry) => [entry._id.toString(), entry]));

  const formattedUsers = users.map((u) => {
    const json = u.toJSON();
    const metrics = aggMap.get(u._id.toString()) || { orderCount: 0, totalSpentPaise: 0 };
    return {
      ...json,
      orderCount: metrics.orderCount,
      totalSpentPaise: metrics.totalSpentPaise,
      formattedTotalSpent: formatPrice(metrics.totalSpentPaise)
    };
  });

  res.status(200).json({
    success: true,
    users: formattedUsers
  });
});

const getLowStockProducts = asyncHandler(async (req, res) => {
  const threshold = Math.max(0, parseInt(req.query.threshold, 10) || 3);
  const products = await Product.find({
    isActive: true,
    stockQuantity: { $lte: threshold }
  }).sort({ stockQuantity: 1 });

  res.status(200).json({
    success: true,
    threshold,
    products: products.map((p) => p.toJSON())
  });
});

const restockLowStock = asyncHandler(async (_req, res) => {
  const result = await Product.updateMany(
    { isActive: true, stockQuantity: { $lt: 3 } },
    { $set: { stockQuantity: 10, availability: "in_stock" } }
  );

  res.status(200).json({
    success: true,
    modifiedCount: result.modifiedCount,
    message:
      result.modifiedCount > 0
        ? `Replenished ${result.modifiedCount} low-stock ensemble(s) to 10 units.`
        : "All inventory items already have healthy stock (>= 3 units)."
  });
});

module.exports = {
  getDashboardStats,
  getUsers,
  getLowStockProducts,
  restockLowStock
};
