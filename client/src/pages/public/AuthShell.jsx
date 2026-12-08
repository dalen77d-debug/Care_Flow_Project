import Logo from '../../components/ui/Logo';

export default function AuthShell({ title, subtitle, children, wide = false }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-brand-light/60 to-surface px-4 py-10">
      <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="mb-6 flex justify-center"><Logo /></div>
        <div className="card p-6 sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
