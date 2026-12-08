const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { addDays, nowInHospital } = require('../src/utils/time');

let replSet, app, models;
const T = {}, P = {};
let D1, D2, dep1, dep2;
const today = () => nowInHospital().date;
const H = (t) => ({ Authorization: `Bearer ${t}` });
const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'Passw0rdX' })).body.token;
const get = (path, t) => request(app).get(path).set(H(t));
const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

// Staff books (confirmed), then we move the appointment to "today" so it can be checked in.
async function todayAppt(doctor, n, time) {
  const r = await request(app).post('/api/appointments').set(H(T.rec))
    .send({ doctorId: doctor._id, appointmentDate: addDays(today(), 3), appointmentTime: time, reason: 'Visit', patientId: P[n] });
  expect(r.status).toBe(201);
  await models.Appointment.updateOne({ _id: r.body.data._id }, { appointmentDate: today() });
  return r.body.data;
}
const checkIn = (appt) => request(app).post('/api/queues/check-in').set(H(T.rec)).send({ appointmentId: appt._id });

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
  T.d1 = await login('d1@t.com'); T.d2 = await login('d2@t.com');

  for (let i = 1; i <= 5; i += 1) {
    const r = await request(app).post('/api/auth/register').send({ name: `Pat ${i}`, email: `p${i}@t.com`, phone: '+1234567', password: 'Passw0rdX',
      dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere 1' });
    T[`p${i}`] = r.body.token; P[i] = r.body.patient._id;
  }
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

describe('access control', () => {
  test('anonymous is rejected; every role sees only its own dashboard', async () => {
    expect((await request(app).get('/api/dashboard/admin')).status).toBe(401);
    for (const t of [T.p1, T.d1, T.rec]) expect((await get('/api/dashboard/admin', t)).status).toBe(403);
    expect((await get('/api/dashboard/doctor', T.admin)).status).toBe(403);
    expect((await get('/api/dashboard/receptionist', T.p1)).status).toBe(403);
    expect((await get('/api/dashboard/patient', T.rec)).status).toBe(403);
  });

  test('GET /api/dashboard returns the dashboard of the caller\'s own role', async () => {
    const a = await get('/api/dashboard', T.admin);
    expect(a.body.role).toBe('admin');
    expect(a.body.data.cards).toHaveProperty('totalPatients');
    const p = await get('/api/dashboard', T.p1);
    expect(p.body.role).toBe('patient');
    expect(p.body.data.cards).toHaveProperty('upcomingAppointments');
  });
});

describe('admin dashboard: empty day reflects the real database', () => {
  test('counts match what was created and nothing is invented', async () => {
    const r = await get('/api/dashboard/admin', T.admin);
    expect(r.status).toBe(200);
    expect(r.body.data.cards).toMatchObject({
      totalPatients: 5, totalDoctors: 2, activeDoctors: 2, totalDepartments: 2, activeDepartments: 2, totalReceptionists: 1,
      todayAppointments: 0, pendingAppointments: 0, confirmedAppointments: 0, completedAppointments: 0, cancelledAppointments: 0, waitingPatients: 0,
    });
    expect(r.body.data.todaySchedule).toMatchObject({ total: 0, rows: [] });
    expect(r.body.data.liveQueue).toEqual([]);
  });

  test('registration chart is zero-filled, and counts the five new patients today', async () => {
    const r = await get('/api/dashboard/admin', T.admin);
    const series = r.body.data.charts.patientRegistrations;
    expect(series).toHaveLength(30);
    expect(series[series.length - 1]).toEqual({ date: today(), count: 5 });
    expect(series.reduce((a, s) => a + s.count, 0)).toBe(5);
    expect(series[0].date).toBe(addDays(today(), -29));
  });

  test('?days is clamped between 7 and 90 and falls back to 30', async () => {
    expect((await get('/api/dashboard/admin?days=7', T.admin)).body.data.charts.patientRegistrations).toHaveLength(7);
    expect((await get('/api/dashboard/admin?days=1000', T.admin)).body.data.charts.patientRegistrations).toHaveLength(90);
    expect((await get('/api/dashboard/admin?days=abc', T.admin)).body.data.charts.patientRegistrations).toHaveLength(30);
  });

  test('recent registrations: newest first, no password data', async () => {
    const r = await get('/api/dashboard/admin', T.admin);
    const rows = r.body.data.recentRegistrations;
    expect(rows).toHaveLength(5);
    expect(rows[0].name).toBe('Pat 5');
    expect(JSON.stringify(r.body)).not.toMatch(/password|\$2[aby]\$/);
  });
});

describe('a working day at the hospital', () => {
  let a1, a2, a3, a4, e1, pendingReq;
  beforeAll(async () => {
    a1 = await todayAppt(D1, 1, '09:00'); a2 = await todayAppt(D1, 2, '09:30');
    a3 = await todayAppt(D1, 3, '10:00'); a4 = await todayAppt(D1, 5, '10:30');
    // A patient's own request for a future day stays pending.
    pendingReq = (await request(app).post('/api/appointments').set(H(T.p4))
      .send({ doctorId: D2._id, appointmentDate: addDays(today(), 4), appointmentTime: '09:00', reason: 'Skin check' })).body.data;
    // D2 is on leave today.
    await models.Schedule.updateOne({ doctorId: D2._id }, { $push: { unavailableDates: { date: today(), type: 'leave', reason: 'Conference' } } });
  });

  test('before anyone arrives: confirmed today, one request pending, queue board empty', async () => {
    const r = (await get('/api/dashboard/admin', T.admin)).body.data;
    expect(r.cards).toMatchObject({ todayAppointments: 4, confirmedAppointments: 4, pendingAppointments: 1, waitingPatients: 0 });
    expect(r.todaySchedule.total).toBe(4);
    expect(r.todaySchedule.rows.map((x) => x.appointmentTime)).toEqual(['09:00', '09:30', '10:00', '10:30']);
    expect(r.todaySchedule.rows[0]).toMatchObject({ status: 'confirmed', queueNumber: null, patient: { name: 'Pat 1' }, doctor: { name: 'Dr 1' } });
  });

  test('live queue: waiting, then now serving', async () => {
    expect((await checkIn(a1)).status).toBe(201);
    expect((await checkIn(a2)).status).toBe(201);
    let r = (await get('/api/dashboard/admin', T.admin)).body.data;
    expect(r.cards.waitingPatients).toBe(2);
    expect(r.liveQueue).toHaveLength(1);
    expect(r.liveQueue[0]).toMatchObject({ nowServing: null, nextNumber: 1, waiting: 2, doctor: { name: 'Dr 1' } });

    const called = await request(app).post('/api/queues/next').set(H(T.rec)).send({ doctorId: D1._id });
    e1 = called.body.data;
    r = (await get('/api/dashboard/admin', T.admin)).body.data;
    expect(r.liveQueue[0]).toMatchObject({ nowServing: 1, nextNumber: 2, waiting: 1 });
    expect(r.cards.waitingPatients).toBe(1);
    expect(r.todayStatus.in_progress).toBe(1);
  });

  test('finishing a visit and cancelling another updates every number', async () => {
    expect((await request(app).patch(`/api/queues/${e1._id}/status`).set(H(T.d1)).send({ status: 'completed' })).status).toBe(200);
    expect((await request(app).patch(`/api/appointments/${a3._id}/status`).set(H(T.admin)).send({ status: 'cancelled', note: 'Left' })).status).toBe(200);

    const r = (await get('/api/dashboard/admin', T.admin)).body.data;
    expect(r.cards).toMatchObject({
      todayAppointments: 4, completedAppointments: 1, cancelledAppointments: 1, confirmedAppointments: 1, pendingAppointments: 1, waitingPatients: 1,
    });
    expect(r.todayStatus).toMatchObject({ completed: 1, cancelled: 1, checked_in: 1, confirmed: 1, pending: 0 });
    expect(sum(r.todayStatus)).toBe(4);
  });

  test('charts agree with the cards', async () => {
    const r = (await get('/api/dashboard/admin', T.admin)).body.data;
    const status = Object.fromEntries(r.charts.appointmentStatus.map((s) => [s.status, s.count]));
    expect(Object.keys(status)).toHaveLength(7);
    expect(sum(status)).toBe(4);                                       // the pending request is dated in the future, outside the range
    expect(status).toMatchObject({ completed: 1, cancelled: 1, checked_in: 1, confirmed: 1 });
    const last = r.charts.appointmentTrend[r.charts.appointmentTrend.length - 1];
    expect(last).toEqual({ date: today(), total: 4, completed: 1, cancelled: 1 });
    expect(r.charts.appointmentTrend).toHaveLength(30);
  });

  test('doctor availability: who works, who is on leave, how booked', async () => {
    const r = (await get('/api/dashboard/admin', T.admin)).body.data.doctorAvailability;
    const d1 = r.find((d) => d.name === 'Dr 1'); const d2 = r.find((d) => d.name === 'Dr 2');
    expect(d1).toMatchObject({ availability: 'available', hours: { start: '09:00', end: '17:00' }, appointmentsToday: 3, slotsToday: 16 }); // cancelled one not counted
    expect(d2).toMatchObject({ availability: 'leave', reason: 'Conference', hours: null, appointmentsToday: 0, slotsToday: 0 });
  });

  test('department statistics are per department', async () => {
    const r = (await get('/api/dashboard/admin', T.admin)).body.data.departments;
    const c = r.find((d) => d.name === 'Cardiology'); const d = r.find((x) => x.name === 'Dermatology');
    expect(c).toMatchObject({ doctors: 1, activeDoctors: 1, appointments: 4, appointmentsToday: 4, completed: 1, cancelled: 1 });
    expect(d).toMatchObject({ doctors: 1, appointments: 0, appointmentsToday: 0 });
  });

  test('doctor dashboard shows only that doctor\'s day', async () => {
    const r = (await get('/api/dashboard/doctor', T.d1)).body.data;
    expect(r.profile).toMatchObject({ doctorId: D1.doctorId, name: 'Dr 1' });
    expect(r.cards).toMatchObject({ todayAppointments: 4, completedToday: 1, waitingNow: 1, nowServing: null, patientsTreatedTotal: 1 });
    expect(r.todaySchedule.rows).toHaveLength(4);
    expect(r.queue.waitingList).toHaveLength(1);
    expect(r.queue.waitingList[0]).toMatchObject({ queueNumber: 2, patient: { name: 'Pat 2' } });
    expect(r.week).toHaveLength(7);
    expect(r.week[0]).toMatchObject({ date: today(), appointments: 3, working: true });
    // Doctors do not receive contact or address details.
    const { notifications, ...body } = r;                                // notifications are checked separately
    expect(JSON.stringify(body)).not.toMatch(/Somewhere 1|p2@t\.com|\+1234567/);
  });

  test('doctor privacy: another doctor sees none of those patients', async () => {
    const r = (await get('/api/dashboard/doctor', T.d2)).body.data;
    expect(r.cards).toMatchObject({ todayAppointments: 0, waitingNow: 0, patientsTreatedTotal: 0 });
    expect(r.todaySchedule.rows).toEqual([]);
    expect(r.queue.waitingList).toEqual([]);
    const { notifications, ...body } = r;
    expect(JSON.stringify(body)).not.toMatch(/Pat \d/);
    expect(r.week[0].working).toBe(false);                               // on leave today
  });

  test('receptionist dashboard: what to do next', async () => {
    const r = (await get('/api/dashboard/receptionist', T.rec)).body.data;
    expect(r.cards).toMatchObject({
      todayAppointments: 4, awaitingCheckIn: 1, checkedInToday: 2, waitingNow: 1, nowServing: 0,
      cancelledToday: 1, pendingRequests: 1, newPatientsToday: 5,
    });
    expect(r.expectedCheckIns.rows.map((x) => x.patient.name)).toEqual(['Pat 5']);
    expect(r.pendingRequests.rows).toHaveLength(1);
    expect(r.pendingRequests.rows[0]).toMatchObject({ appointmentId: pendingReq.appointmentId, reason: 'Skin check' });
    expect(r.waitingList).toHaveLength(1);
    expect(r.waitingList[0]).toMatchObject({ queueNumber: 2, patient: { name: 'Pat 2' }, doctor: { name: 'Dr 1' } });
    expect(r.liveQueue[0].counts).toMatchObject({ arrived: 1, completed: 1 });
  });

  test('patient dashboards show only that patient\'s data', async () => {
    const p2 = (await get('/api/dashboard/patient', T.p2)).body.data;
    expect(p2.cards).toMatchObject({ upcomingAppointments: 1, completedVisits: 0 });
    expect(p2.upcomingAppointments.rows[0]).toMatchObject({ status: 'checked_in', queueNumber: 2 });
    expect(p2.todayQueue[0]).toMatchObject({ queueNumber: 2, status: 'arrived', peopleAhead: 0 });
    expect(p2.notifications.unread).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(p2)).not.toMatch(/Pat [1345]/);

    const p1 = (await get('/api/dashboard/patient', T.p1)).body.data;
    expect(p1.cards).toMatchObject({ upcomingAppointments: 0, completedVisits: 1 });
    expect(p1.recentHistory.rows[0]).toMatchObject({ status: 'completed' });

    const p3 = (await get('/api/dashboard/patient', T.p3)).body.data;
    expect(p3.cards).toMatchObject({ cancelledAppointments: 1, upcomingAppointments: 0 });

    const p4 = (await get('/api/dashboard/patient', T.p4)).body.data;
    expect(p4.cards).toMatchObject({ pendingRequests: 1, upcomingAppointments: 1 });
    expect(p4.upcomingAppointments.rows[0]).toMatchObject({ status: 'pending', appointmentDate: addDays(today(), 4) });
    expect(p4.profile.patientId).toMatch(/^PAT/);
  });

  test('a dashboard with no appointments is empty, not an error', async () => {
    const r = await get('/api/dashboard/patient', T.p5);
    expect(r.status).toBe(200);
    expect(r.body.data.upcomingAppointments).toMatchObject({ total: 1 });   // Pat 5 has the confirmed visit today
    const fresh = await request(app).post('/api/auth/register').send({ name: 'Newbie', email: 'new@t.com', phone: '+1234567', password: 'Passw0rdX',
      dateOfBirth: '1991-02-02', gender: 'female', address: 'Elsewhere 2' });
    const n = await get('/api/dashboard/patient', fresh.body.token);
    expect(n.status).toBe(200);
    expect(n.body.data.cards).toMatchObject({ upcomingAppointments: 0, pendingRequests: 0, completedVisits: 0 });
    expect(n.body.data.todayQueue).toEqual([]);
  });
});
