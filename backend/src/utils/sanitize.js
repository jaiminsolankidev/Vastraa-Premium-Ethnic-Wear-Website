/**
 * Sanitizes objects against MongoDB operator injection ($ and dot keys)
 * and trims unsafe control characters from strings.
 */
function sanitizeObject(obj) {
  if (obj === null || typeof obj !== "object") {
    return typeof obj === "string" ? obj.trim() : obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }

  const clean = {};
  for (const [key, value] of Object.entries(obj)) {
    if (key.startsWith("$") || key.includes(".")) {
      continue;
    }
    clean[key] = sanitizeObject(value);
  }
  return clean;
}

/**
 * Escapes special regex characters for safe MongoDB regex queries.
 */
function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = {
  sanitizeObject,
  escapeRegex
};
