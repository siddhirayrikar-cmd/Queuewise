process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const request = require('supertest');
const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { seedDatabase } = require('../src/seed/seedData');
const Office = require('../src/models/Office');

let superToken;
let adminToken;
let staffToken;
let otherBranchStaffToken;
let branchId;
let branchServiceId;
let branchQueueId;

describe('Phase 4: SuperAdmin RBAC, SSE Streaming & Ticketing Tests', () => {
  before(async () => {
    await connectDB();
    await seedDatabase({ silent: true });

    const [superRes, adminRes, staffRes, otherStaffRes, officesRes] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ email: 'superadmin@queuewise.io', password: 'Password123!' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'admin.bank@queuewise.io', password: 'Password123!' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'staff.teller@queuewise.io', password: 'Password123!' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'staff.loans@queuewise.io', password: 'Password123!' }),
      request(app).get('/api/offices'),
    ]);

    superToken = superRes.body.token;
    adminToken = adminRes.body.token;
    staffToken = staffRes.body.token;
    otherBranchStaffToken = otherStaffRes.body.token;

    const mainBranch = officesRes.body.offices.find((o) => o.name.includes('Shivajinagar'));
    branchId = mainBranch._id;

    const detailRes = await request(app).get(`/api/offices/${branchId}`);
    const tellerDept = detailRes.body.departments.find((d) => d.name === 'Cash & Teller Services');
    branchServiceId = tellerDept.services[0]._id;
    branchQueueId = tellerDept.services[0].queue._id;
  });

  after(async () => {
    await disconnectDB();
  });

  it('restricts /api/offices/organizations/all to SUPER_ADMIN only', async () => {
    const orgAdminRes = await request(app)
      .get('/api/offices/organizations/all')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(orgAdminRes.status, 403);

    const superRes = await request(app)
      .get('/api/offices/organizations/all')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(superRes.status, 200);
    assert.ok(Array.isArray(superRes.body.organizations));
  });

  it('streams SSE queue_update events when queue changes', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      const received = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('SSE timeout')), 4000);
        const req = http.get(
          `http://127.0.0.1:${port}/api/queues/${branchId}/stream`,
          (res) => {
            assert.equal(res.statusCode, 200);
            assert.ok(res.headers['content-type'].includes('text/event-stream'));

            let buffer = '';
            let triggered = false;
            res.on('data', (chunk) => {
              buffer += chunk.toString();
              if (!triggered && buffer.includes('event: connected')) {
                triggered = true;
                request(app)
                  .post(`/api/queues/${branchQueueId}/update`)
                  .set('Authorization', `Bearer ${staffToken}`)
                  .send({ delta: 1 })
                  .end(() => {});
              }
              if (buffer.includes('event: queue_update')) {
                clearTimeout(timer);
                req.destroy();
                resolve(buffer);
              }
            });
          }
        );
        req.on('error', (err) => {
          if (err.code !== 'ECONNRESET') reject(err);
        });
      });

      assert.ok(received.includes('event: connected'));
      assert.ok(received.includes('event: queue_update'));
    } finally {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('supports lightweight ticketing flow behind per-office ticketingEnabled flag', async () => {
    // Disabled by default
    const disabledRes = await request(app)
      .post('/api/tickets/issue')
      .send({ officeId: branchId, serviceId: branchServiceId });
    assert.equal(disabledRes.status, 400);

    // Enable ticketing for this office
    await Office.findByIdAndUpdate(branchId, { $set: { ticketingEnabled: true } });

    const issue1 = await request(app)
      .post('/api/tickets/issue')
      .send({ officeId: branchId, serviceId: branchServiceId });
    assert.equal(issue1.status, 201);
    assert.equal(issue1.body.ticket.status, 'WAITING');
    assert.equal(issue1.body.queue.currentSize, 1);

    const issue2 = await request(app)
      .post('/api/tickets/issue')
      .send({ officeId: branchId, serviceId: branchServiceId });
    assert.equal(issue2.status, 201);
    assert.equal(issue2.body.queue.currentSize, 2);

    // Wrong-branch staff is denied
    const wrongStaffCall = await request(app)
      .post(`/api/tickets/service/${branchServiceId}/call-next`)
      .set('Authorization', `Bearer ${otherBranchStaffToken}`);
    assert.equal(wrongStaffCall.status, 403);

    // Call next -> Serve ticket 1
    const callRes = await request(app)
      .post(`/api/tickets/service/${branchServiceId}/call-next`)
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(callRes.status, 200);
    assert.equal(callRes.body.ticket.status, 'CALLED');

    const serveRes = await request(app)
      .post(`/api/tickets/${callRes.body.ticket._id}/serve`)
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(serveRes.status, 200);
    assert.equal(serveRes.body.ticket.status, 'SERVED');
    assert.ok(serveRes.body.ticket.serviceDurationMinutes >= 1);
    assert.equal(serveRes.body.queue.currentSize, 1);

    // Mark ticket 2 no-show
    const noShowRes = await request(app)
      .post(`/api/tickets/${issue2.body.ticket._id}/no-show`)
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(noShowRes.status, 200);
    assert.equal(noShowRes.body.ticket.status, 'NO_SHOW');
    assert.equal(noShowRes.body.queue.currentSize, 0);
  });
});
