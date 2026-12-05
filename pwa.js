/* Installable app: registers the service worker and shows an "Install app" link where the browser offers one.
   iPhones have no install prompt: there the visitor uses Share, then Add to Home Screen, and the icon and name come from the page. */
(function () {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  var link = document.getElementById('pwa-install'), later = null;
  if (!link) return;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); later = e; link.hidden = false; });
  link.addEventListener('click', function (e) {
    e.preventDefault(); if (!later) return;
    later.prompt(); later.userChoice.finally(function () { later = null; link.hidden = true; });
  });
  window.addEventListener('appinstalled', function () { link.hidden = true; });
})();
