const express = require('express');
const {
  listOffices,
  getOfficeDetail,
  createOffice,
  updateOffice,
  deleteOffice,
  listDepartments,
  createDepartment,
  createService,
  listOrganizations,
  createOrganization,
  updateOrganization,
} = require('../controllers/officeController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

// Super Admin organization management
router.get('/organizations/all', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), listOrganizations);
router.post('/organizations', verifyToken, authorizeRoles('SUPER_ADMIN'), createOrganization);
router.patch('/organizations/:orgId', verifyToken, authorizeRoles('SUPER_ADMIN'), updateOrganization);

// Public office discovery & details
router.get('/', listOffices);
router.get('/:id', getOfficeDetail);
router.get('/:id/departments', listDepartments);

// Protected office, department & service management
router.post('/', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), createOffice);
router.put('/:id', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), updateOffice);
router.delete('/:id', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), deleteOffice);
router.post('/:id/departments', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), createDepartment);
router.post('/:id/services', verifyToken, authorizeRoles('SUPER_ADMIN', 'ORGANIZATION_ADMIN'), createService);

module.exports = router;
