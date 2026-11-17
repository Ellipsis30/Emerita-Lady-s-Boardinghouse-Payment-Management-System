import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

// portal: 'tenant' | 'admin' -> the shared /login form handles both
export default function ProtectedRoute({ portal }) {
  const { tenantToken, adminToken } = useAuth();
  const token = portal === 'admin' ? adminToken : tenantToken;

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
