const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const xlsxFixture = Buffer.from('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', 'base64');

let replSet;
let app;
let User;
let Department;
let Doctor;
let adminToken;
let patientToken;

const login = async (email, password) =>
  (await request(app).post('/api/auth/login').send({ email, password })).body.token;

const departmentCsv = (rows) => [
  'Department Name,Description,Location,Status',
  ...rows,
].join('\r\n');

const importFile = (type, action, csv) =>
  request(app).post(`/api/imports/${type}/${action}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('file', Buffer.from(csv), { filename: 'import.csv', contentType: 'text/csv' });

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
  ({ User, Department, Doctor } = require('../src/models'));

  await User.create({ name: 'Import Admin', email: 'import-admin@test.local', phone: '+1234567', password: 'Passw0rdX', role: 'admin' });
  adminToken = await login('import-admin@test.local', 'Passw0rdX');
  await request(app).post('/api/auth/register').send({
    name: 'Import Patient', email: 'import-patient@test.local', phone: '+1234568', password: 'Passw0rdX',
    dateOfBirth: '1990-01-01', gender: 'male', address: 'Somewhere',
  });
  patientToken = await login('import-patient@test.local', 'Passw0rdX');
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

describe('admin bulk imports', () => {
  test('only administrators can upload files and unsupported extensions are rejected', async () => {
    const file = Buffer.from('Department Name,Description,Location,Status\nCardiology,Heart care,Block A,active');
    const denied = await request(app).post('/api/imports/departments/preview')
      .set('Authorization', `Bearer ${patientToken}`)
      .attach('file', file, { filename: 'department.csv', contentType: 'text/csv' });
    expect(denied.status).toBe(403);

    const invalid = await request(app).post('/api/imports/departments/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', file, { filename: 'department.txt', contentType: 'text/plain' });
    expect(invalid.status).toBe(400);
  });

  test('previews departments, rejects duplicate names and missing required values, then imports only on confirm', async () => {
    const rows = Array.from({ length: 10 }, (_, index) =>
      `Department ${index + 1},Clinical services,Building ${index + 1},active`);
    const csv = departmentCsv(rows);
    const preview = await importFile('departments', 'preview', csv);
    expect(preview.status).toBe(200);
    expect(preview.body.counts).toEqual({ total: 10, valid: 10, duplicate: 0, invalid: 0 });
    expect(await Department.countDocuments()).toBe(0);

    const confirm = await importFile('departments', 'confirm', csv)
      .field('records', JSON.stringify(preview.body.data.map(({ row, data }) => ({ row, data }))))
      .field('generatedPasswords', '[]');
    expect(confirm.status).toBe(200);
    expect(confirm.body.summary).toEqual({ total: 10, successful: 10, failed: 0, duplicates: 0, invalid: 0 });
    expect(await Department.countDocuments()).toBe(10);

    const duplicateCsv = departmentCsv(['DEPARTMENT 1,Duplicate,New location,active']);
    const duplicate = await importFile('departments', 'preview', duplicateCsv);
    expect(duplicate.body.data[0].status).toBe('duplicate');

    const missingCsv = departmentCsv(['Missing Description,,Building X,active']);
    const missing = await importFile('departments', 'preview', missingCsv);
    expect(missing.body.data[0].status).toBe('invalid');
  });

  test('imports doctors with linked profiles, generated passwords, correct roles, and no password disclosure', async () => {
    const department = await Department.create({
      departmentId: 'DEP-DOCTOR-BULK',
      name: 'Bulk Cardiology',
      description: 'Cardiac clinic',
      location: 'Building C',
      status: 'active',
    });
    const doctorRows = [
      'Full Name,Email,Phone,Department,Specialty,License Number,Consultation Fee,Qualifications,Languages,Temporary Password',
      ...Array.from({ length: 10 }, (_, index) =>
        `Doctor ${index + 1},doctor${index + 1}@test.local,+1234567,Bulk Cardiology,Cardiology,LIC-BULK-${index + 1},125,MBBS;MD,English;Thai,`),
    ].join('\r\n');
    const preview = await importFile('doctors', 'preview', doctorRows);
    expect(preview.status).toBe(200);
    expect(JSON.stringify(preview.body)).not.toContain('Temporary Password');
    expect(preview.body.data.every((row) => row.hasPassword === false)).toBe(true);

    const generatedPasswords = preview.body.data.map(({ row }, index) => ({ row, password: `TempPassA${index + 1}9` }));
    const response = await importFile('doctors', 'confirm', doctorRows)
      .field('records', JSON.stringify(preview.body.data.map(({ row, data }) => ({ row, data }))))
      .field('generatedPasswords', JSON.stringify(generatedPasswords));
    expect(response.status).toBe(200);
    expect(response.body.summary.successful).toBe(10);
    expect(JSON.stringify(response.body)).not.toContain('TempPassA');
    expect(await Doctor.countDocuments()).toBe(10);
    expect(await User.countDocuments({ role: 'doctor' })).toBe(10);
    const doctor = await Doctor.findOne({ licenseNumber: 'LIC-BULK-1' }).populate('departmentId');
    expect(doctor.departmentId._id.toString()).toBe(department._id.toString());

    const account = await User.findOne({ email: 'doctor1@test.local' }).select('+password');
    expect(account.role).toBe('doctor');
    expect(account.password).not.toBe(generatedPasswords[0].password);
    expect(await account.comparePassword(generatedPasswords[0].password)).toBe(true);
    expect(account.mustChangePassword).toBe(true);
    expect((await request(app).post('/api/auth/login').send({ email: account.email, password: generatedPasswords[0].password })).status).toBe(200);

    const duplicatesCsv = [
      'Full Name,Email,Phone,Department,Specialty,License Number,Consultation Fee,Qualifications,Languages,Temporary Password',
      'Duplicate Email,doctor1@test.local,+1234567,Bulk Cardiology,Cardiology,LIC-NEW-EMAIL,100,MD,English,GoodPass123',
      'Duplicate License,new-doctor@test.local,+1234567,Bulk Cardiology,Cardiology,LIC-BULK-1,100,MD,English,GoodPass123',
      'Unknown Department,unknown@test.local,+1234567,Nonexistent,Cardiology,LIC-UNKNOWN,100,MD,English,GoodPass123',
    ].join('\r\n');
    const duplicatePreview = await importFile('doctors', 'preview', duplicatesCsv);
    expect(duplicatePreview.body.data.map((row) => row.status)).toEqual(['duplicate', 'duplicate', 'invalid']);
    expect(JSON.stringify(duplicatePreview.body)).not.toContain('GoodPass123');
  });

  test('imports receptionists with hashed passwords and the receptionist role', async () => {
    const receptionistCsv = [
      'Full Name,Email,Phone,Temporary Password',
      ...Array.from({ length: 10 }, (_, index) =>
        `Receptionist ${index + 1},receptionist${index + 1}@test.local,+1234567,`),
    ].join('\r\n');
    const preview = await importFile('receptionists', 'preview', receptionistCsv);
    expect(preview.status).toBe(200);
    const generatedPasswords = preview.body.data.map(({ row }, index) => ({ row, password: `TempPassB${index + 1}9` }));
    const response = await importFile('receptionists', 'confirm', receptionistCsv)
      .field('records', JSON.stringify(preview.body.data.map(({ row, data }) => ({ row, data }))))
      .field('generatedPasswords', JSON.stringify(generatedPasswords));
    expect(response.status).toBe(200);
    expect(response.body.summary.successful).toBe(10);
    expect(await User.countDocuments({ role: 'receptionist' })).toBe(10);
    const user = await User.findOne({ email: 'receptionist1@test.local' }).select('+password');
    expect(user.role).toBe('receptionist');
    expect(user.password).not.toBe(generatedPasswords[0].password);
    expect(await user.comparePassword(generatedPasswords[0].password)).toBe(true);
    expect((await request(app).post('/api/auth/login').send({ email: user.email, password: generatedPasswords[0].password })).status).toBe(200);
    expect((await request(app).get('/api/users?role=receptionist').set('Authorization', `Bearer ${adminToken}`)).body.data.length).toBe(10);
  });

  test('never returns explicit temporary passwords in previews', async () => {
    const secret = 'PrivateTempPassA123';
    const csv = `Full Name,Email,Phone,Temporary Password\r\nSecret Test,reception-secret@test.local,+1234567,${secret}`;
    const response = await importFile('receptionists', 'preview', csv);
    expect(response.status).toBe(200);
    expect(JSON.stringify(response.body)).not.toContain(secret);
    expect(response.body.data[0].hasPassword).toBe(true);
    expect(response.body.data[0].passwordValid).toBe(true);
  });

  test('accepts XLSX worksheets for preview', async () => {
    const response = await request(app).post('/api/imports/departments/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', xlsxFixture, {
        filename: 'departments.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    expect(response.status).toBe(200);
    expect(response.body.data[0].data.name).toBe('Cardiology');
  });
});
