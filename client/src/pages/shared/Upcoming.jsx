import { useLocation } from 'react-router-dom';
import { Hammer } from 'lucide-react';
import EmptyState from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';

// Temporary landing for dashboard routes whose screens are built in the next frontend steps.
export default function Upcoming() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  return (
    <EmptyState icon={Hammer} title="This screen is not built yet">
      Signed in as {user.name}. The page at <code className="rounded bg-white px-1.5 py-0.5 text-xs">{pathname}</code> arrives in the next frontend step. Its API is already live.
    </EmptyState>
  );
}
