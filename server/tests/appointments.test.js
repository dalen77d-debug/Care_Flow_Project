const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { addDays, nowInHospital } = require('../src/utils/time');

let replSet, app, models;
const T = {}; // tokens
let doctor, doctor2, doctor3, scheduleId, patientIds = {};
const H = (t) => ({ Authorization: `Bearer ${t}` });
const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'Passw0rdX' })).body.token;
const futureDay = (n) => addDays(nowInHospital().date, n);
const book = (token, date, time, extra = {}) =>
  request(app).post('/api/appointments').set(H(token)).send({ doctorId: doctor._id, appointmentDate: date, appointmentTime: time, reason: 'Check-up', ...extra });

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
  models = require('../src/models');
  await models.User.create({ name: 'Admin', email: 'admin@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'admin' });
  await models.User.create({ name: 'Rita', email: 'rita@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'receptionist' });
  T.admin = await login('admin@t.com'); T.rec = await login('rita@t.com');

  const dep = (await request(app).post('/api/departments').set(H(T.admin)).send({ name: 'Cardiology' })).body.data;
  const mk = async (n) => (await request(app).post('/api/doctors').set(H(T.admin)).send({ name: `Dr ${n}`, email: `d${n}@t.com`, phone: '+1234567',
    password: 'Passw0rdX', departmentId: dep._id, specialty: 'Cardiology', licenseNumber: `LIC-${n}` })).body.data;
  doctor = await mk(1); doctor2 = await mk(2); doctor3 = await mk(3);
  T.doc = await login('d1@t.com'); T.doc3 = await login('d3@t.com'); // doctor2 is deactivated in a test below

  // Open all week 09:00-12:00, 60-minute slots, break 10:00-11:00 => slots 09:00 and 11:00
  scheduleId = (await request(app).get(`/api/schedules/${doctor._id}`)).body.data._id;
  const r = await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.admin))
    .send({ workingDays: [0, 1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '12:00', consultationDuration: 60,
      breakPeriods: [{ start: '10:00', end: '11:00' }], maxPatientsPerSlot: 1 });
  expect(r.status).toBe(200);

  for (let i = 1; i <= 5; i += 1) {
    const reg = await request(app).post('/api/auth/register').send({ name: `Pat ${i}`, email: `p${i}@t.com`, phone: '+1234567', password: 'Passw0rdX',
      dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere 1' });
    T[`p${i}`] = reg.body.token; patientIds[i] = reg.body.patient._id;
  }
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

describe('slots', () => {
  test('respect working hours and breaks; past dates and holidays are closed', async () => {
    const day = (await request(app).get(`/api/schedules/${doctor._id}/slots?date=${futureDay(10)}`)).body.data;
    expect(day.slots.map((s) => s.time)).toEqual(['09:00', '11:00']);
    expect(day.slots.every((s) => s.available)).toBe(true);
    const past = (await request(app).get(`/api/schedules/${doctor._id}/slots?date=${futureDay(-3)}`)).body.data;
    expect(past.open).toBe(false);
  });
  test('a holiday closes the day (via schedule update)', async () => {
    const d = futureDay(20);
    await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.admin)).send({ unavailableDates: [{ date: d, type: 'holiday' }] });
    expect((await request(app).get(`/api/schedules/${doctor._id}/slots?date=${d}`)).body.data.open).toBe(false);
    expect((await book(T.p1, d, '09:00')).status).toBe(409);
    await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.admin)).send({ unavailableDates: [] });
  });
});

describe('booking', () => {
  test('patient books a pending appointment with a reference; invalid times rejected', async () => {
    const r = await book(T.p1, futureDay(5), '09:00');
    expect(r.status).toBe(201);
    expect(r.body.data.status).toBe('pending');
    expect(r.body.data.appointmentId).toMatch(/^APT-\d{6}$/);
    expect((await book(T.p2, futureDay(5), '10:00')).status).toBe(400); // inside the break
    expect((await book(T.p2, futureDay(5), '09:30')).status).toBe(400); // off the grid
  });
  test('the same slot cannot be booked twice; same patient cannot double-book the day', async () => {
    expect((await book(T.p2, futureDay(5), '09:00')).status).toBe(409);
    expect((await book(T.p1, futureDay(5), '11:00')).status).toBe(409);
  });
  test('concurrent requests for one slot: exactly one succeeds', async () => {
    const d = futureDay(6);
    const results = await Promise.all([1, 2, 3, 4, 5].map((i) => book(T[`p${i}`], d, '11:00')));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(4);
  });
  test('inactive doctors cannot receive appointments', async () => {
    await request(app).delete(`/api/doctors/${doctor2._id}`).set(H(T.admin));
    const r = await request(app).post('/api/appointments').set(H(T.p3)).send({ doctorId: doctor2._id, appointmentDate: futureDay(5), appointmentTime: '09:00', reason: 'x y z' });
    expect(r.status).toBe(409);
  });
});

describe('status workflow & permissions', () => {
  let appt;
  beforeAll(async () => { appt = (await book(T.p3, futureDay(8), '09:00')).body.data; });

  test('patient cannot confirm; admin confirms; doctor is notified', async () => {
    expect((await request(app).patch(`/api/appointments/${appt._id}/status`).set(H(T.p3)).send({ status: 'confirmed' })).status).toBe(403);
    expect((await request(app).patch(`/api/appointments/${appt._id}/status`).set(H(T.admin)).send({ status: 'confirmed' })).status).toBe(200);
    const n = await models.Notification.find({ userId: doctor.userId._id });
    expect(n.length).toBeGreaterThan(0);
  });
  test('check-in cannot be set through the status endpoint', async () => {
    expect((await request(app).patch(`/api/appointments/${appt._id}/status`).set(H(T.rec)).send({ status: 'checked_in' })).status).toBe(400);
  });
  test('patient cancellation respects the hospital cutoff; staff are exempt', async () => {
    await request(app).put('/api/admin/settings').set(H(T.admin)).send({ cancellationCutoffHours: 24 * 30 });
    expect((await request(app).patch(`/api/appointments/${appt._id}/status`).set(H(T.p3)).send({ status: 'cancelled' })).status).toBe(400);
    await request(app).put('/api/admin/settings').set(H(T.admin)).send({ cancellationCutoffHours: 24 });
    expect((await request(app).patch(`/api/appointments/${appt._id}/status`).set(H(T.p3)).send({ status: 'cancelled' })).status).toBe(200);
    // slot is free again
    expect((await book(T.p4, futureDay(8), '09:00')).status).toBe(201);
  });
  test('cancelled appointments are terminal', async () => {
    expect((await request(app).patch(`/api/appointments/${appt._id}/status`).set(H(T.admin)).send({ status: 'confirmed' })).status).toBe(409);
  });
  test('confirming one of several competing requests rejects the others', async () => {
    await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.admin)).send({ maxPatientsPerSlot: 2 });
    const d = futureDay(12);
    const a = (await book(T.p1, d, '09:00')).body.data;
    const b = (await book(T.p2, d, '09:00')).body.data;
    expect(a && b).toBeTruthy();
    await request(app).patch(`/api/appointments/${a._id}/status`).set(H(T.admin)).send({ status: 'confirmed' });
    const bNow = await request(app).get(`/api/appointments/${b._id}`).set(H(T.admin));
    expect(bNow.body.data.status).toBe('rejected');
    await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.admin)).send({ maxPatientsPerSlot: 1 });
  });
  test('completed appointments can only be reopened by an admin with a reason', async () => {
    const d = futureDay(14);
    const a = (await book(T.rec, d, '09:00', { patientId: patientIds[5] })).body.data; // staff booking => confirmed
    expect(a.status).toBe('confirmed');
    // jump to in_progress/completed directly in the DB to simulate the check-in flow (Phase 7)
    await models.Appointment.updateOne({ _id: a._id }, { status: 'in_progress' });
    expect((await request(app).patch(`/api/appointments/${a._id}/status`).set(H(T.doc)).send({ status: 'completed' })).status).toBe(200);
    expect((await request(app).patch(`/api/appointments/${a._id}/status`).set(H(T.doc)).send({ status: 'in_progress', note: 'oops' })).status).toBe(403);
    expect((await request(app).patch(`/api/appointments/${a._id}/status`).set(H(T.admin)).send({ status: 'in_progress' })).status).toBe(400);
    expect((await request(app).patch(`/api/appointments/${a._id}/status`).set(H(T.admin)).send({ status: 'in_progress', note: 'Entered by mistake' })).status).toBe(200);
  });
});

