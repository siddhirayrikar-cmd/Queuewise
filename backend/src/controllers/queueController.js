const mongoose = require('mongoose');
const { z } = require('zod');
const Queue = require('../models/Queue');
const QueueUpdate = require('../models/QueueUpdate');
const Office = require('../models/Office');
const Service = require('../models/Service');
const Counter = require('../models/Counter');
const VisitorObservation = require('../models/VisitorObservation');
const Feedback = require('../models/Feedback');
const { asyncHandler } = require('../middleware/errorHandler');
const { canAccessOffice } = require('../middleware/auth');
const { parseBody } = require('../utils/validation');
const { calculateWaitEstimate, blendObservations } = require('../services/estimationService');
const queueEvents = require('../services/queueEvents');
const { emitQueueUpdated } = require('../services/socket');

const mutateQueueSchema = z.object({
  delta: z.coerce.number().int().min(-500).max(500).optional(),
  newSize: z.coerce.number().int().min(0).max(5000).optional(),
  currentSize: z.coerce.number().int().min(0).max(5000).optional(),
  avgServiceTime: z.coerce.number().min(1).max(180).optional(),
  isDelayed: z.boolean().optional(),
  delayReason: z.string().trim().max(240).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD').optional(),
  hourSlot: z.coerce.number().int().min(0).max(23).optional(),
  source: z.enum(['ADMIN_MANUAL', 'STAFF_CONSOLE', 'SYSTEM']).optional(),
});

const getQueueByService = asyncHandler(async (req, res) => {
  const { serviceId } = req.params;
  const queue = await Queue.findOne({ serviceId }).populate('updatedBy', 'name role').lean();
  if (!queue) {
    return res.status(404).json({ message: 'Queue not found for this service.' });
  }
  const observations = await VisitorObservation.find({ serviceId })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  const estimate = calculateWaitEstimate({
    queueSize: queue.currentSize,
    activeCounters: queue.activeCounters,
    avgServiceTime: queue.avgServiceTime,
    isDelayed: queue.isDelayed,
    delayReason: queue.delayReason,
  });

  const observationInsight = blendObservations({
    estimate,
    lastOfficialUpdateAt: queue.lastOfficialUpdateAt,
    observations,
  });

  res.json({ queue, estimate, observationInsight });
});

const getQueuesByOffice = asyncHandler(async (req, res) => {
  const { officeId } = req.params;
  const [queues, services, counters] = await Promise.all([
    Queue.find({ officeId })
      .populate('serviceId', 'name status avgServiceTimeMinutes')
      .populate('departmentId', 'name')
      .populate('updatedBy', 'name')
      .lean(),
    Service.find({ officeId }).lean(),
    Counter.find({ officeId }).lean(),
  ]);

  const enriched = queues.map((q) => {
    const estimate = calculateWaitEstimate({
      queueSize: q.currentSize,
      activeCounters: q.activeCounters,
      avgServiceTime: q.avgServiceTime,
      isDelayed: q.isDelayed,
      delayReason: q.delayReason,
    });
    return { ...q, estimate };
  });

  res.json({ queues: enriched, services, counters });
});

