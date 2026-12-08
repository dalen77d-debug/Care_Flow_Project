const asyncHandler = require('../utils/asyncHandler');
const svc = require('../services/reportService');
const { toCsv } = require('../utils/csv');
const { logActivity } = require('../utils/activityLogger');

// ?format=csv downloads the table (rows); otherwise JSON { filters, summary, rows, ... }.
const report = (name) => asyncHandler(async (req, res) => {
  const result = await svc[name](req.query);
  if (String(req.query.format).toLowerCase() === 'csv') {
    const { filters } = result;
    await logActivity({ userId: req.user._id, action: 'REPORT_EXPORTED', entity: 'Report', entityId: name,
      description: `Exported ${name} report ${filters.from} to ${filters.to} as CSV (${result.rows.length} rows)`, ip: req.ip });
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="careflow-${name}-${filters.from}_${filters.to}.csv"`,
      'Cache-Control': 'no-store',
    });
    return res.send(toCsv(result.columns, result.rows));
  }
  const { columns, ...body } = result;
  res.set('Cache-Control', 'no-store');
  return res.json({ success: true, ...body });
});

module.exports = {
  appointments: report('appointments'), patients: report('patients'), doctors: report('doctors'),
  departments: report('departments'), cancellations: report('cancellations'), queues: report('queues'),
};
