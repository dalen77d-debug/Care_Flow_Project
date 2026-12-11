import { useRef, useState } from 'react';
import api from '../../api/client';
import { Notice } from '../StaffUI';
import Modal from '../ui/Modal';
import { bulkImportConfig, downloadCsv } from '../../lib/bulkImports';
import { Download, FileSpreadsheet, FileUp, Plus, UploadCloud } from 'lucide-react';

function secureIndex(max) {
  const range = Math.floor(0x100000000 / max) * max;
  const random = new Uint32Array(1);
  do { window.crypto.getRandomValues(random); } while (random[0] >= range);
  return random[0] % max;
}

function generatePassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const all = `${upper}${lower}${digits}`;
  const characters = [
    upper[secureIndex(upper.length)],
    lower[secureIndex(lower.length)],
    digits[secureIndex(digits.length)],
    ...Array.from({ length: 13 }, () => all[secureIndex(all.length)]),
  ];
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swap = secureIndex(index + 1);
    [characters[index], characters[swap]] = [characters[swap], characters[index]];
  }
  return characters.join('');
}

function csvText(value) {
  return Array.isArray(value) ? value.join(', ') : String(value ?? '');
}

export default function BulkImportPanel({ type, mode, onModeChange, onAddOne, onComplete }) {
  const config = bulkImportConfig[type];
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [results, setResults] = useState(null);
  const [credentials, setCredentials] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const downloadTemplate = () => {
    downloadCsv(`${type}-template.csv`, config.fields.map((field) => field.label), []);
  };

  const selectFile = async (selectedFile) => {
    if (!selectedFile) return;
    if (credentials.length) {
      setError('Download the generated credentials before starting another import.');
      return;
    }
    setFile(selectedFile);
    setRows([]);
    setResults(null);
    setCredentials([]);
    setError('');
    setLoadingPreview(true);
    try {
      const payload = new FormData();
      payload.append('file', selectedFile);
      const response = await api.post(`/imports/${type}/preview`, payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setRows(response.data.data || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingPreview(false);
    }
  };

  const updateRow = (rowNumber, key, value) => {
    setRows((current) => current.map((row) => row.row === rowNumber
      ? { ...row, data: { ...row.data, [key]: value }, edited: true, errors: [] }
      : row));
  };

  const confirmImport = async () => {
    setConfirmOpen(false);
    setImporting(true);
    setError('');
    let generatedPasswords = [];
    try {
      generatedPasswords = rows
        .filter((row) => type !== 'departments' && (!row.hasPassword || row.replacePassword))
        .map((row) => ({ row: row.row, password: generatePassword() }));
      setCredentials(rows
        .filter((row) => generatedPasswords.some((item) => item.row === row.row))
        .map((row) => ({ name: row.data.name, email: row.data.email, password: generatedPasswords.find((item) => item.row === row.row).password })));
      const payload = new FormData();
      payload.append('file', file);
      payload.append('records', JSON.stringify(rows.map(({ row, data }) => ({ row, data }))));
      payload.append('generatedPasswords', JSON.stringify(generatedPasswords));
      const response = await api.post(`/imports/${type}/confirm`, payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const nextResults = response.data.data || [];
      setResults({ summary: response.data.summary, rows: nextResults });
      const successfulRows = new Set(nextResults.filter((item) => item.status === 'success').map((item) => item.row));
      const generatedByRow = new Map(generatedPasswords.map((item) => [item.row, item.password]));
      setCredentials(rows
        .filter((row) => successfulRows.has(row.row) && generatedByRow.has(row.row))
        .map((row) => ({ name: row.data.name, email: row.data.email, password: generatedByRow.get(row.row) })));
      onComplete?.();
    } catch (requestError) {
      if (requestError.status && requestError.status < 500) setCredentials([]);
      setError(requestError.message);
    } finally {
      setImporting(false);
    }
  };

  const downloadCredentials = () => {
    downloadCsv(`${type}-temporary-credentials.csv`, ['Full Name', 'Email', 'Temporary Password'],
      credentials.map((credential) => [credential.name, credential.email, credential.password]));
    setCredentials([]);
  };

  const downloadErrorReport = () => {
    const failed = results.rows.filter((row) => row.status !== 'success');
    downloadCsv(`${type}-import-errors.csv`, ['Row', 'Record', 'Status', 'Message'],
      failed.map((row) => [row.row, row.record, row.status, row.message]));
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    selectFile(event.dataTransfer.files?.[0]);
  };
  const addOne = () => {
    if (credentials.length) {
      setError('Download the generated credentials before leaving this import.');
      return;
    }
    onAddOne();
  };
  const counts = rows.reduce((summary, row) => {
    summary.total += 1;
    if (row.edited) summary.edited += 1;
    else if (row.status === 'valid') summary.valid += 1;
    else if (row.status === 'duplicate') summary.duplicate += 1;
    else summary.invalid += 1;
    return summary;
  }, { total: 0, valid: 0, duplicate: 0, invalid: 0, edited: 0 });

  return <section className="card mb-5 p-4 sm:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="font-semibold capitalize text-ink">Manage {config.label}</h3>
        <p className="mt-1 text-sm text-slate-500">Create records individually or validate a CSV/XLSX file before import.</p>
      </div>
      <div className="flex flex-wrap gap-2 rounded-2xl bg-brand-light/50 p-2 ring-1 ring-brand/10" role="group" aria-label={`Manage ${config.label} actions`}>
        <button type="button" className={mode === 'manual' ? 'btn-primary whitespace-nowrap' : 'btn-secondary whitespace-nowrap'} aria-pressed={mode === 'manual'} onClick={addOne}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add One
        </button>
        <button type="button" className={mode === 'import' ? 'btn-primary whitespace-nowrap' : 'btn-secondary whitespace-nowrap'} aria-pressed={mode === 'import'} onClick={() => onModeChange('import')}>
          <FileUp className="h-4 w-4" aria-hidden="true" /> Import Multiple
        </button>
        <button type="button" className="btn-secondary whitespace-nowrap" onClick={downloadTemplate}>
          <Download className="h-4 w-4" aria-hidden="true" /> Download CSV Template
        </button>
      </div>
    </div>

    {credentials.length > 0 && mode !== 'import' && <div className="mb-4 rounded-xl border border-warn/30 bg-warn-light p-4 text-sm">
      <p className="font-semibold text-ink">Download the generated temporary credentials before leaving this page.</p>
      <button type="button" className="btn-primary mt-3" onClick={downloadCredentials}>Download credentials CSV (one time)</button>
    </div>}

    {mode === 'import' && <>
      <div
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors sm:p-9 ${dragging ? 'border-brand bg-brand-light' : 'border-slate-300 bg-slate-50'}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <UploadCloud className="mx-auto h-8 w-8 text-brand" aria-hidden="true" />
        <p className="mt-3 font-semibold text-ink">Drag and drop your {config.label} file</p>
        <p className="mt-1 text-sm text-slate-500">CSV or XLSX, up to 5 MB and 500 records</p>
        <button type="button" className="btn-primary mt-4" onClick={() => inputRef.current?.click()}>Choose file</button>
        <input ref={inputRef} className="sr-only" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { const selected = event.target.files?.[0]; event.target.value = ''; selectFile(selected); }} />
        {file && <p className="mt-3 flex items-center justify-center gap-2 text-sm text-slate-600"><FileSpreadsheet className="h-4 w-4" />{file.name}</p>}
      </div>
      {error && <div className="mt-4"><Notice error>{error}</Notice></div>}
      {loadingPreview && <p className="py-6 text-center text-sm text-slate-500">Reading and validating file…</p>}
      {!results && !importing && error && credentials.length > 0 && <div className="mt-4 rounded-xl border border-warn/30 bg-warn-light p-4 text-sm">
        <p className="font-semibold text-ink">The server response was interrupted. Verify account status before distributing these generated passwords.</p>
        <button type="button" className="btn-primary mt-3" onClick={downloadCredentials}>Download generated credentials CSV (one time)</button>
      </div>}

      {!!rows.length && !results && <>
        <div className="my-4 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-slate-100 px-3 py-1">{counts.total} records</span>
          <span className="rounded-full bg-ok-light px-3 py-1 text-ok">{counts.valid} valid</span>
          <span className="rounded-full bg-warn-light px-3 py-1 text-warn">{counts.duplicate} duplicate</span>
          <span className="rounded-full bg-bad-light px-3 py-1 text-bad">{counts.invalid} invalid</span>
          {counts.edited > 0 && <span className="rounded-full bg-brand-light px-3 py-1 text-brand">{counts.edited} edited</span>}
        </div>
        {type !== 'departments' && <p className="mb-3 text-xs text-slate-500">Passwords are hidden in the preview. Missing passwords are generated securely in this browser; successful generated credentials can be downloaded once after import.</p>}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-table text-[11px] uppercase tracking-wide text-slate-500"><tr>
              <th className="px-3 py-3">Row</th>
              {config.fields.filter((field) => !field.secret).map((field) => <th className="min-w-36 px-3 py-3" key={field.key}>{field.label}</th>)}
              {type !== 'departments' && <th className="px-3 py-3">Password</th>}
              <th className="min-w-44 px-3 py-3">Validation</th><th className="px-3 py-3">Action</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">{rows.map((row) => (
              <tr key={row.row} className={row.status === 'valid' || row.edited ? '' : 'bg-bad-light/40'}>
                <td className="px-3 py-2 font-semibold">{row.row}</td>
                {config.fields.filter((field) => !field.secret).map((field) => <td className="px-2 py-2" key={field.key}>
                  {field.key === 'status' ? <select className="field min-w-28" value={row.data[field.key] || ''} onChange={(event) => updateRow(row.row, field.key, event.target.value)}>
                    <option value="">Select</option><option value="active">Active</option><option value="inactive">Inactive</option>
                  </select> : <input className="field min-w-36" type={field.type || 'text'} value={csvText(row.data[field.key])} onChange={(event) => updateRow(row.row, field.key, event.target.value)} aria-label={`${field.label}, row ${row.row}`} />}
                </td>)}
                {type !== 'departments' && <td className="px-3 py-2 text-slate-500">
                  <span className="whitespace-nowrap">{row.replacePassword ? 'Generated replacement' : row.hasPassword ? row.passwordValid ? 'Provided (hidden)' : 'Invalid (hidden)' : 'Will be generated'}</span>
                  {row.hasPassword && !row.passwordValid && !row.replacePassword && <button type="button" className="mt-1 block whitespace-nowrap text-xs font-semibold text-brand hover:underline" onClick={() => setRows((current) => current.map((item) => item.row === row.row
                    ? { ...item, replacePassword: true, edited: true, errors: item.errors.filter((issue) => issue.field !== 'password') }
                    : item))}>Use generated password</button>}
                </td>}
                <td className="max-w-64 px-3 py-2">
                  {row.edited ? <span className="text-xs text-brand">Edited; will be revalidated</span> : <>
                    <span className={`text-xs font-semibold ${row.status === 'valid' ? 'text-ok' : row.status === 'duplicate' ? 'text-warn' : 'text-bad'}`}>{row.status}</span>
                    {!!row.errors?.length && <ul className="mt-1 space-y-1 text-xs text-bad">{row.errors.map((item, index) => <li key={`${item.field}-${index}`}>{item.field}: {item.message}</li>)}</ul>}
                  </>}
                </td>
                <td className="px-3 py-2"><button type="button" className="font-semibold text-bad hover:underline" onClick={() => setRows((current) => current.filter((item) => item.row !== row.row))}>Remove</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">No records are saved until you confirm. Rows are validated again by the server before writing.</p>
          <button type="button" className="btn-primary" onClick={() => setConfirmOpen(true)} disabled={!rows.length || importing}>Confirm Import ({rows.length})</button>
        </div>
      </>}

      {importing && <p className="py-5 text-center text-sm text-slate-500">Importing records securely…</p>}
      {results && <>
        <div className="my-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ['Total records', results.summary.total],
            ['Successful', results.summary.successful],
            ['Failed', results.summary.failed],
            ['Duplicates', results.summary.duplicates],
            ['Invalid', results.summary.invalid],
          ].map(([label, count]) => <div className="rounded-xl bg-slate-50 p-3" key={label}><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold text-ink">{count}</p></div>)}
        </div>
        {credentials.length > 0 && <div className="mb-4 rounded-xl border border-warn/30 bg-warn-light p-4 text-sm">
          <p className="font-semibold text-ink">Download the generated temporary credentials now.</p>
          <p className="mt-1 text-slate-600">These passwords are available only in this browser session and are not returned by the API or stored in logs. Imported users must change them at first login.</p>
          <button type="button" className="btn-primary mt-3" onClick={downloadCredentials}>Download credentials CSV (one time)</button>
        </div>}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h4 className="font-semibold text-ink">Import report</h4>
          {results.rows.some((row) => row.status !== 'success') && <button type="button" className="btn-secondary" onClick={downloadErrorReport}>Download error report CSV</button>}
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-table text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Row</th><th className="px-4 py-3">Record</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Message</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{results.rows.map((row) => <tr key={row.row}>
              <td className="px-4 py-3">{row.row}</td><td className="px-4 py-3">{row.record || '—'}</td><td className="px-4 py-3 capitalize">{row.status}</td><td className="px-4 py-3">{row.message}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <button type="button" className="btn-secondary mt-4" disabled={credentials.length > 0} title={credentials.length ? 'Download generated credentials first' : undefined} onClick={() => { setFile(null); setRows([]); setResults(null); if (inputRef.current) inputRef.current.value = ''; }}>Start another import</button>
      </>}
    </>}

    <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Confirm bulk import" footer={
      <>
        <button type="button" className="btn-secondary" onClick={() => setConfirmOpen(false)}>Review more</button>
        <button type="button" className="btn-primary" onClick={confirmImport} disabled={importing}>Confirm and import</button>
      </>
    }>
      <p className="text-sm text-slate-600">Import {rows.length} remaining {config.label}? Each row will be checked against current MongoDB data. Invalid or duplicate rows will be reported without blocking successful rows.</p>
    </Modal>
  </section>;
}
