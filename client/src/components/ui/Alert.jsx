import { AlertCircle, CheckCircle2 } from 'lucide-react';

export default function Alert({ type = 'error', title, children, details }) {
  if (!title && !children) return null;
  const ok = type === 'success';
  const Icon = ok ? CheckCircle2 : AlertCircle;
  return (
    <div role={ok ? 'status' : 'alert'} className={`flex gap-3 rounded-xl p-3.5 text-sm ${ok ? 'bg-ok-light text-ok' : 'bg-bad-light text-bad'}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {children && <p>{children}</p>}
        {details?.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-4">{details.map((d) => <li key={d}>{d}</li>)}</ul>}
      </div>
    </div>
  );
}
