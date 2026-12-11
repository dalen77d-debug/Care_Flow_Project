const mongoose = require('mongoose');
const { User, Doctor, Department, Schedule } = require('../models');
const { passwordRule } = require('../validators/authValidators');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { nextId } = require('../utils/idGenerator');
const { logActivity } = require('../utils/activityLogger');
const { parseImportFile, MAX_ROWS } = require('../utils/importParser');

const emailPattern = /^\S+@\S+\.\S+$/;
const phonePattern = /^[+\d][\d\s-]{6,19}$/;
const secretError = { field: 'password', message: 'Temporary password does not meet the password requirements' };

const allowedFields = {
  departments: ['name', 'description', 'location', 'status'],
  doctors: ['name', 'email', 'phone', 'department', 'specialty', 'licenseNumber', 'consultationFee', 'qualifications', 'languages'],
  receptionists: ['name', 'email', 'phone'],
};

const text = (value) => String(value ?? '').trim();
const addError = (errors, field, message) => errors.push({ field, message });

function pickRow(type, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(allowedFields[type].map((key) => [key, value[key]]).filter(([, field]) => field !== undefined));
}

function listField(value, maximum, maxLength, field, errors) {
  const items = (Array.isArray(value) ? value : String(value ?? '').split(/[,;|]/))
    .map(text).filter(Boolean);
  if (!items.length) addError(errors, field, `${field} is required`);
  if (items.length > maximum) addError(errors, field, `Use no more than ${maximum} ${field}`);
  if (items.some((item) => item.length > maxLength)) addError(errors, field, `${field} entries must be ${maxLength} characters or fewer`);
  return items;
}

function normalizeRow(type, source, { requirePassword = false } = {}) {
  const errors = [];
  const input = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
  const data = pickRow(type, input);
  const normalized = {};
  let password = text(input.password);

  if (type === 'departments') {
    normalized.name = text(data.name);
    normalized.description = text(data.description);
    normalized.location = text(data.location);
    normalized.status = text(data.status).toLowerCase();
    if (normalized.name.length < 2 || normalized.name.length > 100) addError(errors, 'name', 'Department name must be 2–100 characters');
    if (!normalized.description || normalized.description.length > 1000) addError(errors, 'description', 'Description is required and must be at most 1000 characters');
    if (!normalized.location || normalized.location.length > 120) addError(errors, 'location', 'Location is required and must be at most 120 characters');
    if (!['active', 'inactive'].includes(normalized.status)) addError(errors, 'status', 'Status must be active or inactive');
  } else {
    normalized.name = text(data.name);
    normalized.email = text(data.email).toLowerCase();
    normalized.phone = text(data.phone);
    if (normalized.name.length < 2 || normalized.name.length > 100) addError(errors, 'name', 'Full name must be 2–100 characters');
    if (!emailPattern.test(normalized.email) || normalized.email.length > 254) addError(errors, 'email', 'Enter a valid email address');
    if (!phonePattern.test(normalized.phone)) addError(errors, 'phone', 'Enter a valid phone number');

    if (type === 'doctors') {
      normalized.department = text(data.department);
      normalized.specialty = text(data.specialty);
      normalized.licenseNumber = text(data.licenseNumber);
      const feeText = text(data.consultationFee);
      normalized.consultationFee = feeText ? Number(feeText) : Number.NaN;
      normalized.qualifications = listField(data.qualifications, 20, 150, 'qualifications', errors);
      normalized.languages = listField(data.languages, 10, 40, 'languages', errors);
      if (!normalized.department || normalized.department.length > 100) addError(errors, 'department', 'Department is required');
      if (normalized.specialty.length < 2 || normalized.specialty.length > 100) addError(errors, 'specialty', 'Specialty must be 2–100 characters');
      if (normalized.licenseNumber.length < 3 || normalized.licenseNumber.length > 50) addError(errors, 'licenseNumber', 'License number must be 3–50 characters');
      if (data.consultationFee === '' || !Number.isFinite(normalized.consultationFee) || normalized.consultationFee < 0)
        addError(errors, 'consultationFee', 'Consultation fee must be a non-negative number');
    }

    if (!password && requirePassword) addError(errors, 'password', 'A temporary password is required');
    if (password) {
      const passwordResult = passwordRule.safeParse(password);
      if (!passwordResult.success) errors.push({ ...secretError });
    }
  }
  return { data: normalized, password, errors };
}

