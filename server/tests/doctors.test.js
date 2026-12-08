const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let replSet, app, adminToken, depId, doctor, doctorToken;
const H = (t) => ({ Authorization: `Bearer ${t}` });
const login = async (email, password) => (await request(app).post('/api/auth/login').send({ email, password })).body.token;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
  const { User } = require('../src/models');
  await User.create({ name: 'Admin', email: 'admin@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'admin' });
  adminToken = await login('admin@t.com', 'Passw0rdX');
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

const doc = (over = {}) => ({
  name: 'Dr. Sok', email: 'sok@t.com', phone: '+85511111111', password: 'Passw0rdX',
  specialty: 'Cardiologist', licenseNumber: 'LIC-1001', experience: 8, consultationFee: 25,
  qualifications: ['MD'], languages: ['English', 'Khmer'], ...over,
});

describe('departments & doctors', () => {
  test('admin creates department; duplicate name rejected; public sees active only', async () => {
    const r = await request(app).post('/api/departments').set(H(adminToken)).send({ name: 'Cardiology' });
    expect(r.status).toBe(201);
    depId = r.body.data._id;
    expect((await request(app).post('/api/departments').set(H(adminToken)).send({ name: 'cardiology' })).status).toBe(409);
    await request(app).post('/api/departments').set(H(adminToken)).send({ name: 'Hidden', status: 'inactive' });
    const pub = await request(app).get('/api/departments');
    expect(pub.body.data.map((d) => d.name)).toEqual(['Cardiology']);
  });
  test('admin creates doctor (user + profile + schedule); duplicate license rejected', async () => {
    const r = await request(app).post('/api/doctors').set(H(adminToken)).send(doc({ departmentId: depId }));
    expect(r.status).toBe(201);
    expect(r.body.data.doctorId).toMatch(/^DOC-\d{6}$/);
    doctor = r.body.data;
    const dup = await request(app).post('/api/doctors').set(H(adminToken)).send(doc({ departmentId: depId, email: 'b@t.com' }));
    expect(dup.status).toBe(409);
  });
  test('public directory hides license; unverified/inactive doctors are invisible', async () => {
    const list = await request(app).get('/api/doctors?search=sok');
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].licenseNumber).toBeUndefined();
    await request(app).post('/api/doctors').set(H(adminToken))
      .send(doc({ departmentId: depId, email: 'p@t.com', licenseNumber: 'LIC-2', name: 'Dr Pending', status: 'pending', isVerified: false }));
    expect((await request(app).get('/api/doctors')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/doctors').set(H(adminToken))).body.data).toHaveLength(2);
  });
  test('doctor edits own bio but not fee/license/status; cannot edit others', async () => {
    doctorToken = await login('sok@t.com', 'Passw0rdX');
    expect((await request(app).put(`/api/doctors/${doctor._id}`).set(H(doctorToken)).send({ biography: 'Hello' })).status).toBe(200);
    expect((await request(app).put(`/api/doctors/${doctor._id}`).set(H(doctorToken)).send({ consultationFee: 0 })).status).toBe(400);
    const other = (await request(app).get('/api/doctors').set(H(adminToken))).body.data.find((d) => d._id !== doctor._id);
    expect((await request(app).put(`/api/doctors/${other._id}`).set(H(doctorToken)).send({ biography: 'x' })).status).toBe(403);
  });
  test('department with doctors cannot be deleted; deactivating doctor blocks login', async () => {
    expect((await request(app).delete(`/api/departments/${depId}`).set(H(adminToken))).status).toBe(409);
    expect((await request(app).delete(`/api/doctors/${doctor._id}`).set(H(adminToken))).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(H(doctorToken))).status).toBe(401);
  });
  test('patients cannot create doctors or departments', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Pat', email: 'pat@t.com', phone: '+1234567', password: 'Passw0rdX',
      dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere' });
    const pt = await login('pat@t.com', 'Passw0rdX');
    expect((await request(app).post('/api/departments').set(H(pt)).send({ name: 'X1' })).status).toBe(403);
    expect((await request(app).post('/api/doctors').set(H(pt)).send(doc())).status).toBe(403);
  });
});
