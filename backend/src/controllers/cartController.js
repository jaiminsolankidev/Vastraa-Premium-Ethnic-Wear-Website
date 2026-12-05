const asyncHandler = require("../utils/asyncHandler");
const {
  getOrCreateCart,
  formatCartResponse,
  addItemToCart,
  updateCartItemQuantity,
  removeCartItem,
  clearUserCart,
  applyCartPromo,
  mergeGuestCartIntoUserCart
} = require("../services/cartService");

const getCart = asyncHandler(async (req, res) => {
  const cartDoc = await getOrCreateCart(req.user._id);
  const cart = await formatCartResponse(cartDoc);
  res.status(200).json({
    success: true,
    cart
  });
});

const addToCart = asyncHandler(async (req, res) => {
  const cart = await addItemToCart(req.user._id, req.body);
  res.status(200).json({
    success: true,
    message: "Item added to shopping bag.",
    cart
  });
});

const updateCartItem = asyncHandler(async (req, res) => {
  const cart = await updateCartItemQuantity(req.user._id, req.params.itemId, req.body.quantity);
  res.status(200).json({
    success: true,
    message: "Shopping bag updated.",
    cart
  });
});

const removeCartItemHandler = asyncHandler(async (req, res) => {
  const cart = await removeCartItem(req.user._id, req.params.itemId);
  res.status(200).json({
    success: true,
    message: "Item removed from shopping bag.",
    cart
  });
});

const clearCart = asyncHandler(async (req, res) => {
  const cart = await clearUserCart(req.user._id);
  res.status(200).json({
    success: true,
    message: "Shopping bag cleared.",
    cart
  });
});

const applyPromo = asyncHandler(async (req, res) => {
  const cart = await applyCartPromo(req.user._id, req.body.code || null);
  res.status(200).json({
    success: true,
    message: req.body.code ? `Promo code ${String(req.body.code).trim().toUpperCase()} applied!` : "Promo code removed.",
    cart
  });
});

const mergeCart = asyncHandler(async (req, res) => {
  const { items = [], promoCode = null } = req.body;
  const cart = await mergeGuestCartIntoUserCart(req.user._id, items, promoCode);
  res.status(200).json({
    success: true,
    message: "Guest bag merged with your account.",
    cart
  });
});

module.exports = {
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem: removeCartItemHandler,
  clearCart,
  applyPromo,
  mergeCart
};
