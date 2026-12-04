const mongoose = require('mongoose');

const queueUpdateSchema = new mongoose.Schema(
  {
    queueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Queue',
      required: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
      index: true,
    },
    officeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Office',
      required: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
    },
    type: {
      type: String,
      enum: ['QUEUE_UPDATE', 'COUNTER_CHANGE'],
      default: 'QUEUE_UPDATE',
      index: true,
    },
    previousSize: {
      type: Number,
      required: true,
    },
    newSize: {
      type: Number,
      required: true,
    },
    previousActiveCounters: {
      type: Number,
      default: null,
    },
    newActiveCounters: {
      type: Number,
      default: null,
    },
    avgServiceTime: {
      type: Number,
      required: true,
    },
    activeCounters: {
      type: Number,
      required: true,
    },
    estimatedWaitMin: {
      type: Number,
      default: 0,
    },
    estimatedWaitMax: {
      type: Number,
      default: 0,
    },
    delayReason: {
      type: String,
      default: '',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

queueUpdateSchema.index({ officeId: 1, createdAt: -1 });

module.exports = mongoose.model('QueueUpdate', queueUpdateSchema);
