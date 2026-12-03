const mongoose = require('mongoose');

const officeSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Office name is required'],
      trim: true,
      maxlength: 160,
    },
    category: {
      type: String,
      enum: ['Retail Branch', 'Loans & Mortgage', 'Corporate & Forex', 'NRI & Wealth'],
      default: 'Retail Branch',
      index: true,
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      index: true,
    },
    operatingHours: {
      type: String,
      default: '09:00 AM - 06:00 PM',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

officeSchema.index({ name: 'text', address: 'text', city: 'text', category: 'text' });

module.exports = mongoose.model('Office', officeSchema);
