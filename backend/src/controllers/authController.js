const User = require("../models/User");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { signToken } = require("../middleware/authMiddleware");

const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, address } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, "An account with this email already exists.");
  }

  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password,
    phone: phone || "",
    address: address || {},
    role: "customer"
  });

  const token = signToken(user);

  res.status(201).json({
    success: true,
    message: "Welcome to Vastraa. Your account has been created.",
    token,
    user: user.toJSON()
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() }).select("+password");
  if (!user) {
    throw new ApiError(401, "Invalid email or password.");
  }

  if (!user.isActive) {
    throw new ApiError(403, "This account has been deactivated. Contact concierge support.");
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, "Invalid email or password.");
  }

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user);

  res.status(200).json({
    success: true,
    message: "Signed in successfully.",
    token,
    user: user.toJSON()
  });
});

const logout = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Signed out successfully."
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user.toJSON()
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, address } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (address && typeof address === "object") {
    user.address = {
      street: address.street ?? user.address?.street ?? "",
      apartment: address.apartment ?? user.address?.apartment ?? "",
      city: address.city ?? user.address?.city ?? "",
      state: address.state ?? user.address?.state ?? "",
      postalCode: address.postalCode ?? user.address?.postalCode ?? "",
      country: address.country || "India"
    };
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: "Profile updated successfully.",
    user: user.toJSON()
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select("+password");
  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(400, "Current password is incorrect.");
  }

  user.password = newPassword;
  await user.save();

  const token = signToken(user);

  res.status(200).json({
    success: true,
    message: "Password updated successfully.",
    token
  });
});

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  changePassword
};
