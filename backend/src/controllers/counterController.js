const Counter = require('../models/Counter');
const Queue = require('../models/Queue');
const QueueUpdate = require('../models/QueueUpdate');
const { asyncHandler } = require('../middleware/errorHandler');
const { canAccessOffice } = require('../middleware/auth');
const { calculateWaitEstimate } = require('../services/estimationService');
const queueEvents = require('../services/queueEvents');
const { emitQueueUpdated } = require('../services/socket');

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

  if (!(await canAccessOffice(req.user, officeId))) {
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

  if (!(await canAccessOffice(req.user, counter.officeId))) {
    return res.status(403).json({ message: 'Forbidden: you are not assigned to this office.' });
  }

  counter.status = status;
  await counter.save();

  const openCount = await Counter.countDocuments({
    departmentId: counter.departmentId,
    status: 'OPEN',
  });

  const affectedQueues = await Queue.find({ departmentId: counter.departmentId }).lean();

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

  // Insert COUNTER_CHANGE audit records for queues whose activeCounters changed
  const auditDocs = affectedQueues
    .filter((q) => q.activeCounters !== openCount)
    .map((q) => {
      const est = calculateWaitEstimate({
        queueSize: q.currentSize,
        activeCounters: openCount,
        avgServiceTime: q.avgServiceTime,
        isDelayed: q.isDelayed,
        delayReason: q.delayReason,
      });
      return {
        queueId: q._id,
        serviceId: q.serviceId,
        officeId: q.officeId,
        departmentId: q.departmentId,
        type: 'COUNTER_CHANGE',
        previousSize: q.currentSize,
        newSize: q.currentSize,
        previousActiveCounters: q.activeCounters,
        newActiveCounters: openCount,
        avgServiceTime: q.avgServiceTime,
        activeCounters: openCount,
        estimatedWaitMin: est.minWaitMinutes,
        estimatedWaitMax: est.maxWaitMinutes,
        delayReason: q.delayReason || '',
        updatedBy: req.user.id,
      };
    });

  if (auditDocs.length > 0) {
    await QueueUpdate.insertMany(auditDocs);
    const payload = {
      type: 'COUNTER_CHANGE',
      departmentId: counter.departmentId.toString(),
      openCountersInDepartment: openCount,
    };
    queueEvents.publishOfficeUpdate(counter.officeId, payload);
    emitQueueUpdated(counter.officeId, payload);
  }

  res.json({ counter, openCountersInDepartment: openCount });
});

module.exports = {
  listCounters,
  createCounter,
  updateCounterStatus,
};
