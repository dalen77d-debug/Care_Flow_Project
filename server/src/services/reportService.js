// Administrative reports. Every figure is aggregated from the database.
// Common filters: from, to (YYYY-MM-DD, default last 30 days, max 366 days), doctorId, departmentId, status.
const mongoose = require('mongoose');
const { Patient, Doctor, Department, Appointment, Queue } = require('../models');
const { STATUSES } = require('../models/Appointment');
const { QUEUE_STATUSES } = require('../models/Queue');
const AppError = require('../utils/AppError');
const { TZ, isValidDate, addDays, dayOfWeek, nowInHospital } = require('../utils/time');

const MAX_SPAN_DAYS = 366;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const rate = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);   // percent, 1 decimal
const round1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);
const minutes = (ms) => round1(ms === null || ms === undefined ? null : ms / 60000);

// ---- filters ----------------------------------------------------------------------------
function parseFilters(q = {}, validStatuses = STATUSES) {
  const today = nowInHospital().date;
  const to = q.to || today;
  const from = q.from || addDays(to, -29);
  if (!isValidDate(from) || !isValidDate(to)) throw new AppError('Invalid date (use YYYY-MM-DD)', 400);
  if (from > to) throw new AppError('"from" must not be after "to"', 400);
  if (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > (MAX_SPAN_DAYS - 1) * 86400000)
    throw new AppError(`Date range cannot exceed ${MAX_SPAN_DAYS} days`, 400);

  const f = { from, to };
  for (const key of ['doctorId', 'departmentId']) {
    if (q[key]) {
      if (!mongoose.isValidObjectId(q[key])) throw new AppError(`Invalid ${key}`, 400);
      f[key] = String(q[key]);
    }
  }
  if (q.status) {
    f.status = String(q.status).split(',').map((s) => s.trim());
    const bad = f.status.filter((s) => !validStatuses.includes(s));
    if (bad.length) throw new AppError(`Invalid status: ${bad.join(', ')}`, 400);
  }
  const groupBy = q.groupBy || 'day';
  if (!['day', 'week', 'month'].includes(groupBy)) throw new AppError('groupBy must be day, week or month', 400);
  f.groupBy = groupBy;
  return f;
}

function appointmentMatch(f, { ignoreStatus = false } = {}) {
  const m = { appointmentDate: { $gte: f.from, $lte: f.to } };
  if (f.doctorId) m.doctorId = oid(f.doctorId);
  if (f.departmentId) m.departmentId = oid(f.departmentId);
  if (f.status && !ignoreStatus) m.status = { $in: f.status };
  return m;
}

// Period label for a YYYY-MM-DD date: the day itself, the Monday of its week, or YYYY-MM.
function bucketOf(date, groupBy) {
  if (groupBy === 'month') return date.slice(0, 7);
  if (groupBy === 'week') return addDays(date, -((dayOfWeek(date) + 6) % 7));
  return date;
}

const zeroStatuses = () => Object.fromEntries(STATUSES.map((s) => [s, 0]));
const publicFilters = (f) => ({ from: f.from, to: f.to, doctorId: f.doctorId || null, departmentId: f.departmentId || null, status: f.status || null });

// ---- reports ----------------------------------------------------------------------------
// Daily / weekly / monthly appointment report.
async function appointments(q) {
  const f = parseFilters(q);
  const rows = await Appointment.aggregate([
    { $match: appointmentMatch(f) },
    { $group: { _id: { d: '$appointmentDate', s: '$status' }, n: { $sum: 1 } } },
  ]);
  const periods = new Map();
  const totals = zeroStatuses();
  for (const r of rows) {
    const key = bucketOf(r._id.d, f.groupBy);
    if (!periods.has(key)) periods.set(key, { period: key, total: 0, ...zeroStatuses() });
    const p = periods.get(key);
    p[r._id.s] += r.n; p.total += r.n; totals[r._id.s] += r.n;
  }
  const out = [...periods.values()].sort((a, b) => a.period.localeCompare(b.period));
  const total = out.reduce((a, p) => a + p.total, 0);
  return {
    filters: { ...publicFilters(f), groupBy: f.groupBy },
    summary: { total, ...totals, completionRate: rate(totals.completed, total), cancellationRate: rate(totals.cancelled, total) },
    rows: out,
    columns: [{ key: 'period', label: f.groupBy === 'day' ? 'Date' : f.groupBy === 'week' ? 'Week starting' : 'Month' }, { key: 'total', label: 'Total' },
      ...STATUSES.map((s) => ({ key: s, label: s.replace('_', ' ') }))],
  };
}

