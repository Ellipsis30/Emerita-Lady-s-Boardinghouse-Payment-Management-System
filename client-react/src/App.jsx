import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import Landing from './pages/Landing.jsx';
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
import AdminLayout from './components/AdminLayout.jsx';
import AdminForgotPassword from './pages/admin/ForgotPassword.jsx';
import AdminVerifyResetCode from './pages/admin/VerifyResetCode.jsx';
import AdminResetPassword from './pages/admin/ResetPassword.jsx';
import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminTenants from './pages/admin/Tenants.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import AdminNotifications from './pages/admin/Notifications.jsx';
import AdminRooms from './pages/admin/Rooms.jsx';
import AdminBillReview from './pages/admin/BillReview.jsx';
import AdminReports from './pages/admin/Reports.jsx';
import AdminAuditLog from './pages/admin/AuditLog.jsx';
import AdminTransactions from './pages/admin/Transactions.jsx';
import AdminTechnicalSettings from './pages/admin/TechnicalSettings.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />

      {/* Tenant auth */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/verify-code" element={<VerifyCode />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/verify-reset-code" element={<VerifyResetCode />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Admin auth — sign-in is the single /login form; these two stay for links */}
      <Route path="/admin/login" element={<Navigate to="/login" replace />} />
      <Route path="/admin/forgot-password" element={<AdminForgotPassword />} />
      <Route path="/admin/verify-reset-code" element={<AdminVerifyResetCode />} />
      <Route path="/admin/reset-password" element={<AdminResetPassword />} />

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

      {/* Admin app */}
      <Route element={<ProtectedRoute portal="admin" />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/tenants" element={<AdminTenants />} />
          <Route path="/admin/users" element={<AdminUsers />} />
        <Route path="/admin/notifications" element={<AdminNotifications />} />
          <Route path="/admin/rooms" element={<AdminRooms />} />
          <Route path="/admin/billing-settings" element={<Navigate to="/admin/bill-review" replace />} />
          <Route path="/admin/bill-review" element={<AdminBillReview />} />
          <Route path="/admin/reports" element={<AdminReports />} />
          <Route path="/admin/audit-log" element={<AdminAuditLog />} />
          <Route path="/admin/transactions" element={<AdminTransactions />} />
          <Route path="/admin/technical-settings" element={<AdminTechnicalSettings />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
