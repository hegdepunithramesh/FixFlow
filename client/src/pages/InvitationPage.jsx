import { useState } from 'react';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as invitationApi from '../services/invitationApi';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ErrorBanner from '../components/ui/ErrorBanner';
import StatusBanner from '../components/ui/StatusBanner';

export default function InvitationPage() {
  const acceptAction = useAsyncAction();
  const rejectAction = useAsyncAction();
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');

  async function handleAccept(event) {
    event.preventDefault();
    setMessage('');
    try {
      const result = await acceptAction.run(() => invitationApi.accept(token.trim()));
      setMessage(
        `Joined ${result.organizationId || 'the organization'} as ${result.membership?.role}.`,
      );
      setToken('');
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleReject() {
    setMessage('');
    try {
      await rejectAction.run(() => invitationApi.reject(token.trim()));
      setMessage('Invitation rejected.');
      setToken('');
    } catch {
      // Error is displayed by the action state.
    }
  }

  const busy = acceptAction.state === 'loading' || rejectAction.state === 'loading';

  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader
        title="Organization invitation"
        description="Enter the invitation token from your email. The signed-in email must match the invitation."
        backTo="/organizations"
        backLabel="Back to organizations"
      />

      <div className="rounded-panel border border-line bg-surface p-6 shadow-subtle">
        <ErrorBanner error={acceptAction.error} />
        <ErrorBanner error={rejectAction.error} />
        <StatusBanner>{message}</StatusBanner>
        <form onSubmit={handleAccept} className="space-y-4">
          <Input
            label="Invitation token"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="Paste the token from your invitation email"
            autoComplete="off"
            required
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !token.trim()}>
              {acceptAction.state === 'loading' ? 'Accepting…' : 'Accept invitation'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={busy || !token.trim()}
              onClick={handleReject}
            >
              {rejectAction.state === 'loading' ? 'Rejecting…' : 'Reject invitation'}
            </Button>
          </div>
        </form>
        <p className="mt-4 border-t border-line pt-4 text-xs text-muted">
          Invitations expire after seven days. Invalid, expired, revoked and email-mismatched
          invitations are rejected by the server.
        </p>
      </div>
    </div>
  );
}
