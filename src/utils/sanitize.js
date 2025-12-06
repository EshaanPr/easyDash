// Escape HTML special characters
export function sanitizeHTML(input) {
  if (typeof input !== "string") {
    return "";
  }

  // Escape HTML special characters
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#x27;",
    "/": "&#x2F;",
  };

  return input.replace(/[&<>"'/]/g, (char) => map[char]);
}

// Sanitize message with length limit
export function sanitizeMessage(content) {
  if (typeof content !== "string") return "";
  if (content.length > 50000) content = content.substring(0, 50000) + "... (truncated)";
  return sanitizeHTML(content);
}

// Validate and sanitize Matrix message input
export function validateAndSanitizeMessage(input) {
  if (typeof input !== "string") throw new Error("Message must be a string");
  const trimmed = input.trim();
  if (!trimmed.length) throw new Error("Message cannot be empty");
  if (trimmed.length > 10240) throw new Error("Message too long (max 10KB)");
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/.test(trimmed)) throw new Error("Invalid characters");
  return trimmed;
}
