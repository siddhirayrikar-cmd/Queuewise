const mongoose = require('mongoose');

const visitorObservationSchema = new mongoose.Schema(
  {
    officeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Office',
      required: true,
      index: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    crowdLevel: {
      type: String,
      enum: ['LOW', 'MODERATE', 'HIGH'],
      required: true,
    },
    observedWaitMinutes: {
      type: Number,
      min: 0,
      max: 300,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 240,
      default: '',
    },
  },
  { timestamps: true }
);

visitorObservationSchema.index({ serviceId: 1, createdAt: -1 });

module.exports = mongoose.model('VisitorObservation', visitorObservationSchema);