// Patient registrations per day / week / month (hospital-local dates).
async function patients(q) {
  const f = parseFilters(q);
  const lower = new Date(new Date(`${f.from}T00:00:00Z`).getTime() - 86400000);
  const upper = new Date(new Date(`${f.to}T00:00:00Z`).getTime() + 2 * 86400000);
  const [rows, allTime] = await Promise.all([
    Patient.aggregate([
      { $match: { registrationDate: { $gte: lower, $lt: upper } } },
      { $group: { _id: { d: { $dateToString: { format: '%Y-%m-%d', date: '$registrationDate', timezone: TZ() } }, g: '$gender' }, n: { $sum: 1 } } },
    ]),
    Patient.countDocuments(),
  ]);
  const periods = new Map();
  const byGender = { male: 0, female: 0, other: 0 };
  for (const r of rows) {
    if (r._id.d < f.from || r._id.d > f.to) continue;
    const key = bucketOf(r._id.d, f.groupBy);
    if (!periods.has(key)) periods.set(key, { period: key, registrations: 0, male: 0, female: 0, other: 0 });
    const p = periods.get(key);
    p.registrations += r.n; p[r._id.g] += r.n; byGender[r._id.g] += r.n;
  }
  const out = [...periods.values()].sort((a, b) => a.period.localeCompare(b.period));
  return {
    filters: { from: f.from, to: f.to, groupBy: f.groupBy },
    summary: { registrations: out.reduce((a, p) => a + p.registrations, 0), ...byGender, totalPatientsAllTime: allTime },
    rows: out,
    columns: [{ key: 'period', label: f.groupBy === 'day' ? 'Date' : f.groupBy === 'week' ? 'Week starting' : 'Month' },
      { key: 'registrations', label: 'Registrations' }, { key: 'male', label: 'Male' }, { key: 'female', label: 'Female' }, { key: 'other', label: 'Other' }],
  };
}

// Appointment statistics per doctor.
async function doctors(q) {
  const f = parseFilters(q);
  const agg = await Appointment.aggregate([
    { $match: appointmentMatch(f) },
    { $group: { _id: { d: '$doctorId', s: '$status' }, n: { $sum: 1 }, patients: { $addToSet: '$patientId' } } },
    { $group: { _id: '$_id.d', byStatus: { $push: { s: '$_id.s', n: '$n' } }, patients: { $push: '$patients' } } },
  ]);
  const docFilter = {};
  if (f.doctorId) docFilter._id = oid(f.doctorId);
  if (f.departmentId) docFilter.departmentId = oid(f.departmentId);
  const docs = await Doctor.find(docFilter).select('doctorId specialty status userId departmentId')
    .populate({ path: 'userId', select: 'name' }).populate('departmentId', 'name').lean();
  const aBy = new Map(agg.map((a) => [String(a._id), a]));
  const rows = docs.map((d) => {
    const a = aBy.get(String(d._id));
    const counts = zeroStatuses();
    for (const x of a?.byStatus || []) counts[x.s] = x.n;
    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    const unique = new Set((a?.patients || []).flat().map(String)).size;
    return {
      doctorId: d.doctorId, name: d.userId?.name, specialty: d.specialty, department: d.departmentId?.name, accountStatus: d.status,
      total, ...counts, uniquePatients: unique, completionRate: rate(counts.completed, total), cancellationRate: rate(counts.cancelled, total),
    };
  }).sort((a, b) => b.total - a.total || String(a.name).localeCompare(String(b.name)));
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  return {
    filters: publicFilters(f),
    summary: { doctors: rows.length, total: sum('total'), completed: sum('completed'), cancelled: sum('cancelled') },
    rows,
    columns: [{ key: 'doctorId', label: 'Doctor ID' }, { key: 'name', label: 'Name' }, { key: 'specialty', label: 'Specialty' }, { key: 'department', label: 'Department' },
      { key: 'total', label: 'Total' }, ...STATUSES.map((s) => ({ key: s, label: s.replace('_', ' ') })),
      { key: 'uniquePatients', label: 'Unique patients' }, { key: 'completionRate', label: 'Completion %' }, { key: 'cancellationRate', label: 'Cancellation %' }],
  };
}

