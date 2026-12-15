import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import BrandMark from '../components/ui/BrandMark';
import Badge from '../components/ui/Badge';

const CAPABILITIES = [
  {
    title: 'Multi-organization workspaces',
    description:
      'Run separate workspaces for colleges, residential communities, or workplaces with public discovery, join codes, or private email invitations.',
  },
  {
    title: 'Role-based access control',
    description:
      'Enforce clear boundaries across Owners, Admins, Reporters, Technicians, and Platform Super Admins.',
  },
  {
    title: 'Verified technician directory',
    description:
      'Browse platform-verified specialists filtered by specialization, skills, service area, and current availability.',
  },
  {
    title: 'Structured issue lifecycle',
    description:
      'Track every request from OPEN and ACKNOWLEDGED through IN_PROGRESS, ON_HOLD, RESOLVED, and CLOSED with transition rules.',
  },
  {
    title: 'Discussion & activity timeline',
    description:
      'Keep comments, status changes, and technician assignments together in one chronological record.',
  },
  {
    title: 'Recycle Bin & audit safety',
    description:
      'Soft-delete issues into an organization Recycle Bin so Owners and Admins can restore mistakes or permanently purge records.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Set up your workspace',
    description:
      'Create an organization as an Owner, or join an existing workspace using a public listing, join code, or invitation token.',
  },
  {
    step: '02',
    title: 'Report issues with context',
    description:
      'Members submit structured issues with category, priority, location, and optional due dates instead of ad-hoc chat messages.',
  },
  {
    step: '03',
    title: 'Assign verified technicians',
    description:
      'Owners and Admins triage incoming requests and assign available, platform-verified technicians to the job.',
  },
  {
    step: '04',
    title: 'Collaborate and resolve',
    description:
      'Teams discuss updates in issue comments, record status transitions, and maintain a complete activity log through closure.',
  },
];

const ROLES = [
  {
    role: 'Owner',
    badgeTone: 'primary',
    summary: 'Full governance over the organization.',
    points: [
      'Configure visibility, direct joining, and join codes',
      'Send invitations, approve Admin requests, and transfer ownership',
      'Manage all issues, technician assignments, and Recycle Bin',
    ],
  },
  {
    role: 'Admin',
    badgeTone: 'accent',
    summary: 'Day-to-day operational triage and coordination.',
    points: [
      'View and manage all organization issues',
      'Assign or reassign verified technicians and update statuses',
      'Manage Reporter memberships and restore deleted issues',
    ],
  },
  {
    role: 'Reporter',
    badgeTone: 'neutral',
    summary: 'Fast issue submission and transparent tracking.',
    points: [
      'Report new issues with priority, category, and location',
      'Follow real-time status updates on reported issues',
      'Collaborate with staff through issue comments',
    ],
  },
  {
    role: 'Technician',
    badgeTone: 'success',
    summary: 'Dedicated execution across assigned work.',
    points: [
      'Maintain a global specialist profile with service areas',
      'View assigned issues across organizations in one queue',
      'Post updates and mark completed work as resolved',
    ],
  },
];

