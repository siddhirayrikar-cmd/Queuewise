require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const Office = require('../models/Office');

async function backfillOfficeTimezone() {
  await connectDB();
  try {
    const result = await Office.updateMany(
      { $or: [{ timezone: { $exists: false } }, { timezone: null }, { timezone: '' }] },
      { $set: { timezone: 'Asia/Kolkata' } }
    );
    console.log(
      `Backfill complete: ${result.modifiedCount} office(s) updated with default timezone 'Asia/Kolkata'.`
    );
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) {
  backfillOfficeTimezone().catch((err) => {
    console.error('Backfill failed:', err);
    process.exit(1);
  });
}

module.exports = { backfillOfficeTimezone };
