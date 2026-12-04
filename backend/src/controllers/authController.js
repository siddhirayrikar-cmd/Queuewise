const crypto = require('crypto');
const { User, ROLES } = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const { signToken } = require('../middleware/auth');
const { generateCsrfToken } = require('../middleware/csrf');
const { asyncHandler } = require('../middleware/errorHandler');
const {
  validatePassword,
  parseBody,
  registerSchema,
  loginSchema,
  createManagedUserSchema,
} = require('../utils/validation');

const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);

function hashRefreshToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function cookieBaseOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
  };
}

function setAuthCookies(res, accessToken, rawRefreshToken) {
  const isProd = process.env.NODE_ENV === 'production';
  const csrfToken = generateCsrfToken();

  res.cookie('qw_access_token', accessToken, {
    ...cookieBaseOptions(),
    maxAge: 15 * 60 * 1000,
    path: '/',
  });

  res.cookie('qw_refresh_token', rawRefreshToken, {
    ...cookieBaseOptions(),
    maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });

  res.cookie('qw_csrf', csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: 'strict',
    maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookies(res) {
  res.clearCookie('qw_access_token', { path: '/' });
  res.clearCookie('qw_refresh_token', { path: '/api/auth' });
  res.clearCookie('qw_csrf', { path: '/' });
}

async function issueSessionTokens(user, res, existingFamilyId = null) {
  const accessToken = signToken(user);
  const rawRefresh = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashRefreshToken(rawRefresh);
  const familyId = existingFamilyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    familyId,
    expiresAt,
  });

  setAuthCookies(res, accessToken, rawRefresh);
  return { accessToken, tokenHash };
}

const register = asyncHandler(async (req, res) => {
  const parsed = parseBody(registerSchema, req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.message, errors: parsed.errors });
  }
  const { name, email, password } = parsed.data;

  const pwCheck = validatePassword(password);
  if (!pwCheck.valid) {
    return res.status(400).json({
      message: pwCheck.errors[0],
      errors: { password: pwCheck.errors },
    });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    return res.status(409).json({ message: 'An account with this email already exists.' });
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
    role: 'PUBLIC_USER',
  });

  const { accessToken } = await issueSessionTokens(user, res);
  res.status(201).json({
    token: accessToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      officeId: user.officeId,
    },
  });
});

const login = asyncHandler(async (req, res) => {
  const parsed = parseBody(loginSchema, req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.message, errors: parsed.errors });
  }
  const { email, password } = parsed.data;

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
  if (!user || !user.isActive) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  const valid = await user.comparePassword(password);
  if (!valid) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  const { accessToken } = await issueSessionTokens(user, res);
  res.json({
    token: accessToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      officeId: user.officeId,
      departmentId: user.departmentId,
    },
  });
});

