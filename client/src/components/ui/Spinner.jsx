import { Loader2 } from 'lucide-react';

export const Spinner = ({ className = 'h-5 w-5' }) => (
  <Loader2 className={`animate-spin text-brand ${className}`} aria-hidden="true" />
);

export const PageSpinner = () => (
  <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Loading">
    <Spinner className="h-8 w-8" />
  </div>
);
