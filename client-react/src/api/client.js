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

// Authenticated binary download for CSV/PDF export endpoints.
// Returns { blob, filename } using the server's Content-Disposition name.
export async function apiDownload(path) {
  const portal = portalFor(path);
  const token = portal === 'tenant' ? getTenantToken() : portal === 'admin' ? getAdminToken() : null;

  const res = await fetch(path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (res.status === 401 && portal) {
    window.dispatchEvent(new CustomEvent('auth:unauthorized', { detail: { portal } }));
  }

  if (!res.ok) {
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    const error = new Error((data && data.message) || `Download failed (${res.status})`);
    error.status = res.status;
    error.retryAfter = Number(res.headers.get('Retry-After')) || (data && data.retryAfter) || 0;
    throw error;
  }

  const disposition = res.headers.get('Content-Disposition') || '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  let filename = match ? match[1] : 'download.pdf';
  try {
    filename = decodeURIComponent(filename);
  } catch {
    // keep the raw header value if it is not URI-encoded
  }

  return { blob: await res.blob(), filename };
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
