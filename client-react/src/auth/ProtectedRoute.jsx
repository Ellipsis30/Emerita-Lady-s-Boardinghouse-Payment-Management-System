import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

// portal: 'tenant' -> /login, 'admin' -> /admin/login
export default function ProtectedRoute({ portal }) {
  const { tenantToken, adminToken } = useAuth();
  const token = portal === 'admin' ? adminToken : tenantToken;

  if (!token) {
    return <Navigate to={portal === 'admin' ? '/admin/login' : '/login'} replace />;
  }

  return <Outlet />;
}
