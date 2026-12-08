import { STATUS_STYLE } from '../../lib/roles';

export default function StatusBadge({ status }) {
  const s = STATUS_STYLE[status] || { label: String(status || 'Unknown').replace(/_/g, ' '), cls: 'bg-slate-100 text-slate-600' };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {s.label}
    </span>
  );
}
