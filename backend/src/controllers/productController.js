const Product = require("../models/Product");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { escapeRegex } = require("../utils/sanitize");
const { findProductByIdentifier } = require("../services/cartService");
const { syncProductAvailabilityFields } = require("../services/orderService");

function slugify(str) {
  return String(str || "ensemble")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const getProducts = asyncHandler(async (req, res) => {
  const {
    q,
    search,
    category,
    subcategory,
    occasion,
    size,
    minPricePaise,
    maxPricePaise,
    inStockOnly,
    featured,
    newArrival,
    bestseller,
    sortBy,
    sort,
    page = 1,
    limit = 50
  } = req.query;

  const query = { isActive: true };

  if (category && category !== "all") {
    query.category = String(category).trim().toLowerCase();
  }
  if (subcategory && subcategory !== "all") {
    query.subcategory = String(subcategory).trim().toLowerCase();
  }
  if (occasion && occasion !== "all") {
    query.occasion = new RegExp(`^${escapeRegex(occasion)}$`, "i");
  }
  if (size && size !== "all") {
    query.availableSizes = { $regex: escapeRegex(size), $options: "i" };
  }

  if (minPricePaise !== undefined || maxPricePaise !== undefined) {
    query.pricePaise = {};
    if (minPricePaise !== undefined && minPricePaise !== "") {
      query.pricePaise.$gte = Number(minPricePaise);
    }
    if (maxPricePaise !== undefined && maxPricePaise !== "") {
      query.pricePaise.$lte = Number(maxPricePaise);
    }
    if (Object.keys(query.pricePaise).length === 0) {
      delete query.pricePaise;
    }
  }

  if (inStockOnly === "true" || inStockOnly === true) {
    query.stockQuantity = { $gt: 0 };
    query.availability = { $ne: "out_of_stock" };
  }
  if (featured === "true") query.featured = true;
  if (newArrival === "true") query.newArrival = true;
  if (bestseller === "true") query.bestseller = true;

  const searchTerm = (q || search || "").trim();
  if (searchTerm) {
    const tokens = searchTerm.split(/\s+/).filter(Boolean);
    query.$and = tokens.map((token) => {
      const regex = new RegExp(escapeRegex(token), "i");
      return {
        $or: [
          { name: regex },
          { sku: regex },
          { category: regex },
          { subcategory: regex },
          { material: regex },
          { occasion: regex },
          { description: regex },
          { "availableColors.name": regex }
        ]
      };
    });
  }

  const effectiveSort = sortBy || sort || "featured";
  let sortSpec = { featured: -1, createdAt: -1 };
  if (effectiveSort === "price_asc") sortSpec = { pricePaise: 1 };
  else if (effectiveSort === "price_desc") sortSpec = { pricePaise: -1 };
  else if (effectiveSort === "newest") sortSpec = { createdAt: -1 };

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const skip = (pageNum - 1) * limitNum;

  const [products, total] = await Promise.all([
    Product.find(query).sort(sortSpec).skip(skip).limit(limitNum),
    Product.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    products: products.map((p) => p.toJSON()),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum))
    }
  });
});

const getCategories = asyncHandler(async (_req, res) => {
  const [categories, subcategories, occasions] = await Promise.all([
    Product.distinct("category", { isActive: true }),
    Product.distinct("subcategory", { isActive: true }),
    Product.distinct("occasion", { isActive: true })
  ]);

  res.status(200).json({
    success: true,
    categories,
    subcategories,
    occasions
  });
});

const getProductById = asyncHandler(async (req, res) => {
  const product = await findProductByIdentifier(req.params.id);
  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  res.status(200).json({
    success: true,
    product: product.toJSON()
  });
});

const createProduct = asyncHandler(async (req, res) => {
  const data = { ...req.body };

  const sku = data.sku ? String(data.sku).trim() : `vas-custom-${Date.now()}`;
  let slug = data.slug ? slugify(data.slug) : slugify(data.name);

  if (await Product.exists({ slug })) {
    slug = `${slug}-${Date.now().toString().slice(-4)}`;
  }
  if (await Product.exists({ sku })) {
    throw new ApiError(409, `Product SKU "${sku}" already exists.`);
  }

  const stockQty = data.stockQuantity !== undefined ? parseInt(data.stockQuantity, 10) : 5;
  const fallbackMap = {
    women: "assets/images/products/fallback-women.svg",
    men: "assets/images/products/fallback-men.svg",
    kids: "assets/images/products/fallback-kids.svg"
  };

  const product = await Product.create({
    sku,
    slug,
    name: data.name,
    category: data.category,
    subcategory: data.subcategory,
    description: data.description,
    pricePaise: parseInt(data.pricePaise, 10),
    compareAtPricePaise: data.compareAtPricePaise ? parseInt(data.compareAtPricePaise, 10) : null,
    currency: "INR",
    image: data.image,
    gallery: Array.isArray(data.gallery) && data.gallery.length > 0 ? data.gallery : [data.image],
    fallbackImage: data.fallbackImage || fallbackMap[data.category] || fallbackMap.women,
    availableSizes:
      Array.isArray(data.availableSizes) && data.availableSizes.length > 0
        ? data.availableSizes
        : ["Free Size (Unstitched Blouse)"],
    availableColors:
      Array.isArray(data.availableColors) && data.availableColors.length > 0
        ? data.availableColors
        : [{ name: "Crimson Red", hex: "#641E2B" }],
    stockQuantity: stockQty,
    availability: data.availability || syncProductAvailabilityFields(stockQty),
    material: data.material,
    careInstructions: data.careInstructions || "Dry clean only.",
    occasion: data.occasion || "Festive Celebration",
    featured: Boolean(data.featured),
    newArrival: data.newArrival !== undefined ? Boolean(data.newArrival) : true,
    bestseller: Boolean(data.bestseller)
  });

  res.status(201).json({
    success: true,
    message: `Ensemble "${product.name}" published to catalogue.`,
    product: product.toJSON()
  });
});

const updateProduct = asyncHandler(async (req, res) => {
  const product = await findProductByIdentifier(req.params.id);
  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  const allowedFields = [
    "name",
    "category",
    "subcategory",
    "description",
    "pricePaise",
    "compareAtPricePaise",
    "image",
    "gallery",
    "fallbackImage",
    "availableSizes",
    "availableColors",
    "stockQuantity",
    "availability",
    "material",
    "careInstructions",
    "occasion",
    "featured",
    "newArrival",
    "bestseller"
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      product[field] = req.body[field];
    }
  }

  if (req.body.stockQuantity !== undefined && req.body.availability === undefined) {
    product.availability = syncProductAvailabilityFields(product.stockQuantity);
  } else if (product.stockQuantity === 0) {
    product.availability = "out_of_stock";
  }

  await product.save();

  res.status(200).json({
    success: true,
    message: `Ensemble "${product.name}" updated.`,
    product: product.toJSON()
  });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const product = await findProductByIdentifier(req.params.id);
  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  const deletedName = product.name;
  await product.deleteOne();

  res.status(200).json({
    success: true,
    message: `Ensemble "${deletedName}" removed from catalogue.`
  });
});

module.exports = {
  getProducts,
  getCategories,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct
};
