import '../styles/shared/tokens.css';
import '../styles/tenant/auth.css';

// Shared chrome for the six tenant auth pages.
export default function AuthShell({ children, wide = false }) {
  return (
    <div className="page-container">
      <aside className="hero-panel">
        <div className="brand-title">EMERITA LADIES' BOARDING HOUSE</div>

        <div className="hero-content">
          <h1 className="hero-heading">
            Your Home.
            <span className="highlight">Your Payments.</span>
            Made Simple.
          </h1>
          <p className="hero-description">
            Access your tenant account to check your payment details and manage your boardinghouse records in one place.
          </p>
        </div>

        <div className="hero-footer"></div>
      </aside>

      <main className="form-panel">
        <div className={`form-container${wide ? ' wide' : ''}`}>{children}</div>
      </main>
    </div>
  );
}
