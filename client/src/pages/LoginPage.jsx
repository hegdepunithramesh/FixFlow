import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ErrorBanner from '../components/ui/ErrorBanner';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const action = useAsyncAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const from = location.state?.from || '/organizations';

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await action.run(() => login({ email, password }));
      navigate(from, { replace: true });
    } catch {
      // Error is displayed by the action state.
    }
  }

  return (
    <div className="mx-auto max-w-md px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">FixFlow</p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-ink">Sign in</h1>
      <p className="mt-1 text-sm text-muted">Continue to your organization workspace.</p>

      <div className="mt-8 rounded-panel border border-line bg-surface p-6">
        {location.state?.registered && (
          <div
            role="status"
            className="mb-4 rounded-control border border-success/20 bg-success/5 px-3 py-2 text-sm text-success"
          >
            Account created for {location.state.email}. Sign in to continue.
          </div>
        )}
        <ErrorBanner error={action.error} />
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <Button type="submit" className="w-full" disabled={action.state === 'loading'}>
            {action.state === 'loading' ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          New here?{' '}
          <Link to="/register" className="text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
