const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let replSet, app, models, tokens = {}, ids = {};
const H = (t) => ({ Authorization: `Bearer ${t}` });
const login = async (email, password) => (await request(app).post('/api/auth/login').send({ email, password })).body.token;
const reg = (n) => ({ name: `Patient ${n}`, email: `p${n}@t.com`, phone: '+1234567', password: 'Passw0rdX',
  dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere 1' });

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
  models = require('../src/models');
  const { User } = models;
  await User.create({ name: 'Admin', email: 'admin@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'admin' });
  await User.create({ name: 'Rita', email: 'rita@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'receptionist' });
  tokens.admin = await login('admin@t.com', 'Passw0rdX');
  tokens.rec = await login('rita@t.com', 'Passw0rdX');
  for (const n of [1, 2]) {
    const r = await request(app).post('/api/auth/register').send(reg(n));
    ids[n] = r.body.patient._id;
    tokens[`p${n}`] = r.body.token;
  }
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

describe('patient records & privacy', () => {
  test('patient reads own record, cannot read another patient (404)', async () => {
    expect((await request(app).get(`/api/patients/${ids[1]}`).set(H(tokens.p1))).status).toBe(200);
    expect((await request(app).get(`/api/patients/${ids[2]}`).set(H(tokens.p1))).status).toBe(404);
    expect((await request(app).get('/api/patients').set(H(tokens.p1))).status).toBe(403);
  });
  test('receptionist registers walk-in with one-time temporary password that works and forces change', async () => {
    const r = await request(app).post('/api/patients').set(H(tokens.rec)).send({ ...reg(3), password: undefined });
    expect(r.status).toBe(201);
    expect(r.body.temporaryPassword).toBeDefined();
    const l = await request(app).post('/api/auth/login').send({ email: 'p3@t.com', password: r.body.temporaryPassword });
    expect(l.status).toBe(200);
    expect(l.body.user.mustChangePassword).toBe(true);
    const ch = await request(app).patch('/api/auth/password').set(H(l.body.token))
      .send({ currentPassword: r.body.temporaryPassword, newPassword: 'NewPassw0rd' });
    expect(ch.status).toBe(200);
  });
  test('search by name, email and patient ID', async () => {
    const byName = await request(app).get('/api/patients?search=Patient 2').set(H(tokens.rec));
    expect(byName.body.data).toHaveLength(1);
    const pid = byName.body.data[0].patientId;
    expect((await request(app).get(`/api/patients?search=${pid}`).set(H(tokens.rec))).body.data).toHaveLength(1);
    expect((await request(app).get(`/api/patients/${pid}`).set(H(tokens.rec))).status).toBe(200);
  });
  test('patient can update contact details but not DOB or gender', async () => {
    expect((await request(app).put(`/api/patients/${ids[1]}`).set(H(tokens.p1)).send({ address: 'New Street 5' })).status).toBe(200);
    expect((await request(app).put(`/api/patients/${ids[1]}`).set(H(tokens.p1)).send({ dateOfBirth: '1980-01-01' })).status).toBe(400);
    expect((await request(app).put(`/api/patients/${ids[1]}`).set(H(tokens.rec)).send({ dateOfBirth: '1991-02-02' })).status).toBe(200);
    expect((await request(app).put(`/api/patients/${ids[2]}`).set(H(tokens.p1)).send({ address: 'Hacked' })).status).toBe(404);
  });
  test('staff record views are audit-logged; only admin can deactivate', async () => {
    const logs = await request(app).get('/api/admin/activity-logs?action=PATIENT_RECORD_VIEWED').set(H(tokens.admin));
    expect(logs.body.data.length).toBeGreaterThan(0);
    expect((await request(app).delete(`/api/patients/${ids[2]}`).set(H(tokens.rec))).status).toBe(403);
    expect((await request(app).delete(`/api/patients/${ids[2]}`).set(H(tokens.admin))).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(H(tokens.p2))).status).toBe(401);
  });
  test('responses never contain password hashes', async () => {
    const r = await request(app).get(`/api/patients/${ids[1]}`).set(H(tokens.admin));
    expect(JSON.stringify(r.body)).not.toMatch(/\$2[aby]\$/);
  });
});
