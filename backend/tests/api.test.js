process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { seedDatabase } = require('../src/seed/seedData');

let staffToken;
let publicToken;
let adminToken;
let superToken;
let branchId;
let branchQueueId;
let branchCounterClosedId;
let branchServiceId;

describe('QueueWise Banking REST API & RBAC Integration Tests', () => {
  before(async () => {
    await connectDB();
    await seedDatabase({ silent: true });

    const [staffRes, publicRes, adminRes, superRes, officesRes] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ email: 'staff.teller@queuewise.io', password: 'Password123!' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'customer@queuewise.io', password: 'Password123!' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'admin.bank@queuewise.io', password: 'Password123!' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'superadmin@queuewise.io', password: 'Password123!' }),
      request(app).get('/api/offices'),
    ]);

    staffToken = staffRes.body.token;
    publicToken = publicRes.body.token;
    adminToken = adminRes.body.token;
    superToken = superRes.body.token;

    const mainBranch = officesRes.body.offices.find((o) => o.name.includes('Shivajinagar'));
    branchId = mainBranch._id;

    const detailRes = await request(app).get(`/api/offices/${branchId}`);
    const tellerDept = detailRes.body.departments.find((d) => d.name === 'Cash & Teller Services');
    const cashSvc = tellerDept.services.find((s) => s.name === 'Cash Deposit / Withdrawal');
    branchQueueId = cashSvc.queue._id;
    branchServiceId = cashSvc._id;
    branchCounterClosedId = tellerDept.counters.find((c) => c.status === 'CLOSED')._id;
  });

  after(async () => {
    await disconnectDB();
  });

  it('allows public bank branch search and detail lookup without authentication', async () => {
    const res = await request(app).get('/api/offices?category=Retail%20Branch');
    assert.equal(res.status, 200);
    assert.equal(res.body.offices.length, 1);
    assert.ok(res.body.offices[0].summary.overallEstimate.waitRangeLabel);
  });

  it('rejects unauthenticated or PUBLIC_USER queue mutations with 401/403', async () => {
    const unauth = await request(app)
      .post(`/api/queues/${branchQueueId}/update`)
      .send({ delta: 1 });
    assert.equal(unauth.status, 401);

    const forbidden = await request(app)
      .post(`/api/queues/${branchQueueId}/update`)
      .set('Authorization', `Bearer ${publicToken}`)
      .send({ delta: 1 });
    assert.equal(forbidden.status, 403);
  });

  it('rejects wrong-branch STAFF queue mutations with 403', async () => {
    const loansStaffLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff.loans@queuewise.io', password: 'Password123!' });

    const res = await request(app)
      .post(`/api/queues/${branchQueueId}/update`)
      .set('Authorization', `Bearer ${loansStaffLogin.body.token}`)
      .send({ delta: 1 });
    assert.equal(res.status, 403);
  });

  it('allows assigned teller STAFF to update queue (+1/-1) and toggle counter status', async () => {
    const qRes = await request(app)
      .post(`/api/queues/${branchQueueId}/update`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ delta: 2 });
    assert.equal(qRes.status, 200);
    assert.equal(qRes.body.queue.currentSize, 14);
    assert.ok(qRes.body.auditLog._id);

    const cRes = await request(app)
      .put(`/api/counters/${branchCounterClosedId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'OPEN' });
    assert.equal(cRes.status, 200);
    assert.equal(cRes.body.openCountersInDepartment, 3);
  });

  it('records public customer observations without overriding official staff queue count', async () => {
    const before = await request(app).get(`/api/queues/service/${branchServiceId}`);
    const officialSizeBefore = before.body.queue.currentSize;

    const obsRes = await request(app)
      .post('/api/queues/observations')
      .send({
        officeId: branchId,
        serviceId: branchServiceId,
        crowdLevel: 'HIGH',
        observedWaitMinutes: 50,
        note: 'Long line at teller window',
      });
    assert.equal(obsRes.status, 201);

    const afterObs = await request(app).get(`/api/queues/service/${branchServiceId}`);
    assert.equal(afterObs.body.queue.currentSize, officialSizeBefore);
  });

  it('returns branch analytics for ORGANIZATION_ADMIN and platform analytics for SUPER_ADMIN', async () => {
    const officeAnalytics = await request(app)
      .get(`/api/analytics/office/${branchId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(officeAnalytics.status, 200);
    assert.ok(officeAnalytics.body.peakHours.length > 0);
    assert.ok(officeAnalytics.body.kpis.totalCounters >= 3);

    const platformAnalytics = await request(app)
      .get('/api/analytics/platform')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(platformAnalytics.status, 200);
    assert.equal(platformAnalytics.body.kpis.totalOrganizations, 3);
  });
});
