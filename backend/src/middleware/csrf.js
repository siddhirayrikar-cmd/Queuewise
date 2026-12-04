const crypto = require('crypto');

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function getAllowedOrigins() {
  const raw = process.env.CORS_ORIGINS || process.env.CLIENT_URL || 'http://localhost:5173';
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

function generateCsrfToken() {
  return crypto.randomBytes(24).toString('hex');
}

function csrfProtection(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  // Origin check when Origin header is present
  const origin = req.headers.origin;
  if (origin) {
    const allowed = getAllowedOrigins();
    if (!allowed.includes(origin)) {
      return res.status(403).json({ message: 'Forbidden: untrusted request origin.' });
    }
  }

  // Double-submit CSRF check applies when an auth cookie is present
  const hasAuthCookie = Boolean(req.cookies?.qw_access_token || req.cookies?.qw_refresh_token);
  if (!hasAuthCookie) {
    return next();
  }

  const csrfCookie = req.cookies?.qw_csrf;
  const csrfHeader = req.headers['x-csrf-token'];
  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    return res.status(403).json({ message: 'Forbidden: invalid or missing CSRF token.' });
  }

  return next();
}

module.exports = {
  getAllowedOrigins,
  generateCsrfToken,
  csrfProtection,
};
