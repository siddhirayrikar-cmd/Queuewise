function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeSearchRegex(input, maxLength = 100) {
  if (typeof input !== 'string') {
    return null;
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }
  const bounded = trimmed.slice(0, maxLength);
  return new RegExp(escapeRegex(bounded), 'i');
}

module.exports = {
  escapeRegex,
  safeSearchRegex,
};
