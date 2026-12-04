process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { seedDatabase } = require('../src/seed/seedData');
const Organization = require('../src/models/Organization');
const Office = require('../src/models/Office');
const Department = require('../src/models/Department');
const Service = require('../src/models/Service');
const Queue = require('../src/models/Queue');
const QueueUpdate = require('../src/models/QueueUpdate');
const { User } = require('../src/models/User');

let superToken;

describe('Phase 3: Timezone-Correct Analytics Aggregation Tests', () => {
  before(async () => {
    await connectDB();
    await seedDatabase({ silent: true });

    const superLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'superadmin@queuewise.io', password: 'Password123!' });
    superToken = superLogin.body.token;
  });

  after(async () => {
    await disconnectDB();
  });

  it('aggregates peakHours in the office local IANA timezone instead of UTC', async () => {
    const org = await Organization.findOne({ name: /Sahyadri/i });
    const admin = await User.findOne({ email: 'superadmin@queuewise.io' });

    // Create an office in Asia/Kolkata (+05:30)
    const kolkataOffice = await Office.create({
      organizationId: org._id,
      name: 'Timezone Test Branch',
      category: 'Retail Branch',
      address: 'MG Road',
      city: 'Pune',
      timezone: 'Asia/Kolkata',
    });

    const dept = await Department.create({ officeId: kolkataOffice._id, name: 'General' });
    const svc = await Service.create({
      officeId: kolkataOffice._id,
      departmentId: dept._id,
      name: 'Account Help',
    });
    const queue = await Queue.create({
      serviceId: svc._id,
      officeId: kolkataOffice._id,
      departmentId: dept._id,
      currentSize: 5,
      activeCounters: 1,
    });

    // 04:00:00 UTC == 09:30:00 Asia/Kolkata (hour 9 local)
    const utcFourAm = new Date('2026-06-15T04:00:00.000Z');
    await QueueUpdate.create({
      queueId: queue._id,
      serviceId: svc._id,
      officeId: kolkataOffice._id,
      departmentId: dept._id,
      type: 'QUEUE_UPDATE',
      previousSize: 4,
      newSize: 5,
      avgServiceTime: 5,
      activeCounters: 1,
      estimatedWaitMin: 20,
      estimatedWaitMax: 30,
      updatedBy: admin._id,
      createdAt: utcFourAm,
      updatedAt: utcFourAm,
    });

    const analyticsRes = await request(app)
      .get(`/api/analytics/office/${kolkataOffice._id}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(analyticsRes.status, 200);
    assert.equal(analyticsRes.body.timezone, 'Asia/Kolkata');
    assert.equal(analyticsRes.body.peakHours[0].hour, 9);
  });
});
