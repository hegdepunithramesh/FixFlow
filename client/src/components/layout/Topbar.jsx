import { useAuth } from '../../context/AuthContext';
import { useOrganization } from '../../context/OrganizationContext';
import Badge from '../ui/Badge';
import Button from '../ui/Button';

export default function Topbar({ onOpenNav }) {
  const { user, logout, logoutAll } = useAuth();
  const { organization, role } = useOrganization();

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        {onOpenNav && (
          <button
            type="button"
            aria-label="Open navigation"
            onClick={onOpenNav}
            className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-line bg-surface text-secondary hover:bg-canvas hover:text-ink lg:hidden"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.75"
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
        )}
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium text-ink">
            {organization ? organization.name : 'Organization workspace'}
          </span>
          {organization && role && <Badge tone="primary">{role}</Badge>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <span className="hidden max-w-[200px] truncate text-sm text-secondary sm:inline">
          {user?.email}
        </span>
        <Button variant="ghost" size="sm" onClick={logoutAll} className="hidden sm:inline-flex">
          Sign out everywhere
        </Button>
        <Button variant="secondary" size="sm" onClick={logout}>
          Log out
        </Button>
      </div>
    </header>
  );
}
