const readXlsxFile = require('read-excel-file/node');
const { parse: parseCsv } = require('csv-parse/sync');
const AppError = require('./AppError');

const MAX_ROWS = 500;
const MAX_COLUMNS = 20;

const schemas = {
  departments: {
    headers: {
      name: ['name', 'departmentname'],
      description: ['description'],
      location: ['location'],
      status: ['status'],
    },
    required: ['name', 'description', 'location', 'status'],
  },
  doctors: {
    headers: {
      name: ['name', 'fullname', 'doctorname'],
      email: ['email', 'emailaddress'],
      phone: ['phone', 'phonenumber'],
      department: ['department', 'departmentname'],
      specialty: ['specialty', 'speciality'],
      licenseNumber: ['licensenumber', 'license'],
      consultationFee: ['consultationfee', 'fee'],
      qualifications: ['qualifications', 'qualification'],
      languages: ['languages', 'language'],
      password: ['password', 'temporarypassword', 'temppassword'],
    },
    required: ['name', 'email', 'phone', 'department', 'specialty', 'licenseNumber', 'consultationFee', 'qualifications', 'languages'],
  },
  receptionists: {
    headers: {
      name: ['name', 'fullname', 'receptionistname'],
      email: ['email', 'emailaddress'],
      phone: ['phone', 'phonenumber'],
      password: ['password', 'temporarypassword', 'temppassword'],
    },
    required: ['name', 'email', 'phone'],
  },
};

const normalizeHeader = (value) => String(value ?? '').replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

function cellText(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if (value.formula || value.sharedFormula) throw new AppError('Spreadsheet formula cells are not supported; replace them with values', 400);
    if (Array.isArray(value.richText)) return value.richText.map((item) => item.text || '').join('');
    if (typeof value.text === 'string') return value.text;
    throw new AppError('Unsupported spreadsheet cell value', 400);
  }
  return String(value);
}

async function readMatrix(file) {
  const extension = file.originalname.toLowerCase().split('.').pop();
  try {
    if (extension === 'csv') {
      return parseCsv(file.buffer, {
        bom: true,
        skip_empty_lines: false,
        relax_column_count: true,
        max_record_size: 10000,
      }).map((row, index) => ({ row: index + 1, values: row.map(cellText) }));
    }

    const sheets = await readXlsxFile(file.buffer);
    const sheet = sheets[0];
    if (!sheet?.data?.length) throw new AppError('The workbook contains no worksheet rows', 400);
    return sheet.data.map((values, index) => ({ row: index + 1, values: values.map(cellText) }));
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Could not read the uploaded file. Check that it is a valid CSV or XLSX file.', 400);
  }
}

async function parseImportFile(file, type) {
  const schema = schemas[type];
  if (!schema) throw new AppError('Unsupported import type', 404);
  if (!file?.buffer?.length) throw new AppError('Choose a CSV or XLSX file to import', 400);
  const matrix = await readMatrix(file);
  if (matrix.length < 2) throw new AppError('The file must include a header row and at least one record', 400);

  const headers = matrix[0].values.map(normalizeHeader);
  if (!headers.length || headers.length > MAX_COLUMNS || headers.some((header) => !header))
    throw new AppError('The file has an invalid or empty header column', 400);

  const keyByHeader = new Map();
  for (const [key, aliases] of Object.entries(schema.headers)) {
    for (const alias of aliases) keyByHeader.set(alias, key);
  }
  const mappedHeaders = headers.map((header) => keyByHeader.get(header));
  const unknown = headers.filter((header) => !keyByHeader.has(header));
  if (unknown.length) throw new AppError(`Unrecognized column(s): ${unknown.join(', ')}`, 400);
  const known = mappedHeaders.filter(Boolean);
  if (new Set(known).size !== known.length) throw new AppError('The file contains duplicate columns', 400);
  const missing = schema.required.filter((key) => !known.includes(key));
  if (missing.length) throw new AppError(`Missing required column(s): ${missing.join(', ')}`, 400);

  const dataRows = matrix.slice(1).filter(({ values }) => values.some((value) => String(value ?? '').trim() !== ''));
  if (!dataRows.length) throw new AppError('The file contains no records to import', 400);
  if (dataRows.length > MAX_ROWS) throw new AppError(`A maximum of ${MAX_ROWS} records can be imported at once`, 400);

  return dataRows.map(({ row, values }) => {
    const data = Object.create(null);
    mappedHeaders.forEach((key, column) => { if (key) data[key] = values[column] ?? ''; });
    const extraValues = values.slice(headers.length).filter((value) => String(value ?? '').trim() !== '');
    return { row, data, parseErrors: extraValues.length ? ['Row contains more values than the header columns'] : [] };
  });
}

module.exports = { parseImportFile, MAX_ROWS };
