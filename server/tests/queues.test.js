const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { addDays, nowInHospital } = require('../src/utils/time');

let replSet, app, models;
const T = {}, P = {}, U = {}; // tokens, patient doc ids, patient user ids
let D1, D2, D3;
const today = () => nowInHospital().date;
const H = (t) => ({ Authorization: `Bearer ${t}` });
const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'Passw0rdX' })).body.token;

// Staff books a confirmed appointment, then we move it to "today" (check-in is same-day only).
async function todayAppt(doctor, n, time) {
  const r = await request(app).post('/api/appointments').set(H(T.rec))
    .send({ doctorId: doctor._id, appointmentDate: addDays(today(), 3), appointmentTime: time, reason: 'Visit', patientId: P[n] });
  expect(r.status).toBe(201);
  await models.Appointment.updateOne({ _id: r.body.data._id }, { appointmentDate: today() });
  return r.body.data;
}
const checkIn = (t, appt) => request(app).post('/api/queues/check-in').set(H(t)).send({ appointmentId: appt._id });
const next = (t, doctor) => request(app).post('/api/queues/next').set(H(t)).send({ doctorId: doctor._id });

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
  const mk = async (n) => {
    const d = (await request(app).post('/api/doctors').set(H(T.admin)).send({ name: `Dr ${n}`, email: `d${n}@t.com`, phone: '+1234567',
      password: 'Passw0rdX', departmentId: dep._id, specialty: 'Cardiology', licenseNumber: `LIC-${n}` })).body.data;
    const sid = (await request(app).get(`/api/schedules/${d._id}`)).body.data._id;
    await request(app).put(`/api/schedules/${sid}`).set(H(T.admin)).send({ workingDays: [0, 1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '17:00', consultationDuration: 30 });
    return d;
  };
  D1 = await mk(1); D2 = await mk(2); D3 = await mk(3);
  T.d1 = await login('d1@t.com'); T.d2 = await login('d2@t.com');

  for (let i = 1; i <= 8; i += 1) {
    const r = await request(app).post('/api/auth/register').send({ name: `Pat ${i}`, email: `p${i}@t.com`, phone: '+1234567', password: 'Passw0rdX',
      dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere 1' });
    T[`p${i}`] = r.body.token; P[i] = r.body.patient._id; U[i] = r.body.user._id;
  }
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

describe('single-doctor queue flow', () => {
  let a1, a2, a3, e1, e2, e3;
  beforeAll(async () => {
    a1 = await todayAppt(D1, 1, '09:00'); a2 = await todayAppt(D1, 2, '09:30'); a3 = await todayAppt(D1, 3, '10:00');
  });

  test('check-in rules', async () => {
    expect((await checkIn(T.p1, a1)).status).toBe(403);                                  // patients cannot check in
    const pending = await request(app).post('/api/appointments').set(H(T.p4))
      .send({ doctorId: D1._id, appointmentDate: addDays(today(), 4), appointmentTime: '09:00', reason: 'Pending one' });
    expect((await checkIn(T.rec, pending.body.data)).status).toBe(409);                 // not confirmed
    const future = await request(app).post('/api/appointments').set(H(T.rec))
      .send({ doctorId: D1._id, appointmentDate: addDays(today(), 5), appointmentTime: '09:00', reason: 'Future', patientId: P[5] });
    expect((await checkIn(T.rec, future.body.data)).status).toBe(409);                  // not today
  });

  test('numbers are issued in check-in order; double check-in rejected; appointment becomes checked_in', async () => {
    const r2 = await checkIn(T.rec, a2); const r1 = await checkIn(T.rec, a1); const r3 = await checkIn(T.admin, a3);
    [e2, e1, e3] = [r2.body.data, r1.body.data, r3.body.data];
    expect([e2.queueNumber, e1.queueNumber, e3.queueNumber]).toEqual([1, 2, 3]);
    expect(e2.status).toBe('arrived');
    expect((await checkIn(T.rec, a2)).status).toBe(409);
    const appt = await request(app).get(`/api/appointments/${a2._id}`).set(H(T.admin));
    expect(appt.body.data.status).toBe('checked_in');
  });

  test('call next serves the lowest number; only one patient at a time; wrong doctor is refused', async () => {
    expect((await next(T.d2, D1)).status).toBe(403);
    const r = await next(T.d1, D1);
    expect(r.status).toBe(200);
    expect(r.body.data.queueNumber).toBe(1);
    expect(r.body.data.status).toBe('now_serving');
    expect((await next(T.rec, D1)).status).toBe(409);
    expect((await request(app).get(`/api/appointments/${a2._id}`).set(H(T.admin))).body.data.status).toBe('in_progress');
  });

  test('completing a visit completes the appointment; next call moves on', async () => {
    const done = await request(app).patch(`/api/queues/${e2._id}/status`).set(H(T.d1)).send({ status: 'completed' });
    expect(done.status).toBe(200);
    expect((await request(app).get(`/api/appointments/${a2._id}`).set(H(T.admin))).body.data.status).toBe('completed');
    expect((await next(T.d1, D1)).body.data.queueNumber).toBe(2);
  });

  test('patient tracking and queue-approaching notification', async () => {
    const my = await request(app).get('/api/queues/my').set(H(T.p3));
    expect(my.body.data[0]).toMatchObject({ queueNumber: 3, peopleAhead: 0, nowServingNumber: 2 });
    expect(my.body.data[0].estimatedWaitMinutes).toBe(30);
    const n = await models.Notification.find({ userId: U[3], type: 'queue_approaching' });
    expect(n.length).toBe(1);
  });

  test('skip, then only staff can re-queue (number is kept)', async () => {
    const skip = await request(app).patch(`/api/queues/${e1._id}/status`).set(H(T.d1)).send({ status: 'skipped' });
    expect(skip.status).toBe(200);
    expect((await request(app).get(`/api/appointments/${a1._id}`).set(H(T.admin))).body.data.status).toBe('checked_in');
    expect((await request(app).patch(`/api/queues/${e1._id}/status`).set(H(T.d1)).send({ status: 'arrived' })).status).toBe(403);
    const back = await request(app).patch(`/api/queues/${e1._id}/status`).set(H(T.rec)).send({ status: 'arrived' });
    expect(back.body.data.queueNumber).toBe(2);
  });

  test('cancelled appointments leave the active queue', async () => {
    expect((await request(app).patch(`/api/appointments/${a3._id}/status`).set(H(T.admin)).send({ status: 'cancelled', note: 'Left' })).status).toBe(200);
    expect((await request(app).get(`/api/queues/${e3._id}`).set(H(T.admin))).body.data.status).toBe('cancelled');
    expect((await next(T.d1, D1)).body.data.queueNumber).toBe(2);               // 3 is skipped over
    await request(app).patch(`/api/queues/${e1._id}/status`).set(H(T.d1)).send({ status: 'completed' });
    expect((await next(T.d1, D1)).status).toBe(404);                              // nobody left
  });

  test('privacy: patients only see their own queue entries; doctors only their own queue', async () => {
    expect((await request(app).get(`/api/queues/${e1._id}`).set(H(T.p2))).status).toBe(404);
    expect((await request(app).get(`/api/queues/${e1._id}`).set(H(T.p1))).status).toBe(200);
    const mine = await request(app).get('/api/queues').set(H(T.p1));
    expect(mine.body.data.every((e) => String(e.patientId._id) === String(P[1]))).toBe(true);
    expect((await request(app).get(`/api/queues/${e1._id}`).set(H(T.d2))).status).toBe(404);
    expect((await request(app).patch(`/api/queues/${e1._id}/status`).set(H(T.p1)).send({ status: 'completed' })).status).toBe(403);
  });

  test('board summary shows live state per doctor', async () => {
    const s = await request(app).get('/api/queues/summary').set(H(T.rec));
    const d1 = s.body.data.find((b) => b.doctor.doctorId === D1.doctorId);
    expect(d1.counts.completed).toBe(2);
    expect(d1.counts.cancelled).toBe(1);
  });
});

describe('concurrency', () => {
  test('simultaneous check-ins never produce duplicate queue numbers', async () => {
    const appts = [];
    for (let n = 1; n <= 5; n += 1) appts.push(await todayAppt(D2, n, `1${n - 1}:00`)); // 10:00..14:00
    const results = await Promise.all(appts.map((a) => checkIn(T.rec, a)));
    expect(results.every((r) => r.status === 201)).toBe(true);
    const numbers = results.map((r) => r.body.data.queueNumber).sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2, 3, 4, 5]);
  });
  test('concurrent check-in of the SAME appointment succeeds once', async () => {
    const a = await todayAppt(D2, 6, '15:00');
    const rs = await Promise.all([checkIn(T.rec, a), checkIn(T.admin, a), checkIn(T.rec, a)]);
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect(rs.filter((r) => r.status === 409)).toHaveLength(2);
  });
});

describe('queue policy: on_confirmation', () => {
  test('number is issued at confirmation and kept at check-in', async () => {
    await request(app).put('/api/admin/settings').set(H(T.admin)).send({ queuePolicy: 'on_confirmation' });
    const r = await request(app).post('/api/appointments').set(H(T.rec))
      .send({ doctorId: D3._id, appointmentDate: addDays(today(), 3), appointmentTime: '09:00', reason: 'Visit', patientId: P[7] });
    const entry = await models.Queue.findOne({ appointmentId: r.body.data._id });
    expect(entry.status).toBe('waiting');
    expect(entry.queueNumber).toBe(1);
    // simulate the day arriving
    await models.Appointment.updateOne({ _id: r.body.data._id }, { appointmentDate: today() });
    await models.Queue.updateOne({ _id: entry._id }, { queueDate: today() });
    const ci = await checkIn(T.rec, r.body.data);
    expect(ci.body.data.queueNumber).toBe(1);
    expect(ci.body.data.status).toBe('arrived');
    await request(app).put('/api/admin/settings').set(H(T.admin)).send({ queuePolicy: 'on_check_in' });
  });
});
