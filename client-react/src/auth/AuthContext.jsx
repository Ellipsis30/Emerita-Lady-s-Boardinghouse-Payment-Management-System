import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch, getAdminToken, getTenantToken } from '../api/client.js';

const AuthContext = createContext(null);

function decodeJwt(token) {
  try {
    return JSON.parse(atob(token.split('.')[1]));
  } catch {
    return null;
  }
}

function readStoredTenantUser() {
  try {
    return JSON.parse(localStorage.getItem('tenantUser') || 'null');
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [tenantToken, setTenantToken] = useState(getTenantToken);
  const [adminToken, setAdminToken] = useState(getAdminToken);
  const [storedTenantUser, setStoredTenantUser] = useState(readStoredTenantUser);

  const loginTenant = useCallback((token, tenant) => {
    localStorage.setItem('tenant_token', token);
    localStorage.setItem('tenantToken', token);
    if (tenant) {
      localStorage.setItem('tenantUser', JSON.stringify(tenant));
      setStoredTenantUser(tenant);
    }
    setTenantToken(token);
  }, []);

  const logoutTenant = useCallback(() => {
    localStorage.removeItem('tenant_token');
    sessionStorage.removeItem('tenant_token');
    localStorage.removeItem('tenantToken');
    sessionStorage.removeItem('tenantToken');  // fix: also clear sessionStorage key
    localStorage.removeItem('tenantUser');
    sessionStorage.removeItem('tenantUser');   // fix: clear session copy too
    setTenantToken(null);
    setStoredTenantUser(null);
  }, []);

  // Profile edits change the name shown in the header without a new login.
  const updateTenantUser = useCallback((patch) => {
    setStoredTenantUser((prev) => {
      const next = { ...(prev || {}), ...patch };
      localStorage.setItem('tenantUser', JSON.stringify(next));
      return next;
    });
  }, []);

  const loginAdmin = useCallback((token, admin) => {    localStorage.setItem('landladyToken', token);
    if (admin) localStorage.setItem('landladyUser', JSON.stringify(admin));
    setAdminToken(token);
  }, []);

  const logoutAdmin = useCallback(() => {
    localStorage.removeItem('landladyToken');
    localStorage.removeItem('landladyUser');
    setAdminToken(null);
  }, []);

  useEffect(() => {
    const onUnauthorized = (event) => {
      if (event.detail?.portal === 'tenant') logoutTenant();
      if (event.detail?.portal === 'admin') logoutAdmin();
    };
    window.addEventListener('auth:unauthorized', onUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized);
  }, [logoutTenant, logoutAdmin]);

  // Keep tenantUser in sync with database (e.g. avatar, name updates) on load
  useEffect(() => {
    if (!tenantToken) return;
    let cancelled = false;
    apiFetch('/api/tenant/profile')
      .then((data) => {
        if (cancelled || !data) return;
        updateTenantUser({
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          avatar: data.avatar || null,
        });
      })
      .catch(() => {
        /* ignore network/auth errors */
      });
    return () => {
      cancelled = true;
    };
  }, [tenantToken, updateTenantUser]);

  const tenantUser = useMemo(() => {
    const payload = tenantToken ? decodeJwt(tenantToken) : null;
    if (!payload && !storedTenantUser) return null;
    const merged = { ...(payload || {}), ...(storedTenantUser || {}) };
    const name = merged.firstName
      ? `${merged.firstName} ${merged.lastName || ''}`.trim()
      : merged.email || 'Tenant';
    return { ...merged, name };
  }, [tenantToken, storedTenantUser]);

  const value = useMemo(
    () => ({
      tenantToken,
      adminToken,
      tenantUser,
      loginTenant,
      logoutTenant,
      loginAdmin,
      logoutAdmin,
      updateTenantUser,
      isTenant: Boolean(tenantToken),
      isAdmin: Boolean(adminToken),
    }),
    [tenantToken, adminToken, tenantUser, loginTenant, logoutTenant, loginAdmin, logoutAdmin, updateTenantUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
