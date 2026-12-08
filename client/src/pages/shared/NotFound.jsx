import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <p className="font-display text-7xl font-bold text-brand">404</p>
      <h1 className="mt-3 text-2xl font-bold">We can’t find that page</h1>
      <p className="mt-2 max-w-sm text-slate-600">The address may be mistyped, or the page has moved.</p>
      <Link to="/" className="btn-primary mt-6">Go to the home page</Link>
    </div>
  );
}
