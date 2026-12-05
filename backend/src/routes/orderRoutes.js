const express = require("express");
const orderController = require("../controllers/orderController");
const { protect, optionalAuth, requireAdmin } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validateMiddleware");
const {
  checkoutValidator,
  updateOrderStatusValidator
} = require("../validators/orderValidators");

const router = express.Router();

// Public / optional-auth milestone tracking endpoint
router.get("/track/:orderId", optionalAuth, orderController.trackOrderPublic);

// Admin order routes (must precede /:id)
router.get("/admin/all", protect, requireAdmin, orderController.adminGetAllOrders);
router.put("/admin/:id/status", protect, requireAdmin, updateOrderStatusValidator, validateRequest, orderController.adminUpdateOrderStatus);

// Protected customer order routes
router.post("/checkout", protect, checkoutValidator, validateRequest, orderController.checkout);
router.get("/", protect, orderController.getMyOrders);
router.get("/:id", protect, orderController.getOrderById);
router.put("/:id/cancel", protect, orderController.cancelOrder);

module.exports = router;
