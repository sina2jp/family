/* Quest Hub: shows a plain message instead of a blank page if anything fails while loading. */
(function () {
  window.__QUEST_ERRORS = [];
  function show(m) {
    window.__QUEST_ERRORS.push(String(m));
    var d = document.getElementById('booterr');
    if (!d) {
      d = document.createElement('div'); d.id = 'booterr'; d.setAttribute('role', 'alert'); d.className = 'booterr';
      (document.body || document.documentElement).appendChild(d);
    }
    d.textContent = 'Something went wrong: ' + m + ' (reload the page to try again)';
  }
  window.__questError = function (e) { show((e && e.message) || e); };
  window.addEventListener('error', function (e) { if (e && e.message) show(e.message); });
  window.addEventListener('unhandledrejection', function (e) { show((e.reason && e.reason.message) || e.reason); });
})();