describe('privacy & scoping', () => {
  test('patients only see their own appointments; others get 404', async () => {
    const mine = await request(app).get('/api/appointments').set(H(T.p1));
    expect(mine.body.data.every((a) => String(a.patientId._id) === String(patientIds[1]))).toBe(true);
    const other = (await request(app).get('/api/appointments').set(H(T.admin)).query({ patientId: patientIds[4] })).body.data[0];
    expect((await request(app).get(`/api/appointments/${other._id}`).set(H(T.p1))).status).toBe(404);
  });
  test('doctors only see their own appointments', async () => {
    const mine = await request(app).get('/api/appointments').set(H(T.doc));
    expect(mine.body.data.length).toBeGreaterThan(0);
    const theirs = await request(app).get('/api/appointments').set(H(T.doc3));
    expect(theirs.body.data).toHaveLength(0);
    const one = mine.body.data[0];
    expect((await request(app).get(`/api/appointments/${one._id}`).set(H(T.doc3))).status).toBe(404);
  });
});

describe('schedule changes never silently invalidate bookings (rule 13)', () => {
  test('conflicting change needs acknowledgement; affected bookings are flagged and patients notified', async () => {
    const d = futureDay(16);
    const a = (await book(T.rec, d, '11:00', { patientId: patientIds[2] })).body.data;
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    const days = [0, 1, 2, 3, 4, 5, 6].filter((x) => x !== dow);
    const blocked = await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.admin)).send({ workingDays: days });
    expect(blocked.status).toBe(409);
    expect(blocked.body.details.join(' ')).toContain(a.appointmentId);
    const ok = await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.admin)).send({ workingDays: days, acknowledgeConflicts: true });
    expect(ok.status).toBe(200);
    expect(ok.body.flaggedAppointments).toBeGreaterThan(0);
    const after = await request(app).get(`/api/appointments/${a._id}`).set(H(T.admin));
    expect(after.body.data.needsReschedule).toBe(true);
    expect(after.body.data.status).toBe('confirmed'); // not silently cancelled
  });
  test('a doctor can edit only their own schedule', async () => {
    expect((await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.doc3)).send({ consultationDuration: 30 })).status).toBe(403);
    expect((await request(app).put(`/api/schedules/${scheduleId}`).set(H(T.doc)).send({ workingDays: [0, 1, 2, 3, 4, 5, 6] })).status).toBe(200);
  });
});