// Department performance.
async function departments(q) {
  const f = parseFilters(q);
  const [agg, deps, docCounts] = await Promise.all([
    Appointment.aggregate([
      { $match: appointmentMatch(f) },
      { $group: { _id: '$departmentId', total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
        pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
        patients: { $addToSet: '$patientId' } } },
    ]),
    Department.find(f.departmentId ? { _id: oid(f.departmentId) } : {}).select('departmentId name status').lean(),
    Doctor.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$departmentId', n: { $sum: 1 } } }]),
  ]);
  const aBy = new Map(agg.map((a) => [String(a._id), a]));
  const dBy = new Map(docCounts.map((d) => [String(d._id), d.n]));
  const rows = deps.map((d) => {
    const a = aBy.get(String(d._id)) || {};
    const total = a.total || 0;
    return {
      departmentId: d.departmentId, name: d.name, status: d.status, activeDoctors: dBy.get(String(d._id)) || 0,
      total, completed: a.completed || 0, cancelled: a.cancelled || 0, rejected: a.rejected || 0, pending: a.pending || 0,
      uniquePatients: a.patients?.length || 0, completionRate: rate(a.completed || 0, total), cancellationRate: rate(a.cancelled || 0, total),
    };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return {
    filters: publicFilters(f),
    summary: { departments: rows.length, total: rows.reduce((s, r) => s + r.total, 0) },
    rows,
    columns: [{ key: 'departmentId', label: 'Department ID' }, { key: 'name', label: 'Department' }, { key: 'status', label: 'Status' }, { key: 'activeDoctors', label: 'Active doctors' },
      { key: 'total', label: 'Appointments' }, { key: 'completed', label: 'Completed' }, { key: 'cancelled', label: 'Cancelled' }, { key: 'rejected', label: 'Rejected' },
      { key: 'pending', label: 'Pending' }, { key: 'uniquePatients', label: 'Unique patients' }, { key: 'completionRate', label: 'Completion %' }, { key: 'cancellationRate', label: 'Cancellation %' }],
  };
}

// Cancellation statistics. "Cancellation rate" = cancelled / all appointments in the filtered range (status filter ignored).
async function cancellations(q) {
  const f = parseFilters(q);
  const base = appointmentMatch(f, { ignoreStatus: true });
  const [totalAll, cancelled, byWho] = await Promise.all([
    Appointment.countDocuments(base),
    Appointment.aggregate([
      { $match: { ...base, status: 'cancelled' } },
      { $group: { _id: { doc: '$doctorId', dep: '$departmentId', d: '$appointmentDate' }, n: { $sum: 1 } } },
    ]),
    Appointment.aggregate([
      { $match: { ...base, status: 'cancelled' } },
      { $addFields: { cancelEntry: { $last: { $filter: { input: '$statusHistory', cond: { $eq: ['$$this.status', 'cancelled'] } } } } } },
      { $lookup: { from: 'users', localField: 'cancelEntry.changedBy', foreignField: '_id', as: 'who' } },
      { $group: { _id: { $ifNull: [{ $first: '$who.role' }, 'unknown'] }, n: { $sum: 1 } } },
    ]),
  ]);
  const byDoctor = new Map(); const byDept = new Map(); const byDay = new Map();
  let total = 0;
  for (const r of cancelled) {
    total += r.n;
    byDoctor.set(String(r._id.doc), (byDoctor.get(String(r._id.doc)) || 0) + r.n);
    byDept.set(String(r._id.dep), (byDept.get(String(r._id.dep)) || 0) + r.n);
    const key = bucketOf(r._id.d, f.groupBy);
    byDay.set(key, (byDay.get(key) || 0) + r.n);
  }
  const [docs, deps, totalsByDoc] = await Promise.all([
    Doctor.find({ _id: { $in: [...byDoctor.keys()].map(oid) } }).select('doctorId userId').populate('userId', 'name').lean(),
    Department.find({ _id: { $in: [...byDept.keys()].map(oid) } }).select('name').lean(),
    Appointment.aggregate([{ $match: base }, { $group: { _id: '$doctorId', n: { $sum: 1 } } }]),
  ]);
  const tBy = new Map(totalsByDoc.map((t) => [String(t._id), t.n]));
  const rows = docs.map((d) => ({
    doctorId: d.doctorId, name: d.userId?.name, cancelled: byDoctor.get(String(d._id)), total: tBy.get(String(d._id)) || 0,
    cancellationRate: rate(byDoctor.get(String(d._id)), tBy.get(String(d._id)) || 0),
  })).sort((a, b) => b.cancelled - a.cancelled || String(a.name).localeCompare(String(b.name)));
  return {
    filters: { ...publicFilters(f), status: null, groupBy: f.groupBy },
    summary: { appointments: totalAll, cancelled: total, cancellationRate: rate(total, totalAll) },
    byDepartment: deps.map((d) => ({ name: d.name, cancelled: byDept.get(String(d._id)) })).sort((a, b) => b.cancelled - a.cancelled),
    byCancelledBy: byWho.map((w) => ({ role: w._id, cancelled: w.n })).sort((a, b) => b.cancelled - a.cancelled),
    series: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, n]) => ({ period, cancelled: n })),
    rows,
    columns: [{ key: 'doctorId', label: 'Doctor ID' }, { key: 'name', label: 'Doctor' }, { key: 'cancelled', label: 'Cancelled' },
      { key: 'total', label: 'Total appointments' }, { key: 'cancellationRate', label: 'Cancellation %' }],
  };
}

