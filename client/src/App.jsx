import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { OrganizationProvider } from './context/OrganizationContext';
import AppRoutes from './routes/AppRoutes';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <OrganizationProvider>
          <AppRoutes />
        </OrganizationProvider>
      </BrowserRouter>
    </AuthProvider>
  );
}
