import { ChevronLeft, ChevronRight } from 'lucide-react';
import { parseYMD, fmtDate, REASON_TEXT, DAY_SHORT } from '../../lib/format';

// Month-style grid of the days the API returned (GET /schedules/:id/availability).
export default function AvailabilityCalendar({ days, value, onPick, onPrev, onNext, canPrev }) {
  if (!days.length) return null;
  const lead = parseYMD(days[0].date).getDay();
  const first = fmtDate(days[0].date, { day: 'numeric', month: 'short' });
  const last = fmtDate(days[days.length - 1].date, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold">{first} to {last}</p>
        <div className="flex gap-1">
          <button type="button" className="btn-secondary !px-2.5 !py-1.5" onClick={onPrev} disabled={!canPrev} aria-label="Earlier dates"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" className="btn-secondary !px-2.5 !py-1.5" onClick={onNext} aria-label="Later dates"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center sm:gap-2" role="group" aria-label="Choose a date">
        {DAY_SHORT.map((d) => <div key={d} className="pb-1 text-xs font-medium text-slate-500">{d}</div>)}
        {Array.from({ length: lead }).map((_, i) => <div key={`b${i}`} />)}
        {days.map((d) => {
          const free = d.open && d.freeSlots > 0;
          const selected = value === d.date;
          return (
            <button
              key={d.date}
              type="button"
              disabled={!free}
              onClick={() => onPick(d.date)}
              aria-pressed={selected}
              title={free ? `${d.freeSlots} free times` : REASON_TEXT[d.reason] || (d.open ? 'Fully booked' : 'Unavailable')}
              aria-label={`${fmtDate(d.date)}, ${free ? `${d.freeSlots} free times` : d.open ? 'fully booked' : REASON_TEXT[d.reason] || 'unavailable'}`}
              className={`flex aspect-square flex-col items-center justify-center rounded-xl border text-sm transition-colors sm:aspect-[5/4] ${
                selected ? 'border-brand bg-brand text-white' : free ? 'border-brand-mid bg-white hover:bg-brand-light' : 'cursor-not-allowed border-transparent bg-surface text-slate-400'
              }`}
            >
              <span className="font-semibold">{parseYMD(d.date).getDate()}</span>
              <span className={`text-[10px] leading-tight ${selected ? 'text-white/90' : free ? 'text-ok' : ''}`}>{free ? `${d.freeSlots} free` : d.open ? 'Full' : ''}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
