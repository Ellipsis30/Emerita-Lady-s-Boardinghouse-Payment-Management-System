// One fetch wrapper for every API call.
// - adds the Bearer token for the portal the path belongs to
// - JSON encodes plain objects, leaves FormData alone
// - throws { status, message } on !res.ok
// - on 401 fires an `auth:unauthorized` event so AuthContext can log out
const TENANT_KEYS = ['tenant_token', 'tenantToken'];

export function getTenantToken() {
  for (const key of TENANT_KEYS) {
    const token = localStorage.getItem(key) || sessionStorage.getItem(key);
    if (token) return token;
  }
  return null;
}

export function getAdminToken() {
  return localStorage.getItem('landladyToken');
}

function portalFor(path) {
  if (path.startsWith('/api/tenant')) return 'tenant';
  if (path.startsWith('/api/landlady') || path.startsWith('/api/admin')) return 'admin';
  return null;
}

export async function apiFetch(path, { method = 'GET', body, headers = {} } = {}) {
  const portal = portalFor(path);
  const token = portal === 'tenant' ? getTenantToken() : portal === 'admin' ? getAdminToken() : null;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;

  const res = await fetch(path, {
    method,
    headers: {
      ...(body != null && !isForm ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body == null ? undefined : isForm ? body : JSON.stringify(body),
  });

  if (res.status === 401 && portal) {
    window.dispatchEvent(new CustomEvent('auth:unauthorized', { detail: { portal } }));
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const error = new Error((data && data.message) || `Request failed (${res.status})`);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
}
