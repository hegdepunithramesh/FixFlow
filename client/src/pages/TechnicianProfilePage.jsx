import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as technicianApi from '../services/technicianApi';
import { TECHNICIAN_SPECIALIZATIONS, TECHNICIAN_AVAILABILITIES } from '../config/constants';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import ErrorBanner from '../components/ui/ErrorBanner';
import StatusBanner from '../components/ui/StatusBanner';

const EMPTY_FORM = {
  specializations: [],
  skills: '',
  experienceYears: '0',
  description: '',
  city: '',
  state: '',
  pinCode: '',
  serviceAreas: '',
  availability: 'AVAILABLE',
};

const STATUS_TONE = {
  PENDING_VERIFICATION: 'warning',
  VERIFIED: 'success',
  SUSPENDED: 'danger',
};

const STATUS_MESSAGE = {
  PENDING_VERIFICATION: 'Your profile is awaiting verification by a Platform Super Admin.',
  VERIFIED: 'Your profile is verified and visible in the technician directory when available.',
  SUSPENDED: 'Your profile is suspended and is not listed in the technician directory.',
};

function toForm(profile) {
  return {
    specializations: profile.specializations ?? [],
    skills: (profile.skills ?? []).join(', '),
    experienceYears: String(profile.experienceYears ?? 0),
    description: profile.description ?? '',
    city: profile.currentLocation?.city ?? '',
    state: profile.currentLocation?.state ?? '',
    pinCode: profile.currentLocation?.pinCode ?? '',
    serviceAreas: (profile.serviceAreas ?? []).join(', '),
    availability: profile.availability ?? 'AVAILABLE',
  };
}

