import { useState } from 'react';
import { initials } from '../lib/format';

export default function Avatar({ name, src, className = 'h-10 w-10 text-sm' }) {
  const [failedSrc, setFailedSrc] = useState('');
  if (src && src !== failedSrc) {
    return <img src={src} alt="" onError={() => setFailedSrc(src)} className={`${className} rounded-full object-cover`} />;
  }
  return (
    <span className={`${className} inline-flex shrink-0 items-center justify-center rounded-full bg-brand-light font-semibold text-brand`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
