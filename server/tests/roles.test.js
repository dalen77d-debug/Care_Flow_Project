const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let replSet, app, User, Patient, Appointment, Department, adminToken, patientToken, receptionistToken, receptionistId;
const login = async (email, password) => (await request(app).post('/api/auth/login').send({ email, password })).body.token;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
  ({ User, Patient, Appointment, Department } = require('../src/models'));
  await User.create({ name: 'Admin', email: 'admin@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'admin' });
  adminToken = await login('admin@t.com', 'Passw0rdX');
  await request(app).post('/api/auth/register').send({
    name: 'Pat', email: 'pat@t.com', phone: '+1234567', password: 'Passw0rdX', dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere' });
  patientToken = await login('pat@t.com', 'Passw0rdX');
});
afterAll(async () => { await mongoose.disconnect(); await replSet.stop(); });

describe('role-based access', () => {
  test('patient cannot list users or read logs', async () => {
    expect((await request(app).get('/api/users').set('Authorization', `Bearer ${patientToken}`)).status).toBe(403);
    expect((await request(app).get('/api/admin/activity-logs').set('Authorization', `Bearer ${patientToken}`)).status).toBe(403);
  });
  test('unauthenticated requests are rejected', async () => {
    expect((await request(app).get('/api/users')).status).toBe(401);
  });
  test('admin creates receptionist; receptionist is blocked from admin routes', async () => {
    const r = await request(app).post('/api/users').set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Rita', email: 'rita@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'receptionist' });
    expect(r.status).toBe(201);
    receptionistToken = await login('rita@t.com', 'Passw0rdX');
    expect((await request(app).get('/api/users').set('Authorization', `Bearer ${receptionistToken}`)).status).toBe(403);
    expect((await request(app).put('/api/admin/settings').set('Authorization', `Bearer ${receptionistToken}`).send({})).status).toBe(403);
  });
  test('staff role selection is stored correctly and account lists filter by role', async () => {
    const adminCreate = await request(app).post('/api/users').set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Second Admin', email: 'admin2@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'admin' });
    expect(adminCreate.status).toBe(201);
    expect((await User.findOne({ email: 'admin2@t.com' })).role).toBe('admin');

    const department = await Department.create({ departmentId: 'DEP-ROLE-TEST', name: 'Role Test' });
    const doctorCreate = await request(app).post('/api/doctors').set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr Role', email: 'doctor-role@t.com', phone: '+1234567', password: 'Passw0rdX',
        departmentId: String(department._id), specialty: 'Cardiology', licenseNumber: 'LIC-ROLE-TEST',
      });
    expect(doctorCreate.status).toBe(201);
    expect((await User.findOne({ email: 'doctor-role@t.com' })).role).toBe('doctor');

    for (const role of ['patient', 'doctor', 'receptionist', 'admin']) {
      const response = await request(app).get(`/api/users?role=${role}`).set('Authorization', `Bearer ${adminToken}`);
      expect(response.status).toBe(200);
      expect(response.body.data.length).toBeGreaterThan(0);
      expect(response.body.data.every((user) => user.role === role)).toBe(true);
    }
    const doctorList = await request(app).get('/api/users?role=doctor').set('Authorization', `Bearer ${adminToken}`);
    expect(doctorList.body.data[0].doctorProfile.specialty).toBe('Cardiology');
  });
  test('admin can create and deactivate only receptionist accounts through the receptionist operations', async () => {
    const created = await request(app).post('/api/users/receptionists').set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Rita Two', email: 'rita2@t.com', phone: '+1234567', password: 'Passw0rdX' });
    expect(created.status).toBe(201);
    expect(created.body.data.role).toBe('receptionist');
    expect(created.body.data.isActive).toBe(true);
    receptionistId = created.body.data._id;

    const saved = await User.findById(receptionistId).select('+password');
    expect(saved.password).not.toBe('Passw0rdX');
    expect(await saved.comparePassword('Passw0rdX')).toBe(true);
    const token = await login('rita2@t.com', 'Passw0rdX');

    const patient = await Patient.findOne();
    await Appointment.create({
      appointmentId: 'APT-TEST-RECEPTIONIST-SAFE',
      patientId: patient._id,
      doctorId: new mongoose.Types.ObjectId(),
      departmentId: new mongoose.Types.ObjectId(),
      appointmentDate: '2020-01-01',
      appointmentTime: '09:00',
      reason: 'Existing history',
    });

    expect((await request(app).delete(`/api/users/receptionists/${receptionistId}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await User.findById(receptionistId)).isActive).toBe(false);
    expect((await request(app).post('/api/auth/login').send({ email: 'rita2@t.com', password: 'Passw0rdX' })).status).toBe(403);
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);
    expect(await Patient.exists({ _id: patient._id })).toBeTruthy();
    expect(await Appointment.exists({ appointmentId: 'APT-TEST-RECEPTIONIST-SAFE' })).toBeTruthy();
  });
  test('only administrators can create or deactivate receptionist accounts', async () => {
    const doctor = await User.create({ name: 'Dr User', email: 'doctor@t.com', phone: '+1234567', password: 'Passw0rdX', role: 'doctor' });
    const doctorToken = await login(doctor.email, 'Passw0rdX');
    const createBody = { name: 'Blocked', email: 'blocked@t.com', phone: '+1234567', password: 'Passw0rdX' };
    for (const token of [receptionistToken, patientToken, doctorToken]) {
      expect((await request(app).post('/api/users/receptionists').set('Authorization', `Bearer ${token}`).send(createBody)).status).toBe(403);
      expect((await request(app).delete(`/api/users/receptionists/${receptionistId}`).set('Authorization', `Bearer ${token}`)).status).toBe(403);
    }
    expect(await User.exists({ email: 'blocked@t.com' })).toBeFalsy();
  });
  test('public cannot create staff via register role field', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Evil', email: 'evil@t.com', phone: '+1234567', password: 'Passw0rdX', dateOfBirth: '1990-01-01',
      gender: 'male', address: 'X street', role: 'admin' });
    expect(res.body.user.role).toBe('patient');
  });
  test('admin cannot deactivate self; patient deletion preserves records and blocks login', async () => {
    const me = await User.findOne({ email: 'admin@t.com' });
    expect((await request(app).delete(`/api/users/${me._id}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(400);
    const pat = await User.findOne({ email: 'pat@t.com' });
    expect((await request(app).delete(`/api/users/patients/${pat._id}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${patientToken}`)).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: pat.email, password: 'Passw0rdX' })).status).toBe(403);
    expect((await User.findById(pat._id)).deletedAt).toBeInstanceOf(Date);
    expect(await Patient.exists({ userId: pat._id })).toBeTruthy();
    expect(await Appointment.exists({ appointmentId: 'APT-TEST-RECEPTIONIST-SAFE' })).toBeTruthy();
  });
  test('patient deletion cannot target other account roles and validates ids', async () => {
    const receptionist = await User.findOne({ role: 'receptionist' });
    expect((await request(app).delete(`/api/users/patients/${receptionist._id}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).delete('/api/users/patients/not-an-id').set('Authorization', `Bearer ${adminToken}`)).status).toBe(404);
    expect((await User.findById(receptionist._id)).isActive).toBe(true);
  });
  test('activity log records admin actions', async () => {
    const res = await request(app).get('/api/admin/activity-logs?action=STAFF_CREATED').set('Authorization', `Bearer ${adminToken}`);
    expect(res.body.data.length).toBeGreaterThan(0);
  });
});
