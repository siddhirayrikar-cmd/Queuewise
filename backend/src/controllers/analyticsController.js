const mongoose = require('mongoose');
const Organization = require('../models/Organization');
const Office = require('../models/Office');
const Queue = require('../models/Queue');
const QueueUpdate = require('../models/QueueUpdate');
const Counter = require('../models/Counter');
const VisitorObservation = require('../models/VisitorObservation');
const Feedback = require('../models/Feedback');
const { User } = require('../models/User');
const { asyncHandler } = require('../middleware/errorHandler');
const { canAccessOffice } = require('../middleware/auth');

const getOfficeAnalytics = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'Invalid office ID.' });
  }

  if (!(await canAccessOffice(req.user, id))) {
    return res.status(403).json({ message: 'Forbidden: cannot access analytics for this office.' });
  }

  const office = await Office.findById(id).populate('organizationId', 'name').lean();
  if (!office) {
    return res.status(404).json({ message: 'Office not found.' });
  }

  const officeObjId = new mongoose.Types.ObjectId(id);
  const timezone = office.timezone || 'Asia/Kolkata';

  const [
    queues,
    counters,
    hourlyUpdates,
    dayOfWeekUpdates,
    dailyTrend,
    recentLogs,
    totalUpdatesCount,
    feedbackAgg,
    observationCount,
  ] = await Promise.all([
    Queue.find({ officeId: id }).populate('serviceId', 'name').populate('departmentId', 'name').lean(),
    Counter.find({ officeId: id }).populate('departmentId', 'name').lean(),
    QueueUpdate.aggregate([
      { $match: { officeId: officeObjId, type: { $ne: 'COUNTER_CHANGE' } } },
      {
        $project: {
          hour: { $hour: { date: '$createdAt', timezone } },
          newSize: 1,
          avgEst: { $avg: ['$estimatedWaitMin', '$estimatedWaitMax'] },
        },
      },
      {
        $group: {
          _id: '$hour',
          avgQueueSize: { $avg: '$newSize' },
          avgWaitMinutes: { $avg: '$avgEst' },
          updatesCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    QueueUpdate.aggregate([
      { $match: { officeId: officeObjId, type: { $ne: 'COUNTER_CHANGE' } } },
      {
        $project: {
          dayOfWeek: { $dayOfWeek: { date: '$createdAt', timezone } },
          newSize: 1,
          avgEst: { $avg: ['$estimatedWaitMin', '$estimatedWaitMax'] },
        },
      },
      {
        $group: {
          _id: '$dayOfWeek',
          avgQueueSize: { $avg: '$newSize' },
          avgWaitMinutes: { $avg: '$avgEst' },
          updatesCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    QueueUpdate.aggregate([
      { $match: { officeId: officeObjId, type: { $ne: 'COUNTER_CHANGE' } } },
      {
        $project: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone } },
          newSize: 1,
          avgEst: { $avg: ['$estimatedWaitMin', '$estimatedWaitMax'] },
        },
      },
      {
        $group: {
          _id: '$date',
          avgQueueSize: { $avg: '$newSize' },
          avgWaitMinutes: { $avg: '$avgEst' },
          updatesCount: { $sum: 1 },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 14 },
    ]),
    QueueUpdate.find({ officeId: id })
      .populate('serviceId', 'name')
      .populate('updatedBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
    QueueUpdate.countDocuments({ officeId: id }),
    Feedback.aggregate([
      { $match: { officeId: officeObjId } },
      {
        $group: {
          _id: '$accuracy',
          count: { $sum: 1 },
          avgRating: { $avg: '$rating' },
        },
      },
    ]),
    VisitorObservation.countDocuments({ officeId: id }),
  ]);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const peakHours = hourlyUpdates.map((h) => ({
    hour: h._id,
    label: `${String(h._id).padStart(2, '0')}:00`,
    avgQueueSize: Math.round(h.avgQueueSize * 10) / 10,
    avgWaitMinutes: Math.round(h.avgWaitMinutes),
    updatesCount: h.updatesCount,
  }));

  const busiestDays = dayOfWeekUpdates.map((d) => ({
    dayIndex: d._id,
    day: dayNames[(d._id - 1) % 7],
    avgQueueSize: Math.round(d.avgQueueSize * 10) / 10,
    avgWaitMinutes: Math.round(d.avgWaitMinutes),
    updatesCount: d.updatesCount,
  }));

  const openCounters = counters.filter((c) => c.status === 'OPEN').length;
  const counterUtilizationRate =
    counters.length > 0 ? Math.round((openCounters / counters.length) * 100) : 0;

  const avgCurrentWait =
    queues.length > 0
      ? Math.round(
          queues.reduce(
            (sum, q) =>
              sum +
              (q.activeCounters > 0 ? (q.currentSize / q.activeCounters) * q.avgServiceTime : 0),
            0
          ) / queues.length
        )
      : 0;

  const totalWaitingNow = queues.reduce((sum, q) => sum + q.currentSize, 0);

  res.json({
    office,
    kpis: {
      totalWaitingNow,
      avgCurrentWaitMinutes: avgCurrentWait,
      openCounters,
      totalCounters: counters.length,
      counterUtilizationRate,
      observationCount,
      totalUpdatesLogged: totalUpdatesCount,
    },
    peakHours,
    busiestDays,
    dailyTrend: dailyTrend.map((d) => ({
      date: d._id,
      avgQueueSize: Math.round(d.avgQueueSize * 10) / 10,
      avgWaitMinutes: Math.round(d.avgWaitMinutes),
      updatesCount: d.updatesCount,
    })),
    timezone,
    serviceBreakdown: queues.map((q) => ({
      serviceId: q.serviceId?._id,
      serviceName: q.serviceId?.name || 'Service',
      departmentName: q.departmentId?.name || 'Department',
      currentSize: q.currentSize,
      avgServiceTime: q.avgServiceTime,
      activeCounters: q.activeCounters,
      isDelayed: q.isDelayed,
      delayReason: q.delayReason,
    })),
    counters,
    feedbackSummary: feedbackAgg,
    recentLogs,
  });
});

const getPlatformAnalytics = asyncHandler(async (_req, res) => {
  const [
    totalOrganizations,
    activeOrganizations,
    totalOffices,
    totalUsers,
    totalQueues,
    totalUpdates,
    totalObservations,
    totalFeedback,
    organizations,
  ] = await Promise.all([
    Organization.countDocuments(),
    Organization.countDocuments({ isActive: true }),
    Office.countDocuments({ isActive: true }),
    User.countDocuments(),
    Queue.countDocuments(),
    QueueUpdate.countDocuments(),
    VisitorObservation.countDocuments(),
    Feedback.countDocuments(),
    Organization.find().sort({ createdAt: -1 }).lean(),
  ]);

  res.json({
    kpis: {
      totalOrganizations,
      activeOrganizations,
      totalOffices,
      totalUsers,
      totalQueues,
      totalUpdates,
      totalObservations,
      totalFeedback,
    },
    organizations,
  });
});

module.exports = {
  getOfficeAnalytics,
  getPlatformAnalytics,
};
