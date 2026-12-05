const { body } = require("express-validator");

const addCartItemValidator = [
  body("productId")
    .trim()
    .notEmpty()
    .withMessage("productId is required"),
  body("quantity")
    .optional()
    .isInt({ min: 1, max: 99 })
    .withMessage("quantity must be an integer between 1 and 99"),
  body("size")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("size cannot be empty")
];

const updateCartItemValidator = [
  body("quantity")
    .isInt({ min: 0, max: 99 })
    .withMessage("quantity must be an integer between 0 and 99")
];

module.exports = {
  addCartItemValidator,
  updateCartItemValidator
};
