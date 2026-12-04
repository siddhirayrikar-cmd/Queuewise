const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { User } = require('../models/User');
const Office = require('../models/Office');

function getJwtSecret() {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'test') {
    return 'test_only_jwt_secret_for_automated_tests';
  }
  throw new Error('FATAL: JWT_SECRET environment variable is required.');
}

// Validate secret at module load so server fails fast if misconfigured
getJwtSecret();

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      organizationId: user.organizationId ? user.organizationId.toString() : null,
      officeId: user.officeId ? user.officeId.toString() : null,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m' }
  );
}

function extractAccessToken(req) {
  if (req.cookies && req.cookies.qw_access_token) {
    return req.cookies.qw_access_token;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.split(' ')[1];
  }
  return null;
}

async function verifyToken(req, res, next) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return res.status(401).json({ message: 'Authentication required. Missing access token.' });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub).lean();

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Invalid or deactivated user account.' });
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId ? user.organizationId.toString() : null,
      officeId: user.officeId ? user.officeId.toString() : null,
      departmentId: user.departmentId ? user.departmentId.toString() : null,
    };

    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired authentication token.' });
  }
}

async function optionalAuth(req, _res, next) {
  const token = extractAccessToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub).lean();
    if (user && user.isActive) {
      req.user = {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId ? user.organizationId.toString() : null,
        officeId: user.officeId ? user.officeId.toString() : null,
      };
    } else {
      req.user = null;
    }
  } catch {
    req.user = null;
  }
  next();
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Forbidden: requires one of [${allowedRoles.join(', ')}]`,
      });
    }
    next();
  };
}

async function canAccessOffice(user, targetOfficeId) {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (!targetOfficeId || !mongoose.Types.ObjectId.isValid(targetOfficeId)) return false;

  const office = await Office.findById(targetOfficeId).select('organizationId').lean();
  if (!office || !office.organizationId) return false;

  const officeOrgId = office.organizationId.toString();

  if (user.role === 'ORGANIZATION_ADMIN') {
    if (!user.organizationId || user.organizationId.toString() !== officeOrgId) {
      return false;
    }
    if (user.officeId && user.officeId.toString() !== targetOfficeId.toString()) {
      return false;
    }
    return true;
  }

  if (user.role === 'STAFF') {
    if (!user.officeId || user.officeId.toString() !== targetOfficeId.toString()) {
      return false;
    }
    if (user.organizationId && user.organizationId.toString() !== officeOrgId) {
      return false;
    }
    return true;
  }

  return false;
}

module.exports = {
  getJwtSecret,
  signToken,
  verifyToken,
  optionalAuth,
  authorizeRoles,
  canAccessOffice,
};
