const mongoose = require("mongoose");

const colorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    hex: { type: String, required: true, trim: true, default: "#641E2B" }
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    slug: {
      type: String,
      required: [true, "Product slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      maxlength: [180, "Product name cannot exceed 180 characters"]
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: ["women", "men", "kids"],
      lowercase: true,
      index: true
    },
    subcategory: {
      type: String,
      required: [true, "Subcategory is required"],
      trim: true,
      lowercase: true,
      index: true
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true
    },
    pricePaise: {
      type: Number,
      required: [true, "Price in paise is required"],
      min: [100, "Price must be at least 100 paise (₹1)"],
      validate: {
        validator: Number.isInteger,
        message: "pricePaise must be an integer"
      }
    },
    compareAtPricePaise: {
      type: Number,
      default: null,
      min: [0, "Compare-at price cannot be negative"]
    },
    currency: {
      type: String,
      default: "INR"
    },
    image: {
      type: String,
      required: [true, "Primary image URL is required"],
      trim: true
    },
    gallery: {
      type: [String],
      default: []
    },
    fallbackImage: {
      type: String,
      default: "assets/images/products/fallback-women.svg"
    },
    availableSizes: {
      type: [String],
      default: ["Free Size (Unstitched Blouse)"]
    },
    availableColors: {
      type: [colorSchema],
      default: [{ name: "Crimson Red", hex: "#641E2B" }]
    },
    availability: {
      type: String,
      enum: ["in_stock", "low_stock", "out_of_stock"],
      default: "in_stock",
      index: true
    },
    stockQuantity: {
      type: Number,
      required: true,
      min: [0, "Stock quantity cannot be negative"],
      default: 5,
      validate: {
        validator: Number.isInteger,
        message: "stockQuantity must be an integer"
      }
    },
    material: {
      type: String,
      required: [true, "Material / craftsmanship details required"],
      trim: true
    },
    careInstructions: {
      type: String,
      default: "Strictly dry clean only.",
      trim: true
    },
    occasion: {
      type: String,
      default: "Festive Celebration",
      trim: true,
      index: true
    },
    featured: {
      type: Boolean,
      default: false,
      index: true
    },
    newArrival: {
      type: Boolean,
      default: false,
      index: true
    },
    bestseller: {
      type: Boolean,
      default: false
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.mongoId = ret._id.toString();
        ret.id = ret.sku || ret._id.toString();
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      transform(_doc, ret) {
        ret.mongoId = ret._id.toString();
        ret.id = ret.sku || ret._id.toString();
        delete ret.__v;
        return ret;
      }
    }
  }
);

productSchema.index({
  name: "text",
  description: "text",
  material: "text",
  occasion: "text",
  category: "text",
  subcategory: "text"
});

productSchema.pre("save", function syncAvailability(next) {
  if (this.stockQuantity <= 0) {
    this.stockQuantity = 0;
    this.availability = "out_of_stock";
  } else if (this.stockQuantity <= 3) {
    this.availability = "low_stock";
  } else if (this.availability === "out_of_stock" && this.stockQuantity > 3) {
    this.availability = "in_stock";
  }
  if (!this.gallery || this.gallery.length === 0) {
    this.gallery = [this.image];
  }
  next();
});

module.exports = mongoose.model("Product", productSchema);
