const express = require("express");
const adminController = require("../controllers/adminController");
const { protect, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect, requireAdmin);

router.get("/dashboard", adminController.getDashboardStats);
router.get("/users", adminController.getUsers);
router.get("/products/low-stock", adminController.getLowStockProducts);
router.post("/products/restock-low", adminController.restockLowStock);

module.exports = router;
