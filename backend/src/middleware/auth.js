const jwt = require('jsonwebtoken');
const { User } = require('../models/User');

const JWT_SECRET = () => process.env.JWT_SECRET || 'queuewise_dev_secret_change_in_production';

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      organizationId: user.organizationId ? user.organizationId.toString() : null,
      officeId: user.officeId ? user.officeId.toString() : null,
    },
    JWT_SECRET(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required. Missing Bearer token.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET());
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

async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET());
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

function canAccessOffice(user, targetOfficeId) {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (!targetOfficeId) return false;
  if (user.role === 'STAFF' || user.role === 'ORGANIZATION_ADMIN') {
    if (!user.officeId) return user.role === 'ORGANIZATION_ADMIN';
    return user.officeId.toString() === targetOfficeId.toString();
  }
  return false;
}

module.exports = {
  signToken,
  verifyToken,
  optionalAuth,
  authorizeRoles,
  canAccessOffice,
};