export default function LandingPage() {
  const { status } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAuthenticated = status === 'authenticated';

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center">
            <BrandMark />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-secondary md:flex">
            <a href="#capabilities" className="transition-colors hover:text-ink">
              Capabilities
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-ink">
              How it works
            </a>
            <a href="#roles" className="transition-colors hover:text-ink">
              Roles
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            {isAuthenticated ? (
              <Link
                to="/organizations"
                className="inline-flex items-center rounded-control bg-primary px-4 py-2 text-sm font-medium text-surface shadow-subtle transition-colors hover:bg-primary-hover"
              >
                Open workspace
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-control px-3.5 py-2 text-sm font-medium text-secondary transition-colors hover:bg-canvas hover:text-ink"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center rounded-control bg-primary px-4 py-2 text-sm font-medium text-surface shadow-subtle transition-colors hover:bg-primary-hover"
                >
                  Get started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-line bg-surface text-secondary hover:bg-canvas md:hidden"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              {mobileMenuOpen ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.75"
                  d="M6 18L18 6M6 6l12 12"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.75"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              )}
            </svg>
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-line bg-surface px-4 py-4 md:hidden">
            <div className="flex flex-col space-y-2 text-sm font-medium text-secondary">
              <a
                href="#capabilities"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-control px-3 py-2 hover:bg-canvas hover:text-ink"
              >
                Capabilities
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-control px-3 py-2 hover:bg-canvas hover:text-ink"
              >
                How it works
              </a>
              <a
                href="#roles"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-control px-3 py-2 hover:bg-canvas hover:text-ink"
              >
                Roles
              </a>
            </div>
            <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
              {isAuthenticated ? (
                <Link
                  to="/organizations"
                  className="inline-flex justify-center rounded-control bg-primary px-4 py-2 text-sm font-medium text-surface"
                >
                  Open workspace
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="inline-flex justify-center rounded-control border border-line bg-surface px-4 py-2 text-sm font-medium text-ink"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex justify-center rounded-control bg-primary px-4 py-2 text-sm font-medium text-surface"
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-control border border-line bg-canvas px-3 py-1 text-xs font-medium text-secondary">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              Collaborative operations & issue resolution
            </div>
            <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              Structured issue resolution for modern organizations.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-secondary">
              FixFlow helps colleges, residential communities, and workplaces replace scattered
              WhatsApp messages, phone calls, and manual spreadsheets with one accountable system
              for reporting, assigning, discussing, and resolving issues.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {isAuthenticated ? (
                <Link
                  to="/organizations"
                  className="inline-flex items-center rounded-control bg-primary px-5 py-2.5 text-sm font-medium text-surface shadow-subtle transition-colors hover:bg-primary-hover"
                >
                  Go to workspace
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="inline-flex items-center rounded-control bg-primary px-5 py-2.5 text-sm font-medium text-surface shadow-subtle transition-colors hover:bg-primary-hover"
                  >
                    Get started
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center rounded-control border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-canvas"
                  >
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Product Workflow Preview Card */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-panel border border-line bg-canvas shadow-card">
              <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-medium text-muted">#104</span>
                  <span className="text-sm font-semibold text-ink">
                    HVAC cooling unit offline in Block B
                  </span>
                </div>
                <Badge tone="primary">IN_PROGRESS</Badge>
              </div>
              <div className="space-y-4 p-4">
                <div className="grid grid-cols-2 gap-3 rounded-control border border-line bg-surface p-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="block text-muted">Priority</span>
                    <span className="mt-1 inline-block">
                      <Badge tone="warning">HIGH</Badge>
                    </span>
                  </div>
                  <div>
                    <span className="block text-muted">Category</span>
                    <span className="mt-1 block font-medium text-ink">HVAC / Facilities</span>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <span className="block text-muted">Assigned technician</span>
                    <span className="mt-1 block font-medium text-ink">Verified Specialist</span>
                  </div>
                </div>

                <div className="space-y-2 rounded-control border border-line bg-surface p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Activity trail
                  </p>
                  <div className="space-y-2 text-xs text-secondary">
                    <div className="flex items-center justify-between gap-2 border-l-2 border-primary pl-2.5">
                      <span>Status changed: ACKNOWLEDGED → IN_PROGRESS</span>
                      <span className="text-muted">Admin</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-l-2 border-line-strong pl-2.5">
                      <span>Verified technician assigned to issue</span>
                      <span className="text-muted">Owner</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-l-2 border-line-strong pl-2.5">
                      <span>Issue reported with location & priority</span>
                      <span className="text-muted">Reporter</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Problem & Solution */}
      <section className="border-b border-line py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Why structured tracking matters
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              From ad-hoc messages to clear operational accountability
            </h2>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="rounded-panel border border-line bg-surface p-6">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-danger" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-ink">
                  Before: Scattered communication
                </h3>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-secondary">
                <li>• Maintenance requests buried in busy WhatsApp chat threads</li>
                <li>• Verbal phone reports with no priority, location, or due date</li>
                <li>• Unclear ownership when multiple coordinators are involved</li>
                <li>• No reliable history of who was assigned or when work finished</li>
              </ul>
            </div>

            <div className="rounded-panel border border-primary/25 bg-surface p-6 shadow-subtle">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-ink">
                  With FixFlow: Structured resolution
                </h3>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-secondary">
                <li>• Numbered issues with category, priority, and location fields</li>
                <li>• Role-scoped queues for Reporters, Admins, Owners, and Technicians</li>
                <li>• Direct assignment from a verified technician directory</li>
                <li>• Immutable activity timeline and threaded discussion per issue</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Key Features */}
      <section id="capabilities" className="border-b border-line bg-surface py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Capabilities
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Everything needed to manage operational issues end to end
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-panel border border-line bg-canvas p-5 transition-colors hover:border-line-strong"
              >
                <h3 className="font-display text-base font-semibold text-ink">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-secondary">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-b border-line py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              How it works
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              A predictable workflow from intake to closure
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((item) => (
              <div key={item.step} className="rounded-panel border border-line bg-surface p-5">
                <span className="font-mono text-xs font-semibold text-accent">{item.step}</span>
                <h3 className="mt-2 font-display text-base font-semibold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-secondary">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Role-Based Workflow */}
      <section id="roles" className="border-b border-line bg-surface py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Role-based workflows
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Designed around real organizational responsibilities
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {ROLES.map((item) => (
              <div key={item.role} className="rounded-panel border border-line bg-canvas p-6">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-ink">{item.role}</h3>
                  <Badge tone={item.badgeTone}>{item.role.toUpperCase()}</Badge>
                </div>
                <p className="mt-1.5 text-sm font-medium text-secondary">{item.summary}</p>
                <ul className="mt-4 space-y-2 text-sm text-muted">
                  {item.points.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-slate-surface py-14 text-surface sm:py-16">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-surface sm:text-3xl">
              Bring structure to every operational issue
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-surface/80">
              Create an organization workspace, join an existing team, or register as a verified
              technician in minutes.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {isAuthenticated ? (
              <Link
                to="/organizations"
                className="inline-flex items-center rounded-control bg-primary px-5 py-2.5 text-sm font-medium text-surface transition-colors hover:bg-primary-hover"
              >
                Open workspace
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center rounded-control bg-primary px-5 py-2.5 text-sm font-medium text-surface transition-colors hover:bg-primary-hover"
                >
                  Get started
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-control border border-surface/25 bg-transparent px-5 py-2.5 text-sm font-medium text-surface transition-colors hover:bg-surface/10"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line bg-surface py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 text-sm text-muted sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <BrandMark size="sm" />
            <span className="text-xs text-muted">
              Collaborative issue-resolution & operations management
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-secondary">
            <a href="#capabilities" className="hover:text-ink">
              Capabilities
            </a>
            <a href="#how-it-works" className="hover:text-ink">
              How it works
            </a>
            <a href="#roles" className="hover:text-ink">
              Roles
            </a>
            <Link to="/login" className="hover:text-ink">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-ink">
              Get started
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
