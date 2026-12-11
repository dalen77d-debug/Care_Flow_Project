const request = require('supertest');
const mongoose = require('mongoose');
const sharp = require('sharp');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

jest.mock('../src/services/profileImageStorage', () => ({
  uploadAvatar: jest.fn(),
  deleteAvatar: jest.fn(),
  publicIdFor: (userId) => `careflow/avatars/${userId}`,
  isPublicIdFor: (userId, publicId) => (
    publicId === `careflow/avatars/${userId}` ||
    (typeof publicId === 'string' &&
      publicId.startsWith(`careflow/avatars/${userId}/`) &&
      /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(publicId.slice(`careflow/avatars/${userId}/`.length)))
  ),
}));

const { uploadAvatar, deleteAvatar } = require('../src/services/profileImageStorage');
const { signToken } = require('../src/utils/token');

jest.setTimeout(120000);

let replSet;
let app;
let User;
let Patient;
let Doctor;
let Department;
const accounts = {};
let patientProfile;
let doctorProfile;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const upload = (token, buffer, filename = 'avatar.png', contentType = 'image/png') =>
  request(app).post('/api/auth/profile-image').set(auth(token))
    .attach('profileImage', buffer, { filename, contentType });

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = replSet.getUri();
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.NODE_ENV = 'test';
  await mongoose.connect(process.env.MONGO_URI);
  app = require('../src/app');
  ({ User, Patient, Doctor, Department } = require('../src/models'));

  for (const role of ['admin', 'doctor', 'receptionist', 'patient']) {
    const user = await User.create({
      name: `${role} user`,
      email: `${role}@profile-test.example`,
      phone: '+12345678',
      password: 'Passw0rdX',
      role,
    });
    accounts[role] = { user, token: signToken(user) };
  }
  patientProfile = await Patient.create({
    userId: accounts.patient.user._id,
    patientId: 'PAT-AVATAR-TEST',
    dateOfBirth: '1990-04-01',
    gender: 'female',
    address: 'Old address',
  });
  const department = await Department.create({ departmentId: 'DEP-AVATAR-TEST', name: 'Avatar Test' });
  doctorProfile = await Doctor.create({
    userId: accounts.doctor.user._id,
    doctorId: 'DOC-AVATAR-TEST',
    departmentId: department._id,
    specialty: 'Cardiology',
    licenseNumber: 'LIC-AVATAR-TEST',
    consultationFee: 80,
    qualifications: ['MD'],
    languages: ['English'],
    biography: 'Original biography',
    profileImage: 'https://images.example/original.webp',
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

beforeEach(async () => {
  await User.updateMany({}, {
    $set: { profileImage: null },
    $unset: { profileImagePublicId: 1 },
  });
  await Doctor.updateMany({}, { $set: { profileImage: null } });
  uploadAvatar.mockClear();
  deleteAvatar.mockClear();
  uploadAvatar.mockImplementation(async (_buffer, userId) => ({
    secure_url: `https://images.example/v${uploadAvatar.mock.calls.length + 1}/${userId}.webp`,
    public_id: `careflow/avatars/${userId}/00000000-0000-4000-8000-${String(uploadAvatar.mock.calls.length).padStart(12, '0')}`,
  }));
  deleteAvatar.mockResolvedValue({ result: 'ok' });
});

test.each(['admin', 'doctor', 'receptionist', 'patient'])(
  '%s can upload, replace, and remove a valid square WebP profile picture',
  async (role) => {
    const image = await sharp({
      create: { width: 24, height: 12, channels: 3, background: { r: 40, g: 100, b: 200 } },
    }).png().toBuffer();

    const first = await upload(accounts[role].token, image);

    expect(first.status).toBe(200);
    expect(first.body.data.profileImage).toContain(`/${accounts[role].user._id}.webp`);
    expect(first.body.data.profileImagePublicId).toBeUndefined();
    expect(first.body.data.password).toBeUndefined();
    const [normalized] = uploadAvatar.mock.calls.at(-1);
    const metadata = await sharp(normalized).metadata();
    expect(metadata).toMatchObject({ format: 'webp', width: 512, height: 512 });
    expect((await User.findById(accounts[role].user._id)).profileImage).toBe(first.body.data.profileImage);
    if (role === 'doctor') {
      expect((await Doctor.findById(doctorProfile._id)).profileImage).toBe(first.body.data.profileImage);
    }

    const previous = await User.findById(accounts[role].user._id).select('+profileImagePublicId');
    const webp = await sharp(image).webp().toBuffer();
    const replacement = await upload(accounts[role].token, webp, 'avatar.webp', 'image/webp');
    expect(replacement.status).toBe(200);
    expect(replacement.body.data.profileImage).not.toBe(first.body.data.profileImage);
    expect(deleteAvatar).toHaveBeenCalledWith(previous.profileImagePublicId);

    const latest = await User.findById(accounts[role].user._id).select('+profileImagePublicId');
    const removed = await request(app).delete('/api/auth/profile-image').set(auth(accounts[role].token));
    expect(removed.status).toBe(200);
    expect(deleteAvatar).toHaveBeenCalledWith(latest.profileImagePublicId);
    expect(removed.body.data.profileImage).toBeNull();
    expect((await request(app).get('/api/auth/me').set(auth(accounts[role].token))).body.user.profileImage).toBeNull();
    if (role === 'doctor') {
      expect((await Doctor.findById(doctorProfile._id)).profileImage).toBeNull();
    }
  }
);

test('rejects unsupported MIME types and corrupt image content before storage', async () => {
  const image = await sharp({
    create: { width: 8, height: 8, channels: 3, background: 'red' },
  }).png().toBuffer();

  const unsupported = await upload(accounts.admin.token, image, 'avatar.gif', 'image/gif');
  expect(unsupported.status).toBe(400);
  expect(unsupported.body.message).toMatch(/JPG, JPEG, PNG, or WEBP/);

  const corrupt = await upload(accounts.admin.token, Buffer.from('not an image'));
  expect(corrupt.status).toBe(400);
  expect(corrupt.body.message).toMatch(/valid image/);

  const jpeg = await sharp({
    create: { width: 8, height: 8, channels: 3, background: 'red' },
  }).jpeg().toBuffer();
  const mismatchedMime = await upload(accounts.admin.token, jpeg, 'avatar.png', 'image/png');
  expect(mismatchedMime.status).toBe(400);
  expect(mismatchedMime.body.message).toMatch(/does not match/);
  expect(uploadAvatar).not.toHaveBeenCalled();
});

test('rejects images larger than 5 MB', async () => {
  const response = await upload(
    accounts.admin.token,
    Buffer.alloc(5 * 1024 * 1024 + 1),
    'large.png',
    'image/png'
  );
  expect(response.status).toBe(400);
  expect(response.body.message).toMatch(/5 MB or smaller/);
  expect(uploadAvatar).not.toHaveBeenCalled();
});

test('patient can update permitted profile fields and the changes persist', async () => {
  const response = await request(app).put(`/api/patients/${patientProfile._id}`)
    .set(auth(accounts.patient.token))
    .send({
      name: 'Updated Patient',
      phone: '+12345679',
      dateOfBirth: '1992-09-10',
      gender: 'other',
      address: 'New address',
      emergencyContact: { name: 'Alex', phone: '+12345670', relationship: 'Sibling' },
    });

  expect(response.status).toBe(200);
  expect(response.body.data).toMatchObject({
    name: 'Updated Patient',
    phone: '+12345679',
    gender: 'other',
    address: 'New address',
    emergencyContact: { name: 'Alex', relationship: 'Sibling' },
  });
  expect(new Date(response.body.data.dateOfBirth).toISOString().slice(0, 10)).toBe('1992-09-10');
  const persisted = await Patient.findById(patientProfile._id);
  expect(persisted.gender).toBe('other');
  expect(persisted.address).toBe('New address');
  expect((await User.findById(accounts.patient.user._id)).name).toBe('Updated Patient');
});

test('doctor can update editable profile fields while verified fields remain protected', async () => {
  const image = await sharp({
    create: { width: 8, height: 8, channels: 3, background: 'blue' },
  }).png().toBuffer();
  await upload(accounts.doctor.token, image);
  const oldCloudPublicId = (await User.findById(accounts.doctor.user._id).select('+profileImagePublicId')).profileImagePublicId;

  const response = await request(app).put(`/api/doctors/${doctorProfile._id}`)
    .set(auth(accounts.doctor.token))
    .send({
      phone: '+12345679',
      biography: 'Updated biography',
      qualifications: ['MD', 'FACC'],
      languages: ['English', 'Khmer'],
      profileImage: 'https://images.example/doctor.webp',
    });

  expect(response.status).toBe(200);
  const persisted = await Doctor.findById(doctorProfile._id);
  expect(persisted).toMatchObject({
    biography: 'Updated biography',
    qualifications: ['MD', 'FACC'],
    languages: ['English', 'Khmer'],
    profileImage: 'https://images.example/doctor.webp',
    specialty: 'Cardiology',
    licenseNumber: 'LIC-AVATAR-TEST',
    consultationFee: 80,
  });
  expect((await User.findById(accounts.doctor.user._id)).phone).toBe('+12345679');
  expect((await User.findById(accounts.doctor.user._id)).profileImage).toBe(persisted.profileImage);
  expect(deleteAvatar).toHaveBeenCalledWith(oldCloudPublicId);

  const protectedUpdate = await request(app).put(`/api/doctors/${doctorProfile._id}`)
    .set(auth(accounts.doctor.token))
    .send({ departmentId: String(persisted.departmentId) });
  expect(protectedUpdate.status).toBe(400);
});

test('admin and receptionist can update only their own contact phone', async () => {
  for (const role of ['admin', 'receptionist']) {
    const response = await request(app).patch('/api/auth/profile')
      .set(auth(accounts[role].token))
      .send({ phone: '+12345679' });
    expect(response.status).toBe(200);
    expect(response.body.data.phone).toBe('+12345679');
    expect((await User.findById(accounts[role].user._id)).phone).toBe('+12345679');
  }

  const patientPhoneBefore = (await User.findById(accounts.patient.user._id)).phone;
  const denied = await request(app).patch('/api/auth/profile')
    .set(auth(accounts.patient.token))
    .send({ phone: '+12345670' });
  expect(denied.status).toBe(403);
  expect((await User.findById(accounts.patient.user._id)).phone).toBe(patientPhoneBefore);
});

test('profile routes require authentication and cannot target another user', async () => {
  const image = await sharp({
    create: { width: 8, height: 8, channels: 3, background: 'green' },
  }).png().toBuffer();
  const targetId = accounts.patient.user._id;

  expect((await request(app).delete('/api/auth/profile-image')).status).toBe(401);
  const response = await request(app).post('/api/auth/profile-image')
    .set(auth(accounts.admin.token))
    .field('targetUserId', String(targetId))
    .attach('profileImage', image, { filename: 'avatar.png', contentType: 'image/png' });
  expect(response.status).toBe(200);
  expect(String(response.body.data._id)).toBe(String(accounts.admin.user._id));
  expect((await User.findById(accounts.admin.user._id)).profileImage).not.toBeNull();
  expect((await User.findById(targetId)).profileImage).toBeNull();
});

test('profile reads show the default avatar state and admin user listings never include passwords', async () => {
  const me = await request(app).get('/api/auth/me').set(auth(accounts.receptionist.token));
  expect(me.body.user.profileImage).toBeNull();

  const users = await request(app).get('/api/users').set(auth(accounts.admin.token));
  expect(users.status).toBe(200);
  expect(users.body.data.every((user) => user.password === undefined)).toBe(true);
});
