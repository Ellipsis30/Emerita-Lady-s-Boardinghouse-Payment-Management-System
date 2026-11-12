const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ── Mobile menu: open/close, and close again after tapping a link ──
const menuBtn = $("#menu-btn");
const navLinks = $("#nav-links");
const setMenu = (open) => {
  navLinks.classList.toggle("open", open);
  menuBtn.setAttribute("aria-expanded", open);
  menuBtn.textContent = open ? "✕" : "☰";
};
menuBtn.addEventListener("click", () => setMenu(!navLinks.classList.contains("open")));
$$("a", navLinks).forEach((a) => a.addEventListener("click", () => setMenu(false)));
document.addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

// ── Navbar shadow once the page is scrolled ──
const nav = $(".nav");
const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 8);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

// ── Highlight the nav link of the section in view ──
const sections = $$("main section[id]");
if ("IntersectionObserver" in window) {
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      $$("a", navLinks).forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  sections.forEach((s) => spy.observe(s));

  // ── Count-up numbers (data-count) when they scroll into view ──
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const counter = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      counter.unobserve(en.target);
      const el = en.target, end = +el.dataset.count, suffix = el.dataset.suffix || "";
      if (reduce) return;
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min((t - t0) / 1200, 1);
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suffix;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.6 });
  $$("[data-count]").forEach((el) => counter.observe(el));
}

// ── FAQ: keep only one answer open at a time ──
$$(".faq-item").forEach((d) =>
  d.addEventListener("toggle", () => {
    if (d.open) $$(".faq-item").forEach((o) => o !== d && (o.open = false));
  })
);

// ── Map (Leaflet / OpenStreetMap) ──
// Tiles are an external API, so nothing (not even Leaflet) is requested
// unless the server says the `openstreetmap` kill switch is ON.
const mapContainer = $("#map");
if (mapContainer) {
  let mapInstance = null;
  let leafletLoading = false;

  const showMapUnavailable = () => {
    if (mapInstance) {
      mapInstance.remove();
      mapInstance = null;
    }
    mapContainer.textContent = "Map temporarily unavailable.";
    mapContainer.style.display = "flex";
    mapContainer.style.alignItems = "center";
    mapContainer.style.justifyContent = "center";
    mapContainer.style.color = "#62727a";
    mapContainer.style.fontSize = "14px";
  };

  const defaultTileUrl = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  let tileUrl = defaultTileUrl;
  const location = [8.15639, 125.1263078]; // from the Google Maps link (@lat,lng)
  const startMap = () => {
    if (!window.L) return showMapUnavailable();
    mapContainer.textContent = "";
    mapContainer.style.display = "block";
    mapInstance = window.L.map(mapContainer, { scrollWheelZoom: false }).setView(location, 17);
    window.L.tileLayer(tileUrl, {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(mapInstance);
    window.L.marker(location).addTo(mapInstance).bindPopup("Emerita Ladies’ Boarding House").openPopup();
    mapInstance.on("click", () => mapInstance.scrollWheelZoom.enable()); // avoids hijacking page scroll
  };

  const loadLeaflet = () => {
    if (leafletLoading) return;
    leafletLoading = true;
    if (window.L) {
      leafletLoading = false;
      return startMap();
    }
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(css);
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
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
  const flagsUrl = `${(window.APP_CONFIG && window.APP_CONFIG.API_BASE) || ""}/api/public/feature-flags`;
  const syncMap = () => {
    fetch(flagsUrl)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("flags unavailable"))))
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
  window.addEventListener("focus", syncMap);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncMap();
  });
}