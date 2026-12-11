import { useEffect, useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import api from '../../api/client';
import { Notice } from '../StaffUI';
import Modal from '../ui/Modal';

export default function BulkDeleteControls({
  records,
  entity,
  endpoint,
  selectedIds,
  setSelectedIds,
  getName,
  onComplete,
  archiveBlocked = false,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [result, setResult] = useState(null);
  const [labels, setLabels] = useState({});
  const plural = `${entity}${entity.endsWith('s') ? '' : 's'}`;
  const visibleIds = useMemo(() => records.map((record) => String(record._id)), [records]);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  useEffect(() => {
    setSelectedIds((current) => {
      const next = current.filter((id) => visibleIds.includes(id));
      return next.length === current.length ? current : next;
    });
  }, [setSelectedIds, visibleIds]);

  const toggleAll = (checked) => setSelectedIds(checked ? visibleIds : []);
  const runDelete = async (ids = selectedIds, action = 'delete') => {
    setProcessing(true);
    setOperationError('');
    try {
      const selectedLabels = Object.fromEntries(records
        .filter((record) => ids.includes(String(record._id)))
        .map((record) => [String(record._id), getName(record)]));
      setLabels((current) => ({ ...current, ...selectedLabels }));
      const { data } = await api.post(endpoint, { ids, ...(action === 'archive' ? { action } : {}) });
      setResult(data);
      setSelectedIds([]);
      setConfirmOpen(false);
      onComplete();
    } catch (error) {
      setOperationError(error.message);
    } finally {
      setProcessing(false);
    }
  };
  const blockedIds = result?.data?.filter((item) => item.status === 'blocked').map((item) => item.id) || [];

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/10 bg-gradient-to-r from-brand-light/50 to-white p-3.5">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={allSelected} disabled={!visibleIds.length || processing}
          onChange={(event) => toggleAll(event.target.checked)} aria-label={`Select all ${plural}`} />
        Select all on this page
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-white px-3 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">{selectedIds.length} {plural} selected</span>
        <button type="button" className="btn-danger" disabled={!selectedIds.length || processing} onClick={() => { setOperationError(''); setConfirmOpen(true); }}>
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete selected
        </button>
        <button type="button" className="btn-secondary" disabled={!selectedIds.length || processing} onClick={() => setSelectedIds([])}>
          <X className="h-4 w-4" aria-hidden="true" /> Clear selection
        </button>
      </div>
    </div>

    <Modal open={confirmOpen} onClose={() => !processing && setConfirmOpen(false)} title={`Delete selected ${plural}?`} footer={
      <>
        <button type="button" className="btn-secondary" disabled={processing} onClick={() => setConfirmOpen(false)}>Cancel</button>
        <button type="button" className="btn-danger" disabled={processing || !selectedIds.length} onClick={() => runDelete()}>
          {processing ? 'Deleting…' : 'Confirm delete'}
        </button>
      </>
    }>
      {operationError && <Notice error>{operationError}</Notice>}
      <p className="text-sm text-slate-600">Are you sure you want to delete these {selectedIds.length} {entity.toLowerCase()} records?</p>
      <p className="mt-2 text-sm text-slate-500">Records with protected history or active references will not be permanently deleted.</p>
    </Modal>

    <Modal open={!!result} onClose={() => setResult(null)} title="Bulk delete results" footer={
      <>
        {archiveBlocked && blockedIds.length > 0 && <button type="button" className="btn-secondary" disabled={processing}
          onClick={() => runDelete(blockedIds, 'archive')}>{processing ? 'Archiving…' : `Archive ${blockedIds.length} blocked`}</button>}
        <button type="button" className="btn-secondary" onClick={() => { setResult(null); onComplete(); }}>Refresh list</button>
        <button type="button" className="btn-primary" onClick={() => setResult(null)}>Done</button>
      </>
    }>
      {result && <>
        <div className="mb-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <p>Total selected: <strong>{result.summary?.total ?? result.data?.length ?? 0}</strong></p>
          <p>Successful: <strong>{result.summary?.successful ?? 0}</strong></p>
          <p>Failed: <strong>{result.summary?.failed ?? 0}</strong></p>
          <p>Blocked: <strong>{result.summary?.blocked ?? 0}</strong></p>
        </div>
        {operationError && <Notice error>{operationError}</Notice>}
        <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-50"><tr><th className="p-2">Record</th><th className="p-2">Status</th><th className="p-2">Message</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{result.data?.map((item) => <tr key={item.id}>
              <td className="p-2">{labels[item.id] || item.id}</td>
              <td className="p-2 capitalize">{item.status}</td>
              <td className="p-2">{item.message}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </Modal>
  </>;
}