function splitList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function TechnicianProfilePage() {
  const loadAction = useAsyncAction();
  const saveAction = useAsyncAction();
  const reverifyAction = useAsyncAction();
  const [profile, setProfile] = useState(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const load = useCallback(async () => {
    try {
      const result = await loadAction.run(() => technicianApi.getMyProfile());
      setProfile(result);
      setForm(toForm(result));
      setMissing(false);
    } catch (error) {
      if (error?.status === 404) {
        setMissing(true);
        setProfile(null);
        loadAction.reset();
      }
    }
  }, [loadAction]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleSpecialization(value) {
    setForm((current) => ({
      ...current,
      specializations: current.specializations.includes(value)
        ? current.specializations.filter((item) => item !== value)
        : [...current.specializations, value],
    }));
  }

  function validate() {
    if (form.specializations.length === 0) return 'Select at least one specialization.';
    if (form.description.trim().length < 10)
      return 'Describe your experience in at least 10 characters.';
    if (!form.city.trim() || !form.state.trim() || !form.pinCode.trim()) {
      return 'Complete your current location.';
    }
    if (splitList(form.serviceAreas).length === 0) return 'Enter at least one service area.';
    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const message = validate();
    if (message) {
      setFormError(message);
      return;
    }
    setFormError('');
    const payload = {
      specializations: form.specializations,
      skills: splitList(form.skills),
      experienceYears: Number(form.experienceYears),
      description: form.description.trim(),
      currentLocation: {
        city: form.city.trim(),
        state: form.state.trim(),
        pinCode: form.pinCode.trim(),
      },
      serviceAreas: splitList(form.serviceAreas),
      availability: form.availability,
    };
    try {
      const result = await saveAction.run(() =>
        missing ? technicianApi.createProfile(payload) : technicianApi.updateProfile(payload),
      );
      setProfile(result);
      setForm(toForm(result));
      setMissing(false);
      setEditing(false);
      setSuccess(
        missing ? 'Technician profile created. Verification is pending.' : 'Profile updated.',
      );
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleReverification() {
    try {
      const result = await reverifyAction.run(() => technicianApi.requestReverification());
      setProfile(result);
      setSuccess('Re-verification requested. Your profile is pending verification again.');
    } catch {
      // Error is displayed by the action state.
    }
  }

  if (loadAction.state === 'loading') return <Spinner label="Loading technician profile…" />;
  if (loadAction.error && !missing) {
    return <ErrorBanner error={loadAction.error} onRetry={load} />;
  }

  const showForm = missing || editing;

  return (
    <div>
      <PageHeader
        title="Technician profile"
        description="Your profile is global and separate from any organization membership."
        actions={
          <Link
            to="/technicians"
            className="rounded-control border border-line bg-surface px-3.5 py-2 text-sm font-medium text-secondary transition-colors hover:border-line-strong hover:bg-canvas hover:text-ink"
          >
            Technician directory
          </Link>
        }
      />

      <ErrorBanner error={saveAction.error} />
      <ErrorBanner error={reverifyAction.error} />
      <StatusBanner>{success}</StatusBanner>
      {formError && (
        <div
          role="alert"
          className="mb-4 rounded-panel border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          {formError}
        </div>
      )}

      {profile && !editing && (
        <section className="mb-6 rounded-panel border border-line bg-surface p-6 shadow-subtle">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[profile.verificationStatus] || 'neutral'}>
                {profile.verificationStatus}
              </Badge>
              <Badge tone={profile.availability === 'AVAILABLE' ? 'success' : 'neutral'}>
                {profile.availability}
              </Badge>
              <span className="text-sm font-medium text-ink">
                {profile.user?.name || 'Technician'}
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              Edit profile
            </Button>
          </div>

          <p className="mt-4 text-sm text-secondary">
            {STATUS_MESSAGE[profile.verificationStatus] || ''}
          </p>

          {profile.verificationStatus === 'SUSPENDED' && (
            <div className="mt-4 rounded-control border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger">
              <p>Suspension reason: {profile.suspensionReason || 'Not provided'}</p>
              <div className="mt-3">
                <Button
                  size="sm"
                  disabled={reverifyAction.state === 'loading'}
                  onClick={handleReverification}
                >
                  {reverifyAction.state === 'loading' ? 'Submitting…' : 'Request re-verification'}
                </Button>
              </div>
            </div>
          )}

          <dl className="mt-5 grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted">
                Specializations
              </dt>
              <dd className="mt-0.5 text-ink">
                {(profile.specializations ?? []).join(', ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted">Skills</dt>
              <dd className="mt-0.5 text-secondary">{(profile.skills ?? []).join(', ') || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted">
                Experience
              </dt>
              <dd className="mt-0.5 text-secondary">{profile.experienceYears} years</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted">Location</dt>
              <dd className="mt-0.5 text-secondary">
                {[profile.currentLocation?.city, profile.currentLocation?.state]
                  .filter(Boolean)
                  .join(', ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted">
                Service areas
              </dt>
              <dd className="mt-0.5 text-secondary">
                {(profile.serviceAreas ?? []).join(', ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted">
                Verified at
              </dt>
              <dd className="mt-0.5 text-secondary">
                {profile.verifiedAt ? new Date(profile.verifiedAt).toLocaleDateString() : '—'}
              </dd>
            </div>
          </dl>
          <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-secondary">
            {profile.description}
          </p>
        </section>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="overflow-hidden rounded-panel border border-line bg-surface shadow-subtle"
        >
          <section className="border-b border-line px-6 py-5">
            <h2 className="font-display text-sm font-semibold text-ink">Expertise</h2>
            <fieldset className="mt-4">
              <legend className="mb-2 text-sm font-medium text-secondary">Specializations</legend>
              <div className="flex flex-wrap gap-2.5">
                {TECHNICIAN_SPECIALIZATIONS.map((value) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-1.5 rounded-control border border-line bg-canvas px-2.5 py-1.5 text-sm text-secondary hover:border-line-strong"
                  >
                    <input
                      type="checkbox"
                      checked={form.specializations.includes(value)}
                      onChange={() => toggleSpecialization(value)}
                    />
                    {value}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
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
            </div>
          </section>
          <section className="border-b border-line px-6 py-5">
            <h2 className="font-display text-sm font-semibold text-ink">
              Location and availability
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input
                label="City"
                value={form.city}
                onChange={(event) => setField('city', event.target.value)}
              />
              <Input
                label="State"
                value={form.state}
                onChange={(event) => setField('state', event.target.value)}
              />
              <Input
                label="PIN code"
                value={form.pinCode}
                onChange={(event) => setField('pinCode', event.target.value)}
              />
              <Select
                label="Availability"
                value={form.availability}
                onChange={(event) => setField('availability', event.target.value)}
              >
                {TECHNICIAN_AVAILABILITIES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
              <Input
                label="Service areas (comma separated)"
                value={form.serviceAreas}
                onChange={(event) => setField('serviceAreas', event.target.value)}
                className="sm:col-span-2"
              />
            </div>
            <p className="mt-3 text-xs text-muted">
              Verification status is managed only by Platform Super Admins.
            </p>
          </section>
          <div className="flex items-center justify-end gap-2 bg-canvas px-6 py-4">
            {editing && (
              <Button variant="secondary" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
            <Button type="submit" disabled={saveAction.state === 'loading'}>
              {saveAction.state === 'loading'
                ? 'Saving…'
                : missing
                  ? 'Create profile'
                  : 'Save changes'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
