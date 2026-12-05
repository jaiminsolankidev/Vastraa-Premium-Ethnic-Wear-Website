const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true
    },
    productId: { type: String, required: true },
    slug: { type: String, default: "" },
    name: { type: String, required: true },
    image: { type: String, default: "" },
    size: { type: String, required: true },
    color: { type: String, default: "" },
    quantity: { type: Number, required: true, min: 1 },
    pricePaise: { type: Number, required: true, min: 0 },
    lineTotalPaise: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const timelineStepSchema = new mongoose.Schema(
  {
    step: { type: String, required: true },
    date: { type: String, required: true },
    completed: { type: Boolean, default: false }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    customer: {
      fullName: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true, lowercase: true },
      phone: { type: String, required: true, trim: true },
      address: { type: String, required: true, trim: true },
      apartment: { type: String, trim: true, default: "" },
      city: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true },
      postalCode: {
        type: String,
        required: true,
        trim: true,
        match: [/^[1-9][0-9]{5}$/, "Please enter a valid 6-digit Indian PIN code"]
      },
      country: { type: String, default: "India" }
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: [(arr) => arr.length > 0, "Order must contain at least one item"]
    },
    summary: {
      subtotalPaise: { type: Number, required: true, min: 0 },
      discountPaise: { type: Number, default: 0, min: 0 },
      shippingPaise: { type: Number, default: 0, min: 0 },
      gstPaise: { type: Number, default: 0, min: 0 },
      totalPaise: { type: Number, required: true, min: 0 },
      promoCode: { type: String, default: null },
      formattedSubtotal: { type: String, default: "₹0" },
      formattedDiscount: { type: String, default: "₹0" },
      formattedShipping: { type: String, default: "FREE" },
      formattedGst: { type: String, default: "₹0" },
      formattedTotal: { type: String, required: true }
    },
    shippingMethod: {
      type: String,
      enum: ["standard", "expedited"],
      default: "standard"
    },
    paymentMethod: {
      type: String,
      required: true,
      default: "Cash on Delivery"
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded", "cod_pending"],
      default: "pending",
      index: true
    },
    paymentRef: {
      type: String,
      default: null
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"],
      default: "confirmed",
      index: true
    },
    statusText: {
      type: String,
      default: "Order Confirmed & Preparing for Atelier Handcrafting"
    },
    timeline: {
      type: [timelineStepSchema],
      default: []
    },
    estimatedDelivery: {
      type: String,
      default: "3–5 Business Days"
    },
    trackingNumber: {
      type: String,
      default: ""
    },
    cancellationReason: {
      type: String,
      default: ""
    },
    cancelledAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      }
    }
  }
);

module.exports = mongoose.model("Order", orderSchema);
