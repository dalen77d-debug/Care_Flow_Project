const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let replSet, app;
const patient = {
  name: 'Jane Doe', email: 'jane@example.com', phone: '+85512345678', password: 'Passw0rdX',
  dateOfBirth: '1990-04-01', gender: 'female', address: '12 Street, Phnom Penh',
};

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

describe('auth', () => {
  test('registers a patient and creates a patient ID', async () => {
    const res = await request(app).post('/api/auth/register').send(patient);
    expect(res.status).toBe(201);
    expect(res.body.patient.patientId).toMatch(/^PAT-\d{6}$/);
    expect(res.body.user.password).toBeUndefined();
  });
  test('rejects duplicate email', async () => {
    const res = await request(app).post('/api/auth/register').send(patient);
    expect(res.status).toBe(409);
  });
  test('rejects weak password', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...patient, email: 'x@y.com', password: 'abc' });
    expect(res.status).toBe(400);
  });
  test('login works and /me requires token', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: patient.email, password: patient.password });
    expect(login.status).toBe(200);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
    expect(me.body.profile.patientId).toBeDefined();
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });
  test('wrong password gives generic 401', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: patient.email, password: 'Wrong1234' });
    expect(res.status).toBe(401);
  });
});
