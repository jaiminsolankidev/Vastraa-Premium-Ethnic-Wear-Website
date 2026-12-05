const mongoose = require("mongoose");

const cartItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true
    },
    productId: {
      type: String,
      required: true
    },
    slug: {
      type: String,
      default: ""
    },
    name: {
      type: String,
      required: true
    },
    image: {
      type: String,
      default: "assets/images/products/fallback-women.svg"
    },
    size: {
      type: String,
      required: true
    },
    color: {
      type: String,
      default: ""
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, "Quantity must be at least 1"]
    },
    pricePaise: {
      type: Number,
      required: true,
      min: [0, "Price cannot be negative"]
    }
  },
  { timestamps: true }
);

const promoSchema = new mongoose.Schema(
  {
    code: { type: String, uppercase: true, trim: true },
    discountPercent: { type: Number, default: 0 },
    flatDiscountPaise: { type: Number, default: 0 }
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },
    items: {
      type: [cartItemSchema],
      default: []
    },
    promoCode: {
      type: promoSchema,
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

module.exports = mongoose.model("Cart", cartSchema);
