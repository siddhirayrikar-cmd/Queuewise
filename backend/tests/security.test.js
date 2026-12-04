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
const { User } = require('../src/models/User');

let orgAAdminToken;
let orgBOfficeId;
let orgBQueueId;
let orgBCounterId;
let superToken;

describe('Phase 1: Security & Multi-Tenant Authorization Tests', () => {
  before(async () => {
    await connectDB();
    await seedDatabase({ silent: true });

    const [orgA, orgB] = await Promise.all([
      Organization.findOne({ name: /Sahyadri/i }),
      Organization.findOne({ name: /Deccan/i }),
    ]);

    const orgBOffice = await Office.findOne({ organizationId: orgB._id });
    orgBOfficeId = orgBOffice._id.toString();

    const detailRes = await request(app).get(`/api/offices/${orgBOfficeId}`);
    const dept = detailRes.body.departments[0];
    orgBQueueId = dept.services[0].queue._id;
    orgBCounterId = dept.counters[0]._id;

    // Create an ORGANIZATION_ADMIN for Org A with officeId: null (the exact vulnerability)
    const passwordHash = await User.hashPassword('StrongPass123');
    await User.create({
      name: 'Org A Unscoped Admin',
      email: 'orgadmin.unscoped@sahyadri.in',
      passwordHash,
      role: 'ORGANIZATION_ADMIN',
      organizationId: orgA._id,
      officeId: null,
    });

    const [orgALogin, superLogin] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ email: 'orgadmin.unscoped@sahyadri.in', password: 'StrongPass123' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'superadmin@queuewise.io', password: 'Password123!' }),
    ]);

    orgAAdminToken = orgALogin.body.token;
    superToken = superLogin.body.token;
  });

  after(async () => {
    await disconnectDB();
  });

  it('denies Org A ORGANIZATION_ADMIN (even with officeId: null) access to Org B resources', async () => {
    const analyticsRes = await request(app)
      .get(`/api/analytics/office/${orgBOfficeId}`)
      .set('Authorization', `Bearer ${orgAAdminToken}`);
    assert.equal(analyticsRes.status, 403);

    const queueRes = await request(app)
      .post(`/api/queues/${orgBQueueId}/update`)
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ delta: 1 });
    assert.equal(queueRes.status, 403);

    const counterRes = await request(app)
      .put(`/api/counters/${orgBCounterId}/status`)
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ status: 'CLOSED' });
    assert.equal(counterRes.status, 403);

    const deptRes = await request(app)
      .post(`/api/offices/${orgBOfficeId}/departments`)
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ name: 'Rogue Dept' });
    assert.equal(deptRes.status, 403);

    const svcRes = await request(app)
      .post(`/api/offices/${orgBOfficeId}/services`)
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ departmentId: orgBCounterId, name: 'Rogue Service' });
    assert.equal(svcRes.status, 403);

    const updateOfficeRes = await request(app)
      .put(`/api/offices/${orgBOfficeId}`)
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ name: 'Hacked Branch' });
    assert.equal(updateOfficeRes.status, 403);

    const deleteOfficeRes = await request(app)
      .delete(`/api/offices/${orgBOfficeId}`)
      .set('Authorization', `Bearer ${orgAAdminToken}`);
    assert.equal(deleteOfficeRes.status, 403);
  });

  it('safely handles regex metacharacters and rejects non-string query params in listOffices', async () => {
    const metacharRes = await request(app).get('/api/offices?q=[invalid(regex.*+?');
    assert.equal(metacharRes.status, 200);
    assert.ok(Array.isArray(metacharRes.body.offices));

    const arrayParamRes = await request(app).get('/api/offices?q=foo&q=bar');
    assert.equal(arrayParamRes.status, 400);
  });

  it('enforces shared password policy on both register and createManagedUser', async () => {
    const shortRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', email: 'weak1@example.com', password: 'abc123' });
    assert.equal(shortRes.status, 400);
    assert.ok(Array.isArray(shortRes.body.errors?.password));

    const commonRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', email: 'weak2@example.com', password: 'Password123!' });
    assert.equal(commonRes.status, 400);
    assert.ok(Array.isArray(commonRes.body.errors?.password));

    const managedWeakRes = await request(app)
      .post('/api/auth/users')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        name: 'Managed Staff',
        email: 'managed.weak@example.com',
        password: 'short',
        role: 'STAFF',
      });
    assert.equal(managedWeakRes.status, 400);
    assert.ok(Array.isArray(managedWeakRes.body.errors?.password));
  });

  it('issues httpOnly cookies, rotates refresh tokens, detects reuse, and revokes on logout', async () => {
    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/auth/login')
      .send({ email: 'customer@queuewise.io', password: 'Password123!' });
    assert.equal(loginRes.status, 200);

    const cookies = loginRes.headers['set-cookie'] || [];
    assert.ok(cookies.some((c) => c.startsWith('qw_access_token=') && c.includes('HttpOnly')));
    assert.ok(cookies.some((c) => c.startsWith('qw_refresh_token=') && c.includes('HttpOnly')));
    const csrfCookieLine = cookies.find((c) => c.startsWith('qw_csrf='));
    assert.ok(csrfCookieLine);
    const csrfToken = csrfCookieLine.split(';')[0].split('=')[1];

    // Cookie-authenticated state-changing request without CSRF header fails
    const noCsrfRes = await agent.post('/api/auth/refresh');
    assert.equal(noCsrfRes.status, 403);

    // Refresh with CSRF header succeeds and rotates token
    const refreshRes = await agent
      .post('/api/auth/refresh')
      .set('X-CSRF-Token', csrfToken);
    assert.equal(refreshRes.status, 200);

    const rotatedCookies = refreshRes.headers['set-cookie'] || [];
    const newCsrf = rotatedCookies.find((c) => c.startsWith('qw_csrf=')).split(';')[0].split('=')[1];

    // Replaying the old refresh cookie triggers reuse detection (401)
    const oldRefreshCookie = cookies.find((c) => c.startsWith('qw_refresh_token=')).split(';')[0];
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [oldRefreshCookie, `qw_csrf=${newCsrf}`])
      .set('X-CSRF-Token', newCsrf);
    assert.equal(reuseRes.status, 401);

    // Logout clears cookies
    const logoutRes = await agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', newCsrf);
    assert.equal(logoutRes.status, 200);
  });
});