const streamOfficeQueues = asyncHandler(async (req, res) => {
  const { officeId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(officeId)) {
    return res.status(400).json({ message: 'Invalid office ID.' });
  }

  const office = await Office.findById(officeId).select('_id isActive').lean();
  if (!office) {
    return res.status(404).json({ message: 'Office not found.' });
  }

  if (!office.isActive && !(await canAccessOffice(req.user, officeId))) {
    return res.status(403).json({ message: 'Forbidden: office is inactive.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ officeId, timestamp: new Date().toISOString() })}\n\n`);

  const unsubscribe = queueEvents.subscribeOfficeUpdates(officeId, (payload) => {
    res.write(`event: queue_update\ndata: ${JSON.stringify(payload)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
    res.end();
  });
});

const mutateQueue = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'Invalid queue ID.' });
  }

  const parsed = parseBody(mutateQueueSchema, req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.message, errors: parsed.errors });
  }

  const existingQueue = await Queue.findById(id).lean();
  if (!existingQueue) {
    return res.status(404).json({ message: 'Queue not found.' });
  }

  if (!(await canAccessOffice(req.user, existingQueue.officeId))) {
    return res.status(403).json({
      message: 'Forbidden: you are not assigned to this office.',
    });
  }

  const { currentSize, newSize, delta, avgServiceTime, delayReason, isDelayed, date, hourSlot, source } =
    parsed.data;

  // Sync activeCounters from Counter collection
  const openCounters = await Counter.countDocuments({
    departmentId: existingQueue.departmentId,
    status: 'OPEN',
  });

  const filter = { _id: id };
  const setFields = {
    activeCounters: openCounters,
    lastOfficialUpdateAt: new Date(),
    updatedBy: req.user.id,
  };

  if (avgServiceTime !== undefined) {
    const clampedAvg = Math.max(1, Math.min(180, Number(avgServiceTime)));
    setFields.avgServiceTime = clampedAvg;
    await Service.findByIdAndUpdate(existingQueue.serviceId, {
      avgServiceTimeMinutes: clampedAvg,
    });
  }

  if (typeof isDelayed === 'boolean') {
    setFields.isDelayed = isDelayed;
    if (!isDelayed) setFields.delayReason = '';
  }
  if (delayReason !== undefined) {
    setFields.delayReason = delayReason;
    if (delayReason.length > 0 && isDelayed === undefined) {
      setFields.isDelayed = true;
    }
  }

  const updateDoc = { $set: setFields };

  if (delta !== undefined && delta !== null) {
    if (delta < 0) {
      filter.currentSize = { $gte: -delta };
    }
    updateDoc.$inc = { currentSize: delta };
  } else if (newSize !== undefined) {
    setFields.currentSize = Math.max(0, newSize);
  } else if (currentSize !== undefined) {
    setFields.currentSize = Math.max(0, currentSize);
  }

  const updatedQueue = await Queue.findOneAndUpdate(filter, updateDoc, {
    new: true,
    runValidators: true,
  });

  if (!updatedQueue) {
    return res.status(409).json({
      message: 'Queue size cannot be negative.',
    });
  }

  const previousSize =
    delta !== undefined && delta !== null
      ? updatedQueue.currentSize - delta
      : existingQueue.currentSize;

  const estimate = calculateWaitEstimate({
    queueSize: updatedQueue.currentSize,
    activeCounters: updatedQueue.activeCounters,
    avgServiceTime: updatedQueue.avgServiceTime,
    isDelayed: updatedQueue.isDelayed,
    delayReason: updatedQueue.delayReason,
  });

  let auditLog = null;
  try {
    const now = new Date();
    const resolvedDate = date || now.toISOString().slice(0, 10);
    const resolvedHour = hourSlot !== undefined ? hourSlot : now.getHours();
    const resolvedSource =
      source ||
      (req.user.role === 'ORGANIZATION_ADMIN' || req.user.role === 'SUPER_ADMIN'
        ? 'ADMIN_MANUAL'
        : 'STAFF_CONSOLE');

    auditLog = await QueueUpdate.create({
      queueId: updatedQueue._id,
      serviceId: updatedQueue.serviceId,
      officeId: updatedQueue.officeId,
      departmentId: updatedQueue.departmentId,
      type: 'QUEUE_UPDATE',
      previousSize,
      newSize: updatedQueue.currentSize,
      avgServiceTime: updatedQueue.avgServiceTime,
      activeCounters: updatedQueue.activeCounters,
      estimatedWaitMin: estimate.minWaitMinutes,
      estimatedWaitMax: estimate.maxWaitMinutes,
      delayReason: updatedQueue.delayReason,
      date: resolvedDate,
      hourSlot: resolvedHour,
      source: resolvedSource,
      updatedBy: req.user.id,
    });
  } catch (auditErr) {
    console.error('Failed to write QueueUpdate audit log:', auditErr);
  }

  const eventData = {
    type: 'QUEUE_UPDATE',
    queueId: updatedQueue._id.toString(),
    serviceId: updatedQueue.serviceId.toString(),
    currentSize: updatedQueue.currentSize,
    estimate,
    auditLog,
  };
  queueEvents.publishOfficeUpdate(updatedQueue.officeId, eventData);
  emitQueueUpdated(updatedQueue.officeId, eventData);

  res.json({ queue: updatedQueue, estimate, auditLog });
};

const updateQueue = asyncHandler(mutateQueue);
const addQueueUpdate = asyncHandler(mutateQueue);

const submitObservation = asyncHandler(async (req, res) => {
  const { officeId, serviceId, crowdLevel, observedWaitMinutes, note } = req.body;
  if (!officeId || !serviceId || !crowdLevel) {
    return res.status(400).json({
      message: 'officeId, serviceId, and crowdLevel (LOW, MODERATE, HIGH) are required.',
    });
  }
  if (!['LOW', 'MODERATE', 'HIGH'].includes(crowdLevel)) {
    return res.status(400).json({ message: 'crowdLevel must be LOW, MODERATE, or HIGH.' });
  }

  // Safeguard: observations are stored separately and NEVER overwrite Queue.currentSize
  const observation = await VisitorObservation.create({
    officeId,
    serviceId,
    userId: req.user ? req.user.id : null,
    crowdLevel,
    observedWaitMinutes:
      observedWaitMinutes !== undefined && observedWaitMinutes !== ''
        ? Number(observedWaitMinutes)
        : null,
    note: note ? String(note).trim() : '',
  });

  res.status(201).json({
    message: 'Observation recorded. Official staff counts remain unchanged.',
    observation,
  });
});

const submitFeedback = asyncHandler(async (req, res) => {
  const { officeId, serviceId, rating, accuracy, comment } = req.body;
  if (!officeId || !rating) {
    return res.status(400).json({ message: 'officeId and rating (1-5) are required.' });
  }

  const feedback = await Feedback.create({
    officeId,
    serviceId: serviceId || null,
    userId: req.user ? req.user.id : null,
    rating: Math.max(1, Math.min(5, Number(rating))),
    accuracy: ['ACCURATE', 'SLIGHTLY_OFF', 'INACCURATE'].includes(accuracy)
      ? accuracy
      : 'ACCURATE',
    comment: comment ? String(comment).trim() : '',
  });

  res.status(201).json({
    message: 'Thank you for your accuracy feedback!',
    feedback,
  });
});

module.exports = {
  getQueueByService,
  getQueuesByOffice,
  streamOfficeQueues,
  updateQueue,
  addQueueUpdate,
  submitObservation,
  submitFeedback,
};
