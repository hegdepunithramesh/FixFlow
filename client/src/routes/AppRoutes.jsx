import { Route, Routes } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import AppShell from '../components/layout/AppShell';
import LandingPage from '../pages/LandingPage';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import OrganizationsPage from '../pages/OrganizationsPage';
import OrganizationDetailPage from '../pages/OrganizationDetailPage';
import MembersPage from '../pages/MembersPage';
import DiscoverPage from '../pages/DiscoverPage';
import OrganizationSettingsPage from '../pages/OrganizationSettingsPage';
import TechnicianProfilePage from '../pages/TechnicianProfilePage';
import TechnicianDirectoryPage from '../pages/TechnicianDirectoryPage';
import InvitationPage from '../pages/InvitationPage';
import PlatformAdminPage from '../pages/PlatformAdminPage';
import PlatformAdminRoute from './PlatformAdminRoute';
import IssuesPage from '../pages/IssuesPage';
import IssueDetailPage from '../pages/IssueDetailPage';
import RecycleBinPage from '../pages/RecycleBinPage';
import TechnicianIssuesPage from '../pages/TechnicianIssuesPage';
import NotFoundPage from '../pages/NotFoundPage';

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/organizations" element={<OrganizationsPage />} />
        <Route path="/discover" element={<DiscoverPage />} />
        <Route path="/organizations/:organizationId" element={<OrganizationDetailPage />} />
        <Route path="/organizations/:organizationId/members" element={<MembersPage />} />
        <Route
          path="/organizations/:organizationId/settings"
          element={<OrganizationSettingsPage />}
        />
        <Route path="/organizations/:organizationId/issues" element={<IssuesPage />} />
        <Route path="/organizations/:organizationId/recycle-bin" element={<RecycleBinPage />} />
        <Route
          path="/organizations/:organizationId/issues/:issueId"
          element={<IssueDetailPage />}
        />
        <Route path="/technician/profile" element={<TechnicianProfilePage />} />
        <Route path="/technician/issues" element={<TechnicianIssuesPage />} />
        <Route path="/technicians" element={<TechnicianDirectoryPage />} />
        <Route path="/invitations/accept" element={<InvitationPage />} />
        <Route
          path="/platform"
          element={
            <PlatformAdminRoute>
              <PlatformAdminPage />
            </PlatformAdminRoute>
          }
        />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
