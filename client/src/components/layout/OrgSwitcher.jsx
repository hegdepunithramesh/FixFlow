import { useNavigate } from 'react-router-dom';
import { useOrganization } from '../../context/OrganizationContext';

export default function OrgSwitcher() {
  const navigate = useNavigate();
  const { organizations, memberships, selectedId, selectOrganization, clearOrganizationData } =
    useOrganization();

  const roleByOrganization = new Map(
    memberships.map((membership) => [String(membership.organizationId), membership.role]),
  );

  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted">
        Organization
      </span>
      <select
        aria-label="Organization switcher"
        value={selectedId || ''}
        onChange={(event) => {
          const id = event.target.value;
          if (!id) {
            clearOrganizationData();
            navigate('/organizations');
            return;
          }
          selectOrganization(id);
          navigate(`/organizations/${id}`);
        }}
        className="w-full rounded-control border border-line bg-surface px-2 py-2 text-sm text-ink"
      >
        <option value="">Select an organization</option>
        {organizations.map((organization) => (
          <option key={organization.id} value={organization.id}>
            {organization.name}
            {roleByOrganization.has(String(organization.id))
              ? ` · ${roleByOrganization.get(String(organization.id))}`
              : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