// Queue waiting statistics. wait = checked in -> called; consultation = called -> completed (minutes).
async function queues(q) {
  const f = parseFilters(q, QUEUE_STATUSES);        // ?status= takes queue statuses here
  const match = { queueDate: { $gte: f.from, $lte: f.to } };
  let doctorIds = null;
  if (f.departmentId) doctorIds = (await Doctor.find({ departmentId: oid(f.departmentId) }).select('_id').lean()).map((d) => d._id);
  if (f.doctorId) doctorIds = doctorIds ? doctorIds.filter((id) => String(id) === f.doctorId) : [oid(f.doctorId)];
  if (doctorIds) match.doctorId = { $in: doctorIds };
  if (f.status) match.status = { $in: f.status };
  const withTimes = [
    { $match: match },
    { $addFields: {
      waitMs: { $cond: [{ $and: ['$checkedInAt', '$calledAt'] }, { $subtract: ['$calledAt', '$checkedInAt'] }, null] },
      consultMs: { $cond: [{ $and: ['$calledAt', '$completedAt'] }, { $subtract: ['$completedAt', '$calledAt'] }, null] },
    } },
  ];
  const [perDoctor, perDay] = await Promise.all([
    Queue.aggregate([...withTimes, { $group: { _id: '$doctorId', entries: { $sum: 1 },
      completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      skipped: { $sum: { $cond: [{ $eq: ['$status', 'skipped'] }, 1, 0] } },
      cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
      avgWaitMs: { $avg: '$waitMs' }, maxWaitMs: { $max: '$waitMs' }, avgConsultMs: { $avg: '$consultMs' } } }]),
    Queue.aggregate([...withTimes, { $group: { _id: '$queueDate', entries: { $sum: 1 }, avgWaitMs: { $avg: '$waitMs' }, maxWaitMs: { $max: '$waitMs' } } }, { $sort: { _id: 1 } }]),
  ]);
  const docs = await Doctor.find({ _id: { $in: perDoctor.map((r) => r._id) } }).select('doctorId userId').populate('userId', 'name').lean();
  const dBy = new Map(docs.map((d) => [String(d._id), d]));
  const rows = perDoctor.map((r) => ({
    doctorId: dBy.get(String(r._id))?.doctorId, name: dBy.get(String(r._id))?.userId?.name,
    entries: r.entries, completed: r.completed, skipped: r.skipped, cancelled: r.cancelled,
    avgWaitMinutes: minutes(r.avgWaitMs), maxWaitMinutes: minutes(r.maxWaitMs), avgConsultationMinutes: minutes(r.avgConsultMs),
  })).sort((a, b) => b.entries - a.entries || String(a.name).localeCompare(String(b.name)));

  // Overall figures are computed from raw sums so they are not an average of averages.
  const [overall] = await Queue.aggregate([...withTimes, { $group: { _id: null, entries: { $sum: 1 },
    completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
    skipped: { $sum: { $cond: [{ $eq: ['$status', 'skipped'] }, 1, 0] } },
    avgWaitMs: { $avg: '$waitMs' }, maxWaitMs: { $max: '$waitMs' }, avgConsultMs: { $avg: '$consultMs' } } }]);
  return {
    filters: { ...publicFilters(f), status: match.status ? match.status.$in : null },
    summary: {
      entries: overall?.entries || 0, completed: overall?.completed || 0, skipped: overall?.skipped || 0,
      avgWaitMinutes: minutes(overall?.avgWaitMs), maxWaitMinutes: minutes(overall?.maxWaitMs), avgConsultationMinutes: minutes(overall?.avgConsultMs),
    },
    series: perDay.map((d) => ({ date: d._id, entries: d.entries, avgWaitMinutes: minutes(d.avgWaitMs), maxWaitMinutes: minutes(d.maxWaitMs) })),
    rows,
    columns: [{ key: 'doctorId', label: 'Doctor ID' }, { key: 'name', label: 'Doctor' }, { key: 'entries', label: 'Queue entries' }, { key: 'completed', label: 'Completed' },
      { key: 'skipped', label: 'Skipped' }, { key: 'cancelled', label: 'Cancelled' }, { key: 'avgWaitMinutes', label: 'Avg wait (min)' },
      { key: 'maxWaitMinutes', label: 'Max wait (min)' }, { key: 'avgConsultationMinutes', label: 'Avg consultation (min)' }],
  };
}

module.exports = { appointments, patients, doctors, departments, cancellations, queues };
