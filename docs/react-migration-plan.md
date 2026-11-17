# React Migration Plan

Branch: `emerita.4` (base `6dd358c`, same tree as `V3/emerita_boardinghouse`)
Goal: port **all** front-end pages to React. Backend, API routes and MongoDB stay untouched.

---

## 1. What we are converting

| | Count |
|---|---|
| HTML pages (excluding 6 partials) | **30** |
| JS files | **26** |
| CSS files | **7** |
| HTML lines | 8,003 |
| JS lines | 7,603 |
| CSS lines | 2,715 |
| **Total** | **~18,300 lines** |

No build step today: `express.static(client)` serves the files as-is.
Auth is `localStorage` + `Authorization: Bearer`. No cookies, no sessions.

---

## 2. Target stack

| Choice | Why |
|---|---|
| **Vite** | Only job is bundling. One config file. |
| **React 19** | Required by the project brief. |
| **React Router 7** | Replaces 30 separate HTML files with one router. |
| ~~Next.js~~ | SSR buys nothing here and forces backend changes. |
| ~~Redux~~ | Auth context + local state is enough. |
| ~~Tailwind / MUI / shadcn~~ | Reuse the existing CSS. No redesign. |

---

## 3. Repo layout

The React app is the only front-end now (the old `client/` HTML folder was removed after
the React build passed the same click-through).

```
client-react/
  index.html
  vite.config.js
  src/
    main.jsx
    App.jsx                  # <Routes>
    api/client.js            # apiFetch + 401 handling
    auth/AuthContext.jsx     # token, user, login, logout
    auth/ProtectedRoute.jsx  # port of auth-guard.js
    components/
      AdminLayout.jsx  TenantLayout.jsx
      AdminSidebar.jsx TenantSidebar.jsx
      Header.jsx  Footer.jsx  Toast.jsx  Modal.jsx
    pages/
      landing/  admin/  tenant/
    styles/                  # copied from client/*/css, unchanged
```

---

## 4. Foundation contracts

These four exist before anyone writes a page. Everything else depends on them.

### `api/client.js`

```js
// apiFetch(path, options) -> parsed JSON, throws on !res.ok
// - prefixes VITE_API_BASE (dev: "" so the Vite proxy handles it)
// - attaches Authorization: Bearer <token> from AuthContext
// - on 401 -> logout() + redirect to the portal's login route
// - on 204 -> returns null
export async function apiFetch(path, { method = 'GET', body, headers } = {})
```

Replaces the repeated `fetch(..., { headers: { Authorization: ... } })` in all 26 JS files.

### `auth/AuthContext.jsx`

```js
useAuth() -> { token, user, login(token, user), logout(), isAdmin, isTenant }
```

Storage keys stay exactly as they are today:

| Portal | localStorage key |
|---|---|
| Admin | `landladyToken` |
| Tenant | `tenant_token` |

Do **not** rename these — the backend and the HTML fallback share them.

### `auth/ProtectedRoute.jsx`

Port of `client/shared/js/auth-guard.js` plus `component/loader.js:204`.

| Portal | No token → |
|---|---|
| admin | `/admin/login` |
| tenant | `/login` |

### Layouts

`AdminLayout` ports `landlady/component/{sidebar,header,footer}.html` + `loader.js`.
`TenantLayout` ports `tenant/component/*`.

**Do not lose this logic** — `landlady/component/loader.js:329` (`applyAdminPermissions`):

- `GET /api/landlady/me` once on mount
- hide sidebar links whose `PAGE_AREAS` entry is not in `admin.permissions`
- `role === "owner"` sees everything, including User Management
- non-owner on `/admin/users` → redirect
- non-owner without `tenants` permission on `/admin/rooms` → redirect

This is the RBAC the instructor asked for. It must behave identically.

---

## 5. Route map — 30 pages

### Landing (2)

| Source | Route |
|---|---|
| `landing/index.html` | `/` |
| `index.html` (redirect stub) | delete, `/` covers it |

### Admin (14)

