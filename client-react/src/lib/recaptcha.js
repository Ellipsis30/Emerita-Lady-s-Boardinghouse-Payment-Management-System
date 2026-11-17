// Fallback public site key. The server only returns a site key when one is
// configured in Technical Settings, so the front-end keeps its own.
export const RECAPTCHA_SITE_KEY =
  import.meta.env.VITE_RECAPTCHA_SITE_KEY || '6LcywxQuAAAAAKIEx6H1GHjOopDv4oRwTzS34NKL';
