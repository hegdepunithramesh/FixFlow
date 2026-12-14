import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as technicianApi from '../services/technicianApi';
import { TECHNICIAN_SPECIALIZATIONS, TECHNICIAN_AVAILABILITIES } from '../config/constants';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import ErrorBanner from '../components/ui/ErrorBanner';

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
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Technician profile</h1>
          <p className="mt-1 text-sm text-muted">
            Your profile is global and separate from any organization membership.
          </p>
        </div>
        <Link
          to="/technicians"
          className="rounded-control border border-line px-3 py-2 text-sm text-secondary hover:bg-canvas"
        >
          Technician directory
        </Link>
      </div>

      <ErrorBanner error={saveAction.error} />
      <ErrorBanner error={reverifyAction.error} />
      {success && (
        <div
          role="status"
          className="mb-4 rounded-control border border-success/20 bg-success/5 px-3 py-2 text-sm text-success"
        >
          {success}
        </div>
      )}
      {formError && (
        <div
          role="alert"
          className="mb-4 rounded-control border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger"
        >
          {formError}
        </div>
      )}

      {profile && !editing && (
        <section className="mb-6 rounded-panel border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[profile.verificationStatus] || 'neutral'}>
              {profile.verificationStatus}
            </Badge>
            <Badge tone={profile.availability === 'AVAILABLE' ? 'success' : 'neutral'}>
              {profile.availability}
            </Badge>
            <span className="text-sm text-secondary">{profile.user?.name || 'Technician'}</span>
          </div>
          <p className="mt-3 text-sm text-secondary">
            {STATUS_MESSAGE[profile.verificationStatus] || ''}
          </p>
          {profile.verificationStatus === 'SUSPENDED' && (
            <div className="mt-3 rounded-control border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
              <p>Suspension reason: {profile.suspensionReason || 'Not provided'}</p>
              <div className="mt-3">
                <Button
                  disabled={reverifyAction.state === 'loading'}
                  onClick={handleReverification}
                >
                  {reverifyAction.state === 'loading' ? 'Submitting…' : 'Request re-verification'}
                </Button>
              </div>
            </div>
          )}
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Specializations</dt>
              <dd className="text-secondary">
                {(profile.specializations ?? []).join(', ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Skills</dt>
              <dd className="text-secondary">{(profile.skills ?? []).join(', ') || '—'}</dd>
            </div>
            <div>
              <dt className="text-muted">Experience</dt>
              <dd className="text-secondary">{profile.experienceYears} years</dd>
            </div>
            <div>
              <dt className="text-muted">Location</dt>
              <dd className="text-secondary">
                {[profile.currentLocation?.city, profile.currentLocation?.state]
                  .filter(Boolean)
                  .join(', ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Service areas</dt>
              <dd className="text-secondary">{(profile.serviceAreas ?? []).join(', ') || '—'}</dd>
            </div>
            <div>
              <dt className="text-muted">Verified at</dt>
              <dd className="text-secondary">
                {profile.verifiedAt ? new Date(profile.verifiedAt).toLocaleDateString() : '—'}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-secondary">{profile.description}</p>
          <div className="mt-4">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit profile
            </Button>
          </div>
        </section>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="overflow-hidden rounded-panel border border-line bg-surface"
        >
          <section className="border-b border-line px-6 py-5">
            <h2 className="font-display text-sm font-semibold text-ink">Expertise</h2>
            <fieldset className="mt-4">
              <legend className="mb-2 text-sm font-medium text-secondary">Specializations</legend>
              <div className="flex flex-wrap gap-3">
                {TECHNICIAN_SPECIALIZATIONS.map((value) => (
                  <label key={value} className="flex items-center gap-1.5 text-sm text-secondary">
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
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-secondary">Availability</span>
                <select
                  aria-label="Availability"
                  value={form.availability}
                  onChange={(event) => setField('availability', event.target.value)}
                  className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
                >
                  {TECHNICIAN_AVAILABILITIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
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
