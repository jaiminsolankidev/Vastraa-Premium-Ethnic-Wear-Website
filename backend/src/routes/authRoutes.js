const express = require("express");
const authController = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validateMiddleware");
const { authLimiter } = require("../middleware/rateLimitMiddleware");
const {
  registerValidator,
  loginValidator,
  updateProfileValidator,
  changePasswordValidator
} = require("../validators/authValidators");

const router = express.Router();

router.post("/register", authLimiter, registerValidator, validateRequest, authController.register);
router.post("/login", authLimiter, loginValidator, validateRequest, authController.login);
router.post("/logout", authController.logout);
router.get("/me", protect, authController.getMe);
router.put("/profile", protect, updateProfileValidator, validateRequest, authController.updateProfile);
router.put("/change-password", protect, changePasswordValidator, validateRequest, authController.changePassword);

module.exports = router;
