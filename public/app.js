// Little Screen as a home screen app. Loaded on every page by src/site-chrome.js.
(function () {
  if ("serviceWorker" in navigator) {
    addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); }, { once: true });
  }

  function track(name, how) {
    if (typeof gtag === "function") gtag("event", name, { method: how });
  }

  var installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  if (installed) {
    // Phones keep an app's last page in memory for days. Load it again when
    // someone comes back after a few hours, so scores and cinema films are current.
    var STALE_MS = 3 * 60 * 60 * 1000, hiddenAt = 0;
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE_MS && navigator.onLine) location.reload();
    });
    return;
  }

  var box = document.getElementById("lsInstall"), btn = document.getElementById("lsInstallBtn"), steps = document.getElementById("lsInstallSteps");
  if (!box) return;

  // Android and desktop Chrome or Edge: the browser offers its own install box.
  // Hold it back until the button is tapped, so nothing pops up by itself.
  var offer = null;
  addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); offer = e; box.hidden = false; });
  addEventListener("appinstalled", function () { box.hidden = true; track("app_install", "prompt"); });

  // iPhone and iPad have no install box, so the button shows the steps. Browsers
  // inside other apps (Instagram, TikTok, Facebook) can't do it at all.
  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var insideApp = /FBAN|FBAV|Instagram|TikTok|musical_ly|BytedanceWebview|LinkedInApp/i.test(ua) || !/Safari\//.test(ua);
  if (ios && !insideApp) box.hidden = false;

  btn.addEventListener("click", function () {
    if (offer) {
      var o = offer; offer = null; // each offer can only be used once
      o.prompt();
      o.userChoice.then(function (c) { if (c.outcome !== "accepted") box.hidden = true; });
      return;
    }
    var open = !steps.textContent;
    btn.setAttribute("aria-expanded", String(open));
    if (!open) { steps.textContent = ""; return; }
    var saved = 0;
    try { saved = JSON.parse(localStorage.getItem("ls_watchlist") || "[]").length; } catch (e) {}
    steps.innerHTML = '<p style="margin:10px 0 0">Open your browser’s <b>Share</b> menu (in newer versions of Safari, tap <b>•••</b> first). Scroll down, tap <b>Add to Home Screen</b>, then <b>Add</b>.</p>' +
      (saved ? '<p style="margin:8px 0 0">Your saved list stays in this browser. The home screen version starts a new one.</p>' : "");
    track("app_install_steps", "ios");
  });
})();
