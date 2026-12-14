/* pq-hold-tokens.js - holds Soren's tokens exactly as they are.

   family-wallet.js's migrateApp() moves tokens into the shared wallet and
   stamps migrated[app].tokens, which makes it one-way and once-only. This
   wraps migrateApp so the token count it receives is always 0.

   Because migrateApp only stamps that flag when tokens > 0, nothing is
   burned: tokens stay where they are, and the conversion is still possible
   later by deleting this file and its script tag. Rupees and owned items
   are passed through untouched. */
(function (root) {
  'use strict';
  var held = root.FamilyWallet;

  function wrap(fw) {
    if (!fw || typeof fw.migrateApp !== 'function' || fw.__tokensHeld) return fw;
    var orig = fw.migrateApp;
    fw.migrateApp = function (app, opts) {
      var safe = {};
      if (opts) for (var k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) safe[k] = opts[k];
      safe.tokens = 0;
      return orig.call(this, app, safe);
    };
    try { Object.defineProperty(fw, '__tokensHeld', { value: true, enumerable: false }); }
    catch (e) { fw.__tokensHeld = true; }
    return fw;
  }

  try {
    Object.defineProperty(root, 'FamilyWallet', {
      configurable: true,
      enumerable: true,
      get: function () { return held; },
      set: function (v) { held = wrap(v); }
    });
    if (held) held = wrap(held);
  } catch (e) {
    try { if (root.FamilyWallet) wrap(root.FamilyWallet); } catch (e2) {}
  }
})(window);
