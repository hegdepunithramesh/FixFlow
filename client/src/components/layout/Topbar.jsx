import { useAuth } from '../../context/AuthContext';
import Button from '../ui/Button';

export default function Topbar() {
  const { user, logout, logoutAll } = useAuth();

  return (
    <header className="flex h-16 items-center justify-between border-b border-line bg-surface px-6">
      <div className="text-sm text-muted">Organization workspace</div>
      <div className="flex items-center gap-4">
        <span className="text-sm text-secondary">{user?.email}</span>
        <Button variant="ghost" onClick={logoutAll}>
          Sign out everywhere
        </Button>
        <Button variant="secondary" onClick={logout}>
          Log out
        </Button>
      </div>
    </header>
  );
}