| Source | Route | JS | Size |
|---|---|---|---|
| `landlady/login.html` | `/admin/login` | `login.js` (193) | M |
| `landlady/forgot-password.html` | `/admin/forgot-password` | 116 | S |
| `landlady/verify-reset-code.html` | `/admin/verify-reset-code` | 186 | S |
| `landlady/reset-password.html` | `/admin/reset-password` | 187 | S |
| `landlady/dashboard.html` | `/admin/dashboard` | `dashboard.js` (822) | L |
| `landlady/tenants.html` | `/admin/tenants` | 389 | L |
| `landlady/users.html` | `/admin/users` | 285 | L |
| `landlady/rooms.html` | `/admin/rooms` | 236 | M |
| `landlady/bill-review.html` | `/admin/bill-review` | 461 | L |
| `landlady/billing-settings.html` | `/admin/bill-review` | — (redirect stub) | — |
| `landlady/reports.html` | `/admin/reports` | 116 | M |
| `landlady/audit-log.html` | `/admin/audit-log` | 348 | M |
| `landlady/transactions.html` | `/admin/transactions` | 195 | M |
| `landlady/technical-settings.html` | `/admin/technical-settings` | 493 | M |

`billing-settings.html` is a 12-line redirect to `bill-review.html` — port it as a route redirect, not a page.

### Tenant (14)

| Source | Route | JS | Size |
|---|---|---|---|
| `tenant/login.html` | `/login` | 307 | M |
| `tenant/register.html` | `/register` | 181 | M |
| `tenant/verify-code.html` | `/verify-code` | 362 | S |
| `tenant/forgot-password.html` | `/forgot-password` | 33 | S |
| `tenant/verify-reset-code.html` | `/verify-reset-code` | 185 | S |
| `tenant/reset-password.html` | `/reset-password` | 88 | S |
| `tenant/tenant-dashboard.html` | `/dashboard` | *shared* | L |
| `tenant/billing-statement.html` | `/billing-statement` | *shared* | M |
| `tenant/pay-now.html` | `/pay-now` | *shared* | L |
| `tenant/receipts.html` | `/receipts` | *shared* | M |
| `tenant/unit-lease.html` | `/unit-lease` | *shared* | S |
| `tenant/reservation.html` | `/reservation` | *shared* | M |
| `tenant/notifications.html` | `/notifications` | *shared* | S |
| `tenant/profile.html` | `/profile` | *shared* | S |

---

## 6. The big one: `tenant-dashboard.js`

**1,634 lines** power all 8 tenant pages. This is the single hardest part of the port.
Split it by the page that uses each function:

| Target module | Functions |
|---|---|
| `lib/format.js` | `fmtDate`, `escapeHtml` |
| `lib/tenantApi.js` | `BASE`, `getToken`, `forceLogout` |
| **`/dashboard`** | `initDashboard`, `loadCutoff`, `syncStatsWithCutoff`, `loadDueAlert`, `renderAlert`, `renderStats` |
| **`/billing-statement`** | `loadBilling`, `renderBillingDetail`, `loadStatement`, `renderStatement`, `printStatement`, `renderNoStatement`, `syncTenantBillToGoogleCalendar` |
| **`/receipts`** | `loadReceipts`, `renderReceipts`, `loadReceiptDetail` |
| **`/notifications`** | `loadNotifications` |
| **`/profile`** | `loadProfile`, `openEditProfile`, `cancelEditProfile`, `saveProfile` |
| **`/unit-lease`** | `loadLease` |
| **`/reservation`** | `loadAvailableUnits`, `submitReservation` |
| **`/pay-now`** | `PAYMENT_CONFIG`, `fetchPaymentTypes`, `openPayNow`, `fetchLandladyQrSettings`, `renderLandladyQrSettings`, `handlePaymentTypeChanged`, `switchPayMethod`, `switchQrSource`, `updateStripeSummary`, `startStripeCheckout`, `confirmStripePayment`, `processChosenReceipt`, `handleReceiptFileChosen`, `removeChosenReceipt`, `initReceiptDropzone`, `hideFieldError`, `submitDigitalPaymentProof`, `submitCashNotice` |
| `components/` | `showToast`, `handleLogout`, `resetLogoutBtn`, `Modal` (`openSectionModal` / `closeSectionModal`) |

