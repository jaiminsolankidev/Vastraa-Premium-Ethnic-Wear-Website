const express = require("express");
const productController = require("../controllers/productController");
const { protect, requireAdmin } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validateMiddleware");
const {
  createProductValidator,
  updateProductValidator
} = require("../validators/productValidators");

const router = express.Router();

router.get("/", productController.getProducts);
router.get("/categories", productController.getCategories);
router.get("/:id", productController.getProductById);

router.post("/", protect, requireAdmin, createProductValidator, validateRequest, productController.createProduct);
router.put("/:id", protect, requireAdmin, updateProductValidator, validateRequest, productController.updateProduct);
router.delete("/:id", protect, requireAdmin, productController.deleteProduct);

module.exports = router;
