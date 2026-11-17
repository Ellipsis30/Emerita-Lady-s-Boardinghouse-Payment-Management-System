import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import heroImg from '../../../client/landing/assets/images/hero.png';
import heroMainImg from '../../../client/landing/assets/images/hero.1.png';
import heroSmallImg from '../../../client/landing/assets/images/small photo.png';
import galleryBigImg from '../../../client/landing/assets/images/1.5.png';
import gallery1Img from '../../../client/landing/assets/images/1.1.png';
import gallery2Img from '../../../client/landing/assets/images/1.2.png';
import gallery3Img from '../../../client/landing/assets/images/1.7.png';
import gallery4Img from '../../../client/landing/assets/images/1.8.png';
import room1Img from '../../../client/landing/assets/images/1.3.png';
import room2Img from '../../../client/landing/assets/images/1.10.png';
import '../styles/landing.css';

// Photos stay in client/landing/assets until the old client/ folder is retired;
// move them to client-react/public/landing when that happens.

const ICONS = [
  ['i-check', <polyline points="20 6 9 17 4 12" key="i-check" />],
  [
    'i-bell',
    <g key="i-bell">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </g>,
  ],
  [
    'i-qr',
    <g key="i-qr">
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <path d="M14 14h3v3h-3zM20 14v.01M14 20h3M20 17v4" />
    </g>,
  ],
  ['i-shield', <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" key="i-shield" />],
  [
    'i-home',
    <g key="i-home">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </g>,
  ],
  [
    'i-pin',
    <g key="i-pin">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </g>,
  ],
  [
    'i-phone',
    <path
      key="i-phone"
      d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
    />,
  ],
  [
    'i-mail',
    <g key="i-mail">
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </g>,
  ],
  ['i-down', <polyline points="6 9 12 15 18 9" key="i-down" />],
];

const NAV_LINKS = [
  ['#about', 'About'],
  ['#gallery', 'Gallery'],
  ['#pricing', 'Rent Pricing'],
  ['#faq', 'FAQ'],
  ['#contact', 'Contact'],
];

const Icon = ({ id, className = 'ico' }) => (
  <svg className={className} aria-hidden="true">
    <use href={`#${id}`} />
  </svg>
);

function Gallery() {
  const photos = [
    [galleryBigImg, 'Living area', 'big'],
    [gallery1Img, 'Bedroom', ''],
    [gallery2Img, 'Kitchen', ''],
    [gallery3Img, 'Bathroom', ''],
    [gallery4Img, 'Outside the house', ''],
  ];
  return (
    <div className="gallery">
      {photos.map(([src, alt, size]) => (
        <div className={`media ${size}`} key={src}>
          <img src={src} alt={alt} />
          <div className="img-slot">Gallery photo</div>
        </div>
      ))}
    </div>
  );
}

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('');
  const mapRef = useRef(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Emerita Ladies’ Boarding House';
    const html = document.documentElement;
    const { scrollBehavior, scrollPaddingTop } = html.style;
    html.style.scrollBehavior = 'smooth';
    html.style.scrollPaddingTop = '88px';
    return () => {
      document.title = previousTitle;
      html.style.scrollBehavior = scrollBehavior;
      html.style.scrollPaddingTop = scrollPaddingTop;
    };
  }, []);

  // Navbar shadow once the page is scrolled.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close the mobile menu with Escape.
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Highlight the nav link of the section in view.
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => entry.isIntersecting && setActive(entry.target.id));
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );
    document.querySelectorAll('main section[id]').forEach((section) => spy.observe(section));
    return () => spy.disconnect();
  }, []);

  // Map (Leaflet / OpenStreetMap). Tiles are an external API, so nothing (not
  // even Leaflet) is requested unless the server says the kill switch is ON.
  useEffect(() => {
    const container = mapRef.current;
    if (!container) return undefined;

    let mapInstance = null;
    let leafletLoading = false;

    const showMapUnavailable = () => {
      if (mapInstance) {
        mapInstance.remove();
        mapInstance = null;
      }
      container.textContent = 'Map temporarily unavailable.';
      container.style.display = 'flex';
      container.style.alignItems = 'center';
      container.style.justifyContent = 'center';
      container.style.color = '#62727a';
      container.style.fontSize = '14px';
    };

    const defaultTileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    let tileUrl = defaultTileUrl;
    const location = [8.15639, 125.1263078]; // from the Google Maps link (@lat,lng)

    const startMap = () => {
      if (!window.L) return showMapUnavailable();
      container.textContent = '';
      container.style.display = 'block';
      mapInstance = window.L.map(container, { scrollWheelZoom: false }).setView(location, 17);
      window.L.tileLayer(tileUrl, {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(mapInstance);
      window.L.marker(location).addTo(mapInstance).bindPopup('Emerita Ladies’ Boarding House').openPopup();
      mapInstance.on('click', () => mapInstance.scrollWheelZoom.enable()); // avoids hijacking page scroll
    };

    const loadLeaflet = () => {
      if (leafletLoading) return;
      leafletLoading = true;
      if (window.L) {
        leafletLoading = false;
        return startMap();
      }
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(css);
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => {
        leafletLoading = false;
        startMap();
      };
      script.onerror = () => {
        leafletLoading = false;
        showMapUnavailable();
      };
      document.head.appendChild(script);
    };

    // Re-check when the user comes back to this tab, so turning the flag ON
    // (or OFF) in Technical Settings applies without a manual page reload.
    const syncMap = () => {
      fetch('/api/public/feature-flags')
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error('flags unavailable'))))
        .then((flags) => {
          tileUrl = flags.openstreetmapTileUrl || defaultTileUrl;
          if (flags.openstreetmap) {
            if (!mapInstance && !leafletLoading) loadLeaflet();
          } else {
            showMapUnavailable();
          }
        })
        .catch(showMapUnavailable);
    };

    syncMap();
    const onVisibility = () => document.visibilityState === 'visible' && syncMap();
    window.addEventListener('focus', syncMap);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', syncMap);
      document.removeEventListener('visibilitychange', onVisibility);
      if (mapInstance) mapInstance.remove();
    };
  }, []);

  return (
    <div className="landing-page">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        {ICONS.map(([id, shape]) => (
          <symbol id={id} viewBox="0 0 24 24" key={id}>
            {shape}
          </symbol>
        ))}
      </svg>

      <header className={`nav${scrolled ? ' scrolled' : ''}`}>
        <div className="container nav-inner">
          <a href="#home" className="logo">
            <span className="logo-mark" aria-hidden="true">
              E
            </span>
            Emerita Ladies’ Boarding House
          </a>
          <button
            className="menu-btn"
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? '✕' : '☰'}
          </button>
          <nav className={`nav-links${menuOpen ? ' open' : ''}`} aria-label="Main">
            {NAV_LINKS.map(([href, label]) => (
              <a
                href={href}
                key={href}
                className={active === href.slice(1) ? 'active' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {label}
              </a>
            ))}
            <Link to="/login" className="nav-login" onClick={() => setMenuOpen(false)}>
              Log in
            </Link>
          </nav>
        </div>
      </header>

      <main id="home">
        <section className="hero">
          <div className="container">
            <div className="hero-card">
              <div>
                <h1>
                  Your Home. <strong>Your Payments.</strong> Made Simple.
                </h1>
                <p>
                  Access your tenant account to check your payment details and manage your boardinghouse records in
                  one place.
                </p>
                <div className="hero-actions">
                  <Link to="/login" className="btn btn-yellow">
                    Log in to your account
                  </Link>
                  <Link to="/register" className="btn btn-outline">
                    Register as a tenant
                  </Link>
                </div>
                <ul className="hero-perks">
                  <li>
                    <Icon id="i-check" />
                    Pay by QR, cash, or bank
                  </li>
                  <li>
                    <Icon id="i-check" />
                    Due date reminders
                  </li>
                </ul>
              </div>
              <div className="hero-media">
                <div className="media">
                  <img src={heroImg} alt="Front of Emerita Ladies’ Boarding House" fetchPriority="high" />
                  <div className="img-slot" aria-hidden="true">
                    <svg viewBox="0 0 400 320" xmlns="http://www.w3.org/2000/svg">
                      <circle cx="318" cy="70" r="34" fill="#F7DE38" />
                      <rect x="70" y="140" width="260" height="150" rx="10" fill="#fff" />
                      <polygon points="52,148 200,50 348,148" fill="#F7DE38" />
                      <rect x="176" y="210" width="48" height="80" rx="8" fill="#754ABA" />
                      <rect x="98" y="172" width="52" height="46" rx="8" fill="#E4DAF5" />
                      <rect x="250" y="172" width="52" height="46" rx="8" fill="#E4DAF5" />
                    </svg>
                  </div>
                </div>
                <div className="chip one" aria-hidden="true">
                  <span className="dot">
                    <Icon id="i-check" />
                  </span>
                  <div>
                    <b>Payment received</b>Thank you!
                  </div>
                </div>
                <div className="chip two" aria-hidden="true">
                  <span className="dot">
                    <Icon id="i-bell" />
                  </span>
                  <div>
                    <b>Rent due soon</b>Reminder sent
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="features">
          <div className="container">
            <div className="feature-grid">
              <article className="feature">
                <Icon id="i-qr" />
                <h3>Pay by QR code</h3>
                <p>Scan, pay, and your bill updates in your account.</p>
              </article>
              <article className="feature">
                <Icon id="i-bell" />
                <h3>Due date reminders</h3>
                <p>See what is due and when, before it is late.</p>
              </article>
              <article className="feature">
                <Icon id="i-shield" />
                <h3>Secure tenant account</h3>
                <p>Only you can see your bills and records.</p>
              </article>
              <article className="feature">
                <Icon id="i-home" />
                <h3>A home for ladies</h3>
                <p>A safe, comfortable place to live.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="section about" id="about">
          <div className="container">
            <h2 className="section-title">About Emerita Ladies’ Boarding House</h2>
            <div className="about-grid">
              <div>
                <h3>A safe, comfortable home for ladies</h3>
                <p>
                  Write a short description of the boardinghouse here: who it is for, where it is, and what makes
                  living here comfortable.
                </p>
                <h3>Payments made easy</h3>
                <p>
                  Tenants can see their monthly bill, get due date reminders, and pay by QR code, cash, or bank, all
                  from one account.
                </p>
                <div className="stats">
                  <div>
                    <strong>12</strong>
                    <span>Rooms</span>
                  </div>
                  <div>
                    <strong>30+</strong>
                    <span>Tenants housed</span>
                  </div>
                  <div>
                    <strong>5+</strong>
                    <span>Years open</span>
                  </div>
                </div>
              </div>
              <div className="collage">
                <div className="media main">
                  <img src={heroMainImg} alt="Common area of the boarding house" loading="lazy" />
                  <div className="img-slot">Main boardinghouse photo goes here</div>
                </div>
                <div className="media sub">
                  <img src={heroSmallImg} alt="A tenant room" loading="lazy" />
                  <div className="img-slot">Small photo</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="gallery">
          <div className="container">
            <h2 className="section-title">Take a look inside</h2>
            <p className="section-sub">Rooms, common areas, and the neighborhood.</p>
            <Gallery />
          </div>
        </section>

        <section className="section" id="pricing" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="pricing-panel">
              <h2 className="section-title">Rent pricing and location</h2>
              <div className="pricing-grid">
                <div
                  className="map-slot"
                  id="map"
                  ref={mapRef}
                  role="region"
                  aria-label="Map showing Emerita Ladies Boarding House"
                />

                <div className="pricing-col">
                  <h3>Rent pricing</h3>
                  <div className="rooms">
                    <div className="room">
                      <div className="media">
                        <img src={room1Img} alt="Room 1" loading="lazy" />
                        <div className="img-slot">Room 1 photo</div>
                      </div>
                      <div className="room-body">
                        <h4>Room 1</h4>
                        <p className="price">
                          ₱1,800 <span>/ month</span>
                        </p>
                        <ul>
                          <li>Inclusion one</li>
                          <li>Inclusion two</li>
                          <li>Inclusion three</li>
                        </ul>
                      </div>
                    </div>
                    <div className="room">
                      <span className="badge">Popular</span>
                      <div className="media">
                        <img src={room2Img} alt="Room 2" loading="lazy" />
                        <div className="img-slot">Room 2 photo</div>
                      </div>
                      <div className="room-body">
                        <h4>Room 2</h4>
                        <p className="price">
                          ₱1,200<span>/ month</span>
                        </p>
                        <ul>
                          <li>Inclusion one</li>
                          <li>Inclusion two</li>
                          <li>Inclusion three</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                  <a href="#contact" className="btn btn-primary tour">
                    Take a tour
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="faq" style={{ paddingTop: 0 }}>
          <div className="container">
            <h2 className="section-title">Frequently asked questions</h2>
            <p className="section-sub">Quick answers to what tenants ask us most.</p>
            <div className="faq-list">
              <details className="faq-item" name="faq" open>
                <summary>
                  How do I pay my rent?
                  <Icon id="i-down" />
                </summary>
                <p>
                  Log in to your tenant account, open your bill, and pay by scanning the QR code, or send a cash
                  payment notice after you hand over cash.
                </p>
              </details>
              <details className="faq-item" name="faq">
                <summary>
                  What happens if I pay late?
                  <Icon id="i-down" />
                </summary>
                <p>
                  Your bill has a grace period. After it ends, a penalty is added for each day past the due date, and
                  you can see it before you pay.
                </p>
              </details>
              <details className="faq-item" name="faq">
                <summary>
                  How do I reserve a room?
                  <Icon id="i-down" />
                </summary>
                <p>
                  Register an account and pay the room reservation fee. Your unit is locked for you until your tenancy
                  starts.
                </p>
              </details>
            </div>
          </div>
        </section>

        <section className="section" id="contact" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="contact-panel">
              <h2 className="section-title">Contact us</h2>
              <p className="section-sub">Questions about a room or your account? Reach out to the landlady.</p>
              <div className="contact-grid">
                <div className="contact-item">
                  <Icon id="i-pin" />
                  <div>
                    <h3>Address</h3>
                    <p>
                      (Balite Compound, Behind CNC Shopping Center) P-2, Brgy. 3, Fortich St., Malaybalay City,
                      Bukidnon, 8700
                    </p>
                  </div>
                </div>
                <a className="contact-item" href="tel:+639208759820">
                  <Icon id="i-phone" />
                  <div>
                    <h3>Phone</h3>
                    <p>0920 875 9820</p>
                  </div>
                </a>
                <a className="contact-item" href="mailto:emerita@example.com">
                  <Icon id="i-mail" />
                  <div>
                    <h3>Email</h3>
                    <p>emerita@example.com</p>
                  </div>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <span>© 2026 Emerita Ladies’ Boarding House</span>
          <span>Developed by Axtech Team</span>
          <Link to="/login">Tenant login</Link>
        </div>
      </footer>
    </div>
  );
}
