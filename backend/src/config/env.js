const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

module.exports = {
  PORT: parseInt(process.env.PORT, 10) || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGODB_URI: process.env.MONGODB_URI || "",
  JWT_SECRET: process.env.JWT_SECRET || "vastraa_dev_fallback_secret_change_in_prod",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  CORS_ORIGIN: process.env.CORS_ORIGIN || "http://localhost:3000,http://127.0.0.1:3000",
  ADMIN_NAME: process.env.ADMIN_NAME || "Vastraa Atelier Director",
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || "admin@vastraa.in",
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || "VastraaAdmin@2026",
  ADMIN_PHONE: process.env.ADMIN_PHONE || "+91 98765 00001"
};
