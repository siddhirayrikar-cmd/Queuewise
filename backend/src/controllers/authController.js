const { User, ROLES } = require('../models/User');
const { signToken } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    return res.status(409).json({ message: 'An account with this email already exists.' });
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    passwordHash,
    role: 'PUBLIC_USER',
  });

  const token = signToken(user);
  res.status(201).json({
    token,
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
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
  if (!user || !user.isActive) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  const valid = await user.comparePassword(password);
  if (!valid) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  const token = signToken(user);
  res.json({
    token,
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

const getMe = asyncHandler(async (req, res) => {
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
  const { name, email, password, role, organizationId, officeId, departmentId } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required.' });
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

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    return res.status(409).json({ message: 'Email already registered.' });
  }

  const passwordHash = await User.hashPassword(password);
  const newUser = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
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
  getMe,
  listUsers,
  createManagedUser,
  updateManagedUser,
};
