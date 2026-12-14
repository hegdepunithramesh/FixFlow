import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/** UI guard only; every /api/platform request is still authorized by the backend. */
export default function PlatformAdminRoute({ children }) {
  const { capabilities } = useAuth();

  if (!capabilities?.isPlatformAdmin) {
    return (
      <div className="rounded-panel border border-line bg-surface p-6">
        <h1 className="font-display text-lg font-semibold text-ink">
          Platform Super Admin access required
        </h1>
        <p className="mt-2 text-sm text-secondary">
          Your account does not have active Platform Super Admin privileges.
        </p>
        <div className="mt-4">
          <Link to="/organizations" className="text-sm text-primary hover:underline">
            Back to organizations
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
