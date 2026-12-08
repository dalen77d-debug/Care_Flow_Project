const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { addDays, nowInHospital, dayOfWeek } = require('../src/utils/time');

let replSet, app, models;
const T = {}, P = {};
let D1, D2, dep1, dep2;
const today = () => nowInHospital().date;
const H = (t) => ({ Authorization: `Bearer ${t}` });
const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'Passw0rdX' })).body.token;
const get = (path, t = T.admin) => request(app).get(path).set(H(t));
const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);

// Staff books a confirmed appointment on a bookable future day; callers then move it in time with the model.
async function book(doctor, n, time) {
  const r = await request(app).post('/api/appointments').set(H(T.rec))
    .send({ doctorId: doctor._id, appointmentDate: addDays(today(), 3), appointmentTime: time, reason: 'Visit', patientId: P[n] });
  expect(r.status).toBe(201);
  return r.body.data;
}
const setDate = (a, date) => models.Appointment.updateOne({ _id: a._id }, { appointmentDate: date });
const cancel = (t, a) => request(app).patch(`/api/appointments/${a._id}/status`).set(H(t)).send({ status: 'cancelled', note: 'Cancelled' });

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

  dep1 = (await request(app).post('/api/departments').set(H(T.admin)).send({ name: 'Cardiology' })).body.data;
  dep2 = (await request(app).post('/api/departments').set(H(T.admin)).send({ name: 'Dermatology' })).body.data;
  const mk = async (n, dep) => {
    const d = (await request(app).post('/api/doctors').set(H(T.admin)).send({ name: `Dr ${n}`, email: `d${n}@t.com`, phone: '+1234567',
      password: 'Passw0rdX', departmentId: dep._id, specialty: 'General', licenseNumber: `LIC-${n}` })).body.data;
    const sid = (await request(app).get(`/api/schedules/${d._id}`)).body.data._id;
    await request(app).put(`/api/schedules/${sid}`).set(H(T.admin)).send({ workingDays: [0, 1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '17:00', consultationDuration: 30 });
    return d;
  };
  D1 = await mk(1, dep1); D2 = await mk(2, dep2);
  for (let i = 1; i <= 5; i += 1) {
    const r = await request(app).post('/api/auth/register').send({ name: `Pat ${i}`, email: `p${i}@t.com`, phone: '+1234567', password: 'Passw0rdX',
      dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere 1' });
    T[`p${i}`] = r.body.token; P[i] = r.body.patient._id;
  }

  // Fixed data set, relative to today (t):
  //  1 D1 Pat1 completed  t-1      2 D1 Pat2 cancelled by the patient t-1     3 D1 Pat3 completed t-8
  //  4 D1 Pat1 cancelled by staff t   5 D2 Pat4 completed t-1                  6 D2 Pat5 confirmed t-40 (outside the default 30-day window)
  const t = today();
  const a1 = await book(D1, 1, '09:00'); const a2 = await book(D1, 2, '09:30'); const a3 = await book(D1, 3, '10:00');
  const a4 = await book(D1, 1, '10:30'); const a5 = await book(D2, 4, '09:00'); const a6 = await book(D2, 5, '09:30');
  expect((await cancel(T.p2, a2)).status).toBe(200);
  expect((await cancel(T.rec, a4)).status).toBe(200);
  await models.Appointment.updateMany({ _id: { $in: [a1._id, a3._id, a5._id] } }, { status: 'completed' });
  await setDate(a1, addDays(t, -1)); await setDate(a2, addDays(t, -1)); await setDate(a3, addDays(t, -8));
  await setDate(a4, t); await setDate(a5, addDays(t, -1)); await setDate(a6, addDays(t, -40));
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

describe('access and validation', () => {
  test('administrators only', async () => {
    expect((await request(app).get('/api/reports/appointments')).status).toBe(401);
    for (const t of [T.rec, T.p1]) {
      for (const r of ['appointments', 'patients', 'doctors', 'departments', 'cancellations', 'queues']) expect((await get(`/api/reports/${r}`, t)).status).toBe(403);
    }
  });

  test('bad filters are rejected with 400', async () => {
    for (const qs of ['from=2026-02-30', 'from=nope', `from=${addDays(today(), 1)}&to=${today()}`, 'from=2020-01-01&to=2026-01-01',
      'status=banana', 'doctorId=123', 'departmentId=zzz', 'groupBy=year']) {
      expect((await get(`/api/reports/appointments?${qs}`)).status).toBe(400);
    }
  });
});

describe('appointment report (daily / weekly / monthly)', () => {
  test('daily rows and summary match the data, with default 30-day window', async () => {
    const r = (await get('/api/reports/appointments')).body;
    expect(r.filters).toMatchObject({ from: addDays(today(), -29), to: today(), groupBy: 'day' });
    expect(r.rows.map((x) => x.period)).toEqual([addDays(today(), -8), addDays(today(), -1), today()]);
    expect(r.rows[1]).toMatchObject({ total: 3, completed: 2, cancelled: 1 });
    expect(r.rows[2]).toMatchObject({ total: 1, cancelled: 1 });
    expect(r.summary).toMatchObject({ total: 5, completed: 3, cancelled: 2, completionRate: 60, cancellationRate: 40 });
  });

  test('weekly periods start on a Monday; monthly periods are YYYY-MM; totals never change', async () => {
    const w = (await get('/api/reports/appointments?groupBy=week')).body;
    expect(w.rows.every((x) => dayOfWeek(x.period) === 1)).toBe(true);
    expect(sum(w.rows, 'total')).toBe(5);
    const m = (await get('/api/reports/appointments?groupBy=month')).body;
    expect(m.rows.every((x) => /^\d{4}-\d{2}$/.test(x.period))).toBe(true);
    expect(sum(m.rows, 'total')).toBe(5);
  });

  test('filters by doctor, department, status and range', async () => {
    expect((await get(`/api/reports/appointments?doctorId=${D2._id}`)).body.summary.total).toBe(1);
    expect((await get(`/api/reports/appointments?departmentId=${dep1._id}`)).body.summary.total).toBe(4);
    expect((await get('/api/reports/appointments?status=cancelled')).body.summary.total).toBe(2);
    expect((await get(`/api/reports/appointments?status=completed&doctorId=${D1._id}`)).body.summary.total).toBe(2);
    expect((await get(`/api/reports/appointments?from=${addDays(today(), -60)}&doctorId=${D2._id}`)).body.summary).toMatchObject({ total: 2, completed: 1, confirmed: 1 });
    expect((await get(`/api/reports/appointments?doctorId=${D1._id}&departmentId=${dep2._id}`)).body.summary.total).toBe(0);  // contradictory filters
  });
});

describe('patient registrations', () => {
  test('counts the five registrations today, by gender', async () => {
    const r = (await get('/api/reports/patients')).body;
    expect(r.rows).toEqual([{ period: today(), registrations: 5, male: 5, female: 0, other: 0 }]);
    expect(r.summary).toMatchObject({ registrations: 5, male: 5, totalPatientsAllTime: 5 });
    expect((await get(`/api/reports/patients?from=${addDays(today(), -10)}&to=${addDays(today(), -1)}`)).body.summary.registrations).toBe(0);
  });
});

describe('doctor and department statistics', () => {
  test('per-doctor figures', async () => {
    const r = (await get('/api/reports/doctors')).body;
    expect(r.rows.map((x) => x.name)).toEqual(['Dr 1', 'Dr 2']);                      // busiest first
    expect(r.rows[0]).toMatchObject({ total: 4, completed: 2, cancelled: 2, uniquePatients: 3, completionRate: 50, cancellationRate: 50 });
    expect(r.rows[1]).toMatchObject({ total: 1, completed: 1, uniquePatients: 1, completionRate: 100 });
    expect((await get(`/api/reports/doctors?doctorId=${D2._id}`)).body.rows).toHaveLength(1);
  });

  test('a doctor with no appointments still appears, with zeros', async () => {
    const r = (await get(`/api/reports/doctors?from=${addDays(today(), -100)}&to=${addDays(today(), -90)}`)).body;
    expect(r.rows).toHaveLength(2);
    expect(r.rows.every((x) => x.total === 0 && x.completionRate === 0)).toBe(true);
  });

  test('department performance', async () => {
    const r = (await get('/api/reports/departments')).body;
    const c = r.rows.find((x) => x.name === 'Cardiology'); const d = r.rows.find((x) => x.name === 'Dermatology');
    expect(c).toMatchObject({ total: 4, activeDoctors: 1, completed: 2, cancelled: 2, uniquePatients: 3, cancellationRate: 50 });
    expect(d).toMatchObject({ total: 1, completed: 1, cancelled: 0 });
    expect((await get(`/api/reports/departments?departmentId=${dep2._id}`)).body.rows).toHaveLength(1);
  });
});

describe('cancellation statistics', () => {
  test('rate, who cancelled, by doctor and department', async () => {
    const r = (await get('/api/reports/cancellations')).body;
    expect(r.summary).toEqual({ appointments: 5, cancelled: 2, cancellationRate: 40 });
    expect(r.byCancelledBy).toEqual(expect.arrayContaining([{ role: 'patient', cancelled: 1 }, { role: 'receptionist', cancelled: 1 }]));
    expect(r.rows).toEqual([expect.objectContaining({ name: 'Dr 1', cancelled: 2, total: 4, cancellationRate: 50 })]);
    expect(r.byDepartment).toEqual([{ name: 'Cardiology', cancelled: 2 }]);
    expect(sum(r.series, 'cancelled')).toBe(2);
  });
});

describe('queue waiting statistics', () => {
  beforeAll(async () => {
    // Two same-day visits for Dr 1, checked in through the real endpoint; then timestamps are set to known values.
    const out = [];
    for (const [n, time] of [[1, '11:00'], [2, '11:30']]) {
      const a = await book(D1, n, time);
      await setDate(a, today());
      const ci = await request(app).post('/api/queues/check-in').set(H(T.rec)).send({ appointmentId: a._id });
      expect(ci.status).toBe(201);
      out.push(ci.body.data);
    }
    const base = Date.now() - 3600000;
    const m = (min) => new Date(base + min * 60000);
    await models.Queue.updateOne({ _id: out[0]._id }, { status: 'completed', checkedInAt: m(0), calledAt: m(10), completedAt: m(25) });
    await models.Queue.updateOne({ _id: out[1]._id }, { status: 'completed', checkedInAt: m(0), calledAt: m(30), completedAt: m(40) });
  });

  test('average and maximum waits, consultation time', async () => {
    const r = (await get('/api/reports/queues')).body;
    expect(r.summary).toEqual({ entries: 2, completed: 2, skipped: 0, avgWaitMinutes: 20, maxWaitMinutes: 30, avgConsultationMinutes: 12.5 });
    expect(r.rows).toEqual([expect.objectContaining({ name: 'Dr 1', entries: 2, avgWaitMinutes: 20, maxWaitMinutes: 30 })]);
    expect(r.series).toEqual([{ date: today(), entries: 2, avgWaitMinutes: 20, maxWaitMinutes: 30 }]);
  });

  test('filters: other doctor / department give nothing; status is a queue status', async () => {
    const none = (await get(`/api/reports/queues?doctorId=${D2._id}`)).body;
    expect(none.summary).toMatchObject({ entries: 0, avgWaitMinutes: null });
    expect(none.rows).toEqual([]);
    expect((await get(`/api/reports/queues?departmentId=${dep2._id}`)).body.summary.entries).toBe(0);
    expect((await get(`/api/reports/queues?departmentId=${dep1._id}`)).body.summary.entries).toBe(2);
    expect((await get('/api/reports/queues?status=completed')).body.summary.entries).toBe(2);
    expect((await get('/api/reports/queues?status=skipped')).body.summary.entries).toBe(0);
    expect((await get('/api/reports/queues?status=confirmed')).status).toBe(400);   // an appointment status, not a queue status
  });
});

describe('CSV export', () => {
  test('downloads the table as a CSV file and writes an audit-log entry', async () => {
    const r = await get('/api/reports/appointments?format=csv');
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    expect(r.headers['content-disposition']).toBe(`attachment; filename="careflow-appointments-${addDays(today(), -29)}_${today()}.csv"`);
    const lines = r.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines[0]).toBe('Date,Total,pending,confirmed,rejected,cancelled,checked in,in progress,completed');
    expect(lines).toHaveLength(4);
    expect(lines[2].split(',')[0]).toBe(addDays(today(), -1));
    expect(await models.ActivityLog.countDocuments({ action: 'REPORT_EXPORTED', entityId: 'appointments' })).toBe(1);
  });

  test('every report can be exported and respects the same filters', async () => {
    for (const name of ['appointments', 'patients', 'doctors', 'departments', 'cancellations', 'queues']) {
      const r = await get(`/api/reports/${name}?format=csv`);
      expect(r.status).toBe(200);
      expect(r.headers['content-type']).toMatch(/text\/csv/);
    }
    const doc = await get(`/api/reports/doctors?format=csv&doctorId=${D2._id}`);
    expect(doc.text.trim().split('\r\n')).toHaveLength(2);              // header + Dr 2
    expect((await get('/api/reports/appointments?format=csv', T.rec)).status).toBe(403);
  });

  test('formula-like names in the data are neutralised in the file', async () => {
    await models.User.updateOne({ email: 'd2@t.com' }, { name: '=HYPERLINK("http://evil","x")' });
    const r = await get(`/api/reports/doctors?format=csv&doctorId=${D2._id}`);
    expect(r.text).toContain(`"'=HYPERLINK(""http://evil"",""x"")"`);
  });
});
