(function () {
  function requireToken(storageKey, loginPath) {
    const token = localStorage.getItem(storageKey);
    if (!token) {
      window.location.replace(loginPath);
      return null;
    }
    return token;
  }

  window.AuthGuard = Object.freeze({ requireToken });
})();