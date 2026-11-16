import '../styles/shared/tokens.css';
import '../styles/tenant/auth.css';

// Shared chrome for the tenant and admin auth pages (same layout, different copy).
const TENANT_HERO = {
  heading: (
    <>
      Your Home.
      <span className="highlight">Your Payments.</span>
      Made Simple.
    </>
  ),
  description:
    'Access your tenant account to check your payment details and manage your boardinghouse records in one place.',
};

const ADMIN_HERO = {
  heading: (
    <>
      Management Portal.
      <span className="highlight">Admin Control.</span>
      Made Simple.
    </>
  ),
  description:
    'Access the landlady administration dashboard to oversee tenants, monitor room assignments, review payments, and manage boardinghouse operations.',
};

export default function AuthShell({ children, wide = false, variant = 'tenant' }) {
  const hero = variant === 'admin' ? ADMIN_HERO : TENANT_HERO;

  return (
    <div className="page-container">
      <aside className="hero-panel">
        <div className="brand-title">EMERITA LADIES' BOARDING HOUSE</div>

        <div className="hero-content">
          <h1 className="hero-heading">{hero.heading}</h1>
          <p className="hero-description">{hero.description}</p>
        </div>

        <div className="hero-footer"></div>
      </aside>

      <main className="form-panel">
        <div className={`form-container${wide ? ' wide' : ''}`}>{children}</div>
      </main>
    </div>
  );
}