async function findExisting(type, normalizedRows) {
  const existing = { departments: new Set(), emails: new Set(), licenses: new Set(), departmentIds: new Map() };
  if (type === 'departments') {
    const names = [...new Set(normalizedRows.map(({ data }) => data.name).filter(Boolean))];
    if (!names.length) return existing;
    const matches = await Department.find({ name: { $in: names } }).collation({ locale: 'en', strength: 2 }).select('name').lean();
    for (const department of matches) existing.departments.add(text(department.name).toLowerCase());
  } else {
    const emails = [...new Set(normalizedRows.map(({ data }) => data.email).filter((email) => emailPattern.test(email)))];
    if (emails.length) {
      const users = await User.find({ email: { $in: emails } }).collation({ locale: 'en', strength: 2 }).select('email').lean();
      for (const user of users) existing.emails.add(text(user.email).toLowerCase());
    }

    if (type === 'doctors') {
      const licenses = [...new Set(normalizedRows.map(({ data }) => data.licenseNumber).filter(Boolean))];
      if (licenses.length) {
        const doctors = await Doctor.find({ licenseNumber: { $in: licenses } }).collation({ locale: 'en', strength: 2 }).select('licenseNumber').lean();
        for (const doctor of doctors) existing.licenses.add(text(doctor.licenseNumber).toLowerCase());
      }

      const names = [...new Set(normalizedRows.map(({ data }) => data.department).filter(Boolean))];
      if (names.length) {
        const departments = await Department.find({ name: { $in: names } }).collation({ locale: 'en', strength: 2 }).select('_id name').lean();
        for (const department of departments) existing.departmentIds.set(text(department.name).toLowerCase(), department._id);
      }
    }
  }
  return existing;
}

async function validateRows(type, records, options = {}) {
  const normalizedRows = records.map(({ row, data, parseErrors }) => {
    const normalized = normalizeRow(type, data, options);
    return { row, ...normalized, errors: [...(parseErrors || []).map((message) => ({ field: 'row', message })), ...normalized.errors] };
  });
  const existing = await findExisting(type, normalizedRows);
  const seen = { departments: new Set(), emails: new Set(), licenses: new Set() };

  return normalizedRows.map((record) => {
    const errors = [...record.errors];
    const duplicateFields = [];
    const { data } = record;
    const duplicate = (set, value, field, message) => {
      if (!value) return;
      if (set.has(value) || existing[field].has(value)) {
        addError(errors, field === 'departments' ? 'name' : field === 'licenses' ? 'licenseNumber' : 'email', message);
        duplicateFields.push(field);
      }
      set.add(value);
    };

    if (type === 'departments') duplicate(seen.departments, data.name.toLowerCase(), 'departments', 'Department name already exists');
    else {
      duplicate(seen.emails, data.email, 'emails', 'Email already exists');
      if (type === 'doctors') {
        duplicate(seen.licenses, data.licenseNumber.toLowerCase(), 'licenses', 'License number already exists');
        if (data.department && !existing.departmentIds.has(data.department.toLowerCase()))
          addError(errors, 'department', `Department "${data.department}" does not exist`);
      }
    }

    const invalid = errors.length > 0;
    const isDuplicate = duplicateFields.length > 0;
    return {
      row: record.row,
      data,
      password: record.password,
      hasPassword: Boolean(record.password),
      passwordValid: Boolean(record.password) && passwordRule.safeParse(record.password).success,
      departmentId: type === 'doctors' ? existing.departmentIds.get(data.department.toLowerCase()) : undefined,
      errors,
      status: isDuplicate ? 'duplicate' : invalid ? 'invalid' : 'valid',
    };
  });
}

function publicPreviewRow(record) {
  return {
    row: record.row,
    data: record.data,
    hasPassword: record.hasPassword,
    passwordValid: record.passwordValid,
    status: record.status,
    errors: record.errors,
  };
}

function parseJsonField(value, field) {
  try {
    return JSON.parse(value);
  } catch {
    throw new AppError(`Invalid ${field} payload`, 400);
  }
}

const preview = asyncHandler(async (req, res) => {
  const records = await parseImportFile(req.file, req.params.type);
  const rows = await validateRows(req.params.type, records);
  const counts = {
    total: rows.length,
    valid: rows.filter((row) => row.status === 'valid').length,
    duplicate: rows.filter((row) => row.status === 'duplicate').length,
    invalid: rows.filter((row) => row.status === 'invalid').length,
  };
  res.json({ success: true, data: rows.map(publicPreviewRow), counts });
});

async function createDepartment(data) {
  const department = await Department.create({
    name: data.name,
    description: data.description,
    location: data.location,
    status: data.status,
    departmentId: await nextId('DEP'),
  });
  return { entity: department, name: department.name, message: 'Department created' };
}

