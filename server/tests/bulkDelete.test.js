const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

jest.setTimeout(60000);

let replSet;
let app;
let models;
let adminToken;
let patientToken;
let patient;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const login = async (email, password = 'Passw0rdX') =>
  (await request(app).post('/api/auth/login').send({ email, password })).body.token;
const dateAfter = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

async function createDepartment(name) {
  return models.Department.create({
    name,
    departmentId: `DEP-${new mongoose.Types.ObjectId().toString().slice(-8)}`,
  });
}

async function createDoctor(name, department, email) {
  const user = await models.User.create({
    name,
    email,
    phone: '+1234567',
    password: 'Passw0rdX',
    role: 'doctor',
  });
  const doctor = await models.Doctor.create({
    userId: user._id,
    doctorId: `DOC-${new mongoose.Types.ObjectId().toString().slice(-8)}`,
    departmentId: department._id,
    specialty: 'Cardiology',
    licenseNumber: `LIC-${new mongoose.Types.ObjectId().toString()}`,
    status: 'active',
    isVerified: true,
  });
  const schedule = await models.Schedule.create({ doctorId: doctor._id });
  return { user, doctor, schedule };
}

async function createAppointment(doctor, department, appointmentId, appointmentTime = '10:00') {
  return models.Appointment.create({
    appointmentId,
    patientId: patient._id,
    doctorId: doctor._id,
    departmentId: department._id,
    appointmentDate: dateAfter(2),
    appointmentTime,
    reason: 'Existing appointment',
    status: 'confirmed',
  });
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
  models = require('../src/models');

  const admin = await models.User.create({
    name: 'Bulk Admin', email: 'bulk-admin@test.local', phone: '+1234567', password: 'Passw0rdX', role: 'admin',
  });
  adminToken = await login(admin.email);
  const registered = await request(app).post('/api/auth/register').send({
    name: 'Bulk Patient', email: 'bulk-patient@test.local', phone: '+1234568', password: 'Passw0rdX',
    dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere',
  });
  patientToken = registered.body.token;
  patient = await models.Patient.findOne({ userId: registered.body.user._id });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

describe('admin bulk deletion', () => {
  test('archives eligible doctors, blocks doctors with upcoming appointments, and preserves patient history', async () => {
    const department = await createDepartment('Bulk Doctor Department');
    const eligible = await createDoctor('Eligible Doctor', department, 'eligible-doctor@test.local');
    const protectedDoctor = await createDoctor('Protected Doctor', department, 'protected-doctor@test.local');
    const eligibleToken = await login(eligible.user.email);
    const appointment = await createAppointment(protectedDoctor.doctor, department, 'APT-BULK-DOCTOR-BLOCK');
    await models.Queue.create({
      appointmentId: appointment._id,
      patientId: patient._id,
      doctorId: protectedDoctor.doctor._id,
      queueNumber: 1,
      queueDate: appointment.appointmentDate,
    });

    const response = await request(app).post('/api/doctors/bulk-delete').set(auth(adminToken))
      .send({ ids: [String(eligible.doctor._id), String(protectedDoctor.doctor._id)] });
    expect(response.status).toBe(200);
    expect(response.body.summary).toEqual({ total: 2, successful: 1, failed: 0, blocked: 1 });
    expect(response.body.data.map((item) => item.status)).toEqual(['success', 'blocked']);
    expect((await models.Doctor.findById(eligible.doctor._id)).status).toBe('inactive');
    const archivedUser = await models.User.findById(eligible.user._id);
    expect(archivedUser.isActive).toBe(false);
    expect(archivedUser.deletedAt).toBeInstanceOf(Date);
    expect((await models.User.findById(protectedDoctor.user._id)).isActive).toBe(true);
    expect(await models.Appointment.exists({ _id: appointment._id })).toBeTruthy();
    expect(await models.Queue.exists({ appointmentId: appointment._id })).toBeTruthy();
    expect(await models.Patient.exists({ _id: patient._id })).toBeTruthy();
    expect((await request(app).get('/api/auth/me').set(auth(eligibleToken))).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: eligible.user.email, password: 'Passw0rdX' })).status).toBe(403);

    const normalList = await request(app).get('/api/doctors').set(auth(adminToken));
    const archivedList = await request(app).get('/api/doctors?archived=true').set(auth(adminToken));
    expect(normalList.body.data.some((item) => item._id === String(eligible.doctor._id))).toBe(false);
    expect(archivedList.body.data.some((item) => item._id === String(eligible.doctor._id))).toBe(true);
  });

  test('archives only receptionist-role accounts and prevents their login without affecting other roles', async () => {
    const receptionists = await models.User.create([
      { name: 'Bulk Receptionist One', email: 'bulk-receptionist-one@test.local', phone: '+1234567', password: 'Passw0rdX', role: 'receptionist' },
      { name: 'Bulk Receptionist Two', email: 'bulk-receptionist-two@test.local', phone: '+1234567', password: 'Passw0rdX', role: 'receptionist' },
    ]);
    const receptionist = receptionists[0];
    const receptionistToken = await login(receptionist.email);
    const department = await createDepartment('Receptionist Safety Department');
    const doctor = await createDoctor('Unaffected Doctor', department, 'unaffected-doctor@test.local');

    const response = await request(app).post('/api/users/receptionists/bulk-delete').set(auth(adminToken))
      .send({ ids: receptionists.map((user) => String(user._id)) });
    expect(response.status).toBe(200);
    expect(response.body.summary).toEqual({ total: 2, successful: 2, failed: 0, blocked: 0 });
    expect(response.body.data.every((item) => item.status === 'archived')).toBe(true);
    expect((await models.User.findById(receptionist._id)).deletedAt).toBeInstanceOf(Date);
    expect((await models.User.findById(receptionists[1]._id)).deletedAt).toBeInstanceOf(Date);
    expect((await models.User.findById(doctor.user._id)).isActive).toBe(true);
    expect((await models.User.findById(patient.userId)).isActive).toBe(true);
    expect((await request(app).get('/api/auth/me').set(auth(receptionistToken))).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: receptionist.email, password: 'Passw0rdX' })).status).toBe(403);
    expect((await request(app).get('/api/users?role=receptionist&status=active').set(auth(adminToken))).body.data
      .some((user) => String(user._id) === String(receptionist._id))).toBe(false);
    expect((await request(app).get('/api/users?role=receptionist&status=deleted').set(auth(adminToken))).body.data
      .some((user) => String(user._id) === String(receptionist._id))).toBe(true);
  });

  test('permanently deletes unused departments, blocks referenced departments, and offers archival', async () => {
    const unused = await createDepartment('Unused Bulk Department');
    const referenced = await createDepartment('Referenced Bulk Department');
    const doctor = await createDoctor('Department Doctor', referenced, 'department-doctor@test.local');
    const appointment = await createAppointment(doctor.doctor, referenced, 'APT-BULK-DEPARTMENT-KEEP');
    const appointmentOnlyDepartment = await createDepartment('Appointment Only Department');
    const appointmentOnly = await createAppointment(doctor.doctor, appointmentOnlyDepartment, 'APT-BULK-DEPARTMENT-ONLY', '11:00');

    const deleted = await request(app).post('/api/departments/bulk-delete').set(auth(adminToken))
      .send({ ids: [String(unused._id)] });
    expect(deleted.status).toBe(200);
    expect(deleted.body.data[0].status).toBe('success');
    expect(await models.Department.exists({ _id: unused._id })).toBeFalsy();

    const blocked = await request(app).post('/api/departments/bulk-delete').set(auth(adminToken))
      .send({ ids: [String(referenced._id)] });
    expect(blocked.status).toBe(200);
    expect(blocked.body.data[0].status).toBe('blocked');
    expect(blocked.body.data[0].message).toMatch(/doctor.*schedule.*appointment/i);
    expect(await models.Department.exists({ _id: referenced._id })).toBeTruthy();

    const appointmentBlocked = await request(app).post('/api/departments/bulk-delete').set(auth(adminToken))
      .send({ ids: [String(appointmentOnlyDepartment._id)] });
    expect(appointmentBlocked.status).toBe(200);
    expect(appointmentBlocked.body.data[0].status).toBe('blocked');
    expect(appointmentBlocked.body.data[0].message).toMatch(/appointment/);
    expect(appointmentBlocked.body.data[0].message).not.toMatch(/doctor|schedule/);
    expect(await models.Appointment.exists({ _id: appointmentOnly._id })).toBeTruthy();

    const archived = await request(app).post('/api/departments/bulk-delete').set(auth(adminToken))
      .send({ ids: [String(referenced._id)], action: 'archive' });
    expect(archived.status).toBe(200);
    expect(archived.body.data[0].status).toBe('archived');
    expect((await models.Department.findById(referenced._id)).status).toBe('inactive');
    expect(await models.Appointment.exists({ _id: appointment._id })).toBeTruthy();
    expect((await request(app).get('/api/departments')).body.data.some((item) => item._id === String(referenced._id))).toBe(false);
    expect((await request(app).get('/api/departments?archived=true').set(auth(adminToken))).body.data
      .some((item) => item._id === String(referenced._id))).toBe(true);
  });

  test('rejects unauthorized, invalid, and duplicate selections and refuses records of another role', async () => {
    const receptionist = await models.User.create({
      name: 'Wrong Role', email: 'wrong-role@test.local', phone: '+1234567', password: 'Passw0rdX', role: 'receptionist',
    });
    expect((await request(app).post('/api/doctors/bulk-delete').send({ ids: [String(receptionist._id)] })).status).toBe(401);
    expect((await request(app).post('/api/users/receptionists/bulk-delete').set(auth(patientToken))
      .send({ ids: [String(receptionist._id)] })).status).toBe(403);
    expect((await request(app).post('/api/doctors/bulk-delete').set(auth(adminToken)).send({ ids: ['invalid'] })).status).toBe(400);
    expect((await request(app).post('/api/doctors/bulk-delete').set(auth(adminToken))
      .send({ ids: [String(receptionist._id), String(receptionist._id)] })).status).toBe(400);
    const wrongEntity = await request(app).post('/api/users/receptionists/bulk-delete').set(auth(adminToken))
      .send({ ids: [String(patient.userId)] });
    expect(wrongEntity.status).toBe(200);
    expect(wrongEntity.body.data[0].status).toBe('failed');
    expect((await models.User.findById(patient.userId)).isActive).toBe(true);
  });

  test('records bulk outcomes in an audit entry without sensitive data', async () => {
    const audit = await models.ActivityLog.findOne({ action: 'BULK_DELETE', entity: 'Doctor' }).sort({ timestamp: -1 });
    expect(audit.userId.toString()).toBe((await models.User.findOne({ role: 'admin' }))._id.toString());
    expect(audit.bulk.selectedIds).toHaveLength(2);
    expect(audit.bulk.successfulIds).toHaveLength(1);
    expect(audit.bulk.failed).toHaveLength(1);
    expect(JSON.stringify(audit.bulk)).not.toMatch(/password|patient/i);
  });
});
