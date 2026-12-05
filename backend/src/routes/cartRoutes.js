const express = require("express");
const cartController = require("../controllers/cartController");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validateMiddleware");
const {
  addCartItemValidator,
  updateCartItemValidator
} = require("../validators/cartValidators");

const router = express.Router();

router.use(protect);

router.get("/", cartController.getCart);
router.post("/", addCartItemValidator, validateRequest, cartController.addToCart);
router.post("/promo", cartController.applyPromo);
router.post("/merge", cartController.mergeCart);
router.put("/:itemId", updateCartItemValidator, validateRequest, cartController.updateCartItem);
router.delete("/:itemId", cartController.removeCartItem);
router.delete("/", cartController.clearCart);

module.exports = router;
