(function () {
  function showAlert(message, success = false, target = "alert-box") {
    const element = document.getElementById(target);
    if (!element) return;
    element.textContent = message;
    element.className = success ? "alert success" : "alert error";
    element.hidden = false;
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(String(value || "").trim());
  }

  window.AppHelpers = Object.freeze({ showAlert, isValidEmail });
})();