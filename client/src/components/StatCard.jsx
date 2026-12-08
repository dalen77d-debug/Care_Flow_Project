export default function StatCard({ label, value, icon: Icon, tone = 'brand' }) {
  const tones = { brand: 'bg-brand-light text-brand', ok: 'bg-ok-light text-ok', warn: 'bg-warn-light text-warn', bad: 'bg-bad-light text-bad' };
  return (
    <div className="card flex items-center gap-4 p-4">
      <span className={`rounded-xl p-3 ${tones[tone]}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <div><p className="font-display text-2xl font-bold leading-none">{value ?? 0}</p><p className="mt-1 text-sm text-slate-600">{label}</p></div>
    </div>
  );
}
