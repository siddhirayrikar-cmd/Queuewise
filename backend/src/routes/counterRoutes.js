const express = require('express');
const {
  listCounters,
  createCounter,
  updateCounterStatus,
} = require('../controllers/counterController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/', listCounters);
router.post('/', verifyToken, authorizeRoles('ORGANIZATION_ADMIN', 'SUPER_ADMIN'), createCounter);
router.put(
  '/:id/status',
  verifyToken,
  authorizeRoles('STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'),
  updateCounterStatus
);

module.exports = router;
