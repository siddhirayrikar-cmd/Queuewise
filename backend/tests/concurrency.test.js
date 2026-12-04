process.env.NODE_ENV = 'test';
process.env.USE_MEMORY_DB = 'true';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { seedDatabase } = require('../src/seed/seedData');
const QueueUpdate = require('../src/models/QueueUpdate');

let staffToken;
let branchId;
let branchQueueId;
let branchCounterOpenId;

describe('Phase 2: Concurrency, Counter Audit Logs & DB Connection Tests', () => {
  before(async () => {
    await connectDB();
    await seedDatabase({ silent: true });

    const [staffRes, officesRes] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ email: 'staff.teller@queuewise.io', password: 'Password123!' }),
      request(app).get('/api/offices'),
    ]);

    staffToken = staffRes.body.token;
    const mainBranch = officesRes.body.offices.find((o) => o.name.includes('Shivajinagar'));
    branchId = mainBranch._id;

    const detailRes = await request(app).get(`/api/offices/${branchId}`);
    const tellerDept = detailRes.body.departments.find((d) => d.name === 'Cash & Teller Services');
    branchQueueId = tellerDept.services[0].queue._id;
    branchCounterOpenId = tellerDept.counters.find((c) => c.status === 'OPEN')._id;
  });

  after(async () => {
    await disconnectDB();
  });

  it('handles 50 concurrent +1 and -1 requests atomically with exact final count', async () => {
    // Set known starting size of 25
    const initRes = await request(app)
      .post(`/api/queues/${branchQueueId}/update`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ newSize: 25 });
    assert.equal(initRes.status, 200);
    assert.equal(initRes.body.queue.currentSize, 25);

    // Fire 30 (+1) and 20 (-1) concurrent requests -> net +10 => expected 35
    const ops = [];
    for (let i = 0; i < 30; i++) {
      ops.push(
        request(app)
          .post(`/api/queues/${branchQueueId}/update`)
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ delta: 1 })
      );
    }
    for (let i = 0; i < 20; i++) {
      ops.push(
        request(app)
          .post(`/api/queues/${branchQueueId}/update`)
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ delta: -1 })
      );
    }

    const results = await Promise.all(ops);
    results.forEach((r) => assert.equal(r.status, 200));

    const detailRes = await request(app).get(`/api/offices/${branchId}`);
    const tellerDept = detailRes.body.departments.find((d) => d.name === 'Cash & Teller Services');
    assert.equal(tellerDept.services[0].queue.currentSize, 35);
  });

  it('rejects atomic decrement that would cause negative queue size with 409', async () => {
    const res = await request(app)
      .post(`/api/queues/${branchQueueId}/update`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ delta: -500 });
    assert.equal(res.status, 409);
  });

  it('logs COUNTER_CHANGE audit record when toggling counter status', async () => {
    const beforeCount = await QueueUpdate.countDocuments({
      officeId: branchId,
      type: 'COUNTER_CHANGE',
    });

    const toggleRes = await request(app)
      .put(`/api/counters/${branchCounterOpenId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'CLOSED' });
    assert.equal(toggleRes.status, 200);

    const afterCount = await QueueUpdate.countDocuments({
      officeId: branchId,
      type: 'COUNTER_CHANGE',
    });
    assert.ok(afterCount > beforeCount);

    const latestLog = await QueueUpdate.findOne({
      officeId: branchId,
      type: 'COUNTER_CHANGE',
    })
      .sort({ createdAt: -1 })
      .lean();
    assert.equal(latestLog.type, 'COUNTER_CHANGE');
    assert.equal(typeof latestLog.previousActiveCounters, 'number');
    assert.equal(typeof latestLog.newActiveCounters, 'number');
    assert.notEqual(latestLog.previousActiveCounters, latestLog.newActiveCounters);
  });

  it('throws clear error instead of silent fallback when USE_MEMORY_DB is not true', async () => {
    const prevUseMem = process.env.USE_MEMORY_DB;
    const prevUseInMem = process.env.USE_IN_MEMORY_DB;
    const prevUri = process.env.MONGO_URI;

    await disconnectDB();
    process.env.USE_MEMORY_DB = 'false';
    process.env.USE_IN_MEMORY_DB = 'false';
    process.env.MONGO_URI = 'mongodb://127.0.0.1:59999/nonexistent_db';

    await assert.rejects(
      () => connectDB({ maxRetries: 2, baseDelayMs: 10, timeoutMs: 200 }),
      /Failed to connect to MongoDB/
    );

    process.env.USE_MEMORY_DB = prevUseMem;
    process.env.USE_IN_MEMORY_DB = prevUseInMem;
    process.env.MONGO_URI = prevUri;
    await connectDB();
  });
});