const refresh = asyncHandler(async (req, res) => {
  const rawRefresh = req.cookies?.qw_refresh_token;
  if (!rawRefresh) {
    return res.status(401).json({ message: 'Missing refresh token.' });
  }

  const tokenHash = hashRefreshToken(rawRefresh);
  const stored = await RefreshToken.findOne({ tokenHash });
  if (!stored) {
    clearAuthCookies(res);
    return res.status(401).json({ message: 'Invalid refresh token.' });
  }

  // Reuse detection: if token was already revoked, revoke entire family
  if (stored.revokedAt) {
    await RefreshToken.updateMany(
      { familyId: stored.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    clearAuthCookies(res);
    return res.status(401).json({ message: 'Refresh token reuse detected. Session revoked.' });
  }

  if (stored.expiresAt <= new Date()) {
    clearAuthCookies(res);
    return res.status(401).json({ message: 'Refresh token expired.' });
  }

  const user = await User.findById(stored.userId);
  if (!user || !user.isActive) {
    clearAuthCookies(res);
    return res.status(401).json({ message: 'Invalid or deactivated user account.' });
  }

  const { accessToken, tokenHash: newHash } = await issueSessionTokens(user, res, stored.familyId);
  stored.revokedAt = new Date();
  stored.replacedByHash = newHash;
  await stored.save();

  res.json({
    token: accessToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      officeId: user.officeId,
      departmentId: user.departmentId,
    },
  });
});

const logout = asyncHandler(async (req, res) => {
  const rawRefresh = req.cookies?.qw_refresh_token;
  if (rawRefresh) {
    const tokenHash = hashRefreshToken(rawRefresh);
    await RefreshToken.updateOne(
      { tokenHash, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }
  clearAuthCookies(res);
  res.json({ message: 'Logged out successfully.' });
});

const getMe = asyncHandler(async (req, res) => {
  if (!req.cookies?.qw_csrf) {
    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('qw_csrf', generateCsrfToken(), {
      httpOnly: false,
      secure: isProd,
      sameSite: 'strict',
      maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }
  res.json({ user: req.user });
});

const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'ORGANIZATION_ADMIN') {
    if (req.user.organizationId) filter.organizationId = req.user.organizationId;
    else if (req.user.officeId) filter.officeId = req.user.officeId;
    filter.role = { $in: ['STAFF', 'ORGANIZATION_ADMIN'] };
  }
  const users = await User.find(filter)
    .populate('organizationId', 'name')
    .populate('officeId', 'name')
    .populate('departmentId', 'name')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ users });
});

const createManagedUser = asyncHandler(async (req, res) => {
  const parsed = parseBody(createManagedUserSchema, req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.message, errors: parsed.errors });
  }

  const { name, email, password, role, organizationId, officeId, departmentId } = parsed.data;

  const pwCheck = validatePassword(password);
  if (!pwCheck.valid) {
    return res.status(400).json({
      message: pwCheck.errors[0],
      errors: { password: pwCheck.errors },
    });
  }

  const requestedRole = role || 'STAFF';
  if (!ROLES.includes(requestedRole)) {
    return res.status(400).json({ message: 'Invalid role specified.' });
  }

  if (req.user.role === 'ORGANIZATION_ADMIN' && requestedRole !== 'STAFF') {
    return res.status(403).json({
      message: 'Organization Admins can only create STAFF accounts.',
    });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    return res.status(409).json({ message: 'Email already registered.' });
  }

  const passwordHash = await User.hashPassword(password);
  const newUser = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
    role: requestedRole,
    organizationId:
      req.user.role === 'ORGANIZATION_ADMIN'
        ? req.user.organizationId
        : organizationId || null,
    officeId:
      req.user.role === 'ORGANIZATION_ADMIN'
        ? officeId || req.user.officeId
        : officeId || null,
    departmentId: departmentId || null,
  });

  res.status(201).json({
    user: {
      id: newUser._id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      organizationId: newUser.organizationId,
      officeId: newUser.officeId,
      departmentId: newUser.departmentId,
      isActive: newUser.isActive,
    },
  });
});

const updateManagedUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role, isActive, officeId, departmentId } = req.body;

  const target = await User.findById(id);
  if (!target) {
    return res.status(404).json({ message: 'User not found.' });
  }

  if (req.user.role === 'ORGANIZATION_ADMIN') {
    if (
      target.organizationId?.toString() !== req.user.organizationId &&
      target.officeId?.toString() !== req.user.officeId
    ) {
      return res.status(403).json({ message: 'Cannot modify users outside your organization.' });
    }
    if (role && role !== 'STAFF') {
      return res.status(403).json({ message: 'Organization Admins cannot elevate roles.' });
    }
  }

  if (role && ROLES.includes(role)) target.role = role;
  if (typeof isActive === 'boolean') target.isActive = isActive;
  if (officeId !== undefined) target.officeId = officeId || null;
  if (departmentId !== undefined) target.departmentId = departmentId || null;

  await target.save();
  res.json({ user: target });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
  listUsers,
  createManagedUser,
  updateManagedUser,
};
