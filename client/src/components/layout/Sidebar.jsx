import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useOrganization } from '../../context/OrganizationContext';
import { usePermissions } from '../../hooks/usePermissions';
import OrgSwitcher from './OrgSwitcher';

export default function Sidebar() {
  const { capabilities } = useAuth();
  const { selectedId } = useOrganization();
  const { can } = usePermissions();

  const linkClass = ({ isActive }) =>
    `block rounded-control px-3 py-2 text-sm ${
      isActive ? 'bg-primary-tint font-medium text-primary' : 'text-secondary hover:bg-canvas'
    }`;

  return (
    <aside className="w-64 shrink-0 border-r border-line bg-surface px-4 py-6">
      <Link to="/organizations" className="mb-8 block">
        <span className="block text-xs font-semibold uppercase tracking-widest text-primary">
          FixFlow
        </span>
        <span className="mt-1 block font-display text-lg font-semibold text-ink">Workspace</span>
      </Link>

      <div className="mb-6">
        <OrgSwitcher />
      </div>

      <nav className="space-y-1" aria-label="Main navigation">
        <NavLink to="/organizations" className={linkClass} end>
          Organizations
        </NavLink>
        <NavLink to="/discover" className={linkClass}>
          Discover
        </NavLink>
        <NavLink to="/invitations/accept" className={linkClass}>
          Accept invitation
        </NavLink>
        <NavLink to="/technicians" className={linkClass}>
          Technician directory
        </NavLink>
        {capabilities?.technicianProfile && (
          <>
            <NavLink to="/technician/profile" className={linkClass}>
              Technician profile
            </NavLink>
            <NavLink to="/technician/issues" className={linkClass}>
              My assigned issues
            </NavLink>
          </>
        )}
        {capabilities?.isPlatformAdmin && (
          <NavLink to="/platform" className={linkClass}>
            Platform admin
          </NavLink>
        )}
        {selectedId && (
          <>
            <NavLink to={`/organizations/${selectedId}`} className={linkClass} end>
              Details
            </NavLink>
            <NavLink to={`/organizations/${selectedId}/issues`} className={linkClass}>
              Issues
            </NavLink>
            {can('viewRecycleBin') && (
              <NavLink to={`/organizations/${selectedId}/recycle-bin`} className={linkClass}>
                Recycle Bin
              </NavLink>
            )}
            <NavLink to={`/organizations/${selectedId}/members`} className={linkClass}>
              Members
            </NavLink>
            {can('manageJoining') && (
              <NavLink to={`/organizations/${selectedId}/settings`} className={linkClass}>
                Settings
              </NavLink>
            )}
          </>
        )}
      </nav>
    </aside>
  );
}
