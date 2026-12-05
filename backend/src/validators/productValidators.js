const { body } = require("express-validator");

const createProductValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Product name is required")
    .isLength({ max: 180 })
    .withMessage("Product name cannot exceed 180 characters"),
  body("category")
    .trim()
    .toLowerCase()
    .isIn(["women", "men", "kids"])
    .withMessage("Category must be women, men, or kids"),
  body("subcategory")
    .trim()
    .notEmpty()
    .withMessage("Subcategory is required"),
  body("description")
    .trim()
    .notEmpty()
    .withMessage("Product description is required"),
  body("pricePaise")
    .isInt({ min: 100 })
    .withMessage("pricePaise must be an integer >= 100"),
  body("compareAtPricePaise")
    .optional({ nullable: true })
    .isInt({ min: 0 })
    .withMessage("compareAtPricePaise must be a non-negative integer"),
  body("stockQuantity")
    .optional()
    .isInt({ min: 0 })
    .withMessage("stockQuantity must be a non-negative integer"),
  body("image")
    .trim()
    .notEmpty()
    .withMessage("Primary image URL is required"),
  body("material")
    .trim()
    .notEmpty()
    .withMessage("Material / fabric provenance is required")
];

const updateProductValidator = [
  body("name")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Product name cannot be empty"),
  body("category")
    .optional()
    .trim()
    .toLowerCase()
    .isIn(["women", "men", "kids"])
    .withMessage("Category must be women, men, or kids"),
  body("pricePaise")
    .optional()
    .isInt({ min: 100 })
    .withMessage("pricePaise must be an integer >= 100"),
  body("compareAtPricePaise")
    .optional({ nullable: true })
    .isInt({ min: 0 })
    .withMessage("compareAtPricePaise must be a non-negative integer"),
  body("stockQuantity")
    .optional()
    .isInt({ min: 0 })
    .withMessage("stockQuantity must be a non-negative integer"),
  body("availability")
    .optional()
    .isIn(["in_stock", "low_stock", "out_of_stock"])
    .withMessage("Invalid availability status")
];

module.exports = {
  createProductValidator,
  updateProductValidator
};
