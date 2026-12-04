const express = require('express');
const {
  listOfficeTickets,
  issueTicket,
  callNextTicket,
  serveTicket,
  markNoShow,
} = require('../controllers/ticketController');
const { verifyToken, optionalAuth, authorizeRoles } = require('../middleware/auth');
const { publicSubmissionLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

router.get(
  '/office/:officeId',
  verifyToken,
  authorizeRoles('STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'),
  listOfficeTickets
);
router.post('/issue', publicSubmissionLimiter, optionalAuth, issueTicket);
router.post(
  '/service/:serviceId/call-next',
  verifyToken,
  authorizeRoles('STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'),
  callNextTicket
);
router.post(
  '/:id/serve',
  verifyToken,
  authorizeRoles('STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'),
  serveTicket
);
router.post(
  '/:id/no-show',
  verifyToken,
  authorizeRoles('STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'),
  markNoShow
);

module.exports = router;
