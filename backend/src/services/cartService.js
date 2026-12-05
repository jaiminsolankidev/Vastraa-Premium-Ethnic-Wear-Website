const mongoose = require("mongoose");
const Product = require("../models/Product");
const Cart = require("../models/Cart");
const ApiError = require("../utils/ApiError");
const { calculateOrderSummary, resolvePromoCode } = require("./pricingService");

async function findProductByIdentifier(identifier) {
  if (!identifier) return null;
  const clean = String(identifier).trim();

  if (mongoose.Types.ObjectId.isValid(clean)) {
    const byId = await Product.findOne({ _id: clean, isActive: true });
    if (byId) return byId;
  }

  return Product.findOne({
    isActive: true,
    $or: [{ sku: clean }, { slug: clean.toLowerCase() }]
  });
}

async function getOrCreateCart(userId) {
  let cart = await Cart.findOne({ user: userId });
  if (!cart) {
    cart = await Cart.create({ user: userId, items: [], promoCode: null });
  }
  return cart;
}

async function formatCartResponse(cartDoc) {
  const populated = await cartDoc.populate("items.product");
  const validItems = [];
  let changed = false;

  for (const item of populated.items) {
    if (!item.product || !item.product.isActive) {
      changed = true;
      continue;
    }
    const product = item.product;
    // Sync authoritative unit price from DB product
    if (item.pricePaise !== product.pricePaise) {
      item.pricePaise = product.pricePaise;
      changed = true;
    }
    validItems.push({
      id: item._id.toString(),
      _id: item._id.toString(),
      productMongoId: product._id.toString(),
      productId: product.sku,
      slug: product.slug,
      name: product.name,
      image: product.image,
      fallbackImage: product.fallbackImage,
      size: item.size,
      color: item.color,
      quantity: item.quantity,
      pricePaise: product.pricePaise,
      stockQuantity: product.stockQuantity,
      availability: product.availability,
      lineTotalPaise: product.pricePaise * item.quantity
    });
  }

  if (changed) {
    cartDoc.items = populated.items.filter((i) => i.product && i.product.isActive);
    await cartDoc.save();
  }

  const summary = calculateOrderSummary(validItems, cartDoc.promoCode);
  const itemCount = validItems.reduce((sum, i) => sum + i.quantity, 0);

  return {
    id: cartDoc._id.toString(),
    userId: cartDoc.user.toString(),
    items: validItems,
    itemCount,
    promoCode: cartDoc.promoCode ? cartDoc.promoCode.code : null,
    summary
  };
}

async function addItemToCart(userId, { productId, size, color, quantity = 1 }) {
  const product = await findProductByIdentifier(productId);
  if (!product) {
    throw new ApiError(404, "Product not found in catalogue.");
  }

  if (product.stockQuantity <= 0 || product.availability === "out_of_stock") {
    throw new ApiError(400, `"${product.name}" is currently out of stock.`);
  }

  const chosenSize = (size || product.availableSizes?.[0] || "Free Size").trim();
  const chosenColor = (color || product.availableColors?.[0]?.name || "").trim();
  const qty = parseInt(quantity, 10) || 1;
  if (qty < 1) {
    throw new ApiError(400, "Quantity must be at least 1.");
  }

  const cart = await getOrCreateCart(userId);
  const existingIdx = cart.items.findIndex(
    (item) =>
      (item.product.equals(product._id) || item.productId === product.sku) &&
      item.size === chosenSize &&
      item.color === chosenColor
  );

  if (existingIdx > -1) {
    const newQty = cart.items[existingIdx].quantity + qty;
    if (newQty > product.stockQuantity) {
      throw new ApiError(
        400,
        `Cannot add more. Maximum available stock for "${product.name}" is ${product.stockQuantity}.`
      );
    }
    cart.items[existingIdx].quantity = newQty;
    cart.items[existingIdx].pricePaise = product.pricePaise;
  } else {
    if (qty > product.stockQuantity) {
      throw new ApiError(
        400,
        `Only ${product.stockQuantity} unit(s) available for "${product.name}".`
      );
    }
    cart.items.push({
      product: product._id,
      productId: product.sku,
      slug: product.slug,
      name: product.name,
      image: product.image,
      size: chosenSize,
      color: chosenColor,
      quantity: qty,
      pricePaise: product.pricePaise
    });
  }

  await cart.save();
  return formatCartResponse(cart);
}

