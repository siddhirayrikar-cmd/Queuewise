process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const request = require('supertest');
const { io: Client } = require('socket.io-client');
const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { seedDatabase } = require('../src/seed/seedData');
const { initSocketServer } = require('../src/services/socket');
const QueueUpdate = require('../src/models/QueueUpdate');

let adminToken;
let branchId;
let branchQueueId;

describe('Phase 5 & 6: Admin Manual Observations & Socket.IO Real-Time Tests', () => {
  before(async () => {
    await connectDB();
    await seedDatabase({ silent: true });

    const [adminRes, officesRes] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ email: 'admin.bank@queuewise.io', password: 'Password123!' }),
      request(app).get('/api/offices'),
    ]);

    adminToken = adminRes.body.token;
    const mainBranch = officesRes.body.offices.find((o) => o.name.includes('Shivajinagar'));
    branchId = mainBranch._id;

    const detailRes = await request(app).get(`/api/offices/${branchId}`);
    const tellerDept = detailRes.body.departments.find((d) => d.name === 'Cash & Teller Services');
    branchQueueId = tellerDept.services[0].queue._id;
  });

  after(async () => {
    await disconnectDB();
  });

  it('stores separate QueueUpdate observation with date, hourSlot, and ADMIN_MANUAL source', async () => {
    const beforeCount = await QueueUpdate.countDocuments({ queueId: branchQueueId });

    const res = await request(app)
      .post(`/api/queues/${branchQueueId}/update`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        newSize: 18,
        date: '2026-12-04',
        hourSlot: 11,
        source: 'ADMIN_MANUAL',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.queue.currentSize, 18);
    assert.equal(res.body.auditLog.date, '2026-12-04');
    assert.equal(res.body.auditLog.hourSlot, 11);
    assert.equal(res.body.auditLog.source, 'ADMIN_MANUAL');

    const afterCount = await QueueUpdate.countDocuments({ queueId: branchQueueId });
    assert.equal(afterCount, beforeCount + 1);
  });

  it('broadcasts queueUpdated via Socket.IO to joined branch subscribers', async () => {
    const server = http.createServer(app);
    initSocketServer(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    const client = Client(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      auth: { token: adminToken },
    });

    try {
      await new Promise((resolve, reject) => {
        client.on('connect', () => {
          client.emit('joinBranch', branchId, (ack) => {
            if (ack?.ok) resolve();
            else reject(new Error('Failed to join branch room'));
          });
        });
        client.on('connect_error', reject);
      });

      const eventPromise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Socket.IO queueUpdated timeout')), 4000);
        client.once('queueUpdated', (payload) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });

      const updateRes = await request(app)
        .post(`/api/queues/${branchQueueId}/update`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ newSize: 22, date: '2026-12-04', hourSlot: 12, source: 'ADMIN_MANUAL' });
      assert.equal(updateRes.status, 200);

      const received = await eventPromise;
      assert.equal(received.branchId, branchId);
      assert.equal(received.currentSize, 22);
    } finally {
      client.disconnect();
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
