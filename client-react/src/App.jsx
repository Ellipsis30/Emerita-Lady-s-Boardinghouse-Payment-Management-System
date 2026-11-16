import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import TenantLayout from './components/TenantLayout.jsx';
import Login from './pages/tenant/Login.jsx';
import Register from './pages/tenant/Register.jsx';
import VerifyCode from './pages/tenant/VerifyCode.jsx';
import ForgotPassword from './pages/tenant/ForgotPassword.jsx';
import VerifyResetCode from './pages/tenant/VerifyResetCode.jsx';
import ResetPassword from './pages/tenant/ResetPassword.jsx';
import Dashboard from './pages/tenant/Dashboard.jsx';
import BillingStatement from './pages/tenant/BillingStatement.jsx';
import PayNow from './pages/tenant/PayNow.jsx';
import Receipts from './pages/tenant/Receipts.jsx';
import UnitLease from './pages/tenant/UnitLease.jsx';
import Reservation from './pages/tenant/Reservation.jsx';
import Notifications from './pages/tenant/Notifications.jsx';
import Profile from './pages/tenant/Profile.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />

      {/* Tenant auth */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/verify-code" element={<VerifyCode />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/verify-reset-code" element={<VerifyResetCode />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Tenant app */}
      <Route element={<ProtectedRoute portal="tenant" />}>
        <Route element={<TenantLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/billing-statement" element={<BillingStatement />} />
          <Route path="/pay-now" element={<PayNow />} />
          <Route path="/receipts" element={<Receipts />} />
          <Route path="/unit-lease" element={<UnitLease />} />
          <Route path="/reservation" element={<Reservation />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
