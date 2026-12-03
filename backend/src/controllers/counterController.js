const Counter = require('../models/Counter');
const Queue = require('../models/Queue');
const { asyncHandler } = require('../middleware/errorHandler');
const { canAccessOffice } = require('../middleware/auth');

const listCounters = asyncHandler(async (req, res) => {
  const { officeId, departmentId } = req.query;
  const filter = {};
  if (officeId) filter.officeId = officeId;
  if (departmentId) filter.departmentId = departmentId;

  const counters = await Counter.find(filter)
    .populate('departmentId', 'name')
    .populate('assignedStaffId', 'name email')
    .sort({ name: 1 })
    .lean();

  res.json({ counters });
});

const createCounter = asyncHandler(async (req, res) => {
  const { officeId, departmentId, name, status, assignedStaffId } = req.body;
  if (!officeId || !departmentId || !name) {
    return res.status(400).json({ message: 'officeId, departmentId, and name are required.' });
  }

  if (!canAccessOffice(req.user, officeId)) {
    return res.status(403).json({ message: 'Forbidden: cannot manage counters for this office.' });
  }

  const counter = await Counter.create({
    officeId,
    departmentId,
    name: name.trim(),
    status: status === 'CLOSED' ? 'CLOSED' : 'OPEN',
    assignedStaffId: assignedStaffId || null,
  });

  const openCount = await Counter.countDocuments({ departmentId, status: 'OPEN' });
  await Queue.updateMany({ departmentId }, { $set: { activeCounters: openCount } });

  res.status(201).json({ counter, openCountersInDepartment: openCount });
});

const updateCounterStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  if (!['OPEN', 'CLOSED'].includes(status)) {
    return res.status(400).json({ message: 'status must be OPEN or CLOSED.' });
  }

  const counter = await Counter.findById(id);
  if (!counter) {
    return res.status(404).json({ message: 'Counter not found.' });
  }

  if (!canAccessOffice(req.user, counter.officeId)) {
    return res.status(403).json({ message: 'Forbidden: you are not assigned to this office.' });
  }

  counter.status = status;
  await counter.save();

  const openCount = await Counter.countDocuments({
    departmentId: counter.departmentId,
    status: 'OPEN',
  });

  await Queue.updateMany(
    { departmentId: counter.departmentId },
    {
      $set: {
        activeCounters: openCount,
        lastOfficialUpdateAt: new Date(),
        updatedBy: req.user.id,
      },
    }
  );

  res.json({ counter, openCountersInDepartment: openCount });
});

module.exports = {
  listCounters,
  createCounter,
  updateCounterStatus,
};
