// CSV with spreadsheet-formula protection: text cells starting with = + - @ (or tab/CR) are prefixed with an apostrophe
// so Excel/Sheets never run them as formulas. Numbers are written as-is.
const cell = (v) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// columns: [{ key, label }]  — UTF-8 BOM so Excel reads non-Latin names correctly.
function toCsv(columns, rows) {
  const head = columns.map((c) => cell(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => cell(r[c.key])).join(','));
  return `﻿${[head, ...body].join('\r\n')}\r\n`;
}

module.exports = { toCsv, cell };
