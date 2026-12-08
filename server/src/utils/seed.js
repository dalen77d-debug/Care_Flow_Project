require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { User, Department, Setting } = require('../models');
const { nextId } = require('./idGenerator');

const DEPARTMENTS = [
  ['General Medicine', 'Primary care and general health consultations.'],
  ['Cardiology', 'Heart and cardiovascular care.'],
  ['Pediatrics', 'Medical care for infants, children and adolescents.'],
  ['Dentistry', 'Oral and dental health.'],
  ['Dermatology', 'Skin, hair and nail conditions.'],
  ['Neurology', 'Brain and nervous system disorders.'],
  ['Orthopedics', 'Bones, joints and muscles.'],
  ['Gynecology', "Women's reproductive health."],
  ['Ophthalmology', 'Eye care and vision.'],
  ['Surgery', 'General and specialist surgical services.'],
];

(async () => {
  await connectDB();
  for (const [name, description] of DEPARTMENTS) {
    if (!(await Department.findOne({ name }))) {
      await Department.create({ departmentId: await nextId('DEP'), name, description });
    }
  }
  const email = process.env.SEED_ADMIN_EMAIL;
  if (!(await User.findOne({ email }))) {
    await User.create({ name: 'System Administrator', email, password: process.env.SEED_ADMIN_PASSWORD, phone: '+000000000', role: 'admin' });
    console.log(`Admin created: ${email}`);
  }
  await Setting.findOneAndUpdate({ key: 'main' }, { $setOnInsert: { key: 'main' } }, { upsert: true });
  console.log('Seed complete');
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
