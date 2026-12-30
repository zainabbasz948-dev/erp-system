// ===== auth.js =====
// Basic login check and automatic logout after no activity.
// Every page except index.html loads this file.

(function () {
  var TIMEOUT_MINUTES = 30;   // change this number to use another time
  var limit = TIMEOUT_MINUTES * 60 * 1000;

  var loggedIn = false;
  try {
    loggedIn = sessionStorage.getItem("efs_user") !== null;
  } catch (e) {}

  if (!loggedIn) {
    window.location.replace("index.html");
    return;
  }

  function logout(message) {
    try {
      sessionStorage.removeItem("efs_user");
      sessionStorage.removeItem("efs_last");
    } catch (e) {}
    if (message) alert(message);
    window.location.replace("index.html");
  }

  var timeoutMessage = "You were logged out because there was no activity for " +
                       TIMEOUT_MINUTES + " minutes. Please log in again.";

  // Time of the last activity (kept in the session so it works across pages)
  var last = Date.now();
  try {
    var saved = Number(sessionStorage.getItem("efs_last"));
    if (saved) {
      if (Date.now() - saved > limit) {
        logout(timeoutMessage);
        return;
      }
      last = saved;
    }
  } catch (e) {}

  var lastWrite = 0;
  function activity() {
    last = Date.now();
    if (last - lastWrite > 10000) {   // save at most every 10 seconds
      lastWrite = last;
      try { sessionStorage.setItem("efs_last", String(last)); } catch (e) {}
    }
  }

  ["click", "keydown", "mousemove", "scroll", "touchstart"].forEach(function (name) {
    window.addEventListener(name, activity, { passive: true });
  });

  activity();   // opening a page counts as activity

  setInterval(function () {
    try {
      var stored = Number(sessionStorage.getItem("efs_last"));
      if (stored > last) last = stored;   // activity on another page of this tab
    } catch (e) {}
    if (Date.now() - last > limit) {
      logout(timeoutMessage);
    }
  }, 30000);
})();