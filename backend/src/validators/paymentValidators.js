const { body } = require("express-validator");

const simulatePaymentValidator = [
  body("orderId")
    .trim()
    .notEmpty()
    .withMessage("orderId is required"),
  body("method")
    .optional()
    .trim()
    .toLowerCase()
    .isIn(["cod", "upi", "card", "netbanking"])
    .withMessage("method must be cod, upi, card, or netbanking"),
  body("outcome")
    .optional()
    .trim()
    .toLowerCase()
    .isIn(["success", "failure"])
    .withMessage("outcome must be success or failure")
];

module.exports = {
  simulatePaymentValidator
};
