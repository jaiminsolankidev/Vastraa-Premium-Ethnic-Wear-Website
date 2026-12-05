const { body } = require("express-validator");

const registerValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Name must be between 2 and 100 characters"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email address is required")
    .isEmail()
    .withMessage("Please enter a valid email address")
    .normalizeEmail(),
  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters"),
  body("phone")
    .optional({ values: "falsy" })
    .trim()
    .custom((val) => /^(\+91[\s\-]?)?[6789]\d{9}$/.test(val.replace(/[\s\-]/g, "")))
    .withMessage("Please enter a valid 10-digit Indian mobile number")
];

const loginValidator = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email address is required")
    .isEmail()
    .withMessage("Please enter a valid email address")
    .normalizeEmail(),
  body("password")
    .notEmpty()
    .withMessage("Password is required")
];

const updateProfileValidator = [
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Name must be between 2 and 100 characters"),
  body("phone")
    .optional({ values: "falsy" })
    .trim()
    .custom((val) => /^(\+91[\s\-]?)?[6789]\d{9}$/.test(val.replace(/[\s\-]/g, "")))
    .withMessage("Please enter a valid 10-digit Indian mobile number"),
  body("address.postalCode")
    .optional({ values: "falsy" })
    .trim()
    .matches(/^[1-9][0-9]{5}$/)
    .withMessage("Please enter a valid 6-digit Indian PIN code")
];

const changePasswordValidator = [
  body("currentPassword")
    .notEmpty()
    .withMessage("Current password is required"),
  body("newPassword")
    .notEmpty()
    .withMessage("New password is required")
    .isLength({ min: 6 })
    .withMessage("New password must be at least 6 characters")
];

module.exports = {
  registerValidator,
  loginValidator,
  updateProfileValidator,
  changePasswordValidator
};
