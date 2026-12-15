import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import BrandMark from '../components/ui/BrandMark';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ErrorBanner from '../components/ui/ErrorBanner';
import StatusBanner from '../components/ui/StatusBanner';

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
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center">
            <BrandMark size="sm" />
          </Link>
          <Link to="/register" className="text-sm font-medium text-primary hover:underline">
            Create an account
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">Sign in</h1>
            <p className="mt-1 text-sm text-muted">Continue to your organization workspace.</p>
          </div>

          <div className="rounded-panel border border-line bg-surface p-6 shadow-card">
            {location.state?.registered && (
              <StatusBanner>
                Account created for {location.state.email}. Sign in to continue.
              </StatusBanner>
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
            <p className="mt-5 border-t border-line pt-4 text-center text-sm text-muted">
              New here?{' '}
              <Link to="/register" className="font-medium text-primary hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
