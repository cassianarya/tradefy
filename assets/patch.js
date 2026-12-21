/* ============================================================
   Tradefy — final tidy-up
     1. clears any old service worker + caches, so phones stop
        showing last week's version of the app
     2. strips the helper lines under the login buttons on both
        screens (demo chip, desk link, download link, notes)
   ============================================================ */
(function () {
  'use strict';

  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations()
        .then(function (rs) { rs.forEach(function (r) { r.unregister(); }); })
        .catch(function () {});
    }
    if (window.caches && caches.keys) {
      caches.keys()
        .then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); })
        .catch(function () {});
    }
  } catch (e) {}

  var STRIP = ['.lg-demo', '.lg-note', '.lg-admin'];

  function clean() {
    var card = document.querySelector('.lg-card');
    if (!card) return;
    for (var i = 0; i < STRIP.length; i++) {
      var found = card.querySelectorAll(STRIP[i]);
      for (var j = 0; j < found.length; j++) found[j].remove();
    }
  }

  clean();
  try {
    new MutationObserver(function () { clean(); })
      .observe(document.body, { childList: true, subtree: true });
  } catch (e) {
    setInterval(clean, 600);
  }
})();