async function updateCartItemQuantity(userId, itemId, quantity) {
  const qty = parseInt(quantity, 10);
  if (Number.isNaN(qty)) {
    throw new ApiError(400, "Valid quantity integer is required.");
  }

  const cart = await getOrCreateCart(userId);
  const item = cart.items.id(itemId) || cart.items.find((i) => i.productId === itemId);
  if (!item) {
    throw new ApiError(404, "Cart item not found.");
  }

  if (qty <= 0) {
    cart.items.pull(item._id);
    await cart.save();
    return formatCartResponse(cart);
  }

  const product = await Product.findById(item.product);
  if (!product || !product.isActive) {
    cart.items.pull(item._id);
    await cart.save();
    throw new ApiError(404, "Product is no longer available.");
  }

  if (qty > product.stockQuantity) {
    throw new ApiError(
      400,
      `Maximum available stock for "${product.name}" is ${product.stockQuantity}.`
    );
  }

  item.quantity = qty;
  item.pricePaise = product.pricePaise;
  await cart.save();
  return formatCartResponse(cart);
}

async function removeCartItem(userId, itemId) {
  const cart = await getOrCreateCart(userId);
  const item = cart.items.id(itemId) || cart.items.find((i) => i.productId === itemId);
  if (!item) {
    throw new ApiError(404, "Cart item not found.");
  }
  cart.items.pull(item._id);
  await cart.save();
  return formatCartResponse(cart);
}

async function clearUserCart(userId) {
  const cart = await getOrCreateCart(userId);
  cart.items = [];
  cart.promoCode = null;
  await cart.save();
  return formatCartResponse(cart);
}

async function applyCartPromo(userId, code) {
  const cart = await getOrCreateCart(userId);
  if (!code) {
    cart.promoCode = null;
    await cart.save();
    return formatCartResponse(cart);
  }
  const promo = resolvePromoCode(code);
  if (!promo) {
    throw new ApiError(400, "Invalid or expired promo code.");
  }
  cart.promoCode = promo;
  await cart.save();
  return formatCartResponse(cart);
}

async function mergeGuestCartIntoUserCart(userId, guestItems = [], guestPromoCode = null) {
  const cart = await getOrCreateCart(userId);

  if (Array.isArray(guestItems)) {
    for (const guestItem of guestItems) {
      if (!guestItem || !guestItem.productId) continue;
      const product = await findProductByIdentifier(guestItem.productId);
      if (!product || !product.isActive || product.stockQuantity <= 0) continue;

      const size = (guestItem.size || product.availableSizes?.[0] || "Free Size").trim();
      const color = (guestItem.color || product.availableColors?.[0]?.name || "").trim();
      const requestedQty = Math.max(1, parseInt(guestItem.quantity, 10) || 1);

      const existingIdx = cart.items.findIndex(
        (i) =>
          (i.product.equals(product._id) || i.productId === product.sku) &&
          i.size === size &&
          i.color === color
      );

      if (existingIdx > -1) {
        const mergedQty = Math.min(product.stockQuantity, cart.items[existingIdx].quantity + requestedQty);
        cart.items[existingIdx].quantity = mergedQty;
        cart.items[existingIdx].pricePaise = product.pricePaise;
      } else {
        cart.items.push({
          product: product._id,
          productId: product.sku,
          slug: product.slug,
          name: product.name,
          image: product.image,
          size,
          color,
          quantity: Math.min(product.stockQuantity, requestedQty),
          pricePaise: product.pricePaise
        });
      }
    }
  }

  if (guestPromoCode && !cart.promoCode) {
    const promo = resolvePromoCode(guestPromoCode);
    if (promo) cart.promoCode = promo;
  }

  await cart.save();
  return formatCartResponse(cart);
}

module.exports = {
  findProductByIdentifier,
  getOrCreateCart,
  formatCartResponse,
  addItemToCart,
  updateCartItemQuantity,
  removeCartItem,
  clearUserCart,
  applyCartPromo,
  mergeGuestCartIntoUserCart
};
