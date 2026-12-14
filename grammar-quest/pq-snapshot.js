/* pq-snapshot.js - takes ONE read-only copy of everything already in this
   browser before the new apps change anything, so there is a way back.

   Loads first, before family-wallet.js and family-sync.js. It never
   overwrites a snapshot it has already taken, so a second visit cannot
   capture already-migrated data. It never throws: if storage is full or
   blocked the app carries on without a snapshot, and records that fact. */
(function (root) {
  'use strict';
  var KEY = 'familyApps.preSwitchover.v1';
  var FLAG = 'familyApps.preSwitchover.status.v1';
  var IMPORTANT = /^(familyApps|mathArena|langQuest|languageQuest|codeQuest|musicQuest|grammarQuest|securityQuest|questKit|groveKit)\./;

  function readAll(filter) {
    var out = {}, ls = root.localStorage, i, k;
    for (i = 0; i < ls.length; i++) {
      k = ls.key(i);
      if (k === KEY || k === FLAG) continue;
      if (filter && !filter.test(k)) continue;
      out[k] = ls.getItem(k);
    }
    return out;
  }
  function note(status, extra) {
    try { root.localStorage.setItem(FLAG, JSON.stringify(Object.assign({ at: new Date().toISOString(), status: status }, extra || {}))); } catch (e) {}
  }

  try {
    var ls = root.localStorage;
    if (!ls) return;
    if (ls.getItem(KEY)) return;                 // already have one: never replace it

    var all = readAll(null);
    var n = Object.keys(all).length;
    if (!n) { note('nothing-to-save'); return; } // fresh browser: nothing at risk

    try {
      ls.setItem(KEY, JSON.stringify({ at: new Date().toISOString(), scope: 'all', keys: n, data: all }));
      note('saved', { scope: 'all', keys: n });
    } catch (e) {
      // Storage full. Fall back to just the keys that carry progress and the wallet.
      try {
        var some = readAll(IMPORTANT), m = Object.keys(some).length;
        ls.setItem(KEY, JSON.stringify({ at: new Date().toISOString(), scope: 'important', keys: m, data: some }));
        note('saved', { scope: 'important', keys: m });
      } catch (e2) {
        note('not-saved', { reason: 'storage full' });
      }
    }
  } catch (e) {
    note('not-saved', { reason: 'storage unavailable' });
  }
})(window);
