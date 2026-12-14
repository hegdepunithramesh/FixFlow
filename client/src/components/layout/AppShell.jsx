import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useOrganization } from '../../context/OrganizationContext';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function AppShell() {
  const { loadOrganizations } = useOrganization();

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="mx-auto w-full max-w-5xl px-6 py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
