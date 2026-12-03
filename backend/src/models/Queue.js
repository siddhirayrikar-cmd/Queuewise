const mongoose = require('mongoose');

const queueSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
      unique: true,
    },
    officeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Office',
      required: true,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    currentSize: {
      type: Number,
      default: 0,
      min: 0,
    },
    avgServiceTime: {
      type: Number,
      default: 5,
      min: 1,
      max: 180,
    },
    activeCounters: {
      type: Number,
      default: 1,
      min: 0,
    },
    delayReason: {
      type: String,
      trim: true,
      default: '',
    },
    isDelayed: {
      type: Boolean,
      default: false,
    },
    lastOfficialUpdateAt: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Queue', queueSchema);
