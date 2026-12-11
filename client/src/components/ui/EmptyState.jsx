export default function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-surface px-6 py-14 text-center">
      {Icon && <span className="mb-4 rounded-2xl bg-gradient-to-br from-brand-light to-seafoam-light p-4 text-link ring-1 ring-brand/10"><Icon className="h-8 w-8" aria-hidden="true" /></span>}
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-md text-sm text-slate-600">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
