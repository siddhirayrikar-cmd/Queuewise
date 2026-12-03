const Queue = require('../models/Queue');
const QueueUpdate = require('../models/QueueUpdate');
const Service = require('../models/Service');
const Counter = require('../models/Counter');
const VisitorObservation = require('../models/VisitorObservation');
const Feedback = require('../models/Feedback');
const { asyncHandler } = require('../middleware/errorHandler');
const { canAccessOffice } = require('../middleware/auth');
const { calculateWaitEstimate, blendObservations } = require('../services/estimationService');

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

const mutateQueue = async (req, res) => {
  const { id } = req.params;
  const queue = await Queue.findById(id);
  if (!queue) {
    return res.status(404).json({ message: 'Queue not found.' });
  }

  if (!canAccessOffice(req.user, queue.officeId)) {
    return res.status(403).json({
      message: 'Forbidden: you are not assigned to this office.',
    });
  }

  const previousSize = queue.currentSize;
  const { currentSize, newSize, delta, avgServiceTime, delayReason, isDelayed } = req.body;

  if (delta !== undefined && delta !== null) {
    queue.currentSize = Math.max(0, queue.currentSize + Number(delta));
  } else if (newSize !== undefined) {
    queue.currentSize = Math.max(0, Number(newSize));
  } else if (currentSize !== undefined) {
    queue.currentSize = Math.max(0, Number(currentSize));
  }

  if (avgServiceTime !== undefined) {
    queue.avgServiceTime = Math.max(1, Math.min(180, Number(avgServiceTime)));
    await Service.findByIdAndUpdate(queue.serviceId, {
      avgServiceTimeMinutes: queue.avgServiceTime,
    });
  }

  if (typeof isDelayed === 'boolean') {
    queue.isDelayed = isDelayed;
    if (!isDelayed) queue.delayReason = '';
  }
  if (delayReason !== undefined) {
    queue.delayReason = String(delayReason).trim();
    if (queue.delayReason.length > 0 && isDelayed === undefined) {
      queue.isDelayed = true;
    }
  }

  // Sync activeCounters from Counter collection
  const openCounters = await Counter.countDocuments({
    departmentId: queue.departmentId,
    status: 'OPEN',
  });
  queue.activeCounters = openCounters;
  queue.lastOfficialUpdateAt = new Date();
  queue.updatedBy = req.user.id;
  await queue.save();

  const estimate = calculateWaitEstimate({
    queueSize: queue.currentSize,
    activeCounters: queue.activeCounters,
    avgServiceTime: queue.avgServiceTime,
    isDelayed: queue.isDelayed,
    delayReason: queue.delayReason,
  });

  const auditLog = await QueueUpdate.create({
    queueId: queue._id,
    serviceId: queue.serviceId,
    officeId: queue.officeId,
    departmentId: queue.departmentId,
    previousSize,
    newSize: queue.currentSize,
    avgServiceTime: queue.avgServiceTime,
    activeCounters: queue.activeCounters,
    estimatedWaitMin: estimate.minWaitMinutes,
    estimatedWaitMax: estimate.maxWaitMinutes,
    delayReason: queue.delayReason,
    updatedBy: req.user.id,
  });

  res.json({ queue, estimate, auditLog });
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
  updateQueue,
  addQueueUpdate,
  submitObservation,
  submitFeedback,
};
