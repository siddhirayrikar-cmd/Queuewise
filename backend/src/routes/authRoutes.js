const express = require('express');
const {
  register,
  login,
  getMe,
  listUsers,
  createManagedUser,
  updateManagedUser,
} = require('../controllers/authController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.get('/me', verifyToken, getMe);
router.get('/users', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), listUsers);
router.post('/users', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), createManagedUser);
router.patch('/users/:id', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), updateManagedUser);

module.exports = router;
