(function () {
  const { protocol, hostname } = window.location;
  window.APP_CONFIG = Object.freeze({
    API_BASE: `${protocol === "https:" ? "https:" : "http:"}//${hostname || "localhost"}:5000`,
    // Paste the public reCAPTCHA v2 site key here after registering this frontend origin.
    RECAPTCHA_SITE_KEY: "6LcywxQuAAAAAKIEx6H1GHjOopDv4oRwTzS34NKL",
  });
})();