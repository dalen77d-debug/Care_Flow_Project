const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { addDays, nowInHospital } = require('../src/utils/time');

let replSet, app, models;
const T = {}, U = {};
const H = (t) => ({ Authorization: `Bearer ${t}` });
const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'Passw0rdX' })).body.token;
const get = (path, t) => request(app).get(path).set(H(t));

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
  models = require('../src/models');
  await models.User.create({ name: 'Admin', email: 'admin@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'admin' });
  T.admin = await login('admin@t.com');
  for (let i = 1; i <= 2; i += 1) {
    const r = await request(app).post('/api/auth/register').send({ name: `Pat ${i}`, email: `p${i}@t.com`, phone: '+1234567', password: 'Passw0rdX',
      dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere 1' });
    T[`p${i}`] = r.body.token; U[i] = r.body.user._id;
  }
  await models.Notification.deleteMany({});     // start from a known state
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

describe('notifications', () => {
  let ids;
  beforeAll(async () => {
    const mk = (userId, title, type, ago) => models.Notification.create({ userId, title, message: `${title} message`, type, createdAt: new Date(Date.now() - ago * 1000) });
    const a = await mk(U[1], 'First', 'system', 30); const b = await mk(U[1], 'Second', 'queue_approaching', 20);
    const c = await mk(U[1], 'Third', 'appointment_confirmed', 10); const d = await mk(U[2], 'Other person', 'system', 5);
    ids = { a: a._id, b: b._id, c: c._id, d: d._id };
  });

  test('requires login', async () => {
    expect((await request(app).get('/api/notifications')).status).toBe(401);
    expect((await request(app).patch(`/api/notifications/${ids.a}/read`)).status).toBe(401);
  });

  test('lists only my notifications, newest first, with the unread count', async () => {
    const r = await get('/api/notifications', T.p1);
    expect(r.status).toBe(200);
    expect(r.body.data.map((n) => n.title)).toEqual(['Third', 'Second', 'First']);
    expect(r.body.unread).toBe(3);
    expect(r.body.meta.total).toBe(3);
    expect((await get('/api/notifications', T.p2)).body.data.map((n) => n.title)).toEqual(['Other person']);
    expect((await get('/api/notifications', T.admin)).body.data).toEqual([]);
  });

  test('filters by type and paginates', async () => {
    const t = await get('/api/notifications?type=system,queue_approaching', T.p1);
    expect(t.body.data.map((n) => n.title)).toEqual(['Second', 'First']);
    const p = await get('/api/notifications?limit=2&page=2', T.p1);
    expect(p.body.data.map((n) => n.title)).toEqual(['First']);
    expect(p.body.meta).toMatchObject({ total: 3, page: 2, limit: 2, pages: 2 });
  });

  test('mark one as read; unread filter and count follow', async () => {
    const r = await request(app).patch(`/api/notifications/${ids.c}/read`).set(H(T.p1));
    expect(r.status).toBe(200);
    expect(r.body.data.isRead).toBe(true);
    expect((await get('/api/notifications/unread-count', T.p1)).body.unread).toBe(2);
    expect((await get('/api/notifications?unread=true', T.p1)).body.data.map((n) => n.title)).toEqual(['Second', 'First']);
  });

  test('nobody can read or change someone else\'s notification', async () => {
    expect((await request(app).patch(`/api/notifications/${ids.d}/read`).set(H(T.p1))).status).toBe(404);
    expect((await request(app).patch(`/api/notifications/${ids.a}/read`).set(H(T.admin))).status).toBe(404);
    expect((await request(app).patch('/api/notifications/not-an-id/read').set(H(T.p1))).status).toBe(404);
    expect((await request(app).patch(`/api/notifications/${new mongoose.Types.ObjectId()}/read`).set(H(T.p1))).status).toBe(404);
    expect((await models.Notification.findById(ids.d)).isRead).toBe(false);
  });

  test('read-all only touches my own', async () => {
    const r = await request(app).patch('/api/notifications/read-all').set(H(T.p1));
    expect(r.body.updated).toBe(2);
    expect((await get('/api/notifications/unread-count', T.p1)).body.unread).toBe(0);
    expect((await get('/api/notifications/unread-count', T.p2)).body.unread).toBe(1);
  });
});

describe('notifications are created by real events', () => {
  test('booking, then confirming, notifies the patient', async () => {
    const dep = (await request(app).post('/api/departments').set(H(T.admin)).send({ name: 'Cardiology' })).body.data;
    const d = (await request(app).post('/api/doctors').set(H(T.admin)).send({ name: 'Dr 1', email: 'd1@t.com', phone: '+1234567',
      password: 'Passw0rdX', departmentId: dep._id, specialty: 'General', licenseNumber: 'LIC-1' })).body.data;
    const sid = (await request(app).get(`/api/schedules/${d._id}`)).body.data._id;
    await request(app).put(`/api/schedules/${sid}`).set(H(T.admin)).send({ workingDays: [0, 1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '17:00', consultationDuration: 30 });
    const booked = await request(app).post('/api/appointments').set(H(T.p2))
      .send({ doctorId: d._id, appointmentDate: addDays(nowInHospital().date, 4), appointmentTime: '09:00', reason: 'Checkup' });
    expect(booked.status).toBe(201);
    expect((await get('/api/notifications?type=appointment_submitted', T.p2)).body.data).toHaveLength(1);
    await request(app).patch(`/api/appointments/${booked.body.data._id}/status`).set(H(T.admin)).send({ status: 'confirmed' });
    expect((await get('/api/notifications?type=appointment_confirmed', T.p2)).body.data).toHaveLength(1);
  });
});
