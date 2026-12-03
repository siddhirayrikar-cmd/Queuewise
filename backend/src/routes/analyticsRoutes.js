const express = require('express');
const {
  getOfficeAnalytics,
  getPlatformAnalytics,
} = require('../controllers/analyticsController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get(
  '/office/:id',
  verifyToken,
  authorizeRoles('ORGANIZATION_ADMIN', 'SUPER_ADMIN'),
  getOfficeAnalytics
);

router.get(
  '/platform',
  verifyToken,
  authorizeRoles('SUPER_ADMIN'),
  getPlatformAnalytics
);

module.exports = router;
