import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as organizationApi from '../services/organizationApi';
import {
  ORGANIZATION_TYPES,
  ORGANIZATION_VISIBILITIES,
  TECHNICIAN_SPECIALIZATIONS,
} from '../config/constants';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Badge from '../components/ui/Badge';
import ErrorBanner from '../components/ui/ErrorBanner';
import Spinner from '../components/ui/Spinner';

const PATHS = [
  { id: 'OWNER', label: 'Owner', hint: 'Create a new organization' },
  { id: 'ADMIN', label: 'Admin', hint: 'Request access to an organization' },
  { id: 'REPORTER', label: 'Reporter', hint: 'Join an organization' },
  { id: 'TECHNICIAN', label: 'Technician', hint: 'Create a technician profile' },
];

const INITIAL = {
  name: '',
  email: '',
  password: '',
  orgName: '',
  orgType: 'other',
  address: '',
  city: '',
  state: '',
  pinCode: '',
  visibility: 'PRIVATE',
  organizationId: '',
  manualOrgId: '',
  reason: '',
  joinCode: '',
  specializations: [],
  skills: '',
  experienceYears: '0',
  description: '',
  serviceAreas: '',
};

function Section({ title, description, children }) {
  return (
    <section className="border-b border-line px-6 py-5 last:border-b-0">
      <h2 className="font-display text-sm font-semibold text-ink">{title}</h2>
      {description && <p className="mt-1 text-xs text-muted">{description}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const action = useAsyncAction();
  const discoverAction = useAsyncAction();
  const [path, setPath] = useState('REPORTER');
  const [form, setForm] = useState(INITIAL);
  const [formError, setFormError] = useState('');
  const [search, setSearch] = useState('');
  const [organizations, setOrganizations] = useState([]);

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const loadOrganizations = async (query = '') => {
    try {
      const result = await discoverAction.run(() =>
        organizationApi.discover({ q: query || undefined, page: 1, limit: 50 }),
      );
      setOrganizations(result.items);
    } catch {
      // Error is displayed by the discovery action state.
    }
  };

  useEffect(() => {
    if (path === 'REPORTER' || path === 'ADMIN') loadOrganizations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  const selectedOrganization = organizations.find((org) => org.id === form.organizationId);
  const effectiveOrgId =
    path === 'ADMIN' && form.manualOrgId.trim() ? form.manualOrgId.trim() : form.organizationId;
  const needsJoinCode =
    path === 'REPORTER' && Boolean(selectedOrganization?.joining?.requireJoinCode);
  const joiningClosed =
    path === 'REPORTER' &&
    Boolean(selectedOrganization) &&
    !selectedOrganization.joining?.directJoiningEnabled;

  function validate() {
    if (form.name.trim().length < 2) return 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return 'Enter a valid email address.';
    if (form.password.length < 8) return 'Password must be at least 8 characters.';
    if (path === 'OWNER') {
      if (form.orgName.trim().length < 2) return 'Enter an organization name.';
      if (!form.address.trim() || !form.city.trim() || !form.state.trim() || !form.pinCode.trim()) {
        return 'Complete the organization address fields.';
      }
    }
    if ((path === 'REPORTER' || path === 'ADMIN') && !effectiveOrgId) {
      return 'Select an organization to continue.';
    }
    if (joiningClosed) return 'This organization is not accepting direct joins.';
    if (needsJoinCode && !form.joinCode.trim()) return 'Enter the join code for this organization.';
    if (path === 'TECHNICIAN') {
      if (form.specializations.length === 0) return 'Select at least one specialization.';
      if (form.description.trim().length < 10)
        return 'Describe your experience in at least 10 characters.';
      if (!form.city.trim() || !form.state.trim() || !form.pinCode.trim()) {
        return 'Complete your current location.';
      }
      if (!form.serviceAreas.trim()) return 'Enter at least one service area.';
    }
    return '';
  }

  function buildPayload() {
    const base = {
      onboardingPath: path,
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
    };
    if (path === 'OWNER') {
      return {
        ...base,
        organization: {
          name: form.orgName.trim(),
          type: form.orgType,
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          pinCode: form.pinCode.trim(),
          visibility: form.visibility,
        },
      };
    }
    if (path === 'ADMIN')
      return { ...base, organizationId: effectiveOrgId, reason: form.reason.trim() };
    if (path === 'REPORTER') {
      return {
        ...base,
        organizationId: effectiveOrgId,
        ...(form.joinCode.trim() ? { joinCode: form.joinCode.trim() } : {}),
      };
    }
    return {
      ...base,
      specializations: form.specializations,
      skills: form.skills
        .split(',')
        .map((skill) => skill.trim())
        .filter(Boolean),
      experienceYears: Number(form.experienceYears),
      description: form.description.trim(),
      currentLocation: {
        city: form.city.trim(),
        state: form.state.trim(),
        pinCode: form.pinCode.trim(),
      },
      serviceAreas: form.serviceAreas
        .split(',')
        .map((area) => area.trim())
        .filter(Boolean),
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const message = validate();
    if (message) {
      setFormError(message);
      return;
    }
    setFormError('');
    try {
      await action.run(() => register(buildPayload()));
      navigate('/login', { replace: true, state: { registered: true, email: form.email.trim() } });
    } catch {
      // Error is displayed by the action state.
    }
  }

  function toggleSpecialization(value) {
    setForm((current) => ({
      ...current,
      specializations: current.specializations.includes(value)
        ? current.specializations.filter((item) => item !== value)
        : [...current.specializations, value],
    }));
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-12">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">FixFlow</p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-ink">Create your account</h1>
      <p className="mt-1 text-sm text-muted">
        Choose how you want to join. Your account is created after registration; sign in to
        continue.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PATHS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => {
              setPath(option.id);
              setFormError('');
              action.reset();
            }}
            aria-pressed={path === option.id}
            className={`rounded-control border px-3 py-2 text-left text-sm transition-colors ${
              path === option.id
                ? 'border-primary bg-primary-tint text-primary'
                : 'border-line bg-surface text-secondary hover:bg-canvas'
            }`}
          >
            <span className="block font-medium">{option.label}</span>
            <span className="mt-0.5 block text-xs text-muted">{option.hint}</span>
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 overflow-hidden rounded-panel border border-line bg-surface"
      >
        <ErrorBanner error={action.error} />
        {formError && (
          <div
            role="alert"
            className="mx-6 mt-4 rounded-control border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger"
          >
            {formError}
          </div>
        )}

        <Section title="Your details">
          <Input
            label="Full name"
            value={form.name}
            onChange={(event) => setField('name', event.target.value)}
            autoComplete="name"
            required
          />
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(event) => setField('email', event.target.value)}
            autoComplete="email"
            required
          />
          <Input
            label="Password"
            type="password"
            value={form.password}
            onChange={(event) => setField('password', event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            className="sm:col-span-2"
          />
        </Section>

        {path === 'OWNER' && (
          <Section title="Organization" description="You will be the Owner of this workspace.">
            <Input
              label="Organization name"
              value={form.orgName}
              onChange={(event) => setField('orgName', event.target.value)}
              required
            />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-secondary">
                Organization type
              </span>
              <select
                aria-label="Organization type"
                value={form.orgType}
                onChange={(event) => setField('orgType', event.target.value)}
                className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                {ORGANIZATION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Address"
              value={form.address}
              onChange={(event) => setField('address', event.target.value)}
              className="sm:col-span-2"
              required
            />
            <Input
              label="City"
              value={form.city}
              onChange={(event) => setField('city', event.target.value)}
              required
            />
            <Input
              label="State"
              value={form.state}
              onChange={(event) => setField('state', event.target.value)}
              required
            />
            <Input
              label="PIN code"
              value={form.pinCode}
              onChange={(event) => setField('pinCode', event.target.value)}
              required
            />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-secondary">Visibility</span>
              <select
                aria-label="Visibility"
                value={form.visibility}
                onChange={(event) => setField('visibility', event.target.value)}
                className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                {ORGANIZATION_VISIBILITIES.map((visibility) => (
                  <option key={visibility} value={visibility}>
                    {visibility}
                  </option>
                ))}
              </select>
            </label>
          </Section>
        )}

        {(path === 'REPORTER' || path === 'ADMIN') && (
          <Section
            title="Organization"
            description="Only discoverable PUBLIC organizations are listed. Private organizations can be joined through an invitation or a shared join code."
          >
            <div className="sm:col-span-2 flex flex-wrap items-end gap-2">
              <Input
                label="Search organizations"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, city or state"
              />
              <Button
                variant="secondary"
                onClick={() => loadOrganizations(search)}
                disabled={discoverAction.state === 'loading'}
              >
                {discoverAction.state === 'loading' ? 'Searching…' : 'Search'}
              </Button>
            </div>
            <ErrorBanner error={discoverAction.error} />
            {discoverAction.state === 'loading' && organizations.length === 0 && (
              <div className="sm:col-span-2">
                <Spinner label="Finding organizations…" />
              </div>
            )}
            <div className="sm:col-span-2 max-h-64 space-y-2 overflow-y-auto rounded-control border border-line p-2">
              {organizations.map((org) => (
                <label
                  key={org.id}
                  className={`flex cursor-pointer items-start justify-between gap-3 rounded-control border px-3 py-2 text-sm ${
                    form.organizationId === org.id
                      ? 'border-primary bg-primary-tint'
                      : 'border-line'
                  }`}
                >
                  <span className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="organization"
                      value={org.id}
                      checked={form.organizationId === org.id}
                      onChange={() => setField('organizationId', org.id)}
                      className="mt-1"
                    />
                    <span>
                      <span className="block font-medium text-ink">{org.name}</span>
                      <span className="block text-xs text-muted">
                        {[org.type, org.city, org.state].filter(Boolean).join(' · ')}
                      </span>
                      {org.description && (
                        <span className="mt-1 block text-xs text-secondary">{org.description}</span>
                      )}
                    </span>
                  </span>
                  <Badge
                    tone={
                      !org.joining?.directJoiningEnabled
                        ? 'neutral'
                        : org.joining?.requireJoinCode
                          ? 'warning'
                          : 'success'
                    }
                  >
                    {!org.joining?.directJoiningEnabled
                      ? 'Joining closed'
                      : org.joining?.requireJoinCode
                        ? 'Join code required'
                        : 'Open to join'}
                  </Badge>
                </label>
              ))}
              {organizations.length === 0 && discoverAction.state !== 'loading' && (
                <p className="px-2 py-3 text-sm text-muted">No discoverable organizations found.</p>
              )}
            </div>

            {path === 'ADMIN' && (
              <>
                <Input
                  label="Organization ID (optional, for a private organization)"
                  value={form.manualOrgId}
                  onChange={(event) => setField('manualOrgId', event.target.value)}
                  className="sm:col-span-2"
                  placeholder="Ask the Owner for the organization ID"
                />
                <Textarea
                  label="Reason for requesting access"
                  value={form.reason}
                  onChange={(event) => setField('reason', event.target.value)}
                  rows={3}
                  className="sm:col-span-2"
                />
                <p className="text-xs text-muted sm:col-span-2">
                  Admin access requires Owner approval. Your account will not have organization
                  access until an Owner approves the request.
                </p>
              </>
            )}

            {needsJoinCode && (
              <Input
                label="Join code"
                value={form.joinCode}
                onChange={(event) => setField('joinCode', event.target.value)}
                className="sm:col-span-2"
                placeholder="Enter the code shared by the organization"
              />
            )}
            {joiningClosed && (
              <p className="text-xs text-warning sm:col-span-2">
                This organization has direct joining disabled. Ask an Owner for an invitation.
              </p>
            )}
          </Section>
        )}

        {path === 'TECHNICIAN' && (
          <>
            <Section title="Expertise" description="Your profile starts as Pending Verification.">
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-sm font-medium text-secondary">Specializations</legend>
                <div className="flex flex-wrap gap-2">
                  {TECHNICIAN_SPECIALIZATIONS.map((specialization) => (
                    <label
                      key={specialization}
                      className="flex items-center gap-1.5 text-sm text-secondary"
                    >
                      <input
                        type="checkbox"
                        checked={form.specializations.includes(specialization)}
                        onChange={() => toggleSpecialization(specialization)}
                      />
                      {specialization}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Input
                label="Skills (comma separated)"
                value={form.skills}
                onChange={(event) => setField('skills', event.target.value)}
              />
              <Input
                label="Years of experience"
                type="number"
                min="0"
                max="70"
                value={form.experienceYears}
                onChange={(event) => setField('experienceYears', event.target.value)}
              />
              <Textarea
                label="Description"
                rows={3}
                value={form.description}
                onChange={(event) => setField('description', event.target.value)}
                className="sm:col-span-2"
              />
            </Section>
            <Section title="Location and service areas">
              <Input
                label="City"
                value={form.city}
                onChange={(event) => setField('city', event.target.value)}
                required
              />
              <Input
                label="State"
                value={form.state}
                onChange={(event) => setField('state', event.target.value)}
                required
              />
              <Input
                label="PIN code"
                value={form.pinCode}
                onChange={(event) => setField('pinCode', event.target.value)}
                required
              />
              <Input
                label="Service areas (comma separated)"
                value={form.serviceAreas}
                onChange={(event) => setField('serviceAreas', event.target.value)}
                className="sm:col-span-2"
                required
              />
              <p className="text-xs text-muted sm:col-span-2">
                A Platform Super Admin must verify your profile before you appear in the technician
                directory.
              </p>
            </Section>
          </>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-line bg-canvas px-6 py-4">
          <p className="text-xs text-muted">Registration does not sign you in.</p>
          <Button type="submit" disabled={action.state === 'loading'}>
            {action.state === 'loading' ? 'Creating…' : 'Create account'}
          </Button>
        </div>
      </form>

      <p className="mt-4 text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
