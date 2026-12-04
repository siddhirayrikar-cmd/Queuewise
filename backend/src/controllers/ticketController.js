const mongoose = require('mongoose');
const { z } = require('zod');
const Ticket = require('../models/Ticket');
const Office = require('../models/Office');
const Service = require('../models/Service');
const Queue = require('../models/Queue');
const { asyncHandler } = require('../middleware/errorHandler');
const { canAccessOffice } = require('../middleware/auth');
const { parseBody } = require('../utils/validation');
const {
  calculateWaitEstimate,
  estimateAbandonmentRate,
} = require('../services/estimationService');
const queueEvents = require('../services/queueEvents');

const issueTicketSchema = z.object({
  officeId: z.string().min(1),
  serviceId: z.string().min(1),
});

async function syncQueueFromTickets(queue) {
  const openCount = await Ticket.countDocuments({
    serviceId: queue.serviceId,
    status: { $in: ['WAITING', 'CALLED'] },
  });

  const recentCompleted = await Ticket.find({
    serviceId: queue.serviceId,
    status: { $in: ['SERVED', 'NO_SHOW', 'CANCELLED'] },
  })
    .sort({ updatedAt: -1 })
    .limit(30)
    .lean();

  const durations = recentCompleted
    .filter((t) => t.status === 'SERVED' && typeof t.serviceDurationMinutes === 'number' && t.serviceDurationMinutes > 0)
    .map((t) => t.serviceDurationMinutes)
    .reverse();

  const abandonmentRate = estimateAbandonmentRate(recentCompleted);

  const updatedQueue = await Queue.findByIdAndUpdate(
    queue._id,
    {
      $set: {
        currentSize: openCount,
        lastOfficialUpdateAt: new Date(),
      },
    },
    { new: true }
  );

  const estimate = calculateWaitEstimate({
    queueSize: updatedQueue.currentSize,
    activeCounters: updatedQueue.activeCounters,
    avgServiceTime: updatedQueue.avgServiceTime,
    serviceDurations: durations,
    abandonmentRate,
    isDelayed: updatedQueue.isDelayed,
    delayReason: updatedQueue.delayReason,
  });

  queueEvents.publishOfficeUpdate(queue.officeId, {
    type: 'TICKET_SYNC',
    serviceId: queue.serviceId.toString(),
    queueId: queue._id.toString(),
    currentSize: updatedQueue.currentSize,
    estimate,
  });

  return { updatedQueue, estimate };
}

const listOfficeTickets = asyncHandler(async (req, res) => {
  const { officeId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(officeId)) {
    return res.status(400).json({ message: 'Invalid office ID.' });
  }
  if (!(await canAccessOffice(req.user, officeId))) {
    return res.status(403).json({ message: 'Forbidden: cannot view tickets for this office.' });
  }

  const tickets = await Ticket.find({ officeId })
    .populate('serviceId', 'name')
    .sort({ issuedAt: -1 })
    .limit(100)
    .lean();

  res.json({ tickets });
});

const issueTicket = asyncHandler(async (req, res) => {
  const parsed = parseBody(issueTicketSchema, req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.message, errors: parsed.errors });
  }
  const { officeId, serviceId } = parsed.data;
  if (!mongoose.Types.ObjectId.isValid(officeId) || !mongoose.Types.ObjectId.isValid(serviceId)) {
    return res.status(400).json({ message: 'Invalid officeId or serviceId.' });
  }

  const office = await Office.findById(officeId).lean();
  if (!office || !office.isActive) {
    return res.status(404).json({ message: 'Office not found.' });
  }
  if (!office.ticketingEnabled) {
    return res.status(400).json({ message: 'Ticketing is not enabled for this office.' });
  }

  const [service, queue] = await Promise.all([
    Service.findOne({ _id: serviceId, officeId }).lean(),
    Queue.findOne({ serviceId, officeId }),
  ]);
  if (!service || !queue) {
    return res.status(404).json({ message: 'Service or queue not found for this office.' });
  }

  const countToday = await Ticket.countDocuments({ officeId });
  const tokenNumber = `T-${String(countToday + 1).padStart(3, '0')}`;

  const ticket = await Ticket.create({
    officeId,
    departmentId: service.departmentId,
    serviceId,
    queueId: queue._id,
    tokenNumber,
    status: 'WAITING',
    issuedAt: new Date(),
    issuedBy: req.user ? req.user.id : null,
  });

  const { updatedQueue, estimate } = await syncQueueFromTickets(queue);
  res.status(201).json({ ticket, queue: updatedQueue, estimate });
});

const callNextTicket = asyncHandler(async (req, res) => {
  const { serviceId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(serviceId)) {
    return res.status(400).json({ message: 'Invalid service ID.' });
  }

  const queue = await Queue.findOne({ serviceId });
  if (!queue) {
    return res.status(404).json({ message: 'Queue not found for this service.' });
  }
  if (!(await canAccessOffice(req.user, queue.officeId))) {
    return res.status(403).json({ message: 'Forbidden: you are not assigned to this office.' });
  }

  const ticket = await Ticket.findOneAndUpdate(
    { serviceId, status: 'WAITING' },
    { $set: { status: 'CALLED', calledAt: new Date(), handledBy: req.user.id } },
    { sort: { issuedAt: 1 }, new: true }
  );

  if (!ticket) {
    return res.status(404).json({ message: 'No waiting tickets in queue.' });
  }

  const { updatedQueue, estimate } = await syncQueueFromTickets(queue);
  res.json({ ticket, queue: updatedQueue, estimate });
});

const serveTicket = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'Invalid ticket ID.' });
  }

  const ticket = await Ticket.findById(id);
  if (!ticket) {
    return res.status(404).json({ message: 'Ticket not found.' });
  }
  if (!(await canAccessOffice(req.user, ticket.officeId))) {
    return res.status(403).json({ message: 'Forbidden: you are not assigned to this office.' });
  }
  if (!['WAITING', 'CALLED'].includes(ticket.status)) {
    return res.status(409).json({ message: `Ticket is already ${ticket.status}.` });
  }

  const servedAt = new Date();
  const startRef = ticket.calledAt || ticket.issuedAt;
  const durationMins = Math.max(1, Math.round((servedAt.getTime() - startRef.getTime()) / 60000));

  ticket.status = 'SERVED';
  ticket.servedAt = servedAt;
  ticket.serviceDurationMinutes = durationMins;
  ticket.handledBy = req.user.id;
  await ticket.save();

  const queue = await Queue.findById(ticket.queueId);
  const { updatedQueue, estimate } = await syncQueueFromTickets(queue);
  res.json({ ticket, queue: updatedQueue, estimate });
});

const markNoShow = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'Invalid ticket ID.' });
  }

  const ticket = await Ticket.findById(id);
  if (!ticket) {
    return res.status(404).json({ message: 'Ticket not found.' });
  }
  if (!(await canAccessOffice(req.user, ticket.officeId))) {
    return res.status(403).json({ message: 'Forbidden: you are not assigned to this office.' });
  }
  if (!['WAITING', 'CALLED'].includes(ticket.status)) {
    return res.status(409).json({ message: `Ticket is already ${ticket.status}.` });
  }

  ticket.status = 'NO_SHOW';
  ticket.noShowAt = new Date();
  ticket.handledBy = req.user.id;
  await ticket.save();

  const queue = await Queue.findById(ticket.queueId);
  const { updatedQueue, estimate } = await syncQueueFromTickets(queue);
  res.json({ ticket, queue: updatedQueue, estimate });
});

module.exports = {
  listOfficeTickets,
  issueTicket,
  callNextTicket,
  serveTicket,
  markNoShow,
};
