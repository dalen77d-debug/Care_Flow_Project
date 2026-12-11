import { Link } from 'react-router-dom';

export const LogoMark = ({ className = 'h-8 w-8' }) => (
  <svg
    viewBox="0 0 48 48"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <rect x=".75" y=".75" width="46.5" height="46.5" rx="15" fill="var(--color-sidebar)" />
    <rect x=".75" y=".75" width="46.5" height="46.5" rx="15" fill="none" stroke="var(--color-primary)" strokeOpacity=".65" strokeWidth="1.5" />
    <path
      d="M24 38.1 10.1 25.3C1.5 17.4 6.2 8 14.3 8c4.1 0 7.3 2.4 9.7 5.7 2.4-3.3 5.6-5.7 9.7-5.7 8.1 0 12.8 9.4 4.2 17.3L24 38.1Z"
      fill="none"
      stroke="white"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7.5 23.8h9l3-5.8 5.1 11 3.2-6h12.7"
      fill="none"
      stroke="var(--color-secondary)"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default function Logo({ to = '/', light = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="CareFlow home">
      <LogoMark className="h-10 w-10 shrink-0 drop-shadow-sm" />
      <span className={`logo-wordmark font-display text-[1.35rem] font-bold leading-none tracking-[-0.035em] ${light ? 'logo-wordmark-light text-white' : 'text-ink'}`}>
        Care<span className="logo-wordmark-flow">Flow</span>
      </span>
    </Link>
  );
}
