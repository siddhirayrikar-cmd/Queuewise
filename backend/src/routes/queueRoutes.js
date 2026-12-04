const express = require('express');
const {
  getQueueByService,
  getQueuesByOffice,
  streamOfficeQueues,
  updateQueue,
  addQueueUpdate,
  submitObservation,
  submitFeedback,
} = require('../controllers/queueController');
const { verifyToken, optionalAuth, authorizeRoles } = require('../middleware/auth');
const { publicSubmissionLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

router.get('/service/:serviceId', getQueueByService);
router.get('/office/:officeId', getQueuesByOffice);
router.get('/:officeId/stream', optionalAuth, streamOfficeQueues);

router.put(
  '/:id',
  verifyToken,
  authorizeRoles('STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'),
  updateQueue
);
router.post(
  '/:id/update',
  verifyToken,
  authorizeRoles('STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'),
  addQueueUpdate
);

router.post('/observations', publicSubmissionLimiter, optionalAuth, submitObservation);
router.post('/feedback', publicSubmissionLimiter, optionalAuth, submitFeedback);

module.exports = router;
