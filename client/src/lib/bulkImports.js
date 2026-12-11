export const bulkImportConfig = {
  departments: {
    label: 'departments',
    fields: [
      { key: 'name', label: 'Department Name', required: true },
      { key: 'description', label: 'Description', required: true },
      { key: 'location', label: 'Location', required: true },
      { key: 'status', label: 'Status', required: true },
    ],
  },
  doctors: {
    label: 'doctors',
    fields: [
      { key: 'name', label: 'Full Name', required: true },
      { key: 'email', label: 'Email', required: true },
      { key: 'phone', label: 'Phone', required: true },
      { key: 'department', label: 'Department', required: true },
      { key: 'specialty', label: 'Specialty', required: true },
      { key: 'licenseNumber', label: 'License Number', required: true },
      { key: 'consultationFee', label: 'Consultation Fee', required: true, type: 'number' },
      { key: 'qualifications', label: 'Qualifications', required: true },
      { key: 'languages', label: 'Languages', required: true },
      { key: 'password', label: 'Temporary Password', required: false, secret: true },
    ],
  },
  receptionists: {
    label: 'receptionists',
    fields: [
      { key: 'name', label: 'Full Name', required: true },
      { key: 'email', label: 'Email', required: true },
      { key: 'phone', label: 'Phone', required: true },
      { key: 'password', label: 'Temporary Password', required: false, secret: true },
    ],
  },
};

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function downloadCsv(filename, columns, rows) {
  const content = `\uFEFF${[columns.map(csvCell).join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\r\n')}\r\n`;
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
