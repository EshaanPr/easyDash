// Limit the length of a message for display.
// Do not HTML-escape here: React escapes text when it renders it, so escaping
// first would show codes like &#x27; to the user.
export function truncateMessage(content) {
  if (typeof content !== "string") return "";
  if (content.length > 50000) return content.substring(0, 50000) + "... (truncated)";
  return content;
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
