const express = require("express");
const paymentController = require("../controllers/paymentController");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validateMiddleware");
const { simulatePaymentValidator } = require("../validators/paymentValidators");

const router = express.Router();

router.use(protect);

router.post("/simulate", simulatePaymentValidator, validateRequest, paymentController.simulatePayment);
router.get("/:id", paymentController.getPaymentById);

module.exports = router;
