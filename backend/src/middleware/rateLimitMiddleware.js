const rateLimit = require("express-rate-limit");
const env = require("../config/env");

const isTest = env.NODE_ENV === "test";
const isDev = env.NODE_ENV !== "production";

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 5000 : isDev ? 2000 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests from this IP. Please try again shortly."
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 1000 : 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again in 15 minutes."
  }
});

module.exports = {
  apiLimiter,
  authLimiter
};
