const Organization = require('../models/Organization');
const Office = require('../models/Office');
const Department = require('../models/Department');
const Service = require('../models/Service');
const Counter = require('../models/Counter');
const Queue = require('../models/Queue');
const QueueUpdate = require('../models/QueueUpdate');
const VisitorObservation = require('../models/VisitorObservation');
const Feedback = require('../models/Feedback');
const { asyncHandler } = require('../middleware/errorHandler');
const {
  calculateWaitEstimate,
  blendObservations,
  buildRecommendedVisitTimes,
} = require('../services/estimationService');

const listOffices = asyncHandler(async (req, res) => {
  const { q, category, city, organizationId, includeInactive } = req.query;
  const filter = {};
  if (includeInactive !== 'true') {
    filter.isActive = true;
  }
  if (category && category !== 'All') {
    filter.category = category;
  }
  if (city) {
    filter.city = new RegExp(city.trim(), 'i');
  }
  if (organizationId) {
    filter.organizationId = organizationId;
  }
  if (q && q.trim()) {
    const regex = new RegExp(q.trim(), 'i');
    filter.$or = [{ name: regex }, { address: regex }, { city: regex }, { category: regex }];
  }

  const offices = await Office.find(filter)
    .populate('organizationId', 'name type')
    .sort({ name: 1 })
    .lean();

  const officeIds = offices.map((o) => o._id);
  const [queues, counters] = await Promise.all([
    Queue.find({ officeId: { $in: officeIds } }).lean(),
    Counter.find({ officeId: { $in: officeIds } }).lean(),
  ]);

  const enriched = offices.map((office) => {
    const officeQueues = queues.filter(
      (qu) => qu.officeId.toString() === office._id.toString()
    );
    const officeCounters = counters.filter(
      (c) => c.officeId.toString() === office._id.toString()
    );
    const openCounters = officeCounters.filter((c) => c.status === 'OPEN').length;
    const closedCounters = officeCounters.length - openCounters;

    let totalWaiting = 0;
    let bestEstimate = null;
    let latestUpdate = null;

    officeQueues.forEach((qu) => {
      totalWaiting += qu.currentSize;
      const est = calculateWaitEstimate({
        queueSize: qu.currentSize,
        activeCounters: qu.activeCounters,
        avgServiceTime: qu.avgServiceTime,
        isDelayed: qu.isDelayed,
        delayReason: qu.delayReason,
      });
      if (
        !bestEstimate ||
        (!est.isClosed && (bestEstimate.isClosed || est.baseWaitMinutes < bestEstimate.baseWaitMinutes))
      ) {
        bestEstimate = est;
      }
      if (!latestUpdate || new Date(qu.lastOfficialUpdateAt) > new Date(latestUpdate)) {
        latestUpdate = qu.lastOfficialUpdateAt;
      }
    });

    return {
      ...office,
      summary: {
        serviceCount: officeQueues.length,
        totalWaiting,
        openCounters,
        closedCounters,
        lastOfficialUpdateAt: latestUpdate,
        overallEstimate:
          bestEstimate ||
          calculateWaitEstimate({ queueSize: 0, activeCounters: openCounters, avgServiceTime: 5 }),
      },
    };
  });

  res.json({ offices: enriched });
});

const getOfficeDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const office = await Office.findById(id).populate('organizationId', 'name type').lean();
  if (!office) {
    return res.status(404).json({ message: 'Office not found.' });
  }

  const [departments, services, counters, queues, observations, feedbacks, hourlyAgg] =
    await Promise.all([
      Department.find({ officeId: id, isActive: true }).sort({ name: 1 }).lean(),
      Service.find({ officeId: id }).sort({ name: 1 }).lean(),
      Counter.find({ officeId: id }).sort({ name: 1 }).lean(),
      Queue.find({ officeId: id }).populate('updatedBy', 'name role').lean(),
      VisitorObservation.find({ officeId: id }).sort({ createdAt: -1 }).limit(15).lean(),
      Feedback.find({ officeId: id }).sort({ createdAt: -1 }).limit(10).lean(),
      QueueUpdate.aggregate([
        { $match: { officeId: office._id } },
        {
          $project: {
            hour: { $hour: '$createdAt' },
            avgEst: { $avg: ['$estimatedWaitMin', '$estimatedWaitMax'] },
          },
        },
        { $group: { _id: '$hour', avgWait: { $avg: '$avgEst' } } },
        { $project: { _id: 0, hour: '$_id', avgWait: 1 } },
      ]),
    ]);

  const queueByService = new Map(queues.map((q) => [q.serviceId.toString(), q]));

  const departmentsWithDetails = departments.map((dept) => {
    const deptCounters = counters.filter(
      (c) => c.departmentId.toString() === dept._id.toString()
    );
    const openCountersCount = deptCounters.filter((c) => c.status === 'OPEN').length;
    const closedCountersCount = deptCounters.length - openCountersCount;

    const deptServices = services
      .filter((s) => s.departmentId.toString() === dept._id.toString())
      .map((service) => {
        const q = queueByService.get(service._id.toString());
        const activeCounters = q ? q.activeCounters : openCountersCount;
        const estimate = calculateWaitEstimate({
          queueSize: q ? q.currentSize : 0,
          activeCounters,
          avgServiceTime: q ? q.avgServiceTime : service.avgServiceTimeMinutes,
          isDelayed: q ? q.isDelayed : false,
          delayReason: q ? q.delayReason : '',
        });

        const serviceObs = observations.filter(
          (o) => o.serviceId.toString() === service._id.toString()
        );
        const observationInsight = blendObservations({
          estimate,
          lastOfficialUpdateAt: q ? q.lastOfficialUpdateAt : null,
          observations: serviceObs,
        });

        return {
          ...service,
          queue: q || null,
          openCounters: openCountersCount,
          closedCounters: closedCountersCount,
          estimate,
          observationInsight,
        };
      });

    return {
      ...dept,
      counters: deptCounters,
      openCountersCount,
      closedCountersCount,
      services: deptServices,
    };
  });

  const recommendedTimes = buildRecommendedVisitTimes(hourlyAgg);

  res.json({
    office,
    departments: departmentsWithDetails,
    recommendedTimes,
    recentObservations: observations.slice(0, 6),
    recentFeedback: feedbacks.slice(0, 5),
  });
});

