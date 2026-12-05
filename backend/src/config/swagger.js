const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "Vastraa — Luxury Indian Ethnic Wear REST API",
    version: "1.0.0",
    description:
      "Full-stack Node.js, Express & MongoDB Atlas API powering Vastraa storefront, integer-paise shopping cart, checkout, payment simulation, 5-stage order tracking, and Atelier Admin Suite."
  },
  servers: [
    {
      url: "http://localhost:5000",
      description: "Local Development Server"
    }
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT"
      }
    },
    schemas: {
      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Validation failed" }
        }
      }
    }
  },
  tags: [
    { name: "Auth", description: "Customer & Admin authentication and profile management" },
    { name: "Products", description: "Catalogue browsing, search, filtering, and admin inventory CRUD" },
    { name: "Cart", description: "MongoDB-backed shopping bag & VASTRAA10 promo calculations" },
    { name: "Orders", description: "Checkout, order history, cancellation, and courier tracking" },
    { name: "Payments", description: "COD & simulated online payment processing" },
    { name: "Admin", description: "Executive analytics, low-stock alerts, and customer directory" }
  ],
  paths: {
    "/api/health": {
      get: {
        summary: "API Health Check",
        responses: { 200: { description: "Backend API is running" } }
      }
    },
    "/api/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a new customer account",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string", example: "Ananya Sharma" },
                  email: { type: "string", example: "ananya@example.com" },
                  password: { type: "string", example: "Heritage@2026" },
                  phone: { type: "string", example: "+91 98765 43210" }
                }
              }
            }
          }
        },
        responses: {
          201: { description: "Customer registered & JWT returned" },
          409: { description: "Email already exists" }
        }
      }
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Login customer or admin and receive JWT",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", example: "admin@vastraa.in" },
                  password: { type: "string", example: "VastraaAdmin@2026" }
                }
              }
            }
          }
        },
        responses: {
          200: { description: "Authenticated successfully" },
          401: { description: "Invalid credentials" }
        }
      }
    },
    "/api/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Logout current session",
        responses: { 200: { description: "Logged out" } }
      }
    },
    "/api/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Get authenticated user profile",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "User profile" }, 401: { description: "Unauthorized" } }
      }
    },
    "/api/auth/profile": {
      put: {
        tags: ["Auth"],
        summary: "Update authenticated user profile and address",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Profile updated" } }
      }
    },
    "/api/auth/change-password": {
      put: {
        tags: ["Auth"],
        summary: "Change authenticated user password",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Password changed" } }
      }
    },
    "/api/products": {
      get: {
        tags: ["Products"],
        summary: "List products with filtering, search, sorting, and pagination",
        parameters: [
          { name: "category", in: "query", schema: { type: "string", enum: ["women", "men", "kids"] } },
          { name: "subcategory", in: "query", schema: { type: "string" } },
          { name: "occasion", in: "query", schema: { type: "string" } },
          { name: "size", in: "query", schema: { type: "string" } },
          { name: "minPricePaise", in: "query", schema: { type: "integer" } },
          { name: "maxPricePaise", in: "query", schema: { type: "integer" } },
          { name: "inStockOnly", in: "query", schema: { type: "boolean" } },
          { name: "q", in: "query", schema: { type: "string" } },
          { name: "sortBy", in: "query", schema: { type: "string", enum: ["featured", "price_asc", "price_desc", "newest"] } },
          { name: "page", in: "query", schema: { type: "integer", default: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", default: 50 } }
        ],
        responses: { 200: { description: "Paginated product list" } }
      },
      post: {
        tags: ["Products"],
        summary: "Create a new product (Admin only)",
        security: [{ BearerAuth: [] }],
        responses: { 201: { description: "Product created" }, 403: { description: "Admin required" } }
      }
    },
    "/api/products/{id}": {
      get: {
        tags: ["Products"],
        summary: "Get single product by Mongo _id, SKU, or slug",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Product details" }, 404: { description: "Not found" } }
      },
      put: {
        tags: ["Products"],
        summary: "Update product or stock (Admin only)",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Updated product" } }
      },
      delete: {
        tags: ["Products"],
        summary: "Delete product (Admin only)",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Deleted product" } }
      }
    },
    "/api/cart": {
      get: {
        tags: ["Cart"],
        summary: "Get current user's shopping bag with paise summary",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "User cart" } }
      },
      post: {
        tags: ["Cart"],
        summary: "Add item to cart",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Updated cart" } }
      },
      delete: {
        tags: ["Cart"],
        summary: "Clear entire cart",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Empty cart" } }
      }
    },
    "/api/cart/promo": {
      post: {
        tags: ["Cart"],
        summary: "Apply or remove promo voucher (VASTRAA10 / FESTIVE500)",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Updated cart summary" } }
      }
    },
    "/api/cart/merge": {
      post: {
        tags: ["Cart"],
        summary: "Merge guest LocalStorage cart items into authenticated DB cart",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Merged cart" } }
      }
    },
    "/api/cart/{itemId}": {
      put: {
        tags: ["Cart"],
        summary: "Update cart item quantity",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Updated cart" } }
      },
      delete: {
        tags: ["Cart"],
        summary: "Remove single cart item",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Updated cart" } }
      }
    },
    "/api/orders/checkout": {
      post: {
        tags: ["Orders"],
        summary: "Validate stock, compute totals server-side, create order & decrement inventory",
        security: [{ BearerAuth: [] }],
        responses: { 201: { description: "Order created" }, 400: { description: "Validation or stock failure" } }
      }
    },
    "/api/orders": {
      get: {
        tags: ["Orders"],
        summary: "Get logged-in user's order history",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Order list" } }
      }
    },
    "/api/orders/track/{orderId}": {
      get: {
        tags: ["Orders"],
        summary: "Track order courier milestones by orderId (e.g., VAS-2026-8841)",
        parameters: [{ name: "orderId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Tracking details" }, 404: { description: "Order not found" } }
      }
    },
    "/api/orders/{id}": {
      get: {
        tags: ["Orders"],
        summary: "Get specific order details (Owner or Admin)",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Order details" } }
      }
    },
    "/api/orders/{id}/cancel": {
      put: {
        tags: ["Orders"],
        summary: "Cancel order and restore product stock",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Order cancelled" } }
      }
    },
    "/api/orders/admin/all": {
      get: {
        tags: ["Orders"],
        summary: "List all orders (Admin only)",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "All orders" } }
      }
    },
    "/api/orders/admin/{id}/status": {
      put: {
        tags: ["Orders"],
        summary: "Update order status & courier milestones (Admin only)",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Order status updated" } }
      }
    },
    "/api/payments/simulate": {
      post: {
        tags: ["Payments"],
        summary: "Simulate COD or online payment success/failure",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Payment processed" }, 402: { description: "Simulated failure" } }
      }
    },
    "/api/payments/{id}": {
      get: {
        tags: ["Payments"],
        summary: "Fetch payment record by ID, transactionRef, or orderId",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Payment details" } }
      }
    },
    "/api/admin/dashboard": {
      get: {
        tags: ["Admin"],
        summary: "Executive dashboard KPIs, revenue, recent orders, and stock valuation (Admin only)",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Dashboard summary" } }
      }
    },
    "/api/admin/users": {
      get: {
        tags: ["Admin"],
        summary: "Customer & user directory (Admin only)",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "User list" } }
      }
    },
    "/api/admin/products/low-stock": {
      get: {
        tags: ["Admin"],
        summary: "List low-stock products (Admin only)",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "Low-stock product list" } }
      }
    }
  }
};

module.exports = swaggerSpec;
