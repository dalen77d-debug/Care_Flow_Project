import { Link } from 'react-router-dom';

// CareFlow brand mark: a seafoam heart with a clean medical pulse line.
export const LogoMark = ({ className = 'h-8 w-8' }) => (
  <svg
    viewBox="0 0 40 40"
    className={className}
    role="img"
    aria-label="CareFlow"
    focusable="false"
  >
    <rect width="40" height="40" rx="12" fill="#6D28D9" />
    <path
      d="M20 31.2 9.9 21.7C3.4 15.6 7.1 7.7 13.3 7.7c3 0 5.1 1.6 6.7 4 1.6-2.4 3.7-4 6.7-4 6.2 0 9.9 7.9 3.4 14L20 31.2Z"
      fill="#98E8DE"
    />
    <path
      d="M8.8 19.5h7l2.1-4.2 4.1 9 2.6-5h6.6"
      fill="none"
      stroke="#4B1D83"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default function Logo({ to = '/', light = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="CareFlow home">
      <LogoMark className="h-9 w-9 shrink-0" />
      <span className={`font-display text-xl font-bold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
        CareFlow
      </span>
    </Link>
  );
}
