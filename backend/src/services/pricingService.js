const FREE_SHIPPING_THRESHOLD_PAISE = 299900; // ₹2,999
const STANDARD_SHIPPING_PAISE = 19900; // ₹199
const EXPEDITED_SHIPPING_PAISE = 35000; // ₹350

const PROMO_CODES = {
  VASTRAA10: { code: "VASTRAA10", discountPercent: 10, flatDiscountPaise: 0 },
  FESTIVE500: { code: "FESTIVE500", discountPercent: 0, flatDiscountPaise: 50000 }
};

function formatPrice(pricePaise) {
  if (typeof pricePaise !== "number" || Number.isNaN(pricePaise)) return "₹0";
  const rupees = Math.round(pricePaise / 100);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(rupees);
}

function resolvePromoCode(code) {
  if (!code || typeof code !== "string") return null;
  const normalized = code.trim().toUpperCase();
  return PROMO_CODES[normalized] ? { ...PROMO_CODES[normalized] } : null;
}

function calculateOrderSummary(items = [], promoCodeInput = null, shippingMethod = "standard") {
  const subtotalPaise = items.reduce((acc, item) => {
    const unit = Number(item.pricePaise) || 0;
    const qty = Number(item.quantity) || 0;
    return acc + unit * qty;
  }, 0);

  let activePromo = null;
  if (promoCodeInput && typeof promoCodeInput === "string") {
    activePromo = resolvePromoCode(promoCodeInput);
  } else if (promoCodeInput && typeof promoCodeInput === "object" && promoCodeInput.code) {
    activePromo = resolvePromoCode(promoCodeInput.code) || promoCodeInput;
  }

  let discountPaise = 0;
  if (activePromo && subtotalPaise > 0) {
    if (activePromo.discountPercent > 0) {
      discountPaise = Math.round((subtotalPaise * activePromo.discountPercent) / 100);
    } else if (activePromo.flatDiscountPaise > 0) {
      discountPaise = Math.min(activePromo.flatDiscountPaise, subtotalPaise);
    }
  }

  const netSubtotalPaise = Math.max(0, subtotalPaise - discountPaise);

  let shippingPaise = 0;
  if (items.length > 0) {
    if (shippingMethod === "expedited") {
      shippingPaise = EXPEDITED_SHIPPING_PAISE;
    } else {
      shippingPaise = netSubtotalPaise >= FREE_SHIPPING_THRESHOLD_PAISE ? 0 : STANDARD_SHIPPING_PAISE;
    }
  }

  const totalPaise = netSubtotalPaise + shippingPaise;
  const gstPaise = Math.round(netSubtotalPaise - netSubtotalPaise / 1.12);

  return {
    subtotalPaise,
    discountPaise,
    shippingPaise,
    gstPaise,
    totalPaise,
    promo: activePromo,
    promoCode: activePromo ? activePromo.code : null,
    isFreeShipping: shippingPaise === 0 && items.length > 0,
    freeShippingThresholdRemainingPaise: Math.max(0, FREE_SHIPPING_THRESHOLD_PAISE - netSubtotalPaise),
    formattedSubtotal: formatPrice(subtotalPaise),
    formattedDiscount: formatPrice(discountPaise),
    formattedShipping: shippingPaise === 0 ? "FREE" : formatPrice(shippingPaise),
    formattedGst: formatPrice(gstPaise),
    formattedTotal: formatPrice(totalPaise)
  };
}

module.exports = {
  FREE_SHIPPING_THRESHOLD_PAISE,
  STANDARD_SHIPPING_PAISE,
  EXPEDITED_SHIPPING_PAISE,
  PROMO_CODES,
  formatPrice,
  resolvePromoCode,
  calculateOrderSummary
};
