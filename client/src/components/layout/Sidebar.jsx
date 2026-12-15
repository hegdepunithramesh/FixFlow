import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useOrganization } from '../../context/OrganizationContext';
import { usePermissions } from '../../hooks/usePermissions';
import BrandMark from '../ui/BrandMark';
import OrgSwitcher from './OrgSwitcher';

function NavSection({ title, children }) {
  return (
    <div className="pt-5 first:pt-0">
      <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
        {title}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export default function Sidebar({ mobileOpen = false, onClose }) {
  const { capabilities } = useAuth();
  const { selectedId } = useOrganization();
  const { can } = usePermissions();

  const linkClass = ({ isActive }) =>
    `flex items-center justify-between rounded-control px-3 py-2 text-sm transition-colors ${
      isActive
        ? 'bg-primary-tint font-medium text-primary'
        : 'text-secondary hover:bg-canvas hover:text-ink'
    }`;

  const handleLinkClick = () => {
    if (onClose) onClose();
  };

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
        <Link to="/organizations" onClick={handleLinkClick} className="flex items-center">
          <BrandMark size="sm" />
        </Link>
        {onClose && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-control text-muted hover:bg-canvas hover:text-ink lg:hidden"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        )}
      </div>

      <div className="border-b border-line px-4 py-4">
        <OrgSwitcher />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        <NavSection title="Workspace">
          <NavLink to="/organizations" className={linkClass} end onClick={handleLinkClick}>
            Organizations
          </NavLink>
          <NavLink to="/discover" className={linkClass} onClick={handleLinkClick}>
            Discover
          </NavLink>
          <NavLink to="/invitations/accept" className={linkClass} onClick={handleLinkClick}>
            Accept invitation
          </NavLink>
          <NavLink to="/technicians" className={linkClass} onClick={handleLinkClick}>
            Technician directory
          </NavLink>
        </NavSection>

        {selectedId && (
          <NavSection title="Organization">
            <NavLink
              to={`/organizations/${selectedId}`}
              className={linkClass}
              end
              onClick={handleLinkClick}
            >
              Details
            </NavLink>
            <NavLink
              to={`/organizations/${selectedId}/issues`}
              className={linkClass}
              onClick={handleLinkClick}
            >
              Issues
            </NavLink>
            {can('viewRecycleBin') && (
              <NavLink
                to={`/organizations/${selectedId}/recycle-bin`}
                className={linkClass}
                onClick={handleLinkClick}
              >
                Recycle Bin
              </NavLink>
            )}
            <NavLink
              to={`/organizations/${selectedId}/members`}
              className={linkClass}
              onClick={handleLinkClick}
            >
              Members
            </NavLink>
            {can('manageJoining') && (
              <NavLink
                to={`/organizations/${selectedId}/settings`}
                className={linkClass}
                onClick={handleLinkClick}
              >
                Settings
              </NavLink>
            )}
          </NavSection>
        )}

        {capabilities?.technicianProfile && (
          <NavSection title="Technician">
            <NavLink to="/technician/profile" className={linkClass} onClick={handleLinkClick}>
              Technician profile
            </NavLink>
            <NavLink to="/technician/issues" className={linkClass} onClick={handleLinkClick}>
              My assigned issues
            </NavLink>
          </NavSection>
        )}

        {capabilities?.isPlatformAdmin && (
          <NavSection title="Administration">
            <NavLink to="/platform" className={linkClass} onClick={handleLinkClick}>
              Platform admin
            </NavLink>
          </NavSection>
        )}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-line bg-surface shadow-card">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
