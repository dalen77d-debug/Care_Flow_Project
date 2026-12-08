// Dashboard statistics. Every number here is computed from the database at request time.
// "Today" is always the hospital's local date (HOSPITAL_TIMEZONE), never the server's.
const { User, Patient, Doctor, Department, Schedule, Appointment, Queue, Notification } = require('../models');
const { STATUSES, ACTIVE_STATUSES } = require('../models/Appointment');
const { QUEUE_STATUSES } = require('../models/Queue');
const { generateGrid } = require('./slotService');
const queueSvc = require('./queueService');
const { TZ, nowInHospital, addDays, dayOfWeek } = require('../utils/time');

const NOT_BOOKED = ['cancelled', 'rejected'];
const zero = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
const userName = { path: 'userId', select: 'name' };

// ---- small helpers ----------------------------------------------------------------------
const clampDays = (v, def = 30) => Math.min(Math.max(parseInt(v, 10) || def, 7), 90);

function rangeOf(days) {
  const to = nowInHospital().date;
  return { from: addDays(to, -(days - 1)), to, days };
}

const dateList = (from, to) => {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

// Appointment counts per status for any filter; every status is present (zero-filled).
async function statusCounts(match) {
  const rows = await Appointment.aggregate([{ $match: match }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const out = zero(STATUSES);
  for (const r of rows) out[r._id] = r.n;
  return out;
}

async function queueCounts(match) {
  const rows = await Queue.aggregate([{ $match: match }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const out = zero(QUEUE_STATUSES);
  for (const r of rows) out[r._id] = r.n;
  return out;
}

// New patient registrations per hospital-local day, zero-filled.
async function registrationSeries(from, to) {
  // Pad the lower bound by a day so any timezone offset is covered; the grouping key decides the day.
  const lower = new Date(new Date(`${from}T00:00:00Z`).getTime() - 86400000);
  const rows = await Patient.aggregate([
    { $match: { registrationDate: { $gte: lower } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$registrationDate', timezone: TZ() } }, n: { $sum: 1 } } },
  ]);
  const byDay = new Map(rows.map((r) => [r._id, r.n]));
  return dateList(from, to).map((date) => ({ date, count: byDay.get(date) || 0 }));
}

// Appointments per appointment date, zero-filled.
async function appointmentSeries(match, from, to) {
  const rows = await Appointment.aggregate([
    { $match: { ...match, appointmentDate: { $gte: from, $lte: to } } },
    { $group: {
      _id: '$appointmentDate',
      total: { $sum: 1 },
      completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
    } },
  ]);
  const byDay = new Map(rows.map((r) => [r._id, r]));
  return dateList(from, to).map((date) => ({
    date, total: byDay.get(date)?.total || 0, completed: byDay.get(date)?.completed || 0, cancelled: byDay.get(date)?.cancelled || 0,
  }));
}

const ageOf = (dob) => (dob ? Math.floor((Date.now() - new Date(dob).getTime()) / 31557600000) : null);

// Notification badge data for every role. `recent` is only fetched when asked for.
async function notificationsFor(userId, recent = 0) {
  const [unread, items] = await Promise.all([
    Notification.countDocuments({ userId, isRead: false }),
    recent ? Notification.find({ userId }).sort({ createdAt: -1 }).limit(recent).lean() : [],
  ]);
  return recent ? { unread, recent: items } : { unread };
}

// Appointment rows for dashboards, with patient/doctor names and queue number attached.
async function scheduleRows(match, { limit = 20, sort = { appointmentTime: 1 } } = {}) {
  const [total, appts] = await Promise.all([
    Appointment.countDocuments(match),
    Appointment.find(match).sort({ ...sort, _id: 1 }).limit(limit)
      .populate({ path: 'patientId', select: 'patientId gender dateOfBirth userId', populate: userName })
      .populate({ path: 'doctorId', select: 'doctorId specialty userId', populate: userName })
      .lean(),
  ]);
  const queues = await Queue.find({ appointmentId: { $in: appts.map((a) => a._id) } }).select('appointmentId queueNumber status').lean();
  const qBy = new Map(queues.map((q) => [String(q.appointmentId), q]));
  const rows = appts.map((a) => ({
    _id: a._id,
    appointmentId: a.appointmentId,
    appointmentDate: a.appointmentDate,
    appointmentTime: a.appointmentTime,
    status: a.status,
    reason: a.reason,
    queueNumber: qBy.get(String(a._id))?.queueNumber ?? null,
    queueStatus: qBy.get(String(a._id))?.status ?? null,
    patient: { _id: a.patientId?._id, patientId: a.patientId?.patientId, name: a.patientId?.userId?.name,
      gender: a.patientId?.gender, age: ageOf(a.patientId?.dateOfBirth) },
    doctor: { _id: a.doctorId?._id, doctorId: a.doctorId?.doctorId, name: a.doctorId?.userId?.name, specialty: a.doctorId?.specialty },
  }));
  return { total, shown: rows.length, rows };
}

// Compact live queue board: one entry per doctor who has a queue on `date`.
async function queueOverview(date, doctorId) {
  const match = { queueDate: date };
  if (doctorId) match.doctorId = doctorId;
  const rows = await Queue.aggregate([
    { $match: match },
    { $group: { _id: { d: '$doctorId', s: '$status' }, n: { $sum: 1 }, minNo: { $min: '$queueNumber' }, maxNo: { $max: '$queueNumber' } } },
  ]);
  const byDoc = new Map();
  for (const r of rows) {
    const key = String(r._id.d);
    if (!byDoc.has(key)) byDoc.set(key, { doctorObjId: r._id.d, counts: zero(QUEUE_STATUSES), nowServing: null, nextNumber: null });
    const b = byDoc.get(key);
    b.counts[r._id.s] = r.n;
    if (r._id.s === 'now_serving') b.nowServing = r.minNo;
    if (r._id.s === 'arrived') b.nextNumber = r.minNo;
  }
  const docs = await Doctor.find({ _id: { $in: [...byDoc.values()].map((b) => b.doctorObjId) } }).select('doctorId userId').populate(userName).lean();
  const dBy = new Map(docs.map((d) => [String(d._id), d]));
  return [...byDoc.values()].map((b) => ({
    doctor: { _id: b.doctorObjId, doctorId: dBy.get(String(b.doctorObjId))?.doctorId, name: dBy.get(String(b.doctorObjId))?.userId?.name },
    nowServing: b.nowServing, nextNumber: b.nextNumber, waiting: b.counts.arrived, counts: b.counts,
  })).sort((a, b) => String(a.doctor.name).localeCompare(String(b.doctor.name)));
}

// Checked-in patients in call order, optionally for one doctor.
async function waitingList(date, doctorId, limit = 50) {
  const match = { queueDate: date, status: 'arrived' };
  if (doctorId) match.doctorId = doctorId;
  const entries = await Queue.find(match).sort({ doctorId: 1, queueNumber: 1 }).limit(limit)
    .populate({ path: 'patientId', select: 'patientId userId', populate: userName })
    .populate({ path: 'doctorId', select: 'doctorId userId', populate: userName })
    .populate({ path: 'appointmentId', select: 'appointmentId appointmentTime reason' }).lean();
  return entries.map((e) => ({
    _id: e._id, queueNumber: e.queueNumber, checkedInAt: e.checkedInAt,
    appointmentId: e.appointmentId?.appointmentId, appointmentTime: e.appointmentId?.appointmentTime,
    patient: { patientId: e.patientId?.patientId, name: e.patientId?.userId?.name },
    doctor: { _id: e.doctorId?._id, name: e.doctorId?.userId?.name },
  }));
}

// Who is working today, who is off and why, and how booked they are.
async function doctorAvailability(date) {
  const doctors = await Doctor.find({ status: 'active', isVerified: true })
    .select('doctorId specialty departmentId userId').populate(userName).populate('departmentId', 'name').lean();
  const ids = doctors.map((d) => d._id);
  const [schedules, booked] = await Promise.all([
    Schedule.find({ doctorId: { $in: ids } }).lean(),
    Appointment.aggregate([
      { $match: { doctorId: { $in: ids }, appointmentDate: date, status: { $nin: NOT_BOOKED } } },
      { $group: { _id: '$doctorId', n: { $sum: 1 } } },
    ]),
  ]);
  const sBy = new Map(schedules.map((s) => [String(s.doctorId), s]));
  const bBy = new Map(booked.map((b) => [String(b._id), b.n]));
  return doctors.map((d) => {
    const s = sBy.get(String(d._id));
    let availability = 'available'; let reason = null;
    if (!s) availability = 'no_schedule';
    else if (!s.workingDays.includes(dayOfWeek(date))) availability = 'not_working_day';
    else {
      const blocked = (s.unavailableDates || []).find((u) => u.date === date);
      if (blocked) { availability = blocked.type || 'unavailable'; reason = blocked.reason || null; }
    }
    const open = availability === 'available';
    return {
      _id: d._id, doctorId: d.doctorId, name: d.userId?.name, specialty: d.specialty, department: d.departmentId?.name,
      availability, reason,
      hours: open ? { start: s.startTime, end: s.endTime } : null,
      appointmentsToday: bBy.get(String(d._id)) || 0,
      slotsToday: open ? generateGrid(s).length * (s.maxPatientsPerSlot || 1) : 0,
    };
  }).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

async function departmentStats(from, to, today) {
  const [departments, doctorRows, apptRows] = await Promise.all([
    Department.find().select('departmentId name status').sort({ name: 1 }).lean(),
    Doctor.aggregate([{ $group: { _id: '$departmentId', total: { $sum: 1 }, active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } } } }]),
    Appointment.aggregate([
      { $match: { appointmentDate: { $gte: from, $lte: to } } },
      { $group: {
        _id: '$departmentId',
        total: { $sum: 1 },
        today: { $sum: { $cond: [{ $eq: ['$appointmentDate', today] }, 1, 0] } },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
      } },
    ]),
  ]);
  const dBy = new Map(doctorRows.map((r) => [String(r._id), r]));
  const aBy = new Map(apptRows.map((r) => [String(r._id), r]));
  return departments.map((d) => ({
    _id: d._id, departmentId: d.departmentId, name: d.name, status: d.status,
    doctors: dBy.get(String(d._id))?.total || 0, activeDoctors: dBy.get(String(d._id))?.active || 0,
    appointments: aBy.get(String(d._id))?.total || 0, appointmentsToday: aBy.get(String(d._id))?.today || 0,
    completed: aBy.get(String(d._id))?.completed || 0, cancelled: aBy.get(String(d._id))?.cancelled || 0,
  }));
}

// ---- dashboards -------------------------------------------------------------------------
async function admin({ user, days }) {
  const { date: today } = nowInHospital();
  const range = rangeOf(clampDays(days));
  const [patients, doctors, activeDoctors, departments, activeDepartments, receptionists,
    allStatus, todayStatus, rangeStatus, waiting, schedule, recent, availability, live, deptStats,
    regSeries, apptSeries, notifications] = await Promise.all([
    Patient.countDocuments(),
    Doctor.countDocuments(),
    Doctor.countDocuments({ status: 'active', isVerified: true }),
    Department.countDocuments(),
    Department.countDocuments({ status: 'active' }),
    User.countDocuments({ role: 'receptionist' }),
    statusCounts({}),
    statusCounts({ appointmentDate: today }),
    statusCounts({ appointmentDate: { $gte: range.from, $lte: range.to } }),
    Queue.countDocuments({ queueDate: today, status: 'arrived' }),
    scheduleRows({ appointmentDate: today }, { limit: 20 }),
    Patient.find().sort({ registrationDate: -1 }).limit(5).populate('userId', 'name email phone').lean(),
    doctorAvailability(today),
    queueOverview(today),
    departmentStats(range.from, range.to, today),
    registrationSeries(range.from, range.to),
    appointmentSeries({}, range.from, range.to),
    notificationsFor(user._id),
  ]);
  return {
    date: today, range,
    cards: {
      totalPatients: patients,
      totalDoctors: doctors, activeDoctors,
      totalDepartments: departments, activeDepartments,
      totalReceptionists: receptionists,
      todayAppointments: Object.values(todayStatus).reduce((a, b) => a + b, 0),
      pendingAppointments: allStatus.pending,
      confirmedAppointments: allStatus.confirmed,
      completedAppointments: allStatus.completed,
      cancelledAppointments: allStatus.cancelled,
      waitingPatients: waiting,
    },
    todayStatus,
    charts: {
      appointmentStatus: STATUSES.map((status) => ({ status, count: rangeStatus[status] })), // appointments dated within `range`
      appointmentTrend: apptSeries,
      patientRegistrations: regSeries,
    },
    todaySchedule: schedule,
    recentRegistrations: recent.map((p) => ({
      _id: p._id, patientId: p.patientId, name: p.userId?.name, email: p.userId?.email, phone: p.userId?.phone, registrationDate: p.registrationDate,
    })),
    doctorAvailability: availability,
    liveQueue: live,
    departments: deptStats,
    notifications,
  };
}

async function doctor({ user }) {
  const dr = await Doctor.findOne({ userId: user._id }).populate('departmentId', 'name').lean();
  if (!dr) return null;
  const { date: today } = nowInHospital();
  const weekEnd = addDays(today, 6);
  const mine = { doctorId: dr._id };
  const [todayStatus, upcomingWeek, treated, schedule, weekRows, queueBoard, waiting, notifications, sched] = await Promise.all([
    statusCounts({ ...mine, appointmentDate: today }),
    Appointment.countDocuments({ ...mine, appointmentDate: { $gt: today, $lte: weekEnd }, status: { $in: ACTIVE_STATUSES } }),
    Appointment.distinct('patientId', { ...mine, status: 'completed' }),
    scheduleRows({ ...mine, appointmentDate: today }, { limit: 100 }),
    Appointment.aggregate([
      { $match: { ...mine, appointmentDate: { $gte: today, $lte: weekEnd }, status: { $nin: NOT_BOOKED } } },
      { $group: { _id: '$appointmentDate', n: { $sum: 1 } } },
    ]),
    queueOverview(today, dr._id),
    waitingList(today, dr._id),
    notificationsFor(user._id, 5),
    Schedule.findOne({ doctorId: dr._id }).lean(),
  ]);
  const wBy = new Map(weekRows.map((r) => [r._id, r.n]));
  const board = queueBoard[0] || { doctor: { _id: dr._id }, nowServing: null, nextNumber: null, waiting: 0, counts: zero(QUEUE_STATUSES) };
  return {
    date: today,
    profile: { _id: dr._id, doctorId: dr.doctorId, name: user.name, specialty: dr.specialty, department: dr.departmentId?.name, status: dr.status },
    cards: {
      todayAppointments: Object.values(todayStatus).reduce((a, b) => a + b, 0),
      completedToday: todayStatus.completed,
      waitingNow: board.waiting,
      nowServing: board.nowServing,
      upcomingThisWeek: upcomingWeek,
      patientsTreatedTotal: treated.length,
    },
    todayStatus,
    todaySchedule: schedule,
    week: dateList(today, weekEnd).map((date) => ({
      date, weekday: dayOfWeek(date), appointments: wBy.get(date) || 0,
      working: !!sched && sched.workingDays.includes(dayOfWeek(date)) && !(sched.unavailableDates || []).some((u) => u.date === date),
    })),
    queue: { ...board, waitingList: waiting },
    notifications,
  };
}

async function receptionist({ user }) {
  const { date: today } = nowInHospital();
  const [todayStatus, queueStatus, expected, pending, waiting, live, newToday, notifications, pendingTotal] = await Promise.all([
    statusCounts({ appointmentDate: today }),
    queueCounts({ queueDate: today }),
    scheduleRows({ appointmentDate: today, status: 'confirmed' }, { limit: 50 }),
    scheduleRows({ status: 'pending', appointmentDate: { $gte: today } }, { limit: 10, sort: { appointmentDate: 1, appointmentTime: 1 } }),
    waitingList(today),
    queueOverview(today),
    registrationSeries(today, today),
    notificationsFor(user._id),
    Appointment.countDocuments({ status: 'pending', appointmentDate: { $gte: today } }),
  ]);
  return {
    date: today,
    cards: {
      todayAppointments: Object.values(todayStatus).reduce((a, b) => a + b, 0),
      awaitingCheckIn: todayStatus.confirmed,
      checkedInToday: queueStatus.arrived + queueStatus.now_serving + queueStatus.completed + queueStatus.skipped,
      waitingNow: queueStatus.arrived,
      nowServing: queueStatus.now_serving,
      cancelledToday: todayStatus.cancelled,
      pendingRequests: pendingTotal,
      newPatientsToday: newToday[0]?.count || 0,
    },
    todayStatus, queueStatus,
    expectedCheckIns: expected,
    pendingRequests: pending,
    waitingList: waiting,
    liveQueue: live,
    notifications,
  };
}

async function patient({ user }) {
  const pt = await Patient.findOne({ userId: user._id }).lean();
  if (!pt) return null;
  const { date: today } = nowInHospital();
  const mine = { patientId: pt._id };
  const [counts, upcoming, history, queue, notifications] = await Promise.all([
    statusCounts(mine),
    scheduleRows({ ...mine, appointmentDate: { $gte: today }, status: { $in: ACTIVE_STATUSES } },
      { limit: 5, sort: { appointmentDate: 1, appointmentTime: 1 } }),
    scheduleRows({ ...mine, status: { $in: ['completed', 'cancelled', 'rejected'] } },
      { limit: 5, sort: { appointmentDate: -1, appointmentTime: -1 } }),
    queueSvc.trackPatient(pt._id, today),
    notificationsFor(user._id, 5),
  ]);
  return {
    date: today,
    profile: { _id: pt._id, patientId: pt.patientId, name: user.name, registrationDate: pt.registrationDate },
    cards: {
      upcomingAppointments: upcoming.total,
      pendingRequests: counts.pending,
      completedVisits: counts.completed,
      cancelledAppointments: counts.cancelled,
      unreadNotifications: notifications.unread,
    },
    appointmentStatus: counts,
    upcomingAppointments: upcoming,
    recentHistory: history,
    todayQueue: queue,
    notifications,
  };
}

module.exports = { admin, doctor, receptionist, patient, clampDays };
