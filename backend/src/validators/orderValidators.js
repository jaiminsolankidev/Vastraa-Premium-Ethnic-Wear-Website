const { body } = require("express-validator");

const checkoutValidator = [
  body("customer.fullName")
    .trim()
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 3 })
    .withMessage("Full name must be at least 3 characters"),
  body("customer.email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Valid email address is required"),
  body("customer.phone")
    .trim()
    .notEmpty()
    .withMessage("Phone number is required")
    .custom((val) => /^(\+91[\s\-]?)?[6789]\d{9}$/.test(val.replace(/[\s\-]/g, "")))
    .withMessage("Please enter a valid 10-digit Indian phone number"),
  body("customer.address")
    .trim()
    .notEmpty()
    .withMessage("Street address is required")
    .isLength({ min: 5 })
    .withMessage("Address must be at least 5 characters"),
  body("customer.city")
    .trim()
    .notEmpty()
    .withMessage("City is required"),
  body("customer.state")
    .trim()
    .notEmpty()
    .withMessage("State is required"),
  body("customer.postalCode")
    .trim()
    .notEmpty()
    .withMessage("PIN code is required")
    .matches(/^[1-9][0-9]{5}$/)
    .withMessage("Please enter a valid 6-digit Indian PIN code"),
  body("shippingMethod")
    .optional()
    .isIn(["standard", "expedited"])
    .withMessage("Invalid shipping method"),
  body("paymentMethod")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Payment method is required")
];

const updateOrderStatusValidator = [
  body("status")
    .trim()
    .notEmpty()
    .withMessage("Order status is required")
    .toLowerCase()
    .isIn([
      "pending",
      "confirmed",
      "processing",
      "shipped",
      "delivered",
      "cancelled",
      "quality_checked",
      "dispatched",
      "out_for_delivery"
    ])
    .withMessage("Invalid order status")
];

module.exports = {
  checkoutValidator,
  updateOrderStatusValidator
};
