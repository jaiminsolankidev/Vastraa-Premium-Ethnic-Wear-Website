const { validationResult } = require("express-validator");
const ApiError = require("../utils/ApiError");
const { sanitizeObject } = require("../utils/sanitize");

function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeObject(req.body);
  }
  if (req.query && typeof req.query === "object") {
    req.query = sanitizeObject(req.query);
  }
  if (req.params && typeof req.params === "object") {
    req.params = sanitizeObject(req.params);
  }
  next();
}

function validateRequest(req, _res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const formatted = result.array().map((item) => ({
      field: item.path,
      message: item.msg
    }));
    return next(new ApiError(400, formatted[0].message, formatted));
  }
  next();
}

module.exports = {
  sanitizeRequest,
  validateRequest
};