async function createReceptionist(data, password) {
  const user = await User.create({
    name: data.name,
    email: data.email,
    phone: data.phone,
    password,
    role: 'receptionist',
    mustChangePassword: true,
  });
  return { entity: user, name: user.name, message: 'Receptionist created' };
}

async function createDoctor(data, password, departmentId) {
  const session = await mongoose.startSession();
  let user;
  let doctor;
  try {
    await session.withTransaction(async () => {
      [user] = await User.create([{
        name: data.name,
        email: data.email,
        phone: data.phone,
        password,
        role: 'doctor',
        mustChangePassword: true,
      }], { session });
      [doctor] = await Doctor.create([{
        userId: user._id,
        doctorId: await nextId('DOC', session),
        departmentId,
        specialty: data.specialty,
        licenseNumber: data.licenseNumber,
        consultationFee: data.consultationFee,
        qualifications: data.qualifications,
        languages: data.languages,
        status: 'active',
        isVerified: true,
      }], { session });
      await Schedule.create([{ doctorId: doctor._id }], { session });
    });
  } finally {
    await session.endSession();
  }
  return { entity: doctor, name: user.name, message: 'Doctor created' };
}

const confirm = asyncHandler(async (req, res) => {
  const type = req.params.type;
  if (!allowedFields[type]) throw new AppError('Unsupported import type', 404);
  const records = parseJsonField(req.body.records || '', 'records');
  const generatedPasswords = parseJsonField(req.body.generatedPasswords || '[]', 'generated passwords');
  if (!Array.isArray(records) || !records.length || records.length > MAX_ROWS)
    throw new AppError(`Provide between 1 and ${MAX_ROWS} records`, 400);
  if (!Array.isArray(generatedPasswords)) throw new AppError('Generated passwords must be a list', 400);

  const sourceRows = await parseImportFile(req.file, type);
  const sourceByRow = new Map(sourceRows.map((record) => [record.row, record]));
  const passwordsByRow = new Map();
  for (const entry of generatedPasswords) {
    if (!entry || !Number.isInteger(Number(entry.row)) || typeof entry.password !== 'string')
      throw new AppError('Invalid generated password entry', 400);
    passwordsByRow.set(Number(entry.row), entry.password);
  }
  const submittedRows = records.map((record) => {
    const row = Number(record?.row);
    if (!Number.isInteger(row) || !sourceByRow.has(row)) throw new AppError('Import row does not match the uploaded file', 400);
    const data = pickRow(type, record.data);
    const sourceRow = sourceByRow.get(row);
    const filePassword = text(sourceRow.data.password);
    const generatedPassword = passwordsByRow.get(row);
    return {
      row,
      parseErrors: sourceRow.parseErrors,
      data: { ...data, password: generatedPassword || filePassword },
    };
  });

  const validatedRows = await validateRows(type, submittedRows, { requirePassword: type !== 'departments' });
  const results = [];
  for (const record of validatedRows) {
    const recordName = record.data.name || record.data.email || '';
    if (record.status !== 'valid') {
      results.push({
        row: record.row,
        record: recordName,
        status: record.status,
        message: record.errors.map((error) => error.message).join('; '),
      });
      continue;
    }

    try {
      const created = type === 'departments'
        ? await createDepartment(record.data)
        : type === 'receptionists'
          ? await createReceptionist(record.data, record.password)
          : await createDoctor(record.data, record.password, record.departmentId);
      const entityType = type === 'departments' ? 'Department' : type === 'doctors' ? 'Doctor' : 'User';
      const action = type === 'departments' ? 'DEPARTMENT_CREATED' : type === 'doctors' ? 'DOCTOR_CREATED' : 'STAFF_CREATED';
      await logActivity({
        userId: req.user._id,
        action,
        entity: entityType,
        entityId: created.entity._id,
        description: `Bulk import created ${type === 'receptionists' ? 'receptionist' : type.slice(0, -1)} ${created.name}`,
        ip: req.ip,
      });
      results.push({ row: record.row, record: created.name, status: 'success', message: created.message });
    } catch (error) {
      const duplicate = error.code === 11000;
      results.push({
        row: record.row,
        record: recordName,
        status: duplicate ? 'duplicate' : 'failed',
        message: duplicate ? 'Duplicate value conflicts with an existing record'
          : error.name === 'ValidationError' ? 'Record failed database validation'
            : 'Database error while creating record',
      });
    }
  }

  const summary = {
    total: results.length,
    successful: results.filter((result) => result.status === 'success').length,
    failed: results.filter((result) => result.status !== 'success').length,
    duplicates: results.filter((result) => result.status === 'duplicate').length,
    invalid: results.filter((result) => result.status === 'invalid').length,
  };
  res.json({ success: true, summary, data: results });
});

module.exports = { preview, confirm };