const createOffice = asyncHandler(async (req, res) => {
  const { organizationId, name, category, address, city, operatingHours } = req.body;
  const orgId =
    req.user.role === 'ORGANIZATION_ADMIN' ? req.user.organizationId || organizationId : organizationId;

  if (!orgId || !name || !address || !city) {
    return res.status(400).json({
      message: 'organizationId, name, address, and city are required.',
    });
  }

  const office = await Office.create({
    organizationId: orgId,
    name: name.trim(),
    category: category || 'Retail Branch',
    address: address.trim(),
    city: city.trim(),
    operatingHours: operatingHours || '09:30 AM - 04:30 PM',
  });

  res.status(201).json({ office });
});

const updateOffice = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const office = await Office.findById(id);
  if (!office) return res.status(404).json({ message: 'Office not found.' });

  if (
    req.user.role === 'ORGANIZATION_ADMIN' &&
    req.user.organizationId &&
    office.organizationId.toString() !== req.user.organizationId
  ) {
    return res.status(403).json({ message: 'Forbidden: office belongs to another organization.' });
  }

  const allowed = ['name', 'category', 'address', 'city', 'operatingHours', 'isActive'];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) office[field] = req.body[field];
  });
  await office.save();
  res.json({ office });
});

const deleteOffice = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const office = await Office.findById(id);
  if (!office) return res.status(404).json({ message: 'Office not found.' });

  if (
    req.user.role === 'ORGANIZATION_ADMIN' &&
    req.user.organizationId &&
    office.organizationId.toString() !== req.user.organizationId
  ) {
    return res.status(403).json({ message: 'Forbidden: cannot delete another organization office.' });
  }

  office.isActive = false;
  await office.save();
  res.json({ message: 'Office deactivated.', office });
});

const listDepartments = asyncHandler(async (req, res) => {
  const departments = await Department.find({ officeId: req.params.id, isActive: true })
    .sort({ name: 1 })
    .lean();
  res.json({ departments });
});

const createDepartment = asyncHandler(async (req, res) => {
  const officeId = req.params.id || req.body.officeId;
  const { name, description } = req.body;
  if (!officeId || !name) {
    return res.status(400).json({ message: 'officeId and department name are required.' });
  }
  const department = await Department.create({
    officeId,
    name: name.trim(),
    description: description || '',
  });
  res.status(201).json({ department });
});

const createService = asyncHandler(async (req, res) => {
  const officeId = req.params.id || req.body.officeId;
  const { departmentId, name, description, avgServiceTimeMinutes } = req.body;
  if (!officeId || !departmentId || !name) {
    return res.status(400).json({ message: 'officeId, departmentId, and name are required.' });
  }

  const service = await Service.create({
    officeId,
    departmentId,
    name: name.trim(),
    description: description || '',
    avgServiceTimeMinutes: Number(avgServiceTimeMinutes) || 5,
  });

  const openCounters = await Counter.countDocuments({ departmentId, status: 'OPEN' });
  const queue = await Queue.create({
    serviceId: service._id,
    officeId,
    departmentId,
    currentSize: 0,
    avgServiceTime: service.avgServiceTimeMinutes,
    activeCounters: openCounters,
    updatedBy: req.user ? req.user.id : null,
  });

  res.status(201).json({ service, queue });
});

const listOrganizations = asyncHandler(async (_req, res) => {
  const organizations = await Organization.find().sort({ createdAt: -1 }).lean();
  res.json({ organizations });
});

const createOrganization = asyncHandler(async (req, res) => {
  const { name, type, description, contactEmail } = req.body;
  if (!name) return res.status(400).json({ message: 'Organization name is required.' });
  const organization = await Organization.create({
    name: name.trim(),
    type: type || 'BANK',
    description: description || '',
    contactEmail: contactEmail || '',
  });
  res.status(201).json({ organization });
});

const updateOrganization = asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.params.orgId);
  if (!org) return res.status(404).json({ message: 'Organization not found.' });
  ['name', 'type', 'description', 'contactEmail', 'isActive'].forEach((k) => {
    if (req.body[k] !== undefined) org[k] = req.body[k];
  });
  await org.save();
  res.json({ organization: org });
});

module.exports = {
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
};