`selectNav`, `openSectionModal`, `closeSectionModal`, `handleBackdropClick` are the old
single-page modal navigation. In React, routing replaces them — **delete, do not port**,
except `Modal` if a page still needs one.

---

## 7. Phases

| Phase | Work | Files | Est. |
|---|---|---|---|
| **0** | Vite scaffold, `apiFetch`, `AuthContext`, `ProtectedRoute`, both layouts, route table with placeholders | ~12 | 1–2 d |
| **1** | Admin auth (4) + tenant auth (6) | 10 | 1–2 d |
| **2** | Tenant app (8) — start with `tenant-dashboard.js` split | 8 | 3–4 d |
| **3** | Admin app (10) | 10 | 4–5 d |
| **4** | Landing, redirects, regression, HTML fallback check | 2 | 1 d |
| | **Total** | **30** | **10–14 d** |

Phase 1 must land before 2 and 3 split, because both portals share `AuthContext`.
After Phase 1, tenant and admin can run in parallel with zero file overlap.

### Suggested split for 3–4 people

| Person | Owns |
|---|---|
| A | Phase 0, then QA + unblocking |
| B | `src/pages/tenant/*` |
| C | `src/pages/admin/*` |
| D | API documentation (separate deliverable) |

Nobody touches `src/api/`, `src/auth/` or `src/components/` without telling A.

---

## 8. Backend wiring

**Dev** — `vite.config.js` proxies to the existing Express server. No CORS changes needed.

```js
server: {
  port: 5173,
  proxy: {
    '/api':     'http://localhost:5000',
    '/uploads': 'http://localhost:5000',
  },
}
```

**Prod** — Express serves `client-react/dist` instead of `client`, plus an SPA fallback.
Express 5 rejects `app.get('*')`; use a middleware instead (as implemented in `server/index.js`):

```js
app.use(express.static(path.join(__dirname, '..', 'client-react', 'dist')));
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
  if (!req.accepts('html')) return next();
  res.sendFile(path.join(__dirname, '..', 'client-react', 'dist', 'index.html'));
});
```

`dist/` is git-ignored: run `npm run build` in `client-react/` before starting the server.
Keep `/uploads` static and all 102 API routes untouched.

---

## 9. Traps

| Trap | Where |
|---|---|
| Multer field names | `pay-now.html` receipt upload, admin QR upload — must match the controller exactly |
| Stripe return URL | `tenantStripePaymentController.js:70` — now points at `/pay-now?stripe_status=...` (handled by `PayNow.jsx`) |
| OCR preview | in-memory buffer flow, easy to break in a rewrite |
| `API_BASE` | `shared/js/config.js` builds `http://<hostname>:5000` — in React use the proxy instead |
| Token keys | `landladyToken`, `tenant_token` — never rename |
| Permission sidebar | 5-area rule + owner-only User Management must survive |
| Google Calendar sync | `syncTenantBillToGoogleCalendar` opens a popup — needs a real user gesture in React |

---

## 10. Done criteria

- [x] `npm run dev` on `:5173`, proxy to `:5000`
- [x] Admin login → dashboard → tenants → users → rooms
- [x] Tenant login → dashboard → reservation → pay-now → receipts
- [x] Receipt upload and QR upload work
- [ ] One Stripe payment completes end to end
- [x] Sidebar hides links by permission; owner sees User Management
- [x] No console errors on the demo path
- [x] React build served from `:5000` (old `client/` folder removed)

`client/` was deleted after the React build passed the same click-through. Landing photos
moved to `client-react/src/assets/images/`; admin auth redirects and the Stripe return URL
now use React routes.

---

## 11. Open question

`emerita.4` is based on `6dd358c` (V3) and therefore does **not** include commit `b0599ae`
on `emerita_web` (auth page tagline + footer credit + tenant login apostrophe fix).

Decide before Phase 1: cherry-pick `b0599ae` into `emerita.4`, or let the React port start
from the V3 design.
