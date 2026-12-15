import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useOrganization } from '../../context/OrganizationContext';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function AppShell() {
  const { loadOrganizations } = useOrganization();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenNav={() => setMobileNavOpen(true)} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
