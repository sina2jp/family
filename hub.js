/*! hub.js - the Family Hub: the grown-up's one place (setup checklist + dashboard), and the join page for his laptop.
 *  1.4: tokens only (🪙) + the Today plan editor (familyApps.today.v1) and today's status. */
(function () {
  'use strict';
  var FS = window.FamilySync, FW = window.FamilyWallet, Codes = window.FamilyCodes, QR = window.QR;
  var K = FS.KEYS;
  var PREVIEW = !!window.__HUB_PREVIEW__;
  var HUB_KEY = 'familyApps.hub.v1'; // grown-up laptop only: which optional steps were skipped
  var SITE = PREVIEW ? 'https://sina2jp.github.io/' : new URL('../', location.href).href;
  var HUB_URL = PREVIEW ? 'https://sina2jp.github.io/family/' : new URL('./', location.href).href.split('#')[0];
  var HUB_VERSION = '1.4.0';
  // 1.3: the apps come from the wallet's registry (FW.APPS / FW.APP_INFO). The Hub adds its own look per app (icon, the
  // deeper Hub color, the short table label, the path from the site root), in the contract's order; an app the registry
  // adds later shows up too, with its registry name and color.
  // 1.4: `plan` is the short name in the Today plan and today's status ("Math 20/20 · Grammar & Spelling 8/15").
  var LOOK = {
    math: { name: 'Math Arena', plan: 'Math', path: 'math-arena/', icon: 'medallion_light', color: '#b8860b', short: 'Math' },
    language: { name: 'Language Quest', plan: 'Language', path: 'language-quest/', icon: 'medallion_forest', color: '#2f7d3b', short: 'Lang.' },
    code: { name: 'Code Quest', plan: 'Code', path: 'code-quest/', icon: 'medallion_fire', color: '#b8442e', short: 'Code' },
    music: { name: 'Music Quest', plan: 'Music', path: 'music-quest/', icon: 'medallion_water', color: '#2e64a8', short: 'Music' },
    grammar: { name: 'Grammar & Spelling Quest', plan: 'Grammar & Spelling', path: 'grammar-quest/', icon: 'lesson_scroll', color: '#6e45ad', short: 'Gram.' },
    security: { name: 'Security Quest', plan: 'Security', path: 'security-quest/', icon: 'shield.svg', color: '#1d7f75', short: 'Sec.' },
  };
  var ORDER = Object.keys(LOOK);
  var APPS = (Array.isArray(FW.APPS) && FW.APPS.length ? FW.APPS.slice() : ORDER.slice())
    .map(function (id, i) { return { id: id, i: i, k: ORDER.indexOf(id) < 0 ? ORDER.length + i : ORDER.indexOf(id) }; })
    .sort(function (a, b) { return a.k - b.k; })
    .map(function (x) {
      var id = x.id, info = (FW.APP_INFO && FW.APP_INFO[id]) || {}, l = LOOK[id] || {}, name = l.name || info.name || id;
      return { id: id, name: name, plan: l.plan || name.replace(/ (Quest|Arena)$/, ''), path: l.path || String(info.path || id + '/').replace(/^(\.\.\/)+/, ''), icon: l.icon || 'lesson_scroll', color: l.color || info.color || '#5a6b62', short: l.short || (name.split(' ')[0].length > 6 ? name.slice(0, 4) + '.' : name.split(' ')[0]) };
    });
  var NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  function allApps(word) { return 'all ' + (word ? NUM[APPS.length] || APPS.length : APPS.length) + ' apps'; }
  function appById(id) { return APPS.filter(function (a) { return a.id === id; })[0] || null; }
  function listNames() { var n = APPS.map(function (a) { return a.name; }); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n.join(''); }
  var IMG = window.__HUB_IMG__ || {};
  function img(name) { return IMG[name] || 'kit/' + (/\.(svg|webp|png)$/.test(name) ? name : name + '.webp'); }
  var root = document.getElementById('app');
  var stash = { join: null, importText: '' };
  var ui = { open: null, msg: {}, pair: null, test: null, pendingApprove: {} };

  // ---------- tiny DOM helper ----------
  function h(tag, attrs) {
    var parts = tag.split('.'), e = document.createElement(parts[0] || 'div');
    if (parts.length > 1) e.className = parts.slice(1).join(' ');
    attrs = attrs || {};
    for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'on') { for (var ev in v) e.addEventListener(ev, v[ev]); }
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k in e && k !== 'list' && k !== 'type') { try { e[k] = v; } catch (x) { e.setAttribute(k, v); } }
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(e, c) { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(function (x) { add(e, x); }); else e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  var LS = window.__HUB_STORAGE__ || (function () { try { var s = window.localStorage; s.getItem('x'); return s; } catch (e) { return null; } })();
  function raw(k) { try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } }
  function readJSON(k) { try { var v = raw(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function prefs() { var p = readJSON(HUB_KEY) || {}; p.skipped = p.skipped || {}; return p; }
  function setPref(fn) { var p = prefs(); fn(p); try { if (LS) LS.setItem(HUB_KEY, JSON.stringify(p)); } catch (e) {} }
  function ago(t) {
    var ms = Date.now() - (typeof t === 'number' ? t : Date.parse(t || ''));
    if (!isFinite(ms)) return '—';
    if (ms < 90000) return 'just now';
    if (ms < 3600000) return Math.round(ms / 60000) + ' min ago';
    if (ms < 86400000 * 1.5) return Math.round(ms / 3600000) + ' h ago';
    return Math.round(ms / 86400000) + ' days ago';
  }
  function when(t) { var d = new Date(t); return isFinite(d) ? d.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : ''; }
  function clearHash() { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; } }
  function appIcon(a, size) { return h('img.appicon', { src: img(a.icon), alt: '', width: size || 36, height: size || 36 }); }

  // ---------- boot ----------
  function readHash() {
    var hash = location.hash || '';
    if (/[#&]join=/.test(hash)) { stash.join = FS.parseJoin(hash); clearHash(); return 'join'; }
    if (/[#&]import=/.test(hash)) { try { stash.importText = decodeURIComponent((hash.split('import=')[1] || '').split('&')[0]); } catch (e) { stash.importText = ''; } clearHash(); ui.open = 'codes'; return 'import'; }
    return '';
  }
  function boot() {
    var kind = readHash();
    registerToday(); // 1.4: familyApps.today.v1 (sync 1.3.3 does not know it yet), before the first pull and the first write
    FS.start({ app: 'hub' });
    FS.onUpdate(function () { if (!stash.join) schedule(); });
    FS.onStatus(function () { if (!stash.join) schedule(); });
    // an import or join link opened while the Hub is already open only changes the #fragment (no reload)
    window.addEventListener('hashchange', function () { var k = readHash(); if (k === 'join') renderJoin(); else if (k === 'import') route(); });
    if (kind === 'join') return renderJoin();
    route();
  }
  var pending = null;
  function schedule() {
    if (pending) return;
    pending = setTimeout(function () {
      pending = null;
      var a = document.activeElement;
      if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && root.contains(a)) return schedule();
      route();
    }, 250);
  }
  function route() {
    var r = FS.role();
    if (r === 'grownup') return renderHub();
    if (r === 'kid') return renderKidHome();
    return renderWelcome();
  }
  function shell(title, sub, kid) {
    clear(root);
    var top = h('header.top' + (kid ? '.kid' : ''), null,
      h('div.brand', null, h('img.brandimg', { src: img('lesson_scroll'), alt: '', width: 40, height: 40 }), h('div', null, h('h1', { text: title }), sub ? h('p.sub', { text: sub }) : null)),
      h('div.topright', { id: 'topright' }));
    root.appendChild(top);
    if (FS.isConnected()) FS.mountStatus(top.querySelector('#topright'), { showRole: true });
    var main = h('main');
    root.appendChild(main);
    return main;
  }

  // ---------- welcome (this browser is not connected) ----------
  function renderWelcome() {
    var main = shell('Family Hub', 'Set up ' + allApps(true).replace('apps', 'learning apps') + ' once, here on your laptop.');
    var input = h('input.inp', { type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec', 'aria-label': 'Family backend address', spellcheck: false, autocomplete: 'off' });
    var msg = h('p.msg', { role: 'status' });
    var btn = h('button.btn.primary.big', { text: 'Set up our family', on: { click: function () {
      btn.disabled = true; msg.className = 'msg'; msg.textContent = 'Setting up…';
      FS.createFamily({ endpoint: input.value.trim() }).then(function () { route(); }, function (e) {
        btn.disabled = false; msg.className = 'msg bad';
        msg.textContent = e && e.code === 'exists' ? 'This backend already has a family. Use "Already set up?" below with your family link.' : (e && e.message) || 'That did not work.';
      });
    } } });
    var join = h('input.inp', { type: 'text', placeholder: 'https://sina2jp.github.io/family/#join=…', 'aria-label': 'Family link', autocomplete: 'off' });
    var jmsg = h('p.msg');
    main.appendChild(h('section.card.hero', null,
      h('h2', { text: 'Set up our family' }),
      h('p', { text: 'One place for the PIN, rewards, setup codes, the AI key and the look of ' + allApps(true) + '. Each of his laptops picks it all up after one link. You see his week here.' }),
      h('label.lbl', { text: 'Family backend address (the web app URL from DEPLOY.md, ends with /exec)' }), input, btn, msg,
      stash.importText ? h('p.note', { text: 'Your private setup codes are ready. They are imported right after setup.' }) : null));
    main.appendChild(h('details.card.small', null, h('summary', { text: 'Already set up on another laptop?' }),
      h('p', { text: 'Paste your family link (Connect each laptop › link) to make this browser a second grown-up device.' }), join,
      h('button.btn', { text: 'Connect as a grown-up', on: { click: function () {
        var j = FS.parseJoin(join.value);
        if (!j) { jmsg.textContent = 'That is not a family link.'; return; }
        jmsg.textContent = 'Connecting…';
        FS.connect(Object.assign({}, j, { role: 'grownup' })).then(route, function (e) { jmsg.textContent = (e && e.message) || 'That did not work.'; });
      } } }), jmsg));
    if (PREVIEW) input.value = 'https://script.google.com/macros/s/AKfycbPreviewOnlyNotARealDeployment0000000000/exec';
    else fetch('endpoint.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.endpoint && !input.value) input.value = j.endpoint; }, function () {});
  }

  // ---------- grown-up hub ----------
  var STEPS = [
    { id: 'pin', title: 'One PIN for ' + allApps(), icon: 'key_small' },
    { id: 'rewards', title: 'Rewards', icon: 'chest_closed' },
    { id: 'codes', title: 'Private setup codes', icon: 'lesson_scroll' },
    { id: 'ai', title: 'AI key (optional)', icon: 'ocarina_fairy' },
    { id: 'look', title: 'One look for all apps', icon: 'heart_container' },
    { id: 'connect', title: 'Connect each laptop he uses', icon: 'compass' },
  ];
  // ---------- his laptops (several are fine since 1.1) ----------
  function devMeta() { var m = readJSON(K.devices || 'familyApps.devices.v1') || {}; m.names = m.names || {}; m.removed = m.removed || {}; return m; }
  function removedNow(d, meta) { var r = meta.removed[d.id]; return !!r && !(Date.parse(d.lastSeen || '') > Date.parse(r)); }
  function allKids() { return (FS.mirror().devices || []).filter(function (d) { return d.role === 'kid' && !/^check-deploy/.test(d.id); }).sort(function (a, b) { return String(a.firstSeen).localeCompare(String(b.firstSeen)); }); }
  function kidDevices() { var meta = devMeta(); return allKids().filter(function (d) { return !removedNow(d, meta); }); }
  function labelOf(d) { var meta = devMeta(), all = allKids(), i = -1; for (var j = 0; j < all.length; j++) if (all[j].id === d.id) i = j; return meta.names[d.id] || 'Laptop ' + (i >= 0 ? i + 1 : all.length + 1); }
  function newest(list) { return list.slice().sort(function (a, b) { return Date.parse(b.lastSeen || 0) - Date.parse(a.lastSeen || 0); })[0]; }
  function stepState(id) {
    var p = prefs();
    if (id === 'pin') return FS.pinIsSet() ? { done: true, text: 'Set · unlocks the grown-up corner in every app' } : { done: false, text: 'Not set yet' };
    if (id === 'rewards') { var r = readJSON(K.rewards); if (!r) return { done: false, text: 'Using the default list' }; var pet = (r.rewards || []).some(function (x) { return /our pet/i.test(x.text); }); return { done: true, text: (r.rewards || []).length + ' rewards · up to ' + r.weeklyCap + ' a week' + (pet ? ' · rename the pet reward' : ''), warn: pet }; }
    if (id === 'codes') { var a = readJSON('mathArena.v3.schoolSync.v1'), b = readJSON('musicQuest.myLessons.v1'); if (a || b) return { done: true, text: [a ? 'Math school sync ✔' : null, b ? 'Music lessons ✔' : null].filter(Boolean).join(' · ') }; return p.skipped.codes ? { done: true, text: 'Skipped for now' } : { done: false, text: 'Paste the MA1: / MQ1: codes' }; }
    if (id === 'ai') { var key = raw(K.aiKey) || ''; return key ? { done: true, text: 'Saved · encrypted on the way to his laptops' } : p.skipped.ai ? { done: true, text: 'Skipped (apps work without it)' } : { done: false, text: 'Optional: for the AI helpers' }; }
    if (id === 'look') { var l = FS.look(); return l ? { done: true, text: l === 'grove' ? 'Starlit Grove' : 'Hyrule' } : { done: false, text: 'Hyrule unless you choose' }; }
    if (id === 'connect') { var k = kidDevices(), n = newest(k); return k.length ? { done: true, text: k.length + (k.length === 1 ? ' laptop' : ' laptops') + ' connected · last used ' + ago(n.lastSeen) } : { done: false, text: 'Open one link on each laptop he uses' }; }
    return { done: false, text: '' };
  }
  function renderHub() {
    if (stash.importText) { var t = stash.importText; stash.importText = ''; importCodes(t); ui.open = 'codes'; }
    var main = shell('Family Hub', 'Your laptop · grown-up');
    var states = STEPS.map(function (s) { return stepState(s.id); });
    var doneN = states.filter(function (s) { return s.done; }).length, allDone = doneN === STEPS.length;
    if (ui.open == null && !allDone) { for (var i = 0; i < STEPS.length; i++) if (!states[i].done) { ui.open = STEPS[i].id; break; } }
    var list = h('section.checklist' + (allDone && !ui.showSetup ? '.compact' : ''), { id: 'checklist' },
      h('div.sechead', null, h('h2', { text: allDone ? 'Setup ✔ (6 of 6)' : 'Set up once (' + doneN + ' of 6 done)' }),
        allDone ? h('button.btn.link', { text: ui.showSetup ? 'Hide setup' : 'Change setup', on: { click: function () { ui.showSetup = !ui.showSetup; ui.open = null; route(); } } }) : null));
    var grid = h('div.steps');
    STEPS.forEach(function (s, i) {
      var st = states[i], open = ui.open === s.id && (!allDone || ui.showSetup);
      var card = h('article.step' + (st.done ? '.done' : '') + (open ? '.open' : '') + (st.warn ? '.warn' : ''), { id: 'step-' + s.id, 'data-step': s.id },
        h('button.stephead', { 'aria-expanded': open ? 'true' : 'false', on: { click: function () { ui.open = open ? '' : s.id; route(); } } },
          h('span.tick', { text: st.done ? '✔' : String(i + 1), 'aria-label': st.done ? 'done' : 'step ' + (i + 1) }),
          h('img.stepimg', { src: img(s.icon), alt: '', width: 34, height: 34 }),
          h('span.steptext', null, h('b', { text: s.title }), h('small', { text: st.text }))),
        open ? h('div.stepbody', null, stepBody(s.id)) : null);
      grid.appendChild(card);
    });
    if (!allDone || ui.showSetup) list.appendChild(grid);
    else list.appendChild(h('div.ticks', null, STEPS.map(function (s) { return h('span.minitick', { text: '✔ ' + s.title }); })));
    var dash = dashboard();
    if (allDone) { main.appendChild(dash); main.appendChild(list); } else { main.appendChild(list); main.appendChild(dash); }
    main.appendChild(footer());
  }
  function say(id, text, bad) { ui.msg[id] = { text: text, bad: !!bad }; }
  function msgFor(id) { var m = ui.msg[id]; return h('p.msg' + (m && m.bad ? '.bad' : ''), { role: 'status', text: m ? m.text : '' }); }
  function stepBody(id) {
    if (id === 'pin') return pinBody();
    if (id === 'rewards') return rewardsBody();
    if (id === 'codes') return codesBody();
    if (id === 'ai') return aiBody();
    if (id === 'look') return lookBody();
    if (id === 'connect') return connectBody();
  }
  function pinBody() {
    var a = h('input.inp.pin', { type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: '4 digits', autocomplete: 'new-password', 'aria-label': 'New PIN' });
    var b = h('input.inp.pin', { type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: 'again', autocomplete: 'new-password', 'aria-label': 'Repeat PIN' });
    return [h('p', { text: 'This PIN unlocks the grown-up corner in ' + listNames() + '. It replaces any PIN set inside the apps.' }),
      h('div.row', null, a, b, h('button.btn.primary', { text: FS.pinIsSet() ? 'Change PIN' : 'Save PIN', on: { click: function () {
        if (!/^\d{4}$/.test(a.value)) { say('pin', 'Use 4 digits.', true); return route(); }
        if (a.value !== b.value) { say('pin', 'The two PINs are different.', true); return route(); }
        FS.setPin(a.value).then(function () { say('pin', 'Saved. His laptops get it on their next sync.'); ui.open = next('pin'); route(); }, function (e) { say('pin', e.message, true); route(); });
      } } })), msgFor('pin')];
  }
  function next(id) { for (var i = 0; i < STEPS.length; i++) if (STEPS[i].id === id) { for (var j = i + 1; j < STEPS.length; j++) if (!stepState(STEPS[j].id).done) return STEPS[j].id; } return ''; }
  function currentRewards() {
    var r = readJSON(K.rewards), ws = (r && r.wallet) || {};
    var conf = !!(r && r.tokens && typeof r.tokens === 'object'), tk = (r && r.tokens) || {}, tp = tk.ticketPrice || 6;
    // a reward's own price, else the ticket price; before token settings exist (a wallet from 1.2), an old cost of N
    // counts as N x 6 tokens
    var list = (r && Array.isArray(r.rewards) && r.rewards.length ? r.rewards : FW.DEFAULT_REWARDS).map(function (x) { var c = (ws.costs && ws.costs[x.id]) || 1; return { id: x.id, emoji: x.emoji, text: x.text, cost: c, price: (tk.prices && tk.prices[x.id]) || (!conf && ws.costs && ws.costs[x.id] ? Math.max(1, c * 6) : tp) }; });
    return { list: list, weeklyCap: r && r.weeklyCap != null ? r.weeklyCap : 5 };
  }
  // 1.4: no missed-day penalty from FW.NO_MISSED_FROM (2026-12-06) on. Token settings the Hub saves end every missed-day
  // period there, so a tab still on an older wallet stops it from that day too; earlier days keep their rule (and their
  // deductions in the ledger). No `missed` field meant the default rule from the start: kept, up to that day.
  var NO_MISSED_FROM = /^\d{4}-\d{2}-\d{2}$/.test(String(FW.NO_MISSED_FROM || '')) ? FW.NO_MISSED_FROM : '2026-12-06';
  function endMissed(t) {
    if (!t || typeof t !== 'object') return t;
    var list = Array.isArray(t.missed) ? t.missed : [{ from: '2000-01-01', to: null, goalMin: 20, take: 2 }];
    t.missed = list.filter(function (m) { return m && typeof m.from === 'string' && m.from < NO_MISSED_FROM; }).map(function (m) {
      var o = {}; for (var k in m) o[k] = m[k];
      if (o.to == null || o.to > NO_MISSED_FROM) o.to = NO_MISSED_FROM;
      return o;
    });
    return t;
  }
  function rewardsBody() {
    var cur = ui.rewardsDraft || (ui.rewardsDraft = currentRewards());
    var ts = withMirror(function () { return FW.tokenSettings(); }) || {};
    var rows = h('div.rewardrows');
    cur.list.forEach(function (r, i) {
      var pet = /our pet/i.test(r.text);
      rows.appendChild(h('div.rewardrow' + (pet ? '.pet' : ''), null,
        h('input.inp.emoji', { value: r.emoji, maxLength: 4, 'aria-label': 'Emoji', on: { input: function (e) { r.emoji = e.target.value; } } }),
        h('input.inp.rtext', { value: r.text, maxLength: 80, 'aria-label': 'Reward', on: { input: function (e) { r.text = e.target.value; } } }),
        h('label.price', null, h('input.inp.num', { type: 'number', min: 1, max: 100, value: r.price, 'aria-label': 'Price in tokens', on: { input: function (e) { r.price = Number(e.target.value); } } }), h('span', { text: ' 🪙' })),
        h('button.btn.icon', { title: 'Remove', 'aria-label': 'Remove reward', text: '×', on: { click: function () { cur.list.splice(i, 1); route(); } } }),
        pet ? h('p.hint', { text: 'Rename this one with your pet\'s name, e.g. "Play time with Biscuit". Names stay private: they live only in your Sheet and his laptop.' }) : null));
    });
    var cap = h('input.inp.num', { type: 'number', min: 0, max: 14, value: cur.weeklyCap, 'aria-label': 'Weekly cap', on: { input: function (e) { cur.weeklyCap = Number(e.target.value); } } });
    var pm = ts.perMinutes || 10, dm = ts.dailyMax != null ? ts.dailyMax : 6;
    return [h('p', { text: 'Tickets cost tokens (🪙). He earns 1 🪙 for every ' + pm + ' minutes of learning in any of the ' + APPS.length + ' apps, up to ' + dm + ' a day (see Time & tokens). You approve tickets here or with the PIN on his laptop.' }),
      rows,
      cur.list.length < 8 ? h('button.btn.link', { text: '+ Add a reward', on: { click: function () { cur.list.push({ id: 'r' + Date.now().toString(36), emoji: '🎁', text: 'New reward', cost: 1, price: ts.ticketPrice || 6 }); route(); } } }) : null,
      h('div.row.wrap', null, h('label.lbl.inline', null, 'Tickets per week (all apps): ', cap)),
      h('div.row', null, h('button.btn.primary', { text: 'Save rewards', on: { click: saveRewards } })), msgFor('rewards')];
  }
  function saveRewards() {
    var cur = ui.rewardsDraft;
    var list = cur.list.map(function (r) { return { id: String(r.id).slice(0, 40), emoji: (r.emoji || '🎁').slice(0, 8), text: String(r.text || '').trim().slice(0, 80) }; }).filter(function (r) { return r.text; });
    if (!list.length) { say('rewards', 'Keep at least one reward.', true); return route(); }
    var old = readJSON(K.rewards) || {}, prices = {}, defPrice = (old.tokens && old.tokens.ticketPrice) || 6;
    // own prices only where they differ from the ticket price (the rest follow it)
    cur.list.forEach(function (r) { var pr = Math.max(1, Math.min(100, Math.round(Number(r.price) || defPrice))); if (pr !== defPrice) prices[String(r.id).slice(0, 40)] = pr; });
    var tokensObj = endMissed(FW.makeTokenSettings(old.tokens, { prices: prices }));
    // 1.4: tokens only: the rewards, their prices and the weekly cap. No `wallet` part any more (a tab on an older
    // wallet keeps its own settings when it is missing).
    FS.setSetting(K.rewards, { version: 1, enabled: old.enabled !== false, tokensPerTicket: old.tokensPerTicket || 3, weeklyCap: isFinite(Number(cur.weeklyCap)) ? Math.max(0, Math.min(14, Math.round(Number(cur.weeklyCap)))) : 5, rewards: list, tokens: tokensObj, updatedAt: new Date().toISOString() });
    ui.rewardsDraft = null;
    say('rewards', /our pet/i.test(JSON.stringify(list)) ? 'Saved. Tip: rename "Play time with our pet".' : 'Saved for ' + allApps() + '.');
    ui.open = /our pet/i.test(JSON.stringify(list)) ? 'rewards' : next('rewards');
    route();
  }
  function importCodes(text) {
    var res = Codes.read(text), okN = 0, out = [];
    if (!res.length) { say('codes', 'No MA1: or MQ1: code found in that text.', true); return 0; }
    res.forEach(function (r) {
      if (r.error) { out.push((r.kind === 'math' ? 'Math Arena: ' : 'Music Quest: ') + r.error); return; }
      if (FS.setSetting(r.key, r.value)) { okN++; out.push((r.kind === 'math' ? 'Math Arena school sync: ' : 'Music Quest lessons: ') + r.summary + ' ✔'); }
    });
    say('codes', out.join(' · '), okN === 0);
    return okN;
  }
  function codesBody() {
    var ta = h('textarea.inp.codes', { rows: 3, placeholder: 'Paste the MA1:… and MQ1:… codes here (one or both)', 'aria-label': 'Setup codes', spellcheck: false });
    var a = readJSON('mathArena.v3.schoolSync.v1'), b = readJSON('musicQuest.myLessons.v1');
    return [h('p', { text: 'The two private codes stay private: an #import= link is read in this browser only (the part after # is never sent to a server) and is removed from the address bar right away.' }),
      h('ul.status', null,
        h('li', { text: a ? 'Math Arena school sync: ' + (a.programs || []).length + ' classes, ' + (a.weeks || []).length + ' weeks' + (a.importedAt ? ' · ' + when(a.importedAt) : '') : 'Math Arena school sync: not yet' }),
        h('li', { text: b ? 'Music Quest lessons: ' + (b.pieces || []).length + ' pieces' + (Codes.music.extras(b) ? ' · ' + Codes.music.extras(b) : '') + (b.importedAt ? ' · ' + when(b.importedAt) : '') : 'Music Quest lessons: not yet', 'data-codes': 'music' })),
      ta,
      h('div.row', null, h('button.btn.primary', { text: 'Import codes', on: { click: function () { if (importCodes(ta.value)) { ui.open = 'codes'; } route(); } } }),
        !(a || b) ? h('button.btn.link', { text: 'Skip for now', on: { click: function () { setPref(function (p) { p.skipped.codes = true; }); ui.open = next('codes'); route(); } } }) : null),
      msgFor('codes')];
  }
  function testKey(key) {
    if (PREVIEW) return Promise.resolve({ ok: true, n: 0, preview: true });
    return fetch('https://api.anthropic.com/v1/models', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } })
      .then(function (r) { return r.json().then(function (j) { return r.ok ? { ok: true, n: (j.data || []).length } : { ok: false, text: (j.error && j.error.message) || 'HTTP ' + r.status }; }); }, function () { return { ok: false, text: 'Could not reach Anthropic from this browser.' }; });
  }
  function aiBody() {
    var cur = raw(K.aiKey) || '';
    var inp = h('input.inp', { type: 'password', value: ui.aiDraft || '', placeholder: cur ? 'sk-ant-… (saved; paste a new one to replace)' : 'sk-ant-…', autocomplete: 'off', 'aria-label': 'Anthropic API key', spellcheck: false, on: { input: function (e) { ui.aiDraft = e.target.value; } } });
    var res = ui.test ? h('p.msg' + (ui.test.ok ? '' : '.bad'), { text: ui.test.ok ? (ui.test.preview ? 'Preview: on the real page this calls api.anthropic.com/v1/models.' : 'Key works ✔ (' + ui.test.n + ' models)') : 'Key test failed: ' + ui.test.text }) : null;
    return [h('p', { text: 'Optional. The AI helpers in the apps use it. Use a key from its own Console workspace with a low monthly spend limit. It travels to his laptops encrypted with your family secret; the Sheet only holds ciphertext.' }),
      h('div.row', null, inp,
        h('button.btn', { text: 'Test key', on: { click: function () { var k = inp.value.trim() || cur; if (!k) return; ui.test = { ok: true, text: '…' }; testKey(k).then(function (r) { ui.test = r; route(); }); } } }),
        h('button.btn.primary', { text: 'Save key', on: { click: function () { var k = inp.value.trim(); if (!/^sk-/.test(k)) { say('ai', 'That does not look like an Anthropic key (sk-…).', true); return route(); } FS.setSetting(K.aiKey, k); ui.test = null; ui.aiDraft = ''; say('ai', 'Saved. His laptop gets it encrypted.'); ui.open = next('ai'); route(); } } })),
      res,
      h('div.row', null, cur ? h('button.btn.link', { text: 'Remove the key', on: { click: function () { FS.setSetting(K.aiKey, null); say('ai', 'Removed from all devices on the next sync.'); route(); } } }) : h('button.btn.link', { text: 'Skip (no AI)', on: { click: function () { setPref(function (p) { p.skipped.ai = true; }); ui.open = next('ai'); route(); } } })),
      msgFor('ai')];
  }
  function lookBody() {
    var cur = FS.look() || 'hyrule';
    function opt(id, title, pic, text) {
      return h('button.lookopt' + (cur === id ? '.sel' : ''), { 'aria-pressed': cur === id ? 'true' : 'false', on: { click: function () { FS.setSetting(K.look, { v: 1, skin: id, updatedAt: new Date().toISOString() }); say('look', title + ' for ' + allApps() + '.'); ui.open = next('look'); route(); } } },
        h('img', { src: pic, alt: '' }), h('b', { text: title }), h('small', { text: text }));
    }
    return [h('div.looks', null, opt('hyrule', 'Hyrule', img('kokiri_16x9_800'), 'The adventure look (default)'), opt('grove', 'Starlit Grove', IMG.grove || 'kit/bg_meadow.svg', 'An original look with no game characters')), msgFor('look')];
  }
  function connectBody() {
    var link = FS.joinLink(HUB_URL);
    var qr = h('div.qr', { html: QR.svg(link, { ecl: 'M', border: 2, label: 'QR code for the family link' }) });
    var field = h('input.inp.link', { value: link, readOnly: true, 'aria-label': 'Family link', on: { focus: function (e) { e.target.select(); } } });
    var pair = ui.pair;
    var left = pair ? Math.max(0, Math.round((Date.parse(pair.expiresAt) - Date.now()) / 1000)) : 0;
    if (pair && left > 0 && !ui.pairTimer) ui.pairTimer = setInterval(function () { var el = document.getElementById('pairleft'); if (!ui.pair || !el) { clearInterval(ui.pairTimer); ui.pairTimer = null; return; } var s = Math.max(0, Math.round((Date.parse(ui.pair.expiresAt) - Date.now()) / 1000)); el.textContent = s ? Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2) + ' left' : 'expired'; }, 1000);
    return [h('p', { text: 'Open this link once on each laptop he uses, in Chrome (about 30 seconds each). It connects ' + allApps() + ' on that laptop, keeps what he already did there, brings over everything you set here, and asks for the microphone once. After that, any of his laptops just works: his progress follows him.' }),
      h('div.connect', null, h('div', null, field,
        h('div.row', null, h('button.btn.primary', { text: 'Copy link', on: { click: function () { (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { say('connect', 'Copied. Send it to his laptop (Messages, AirDrop, or an email to yourself).'); route(); }, function () { field.select(); say('connect', 'Select the link and copy it.'); route(); }); } } }),
          h('button.btn', { text: pair && left > 0 ? 'New code' : 'Show a 6-character code', on: { click: function () { FS.pairCreate().then(function (p) { ui.pair = p; route(); }, function (e) { say('connect', (e && e.message) || 'Could not make a code.', true); route(); }); } } })),
        pair && left > 0 ? h('div.pair', null, h('span.code', { text: pair.code }), h('small', { id: 'pairleft', text: Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2) + ' left' }), h('small', { text: 'Type it in any app: Grown-up corner › Family sync › Connect. Works once, for 10 minutes.' })) : null,
        h('p.small', { text: 'Keep this link private: it is the key to your family data.' })), qr),
      msgFor('connect')];
  }

  // ---------- dashboard (his week, from the mirror) ----------
  function mirrorStore() {
    var m = FS.mirror(), map = {}, rules = FS.rules();
    for (var k in m.items) map[k] = m.items[k].raw;
    return { getItem: function (k) { if (Object.prototype.hasOwnProperty.call(map, k)) return map[k]; return rules[k] && rules[k].owner === 'kid' ? null : raw(k); }, setItem: function () {}, removeItem: function () {} };
  }
  function withMirror(fn) { var saved = window.__HUB_FW_STORAGE__ || null; FW.configure({ storage: mirrorStore() }); try { return fn(); } finally { FW.configure({ storage: saved }); } }
  function summary(app) { var it = FS.mirror().items[FS.summaryKey(app)]; return it && it.value; }
  function highlight(app, s) {
    if (!s) return '—';
    var w = s.week || {}, t = s.total || {};
    var bits = [];
    if (app === 'math') { if (t.mastered != null) bits.push('Mastered ' + t.mastered + (t.learning != null ? ' · learning ' + t.learning : '')); if (w.readAccuracy != null) bits.push('Reading ' + Math.round(w.readAccuracy) + '%'); }
    if (app === 'language') { if (w.wordsLearned != null) bits.push(w.wordsLearned + (w.wordsLearned === 1 ? ' new word' : ' new words')); if (t.wordsLearned != null) bits.push(t.wordsLearned + ' total'); }
    if (app === 'code') { if (w.gamesBuilt != null) bits.push(w.gamesBuilt + (w.gamesBuilt === 1 ? ' game built' : ' games built')); if (t.gamesBuilt != null) bits.push(t.gamesBuilt + ' total'); }
    if (app === 'music') { if (w.practiceMin != null) bits.push(w.practiceMin + ' min practice'); if (w.piecesPracticed != null) bits.push(w.piecesPracticed + (w.piecesPracticed === 1 ? ' piece' : ' pieces')); }
    if (['math', 'language', 'code', 'music'].indexOf(app) < 0) { // 1.3: the generic summary (grammar, security): { week: { lessons, mastered, accuracy }, total: { mastered, learning, lessons, of } }
      if (isNum(t.mastered)) bits.push('Mastered ' + t.mastered + (isNum(t.of) ? ' of ' + t.of : ''));
      if (isNum(t.learning)) bits.push('learning ' + t.learning);
      if (isNum(w.lessons)) bits.push(w.lessons + (w.lessons === 1 ? ' lesson' : ' lessons') + ' this week');
      if (isNum(w.accuracy)) bits.push(Math.round(w.accuracy) + '% right');
    }
    return bits.join(' · ') || '—';
  }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  // ---------- 1.2: Time & tokens (first on the dashboard) ----------
  var DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function dayLabel(d) { var p = d.split('-'); var x = new Date(+p[0], +p[1] - 1, +p[2], 12); return DN[x.getDay()] + ' ' + x.toLocaleDateString([], { month: 'short', day: 'numeric' }); }
  function timeData() {
    return withMirror(function () {
      var tok = FW.tokens(), td = FW.timeToday(), weeks = [0, 1, 2, 3].map(function (i) { return FW.timeWeek(i); });
      return { tok: tok, td: td, wk: weeks[0], weeks: weeks, dev: FW.timeByDevice(weeks[0].from, weeks[0].to), devToday: FW.timeByDevice(td.day, td.day), ledger: FW.tokenLedger({ limit: 40 }), ts: FW.tokenSettings() };
    });
  }
  function csvFor() {
    var rows = withMirror(function () { return FW.timeDays(70); });
    var cols = timeCols(rows);
    var lines = [['date'].concat(cols.map(function (a) { return a.id + '_min'; }), ['total_min', 'tokens', 'missed_day']).join(',')];
    rows.forEach(function (r) { lines.push([r.day].concat(cols.map(function (a) { return r.apps[a.id] || 0; }), [r.minutes, r.tokens, r.missed || 0]).join(',')); });
    return lines.join('\n') + '\n';
  }
  // the app columns of the time views: every app, plus "Other" only when an app this wallet does not know yet logged time
  function timeCols(days) {
    var other = days.some(function (d) { return d.apps && d.apps.other; });
    return other ? APPS.concat([{ id: 'other', name: 'Other apps', short: 'Other', icon: 'lesson_scroll', color: '#8a8270' }]) : APPS;
  }
  function downloadCsv() {
    var text = csvFor(), name = 'learning-time-' + new Date().toISOString().slice(0, 10) + '.csv';
    try {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      say('time', 'Downloaded ' + name + ' (last 10 weeks).');
    } catch (e) { say('time', 'This browser could not download the file.', true); }
    ui.csv = text;
    route();
  }
  // the daily goal: wallet 1.5's timeToday().goal already follows today's plan total; with wallet 1.4.1 the Hub works it out
  function goalToday(td, plan) {
    if (typeof FW.todayPlan === 'function') return td.goal;
    return plan && plan.minutes > 0 ? plan.minutes : td.goal;
  }
  var LEDGER_ICON = { time: '⏱ ', triforce: '★ ', spend: '🎟️ ', missed: '⚠ Old missed-day rule: ', excuse: '✋ ', adjust: 'Grown-up: ', convert: '✨ ' };
  // 1.4: tokens only on screen. Old bonus lines (full sets before 1.4) read as an earlier bonus.
  function plainWords(t) { return String(t || '').replace(/\btriforces?\b/gi, 'set').replace(/\bshards?\b/gi, 'treasures').replace(/\brupees?\b/gi, 'treasures'); }
  function ledgerText(l, conv) {
    var why = plainWords(l.why);
    if (l.kind === 'triforce') return LEDGER_ICON.triforce + 'Earlier bonus: ' + why.replace(/^Full set/, 'full set');
    // wallet 1.5: until his laptop writes the conversion, every tab and the Hub show it computed live
    return (LEDGER_ICON[l.kind] || '') + why + (l.kind === 'convert' && (l.virtual || (conv && conv.virtual)) ? ' (saved on his laptop the next time he opens an app)' : '');
  }
  function timeCard() {
    var D = timeData(), td = D.td, ts = D.ts, plan = todayPlanNow(), goal = goalToday(td, plan);
    var card = h('section.card.timecard', { id: 'time' });
    card.appendChild(h('div.sechead', null, h('h2', { text: 'Time & tokens' }), h('span.big', { text: '🪙 ' + D.tok.balance + ' saved' })));
    var max = Math.max(td.perMinutes * 3, 1), todayCols = timeCols([td]);
    todayCols.forEach(function (a) { max = Math.max(max, td.apps[a.id] || 0); });
    card.appendChild(h('div.todaybars', null, todayCols.map(function (a) {
      var m = td.apps[a.id] || 0;
      return h('div.tbar', { 'data-app': a.id }, appIcon(a, 26), h('b', { text: a.name }), h('span.track', null, h('span.fill', { style: 'width:' + Math.min(100, Math.round(m / max * 100)) + '%;background:' + a.color })), h('span.tmin', { text: m + ' min' }));
    })));
    card.appendChild(h('div.tsum', null,
      h('div', null, h('b', { text: td.minutes + '/' + goal }), h('small', { text: 'min today (plan)' })),
      h('div', null, h('b', { text: '🪙 ' + td.tokens }), h('small', { text: 'tokens today (max ' + td.dailyMax + ')' })),
      h('div', null, h('b', { text: td.capped ? 'Max ✔' : td.nextIn + ' min' }), h('small', { text: td.capped ? 'daily max reached' : 'to the next token' }))));
    card.appendChild(h('p.small.muted', { text: 'All ' + APPS.length + ' apps and all his laptops count. Credited automatically; nothing for him to collect.' }));
    // this week: days x apps
    var cols = timeCols(D.wk.days);
    var tbl = h('table.weektbl', null, h('thead', null, h('tr', null, h('th', { text: 'This week' }), cols.map(function (a) { return h('th', { title: a.name }, h('span.long', { text: a.name.split(' ')[0] }), h('span.short', { text: a.short || a.name })); }), h('th', { text: 'Total' }), h('th', null, h('span.long', { text: '🪙 Tokens' }), h('span.short', { text: '🪙' })))));
    var tb = h('tbody');
    D.wk.days.forEach(function (d) {
      var future = d.day > td.day;
      var dl = dayLabel(d.day), dls = dl.replace(/ [A-Z][a-z]{2} /, ' ');
      // an old missed-day deduction (before 2026-12-06) still shows in brackets: it stays in the ledger
      tb.appendChild(h('tr' + (d.day === td.day ? '.today' : '') + (future ? '.future' : ''), { 'data-day': d.day }, h('td', null, h('span.long', { text: dl }), h('span.short', { text: dls })), cols.map(function (a) { return h('td', { text: future ? '' : d.apps[a.id] ? String(d.apps[a.id]) : '·' }); }), h('td', null, h('b', { text: future ? '' : String(d.minutes) })), h('td', { text: future ? '' : String(d.tokens) + (d.missed ? ' (' + d.missed + ')' : '') + (d.excused ? ' ✋' : '') })));
    });
    var sum = {}; cols.forEach(function (a) { sum[a.id] = 0; D.wk.days.forEach(function (d) { sum[a.id] += d.apps[a.id] || 0; }); });
    tb.appendChild(h('tr.total', null, h('td', { text: 'Week' }), cols.map(function (a) { return h('td', { text: String(sum[a.id]) }); }), h('td', null, h('b', { text: String(D.wk.minutes) })), h('td', { text: String(D.wk.tokens) })));
    tbl.appendChild(tb);
    card.appendChild(h('div.tblwrap', null, tbl));
    // last 4 weeks
    card.appendChild(h('div.weeks4', null, h('h3', { text: 'Last 4 weeks' }), h('div.wk4', null, D.weeks.map(function (w, i) {
      return h('div', { 'data-week': w.from }, h('small', { text: i === 0 ? 'This week' : i === 1 ? 'Last week' : 'Week of ' + dayLabel(w.from).replace(/^\w+ /, '') }), h('b', { text: w.minutes + ' min' }), h('span', { text: '🪙 ' + w.tokens }));
    }))));
    // per laptop (collapsed)
    var meta = devMeta(), kids = allKids(), names = {};
    kids.forEach(function (d) { names[d.id] = labelOf(d); });
    var ids = Object.keys(D.dev).filter(function (k) { return k !== 'other'; });
    card.appendChild(h('details.perlaptop', { id: 'perlaptop' }, h('summary', { text: 'Per laptop (this week)' }), ids.length || D.dev.other ? h('ul.devtime', null, ids.map(function (id) {
      var x = D.dev[id], t = (D.devToday[id] || {}).minutes || 0;
      return h('li', null, h('b', { text: names[id] || (meta.names && meta.names[id]) || 'A laptop' }), h('span', { text: ' · today ' + t + ' min · this week ' + x.minutes + ' min' }));
    }), D.dev.other ? h('li', null, h('b', { text: 'Older app versions' }), h('span', { text: ' · this week ' + D.dev.other.minutes + ' min (not yet split by laptop)' })) : null) : h('p.muted', { text: 'No time yet this week.' })));
    // settings (1.4: minutes per token, daily max, ticket price; the daily goal is the Today plan)
    var dr = ui.timeDraft || (ui.timeDraft = { perMinutes: ts.perMinutes, dailyMax: ts.dailyMax, ticketPrice: ts.ticketPrice });
    function num(label, key, min, maxv) { return h('label.lbl.inline', null, label, h('input.inp.num', { type: 'number', min: min, max: maxv, value: dr[key], id: 'set-' + key, 'aria-label': label.trim(), on: { input: function (e) { dr[key] = Number(e.target.value); } } })); }
    card.appendChild(h('p.rule1', { id: 'rulenow', text: ruleSentence(ts, plan) }));
    card.appendChild(h('details.timeset', { id: 'timesettings', open: !!ui.timeSetOpen, on: { toggle: function (e) { ui.timeSetOpen = e.target.open; } } }, h('summary', { text: 'Token settings' }),
      h('div.row.wrap', null, num('Minutes per token ', 'perMinutes', 1, 120), num('Daily max ', 'dailyMax', 0, 50), num('Ticket price (default) ', 'ticketPrice', 1, 100)),
      h('p.small.muted', { text: 'Changes apply from today; earlier days keep their rule. The daily goal is the Today plan.' }),
      h('div.row', null, h('button.btn.primary', { text: 'Save token settings', id: 'savetime', on: { click: saveTimeSettings } })), msgFor('timeset')));
    // ledger + CSV
    var lg = h('table.ledger.toklog', null, h('thead', null, h('tr', null, ['Day', 'What', '🪙'].map(function (x) { return h('th', { text: x }); }))));
    var lb = h('tbody');
    D.ledger.forEach(function (l) {
      if (l.kind === 'time' && !l.n && !l.minutes) return;
      lb.appendChild(h('tr.' + String(l.kind || 'line').replace(/[^a-z]/g, ''), { 'data-line': l.id }, h('td', { text: dayLabel(l.day) }), h('td', { text: ledgerText(l, D.tok.conversion) }), h('td.amt' + (l.n < 0 ? '.neg' : ''), { text: (l.n > 0 ? '+' : '') + l.n })));
    });
    lg.appendChild(lb);
    card.appendChild(h('details.toklogbox', { id: 'toklogbox', open: !!ui.tokLogOpen, on: { toggle: function (e) { ui.tokLogOpen = e.target.open; } } }, h('summary', { text: 'Token ledger' }), lg));
    card.appendChild(h('div.row', null, h('button.btn', { text: '⬇ Download CSV (10 weeks)', id: 'csvbtn', on: { click: downloadCsv } })));
    card.appendChild(msgFor('time'));
    return card;
  }
  /** The rule in one sentence (Hub). */
  function ruleSentence(ts, plan) {
    return 'Rule now: every ' + ts.perMinutes + ' minutes of learning = 1 🪙, up to ' + ts.dailyMax + ' a day; tickets cost ' + ts.ticketPrice + ' 🪙; ' +
      (plan && plan.items && plan.items.length ? 'today\u2019s plan is ' + plan.minutes + ' min.' : 'no plan today.');
  }
  function saveTimeSettings() {
    var dr = ui.timeDraft || {};
    var old = readJSON(K.rewards) || {};
    var next = {};
    for (var k in old) if (k !== 'wallet') next[k] = old[k]; // 1.4: tokens only (no `wallet` part any more)
    if (!next.version) { next.version = 1; next.enabled = true; next.weeklyCap = 5; next.rewards = FW.DEFAULT_REWARDS; }
    var seed = null;
    if (!old.tokens) currentRewards().list.forEach(function (r) { if (r.cost > 1) (seed = seed || {})[r.id] = r.price; }); // first save: keep old multi-cost rewards at N x 6
    next.tokens = endMissed(FW.makeTokenSettings(old.tokens, { perMinutes: dr.perMinutes, dailyMax: dr.dailyMax, ticketPrice: dr.ticketPrice, prices: seed || (old.tokens && old.tokens.prices) || undefined }));
    next.updatedAt = new Date().toISOString();
    FS.setSetting(K.rewards, next);
    ui.timeDraft = null;
    say('timeset', 'Saved. His laptops use it from their next sync.');
    route();
  }

  // ---------- 1.4: the Today plan (familyApps.today.v1, a grown-up key his laptops read with wallet 1.5) ----------
  // With wallet 1.5 the Hub uses FW.todayPlanSettings / FW.makeTodayPlan / FW.todayPlan; with 1.4.1 the same rules here.
  var TODAY_KEY = (FW.KEYS && FW.KEYS.today) || 'familyApps.today.v1';
  var WEEKDAYS = Array.isArray(FW.WEEKDAYS) && FW.WEEKDAYS.length === 7 ? FW.WEEKDAYS.slice() : ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  var WD = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
  var JS_DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  function copyItems(list) { return Array.isArray(list) && list.length && list.every(function (x) { return x && typeof x.app === 'string' && isFinite(Number(x.minutes)); }) ? list.map(function (x) { return { app: x.app, minutes: Math.round(Number(x.minutes)) }; }) : null; }
  var PLAN_DEFAULT = copyItems(FW.TODAY_DEFAULT) || [{ app: 'math', minutes: 20 }, { app: 'grammar', minutes: 15 }, { app: 'language', minutes: 10 }, { app: 'music', minutes: 15 }];
  var BONUS = Array.isArray(FW.BONUS_APPS) ? FW.BONUS_APPS.slice() : ['code', 'security'];
  var todayReg = false;
  /** Sync 1.3.3 does not know the key yet: register it once (before the first write) so the Hub may write it. */
  function registerToday() {
    if (todayReg) return true;
    try { if (typeof FS.register === 'function') todayReg = FS.register('family', { settings: [TODAY_KEY], current: false }) !== false; } catch (e) { todayReg = false; }
    return todayReg;
  }
  function clampMin(v, dflt) { var n = Math.round(Number(v)); return isFinite(n) ? Math.max(5, Math.min(120, n)) : dflt; }
  function cleanItems(list) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(function (x) {
      if (!x || out.length >= 6) return;
      var a = String(x.app || ''), m = clampMin(x.minutes, null);
      if (!appById(a) || seen[a] || m == null) return;
      seen[a] = 1; out.push({ app: a, minutes: m });
    });
    return out;
  }
  function planSettingsLocal() {
    var v = readJSON(TODAY_KEY), src = v && v.days && typeof v.days === 'object' ? v.days : {}, days = {}, custom = {};
    WEEKDAYS.forEach(function (d) { custom[d] = Array.isArray(src[d]); days[d] = custom[d] ? cleanItems(src[d]) : PLAN_DEFAULT.map(function (x) { return { app: x.app, minutes: x.minutes }; }); });
    return { v: 1, days: days, custom: custom };
  }
  function makePlanLocal(prev, change) {
    var base = prev && prev.days && typeof prev.days === 'object' ? prev.days : {}, days = {};
    WEEKDAYS.forEach(function (d) { if (Array.isArray(base[d])) days[d] = cleanItems(base[d]); });
    change = change || {};
    if (change.reset && !change.day) days = {};
    else if (WEEKDAYS.indexOf(change.day) >= 0) { if (change.reset) delete days[change.day]; else days[change.day] = cleanItems(change.items); }
    return { v: 1, days: days, updatedAt: new Date().toISOString() };
  }
  function planSettings() {
    if (typeof FW.todayPlanSettings === 'function') { try { var s = FW.todayPlanSettings(); if (s && s.days) { var out = { v: 1, days: {}, custom: {} }; WEEKDAYS.forEach(function (d) { out.days[d] = (s.days[d] || []).map(function (x) { return { app: x.app, minutes: x.minutes }; }); out.custom[d] = !!(s.custom && s.custom[d]); }); return out; } } catch (e) {} }
    return planSettingsLocal();
  }
  function makePlan(prev, change) { return typeof FW.makeTodayPlan === 'function' ? FW.makeTodayPlan(prev, change) : makePlanLocal(prev, change); }
  function weekdayOf(day) { var p = String(day || '').split('-'); var x = p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2], 12) : new Date(); return JS_DAY[x.getDay()]; }
  function planName(app) { var a = appById(app) || LOOK[app]; return a ? a.plan || a.name : app; }
  /** Today's plan with his minutes so far (all his laptops, from the mirror): FW.todayPlan() (wallet 1.5) or the same here. */
  function todayPlanNow() {
    if (typeof FW.todayPlan === 'function') { try { var fp = withMirror(function () { return FW.todayPlan(); }); if (fp && Array.isArray(fp.items)) return fp; } catch (e) {} }
    var td = withMirror(function () { return FW.timeToday(); }), wd = weekdayOf(td.day), items = planSettingsLocal().days[wd] || [], inPlan = {};
    var out = items.map(function (x) { inPlan[x.app] = 1; var a = appById(x.app) || {}, done = td.apps[x.app] || 0; return { app: x.app, name: a.name || x.app, path: a.path || '', minutes: x.minutes, done: done, remaining: Math.max(0, x.minutes - done), complete: done >= x.minutes }; });
    // bonus: the bonus apps not in today's plan, and any other app outside the plan he used today (as wallet 1.5 does)
    var bonus = BONUS.concat(APPS.map(function (a) { return a.id; }).filter(function (id) { return BONUS.indexOf(id) < 0; })).filter(function (b) { return !inPlan[b] && appById(b) && (BONUS.indexOf(b) >= 0 || (td.apps[b] || 0) > 0); }).map(function (b) { var a = appById(b); return { app: b, name: a.name, path: a.path, done: td.apps[b] || 0 }; });
    var total = 0, doneMin = 0;
    out.forEach(function (x) { total += x.minutes; doneMin += Math.min(x.done, x.minutes); });
    var nextUp = out.filter(function (x) { return !x.complete; })[0] || null;
    return { day: td.day, weekday: wd, items: out, bonus: bonus, minutes: total, doneMinutes: doneMin, remaining: total - doneMin, complete: !nextUp, next: nextUp };
  }
  function todayCard() {
    var p = todayPlanNow(), card = h('section.card.todaycard', { id: 'today' });
    card.appendChild(h('div.sechead', null, h('h2', { text: 'Today' }), h('small', { text: (p.day ? dayLabel(p.day) : '') + (p.items.length ? ' · plan ' + p.minutes + ' min' : '') })));
    if (!p.items.length) card.appendChild(h('p.planline', { id: 'todayline', text: 'No plan today: a free day.' }));
    else {
      var line = h('p.planline', { id: 'todayline' });
      p.items.forEach(function (it, i) {
        if (i) line.appendChild(document.createTextNode(' · '));
        line.appendChild(h('span.pitem' + (it.complete ? '.done' : ''), { 'data-app': it.app, text: (it.complete ? '✔ ' : '') + planName(it.app) + ' ' + Math.min(it.done, it.minutes) + '/' + it.minutes }));
      });
      card.appendChild(line);
      if (p.complete) card.appendChild(h('p.alldone', { id: 'alldone', text: 'All done today! 🎉' }));
    }
    var bonus = (p.bonus || []).filter(function (b) { return b.done > 0; });
    if (bonus.length) card.appendChild(h('p.bonusline', { id: 'todaybonus', text: 'Bonus: ' + bonus.map(function (b) { return planName(b.app) + ' ' + b.done + ' min'; }).join(' · ') }));
    card.appendChild(h('p.small.muted', null, 'Minutes from all his laptops. ', h('a', { href: '#plan', text: 'Change the plan', on: { click: function (e) { e.preventDefault(); var el = document.getElementById('plan'); if (el) el.scrollIntoView({ block: 'start' }); } } })));
    return card;
  }
  // drawn arrows (an arrow character may be missing from a font)
  var CHEVRON_UP = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 15l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CHEVRON_DOWN = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 9l7 7 7-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function sameItems(a, b) { return JSON.stringify((a || []).map(function (x) { return [x.app, x.minutes]; })) === JSON.stringify((b || []).map(function (x) { return [x.app, x.minutes]; })); }
  function planDirty(d, set) { var dr = (ui.planDraft || {})[d]; return !!dr && !sameItems(dr.map(function (x) { return { app: x.app, minutes: clampMin(x.minutes, 15) }; }), set.days[d]); }
  function planEdit(d) { ui.planDraft = ui.planDraft || {}; return ui.planDraft[d] || (ui.planDraft[d] = (planSettings().days[d] || []).map(function (x) { return { app: x.app, minutes: x.minutes }; })); }
  function planTotal(list) { return (list || []).reduce(function (s, x) { return s + clampMin(x.minutes, 0); }, 0); }
  function planCard() {
    var set = planSettings(), today = weekdayOf(withMirror(function () { return FW.timeToday(); }).day);
    var day = WEEKDAYS.indexOf(ui.planDay) >= 0 ? ui.planDay : today;
    ui.planDay = day;
    ui.planDraft = ui.planDraft || {};
    var items = ui.planDraft[day] || set.days[day] || [];
    var card = h('section.card.plancard', { id: 'plan' });
    card.appendChild(h('div.sechead', null, h('h2', { text: 'Today plan' }), h('small', { text: 'What "Today" asks for on his laptops' })));
    card.appendChild(h('div.daytabs', { role: 'tablist', 'aria-label': 'Weekday' }, WEEKDAYS.map(function (d) {
      var tot = planTotal(ui.planDraft[d] || set.days[d]);
      return h('button.daytab' + (d === day ? '.sel' : '') + (set.custom[d] ? '.custom' : '') + (planDirty(d, set) ? '.dirty' : '') + (d === today ? '.istoday' : ''), { role: 'tab', 'aria-selected': d === day ? 'true' : 'false', 'data-day': d, title: WD[d] + (d === today ? ' (today)' : ''), on: { click: function () { ui.planDay = d; ui.planConfirm = false; route(); } } },
        h('b', { text: WD[d].slice(0, 3) }), h('small', { text: tot ? tot + ' min' : 'free' }));
    })));
    var total = h('span.daytotal', { id: 'plantotal', text: planTotal(items) + ' min' });
    card.appendChild(h('div.dayhead', null, h('h3', { text: WD[day] + (day === today ? ' (today)' : '') }), total,
      h('small.muted', { id: 'planstate', text: planDirty(day, set) ? 'not saved yet' : set.custom[day] ? 'your plan for this day' : 'the default plan' })));
    function refreshTotal() { total.textContent = planTotal(ui.planDraft[day] || items) + ' min'; }
    if (!items.length) card.appendChild(h('p.muted.planempty', { text: 'No plan on ' + WD[day] + ': a free day. Add an app to plan it.' }));
    else card.appendChild(h('ol.planlist', { id: 'planlist' }, items.map(function (it, i) {
      var a = appById(it.app) || { name: it.app, icon: 'lesson_scroll', color: '#8a8270' }, bonus = BONUS.indexOf(it.app) >= 0;
      var inp = h('input.inp.num.planmin', { type: 'number', min: 5, max: 120, step: 1, value: it.minutes, 'aria-label': 'Minutes for ' + a.name, on: {
        input: function (e) { var n = Math.round(Number(e.target.value)); planEdit(day)[i].minutes = isFinite(n) ? n : it.minutes; refreshTotal(); },
        change: function (e) { var n = clampMin(e.target.value, it.minutes); planEdit(day)[i].minutes = n; e.target.value = n; route(); } } });
      function move(dir) { var l = planEdit(day), j = i + dir; if (j < 0 || j >= l.length) return; var t = l[i]; l[i] = l[j]; l[j] = t; route(); }
      return h('li.planrow', { 'data-app': it.app, style: '--app:' + a.color },
        h('span.pname', null, appIcon(a, 28), h('b', { text: a.name }), bonus ? h('small.bonustag', { text: 'bonus' }) : null),
        h('label.pmin', null, inp, h('span', { text: ' min' })),
        h('span.pbtns', null,
          h('button.btn.icon.small', { html: CHEVRON_UP, title: 'Move up', 'aria-label': 'Move ' + a.name + ' up', disabled: i === 0, on: { click: function () { move(-1); } } }),
          h('button.btn.icon.small', { html: CHEVRON_DOWN, title: 'Move down', 'aria-label': 'Move ' + a.name + ' down', disabled: i === items.length - 1, on: { click: function () { move(1); } } }),
          h('button.btn.icon.small', { text: '×', title: 'Remove', 'aria-label': 'Remove ' + a.name, on: { click: function () { planEdit(day).splice(i, 1); route(); } } })));
    })));
    var avail = APPS.filter(function (a) { return !items.some(function (x) { return x.app === a.id; }); });
    if (avail.length && items.length < 6) {
      // the choice survives a re-render (a sync can redraw the Hub between picking an app and pressing Add)
      var pick = avail.some(function (a) { return a.id === ui.planAdd; }) ? ui.planAdd : avail[0].id;
      var sel = h('select.inp', { id: 'planadd', 'aria-label': 'App to add', on: { change: function (e) { ui.planAdd = e.target.value; } } }, avail.map(function (a) { return h('option', { value: a.id, selected: a.id === pick, text: a.name + (BONUS.indexOf(a.id) >= 0 ? ' (bonus)' : '') }); }));
      card.appendChild(h('div.row.wrap.planaddrow', null, sel, h('button.btn', { id: 'planaddbtn', text: '+ Add', on: { click: function () {
        var id = sel.value, d0 = PLAN_DEFAULT.filter(function (x) { return x.app === id; })[0];
        ui.planAdd = null; planEdit(day).push({ app: id, minutes: d0 ? d0.minutes : 15 }); route();
      } } })));
    }
    var dirty = WEEKDAYS.filter(function (d) { return planDirty(d, set); });
    card.appendChild(h('div.row.wrap.planbtns', null,
      h('button.btn.primary', { id: 'plansave', text: dirty.length > 1 || (dirty.length === 1 && dirty[0] !== day) ? 'Save plan (' + dirty.map(function (d) { return WD[d].slice(0, 3); }).join(', ') + ')' : 'Save ' + WD[day], disabled: !dirty.length, on: { click: savePlan } }),
      h('button.btn', { id: 'planresetday', text: 'Reset this day', disabled: !set.custom[day] && !ui.planDraft[day], on: { click: function () { resetPlan(day); } } }),
      h('button.btn.link', { id: 'planresetall', text: 'Reset all to default', on: { click: function () { ui.planConfirm = true; route(); } } })));
    if (ui.planConfirm) card.appendChild(h('div.planconfirm', { id: 'planconfirm', role: 'alert' }, h('b', { text: 'Reset all 7 days to the default plan? ' }),
      h('button.btn.primary', { id: 'planresetyes', text: 'Yes, reset all', on: { click: function () { resetPlan(null); } } }),
      h('button.btn.link', { text: 'Cancel', on: { click: function () { ui.planConfirm = false; route(); } } })));
    card.appendChild(msgFor('plan'));
    card.appendChild(h('p.small.muted', { text: 'Default every day: ' + PLAN_DEFAULT.map(function (x) { return planName(x.app) + ' ' + x.minutes; }).join(' · ') + ' (' + planTotal(PLAN_DEFAULT) + ' min). ' +
      BONUS.map(planName).join(' and ') + ' are bonus apps: their minutes still earn tokens. 5 to 120 minutes per app. His laptops get the plan on their next sync.' }));
    return card;
  }
  function writePlan(v) {
    registerToday();
    if (FS.setSetting(TODAY_KEY, v)) return true;
    say('plan', 'Could not save the plan on this laptop (is it still the grown-up device?).', true); route();
    return false;
  }
  function savePlan() {
    var set = planSettings(), days = WEEKDAYS.filter(function (d) { return planDirty(d, set); });
    if (!days.length) return;
    var next = readJSON(TODAY_KEY);
    days.forEach(function (d) { next = makePlan(next, { day: d, items: ui.planDraft[d].map(function (x) { return { app: x.app, minutes: clampMin(x.minutes, 15) }; }) }); });
    if (!writePlan(next)) return;
    days.forEach(function (d) { delete ui.planDraft[d]; });
    say('plan', 'Saved ' + days.map(function (d) { return WD[d]; }).join(', ') + '. His laptops get it on their next sync.');
    route();
  }
  function resetPlan(day) {
    var next = makePlan(readJSON(TODAY_KEY), day ? { day: day, reset: true } : { reset: true });
    if (!writePlan(next)) return;
    if (day) delete ui.planDraft[day]; else ui.planDraft = {};
    ui.planConfirm = false;
    say('plan', day ? WD[day] + ' is back to the default plan.' : 'All 7 days are back to the default plan.');
    route();
  }
  function dashboard() {
    var sec = h('section.dash', { id: 'dashboard' });
    var m = FS.mirror(), has = !!m.items[K.wallet] || !!m.items[K.walletTime] || !!m.items[K.time || 'familyApps.time.v1'];
    alerts().forEach(function (a) { sec.appendChild(a); });
    var any = has || kidDevices().length > 0;
    if (any) { sec.appendChild(todayCard()); sec.appendChild(timeCard()); }
    sec.appendChild(planCard()); // the plan can be set before his laptop joins
    sec.appendChild(h('div.sechead', null, h('h2', { text: 'This week per app' }), h('small', { text: m.at ? 'Updated ' + ago(m.at) : '' })));
    if (!any) { sec.appendChild(h('div.card.empty', { text: 'His week shows up here after his laptop is connected (step 6).' })); sec.appendChild(playerCard()); return sec; }
    // 1.4: minutes this week and today from the time log (all laptops), lessons from each app's weekly summary
    var tw = withMirror(function () { return { wk: FW.timeWeek(0), td: FW.timeToday() }; });
    var table = h('div.week');
    APPS.forEach(function (a) {
      var s = summary(a.id), w = (s && s.week) || {}, last = s && s.lastActive, wkMin = 0;
      tw.wk.days.forEach(function (d) { wkMin += d.apps[a.id] || 0; });
      table.appendChild(h('div.appcard', { 'data-app': a.id, style: '--app:' + a.color },
        h('div.apphead', null, appIcon(a, 30), h('b', { text: a.name }), h('small', { text: last ? ago(last) : 'not yet' })),
        h('div.nums', null,
          h('div', null, h('span.n', { text: String(wkMin) }), h('small', { text: 'active min' })),
          h('div', null, h('span.n', { text: String(w.lessons != null ? w.lessons : '—') }), h('small', { text: 'lessons' })),
          h('div', null, h('span.n', { text: String(tw.td.apps[a.id] || 0) }), h('small', { text: 'min today' }))),
        h('p.hl', { text: highlight(a.id, s) })));
    });
    sec.appendChild(table);
    sec.appendChild(ticketsCard());
    sec.appendChild(tokensCard());
    sec.appendChild(h('div.two', null, codesCard(), devicesCard()));
    sec.appendChild(playerCard());
    return sec;
  }
  // 1.3 (wallet 1.4.1): the Grown-up player, a PIN-gated second player in every app. Its numbers here are this laptop's
  // own (the Hub shares this browser's storage with the apps); it never counts toward his time, rewards or reports.
  function playerStats() {
    var P = FW.player, s = null;
    if (!P || typeof P.stats !== 'function') return null;
    try { s = P.stats(); } catch (e) { return null; }
    if (!s || typeof s !== 'object') return null;
    var t = s.today || {}, n = function (x) { return typeof x === 'number' && isFinite(x) ? Math.max(0, Math.round(x)) : 0; };
    return { minutes: n(t.minutes), lessons: n(t.lessons) };
  }
  function playerCard() {
    var st = playerStats();
    return h('div.card.small', { id: 'gplayer' }, h('h3', { text: 'Grown-up player' }),
      h('p.small', { text: 'On any app, tap the 👤 badge and enter the family PIN to play as Grown-up. It never earns rewards and never counts toward his time or reports. Its progress stays on that device.' }),
      st ? h('p.small', { id: 'gpstats' }, h('b', { text: 'This laptop today: ' }), st.minutes + ' min · ' + st.lessons + (st.lessons === 1 ? ' lesson' : ' lessons')) : null);
  }
  var DAY = 86400000;
  var KEY_APP = { mathArena: 'math', langQuest: 'language', codeQuest: 'code', musicQuest: 'music', grammarQuest: 'grammar', securityQuest: 'security' };
  function appOfKey(k) { var m = /^(mathArena|langQuest|codeQuest|musicQuest|grammarQuest|securityQuest)\./.exec(k || ''); var a = m && (appById(KEY_APP[m[1]]) || LOOK[KEY_APP[m[1]]]); return a ? a.name : 'Family'; }
  function kb(n) { return Math.round((n || 0) / 1024) + ' KB'; }
  function healthMap() {
    var it = FS.mirror().items[K.health || 'familyApps.syncHealth.v1'], v = it && it.value, m = {};
    if (v && v.v === 2 && v.devices) { for (var k in v.devices) m[k] = v.devices[k]; } else if (v && v.device) m[v.device] = v;
    return m;
  }
  function healthOf(id) { return healthMap()[id] || null; }
  function tooBigText(hl) { return (hl.tooBig || []).map(function (t) { return appOfKey(t.key) + ' (' + kb(t.size) + ')'; }).join(', '); }
  function staleMs(d) { var t = Date.parse(d && d.lastSeen || ''); return isFinite(t) ? Date.now() - t : 0; }
  function alerts() {
    var out = [], kids = kidDevices(), k = newest(kids);
    if (k && staleMs(k) > DAY) out.push(h('div.alert', { role: 'status', 'data-alert': 'stale' }, h('b', { text: (kids.length > 1 ? 'None of his laptops has synced for ' : 'His laptop last synced ') + ago(k.lastSeen).replace(' ago', '') + (kids.length > 1 ? '. ' : ' ago. ') }), 'What you see may be out of date. It catches up the next time he opens any app online.'));
    kids.forEach(function (d) {
      var hl = healthOf(d.id);
      if (hl && hl.state === 'paused' && hl.paused === 'too-big') out.push(h('div.alert', { role: 'status', 'data-alert': 'too-big' }, h('b', { text: 'Sync paused on ' + labelOf(d) + ': too big. ' }), 'Some of his progress is over the 300 KB backup limit: ' + tooBigText(hl) + '. It stays safe on that laptop, but is not backed up. Tell the app builder.'));
    });
    return out;
  }
  function done() { var it = FS.mirror().items[K.requestsDone]; return (it && it.value && it.value.done) || {}; }
  // 1.3 (family-sync 1.3.1): grown-up requests travel on a v1 key and a v2 key (the v2 keys only updated tabs read); the
  // lists here are their union, oldest first (same shapes; done status from requestsDone by id)
  function requestsOf(keys) {
    var seen = {}, out = [];
    keys.forEach(function (k) { ((readJSON(k) || {}).requests || []).forEach(function (r) { if (r && r.id != null && !seen[r.id]) { seen[r.id] = 1; out.push(r); } }); });
    return out.map(function (r, i) { return { r: r, i: i, t: Date.parse(r.at || '') || 0 }; }).sort(function (a, b) { return a.t - b.t || a.i - b.i; }).map(function (x) { return x.r; });
  }
  function ticketsCard() {
    var tix = withMirror(function () { return FW.tickets(); }) || [];
    var approvals = (readJSON(K.ticketApprovals) || {}).approvals || [], d = done();
    var waiting = tix.filter(function (t) { return t.status !== 'used'; });
    var card = h('div.card', { id: 'tickets' }, h('h3', { text: 'Reward tickets waiting' }));
    if (!waiting.length) card.appendChild(h('p.muted', { text: 'No tickets waiting.' }));
    waiting.forEach(function (t) {
      var ap = approvals.filter(function (x) { return x.ticketId === t.id; })[0];
      card.appendChild(h('div.ticket', null, h('span.temoji', { text: t.emoji || '🎟️' }), h('span.ttext', null, h('b', { text: t.rewardText || t.rewardId }), h('small', { text: 'from ' + (appById(t.app) || { name: t.app }).name + ' · ' + when(t.earnedAt) })),
        ap ? h('span.pill', { text: d[ap.id] ? 'Approved ✔' : 'Approved · reaches his laptop on its next sync' }) : h('button.btn.primary', { text: 'Approve', 'data-ticket': t.id, on: { click: function () { FS.request('approve', { ticketId: t.id }); route(); } } })));
    });
    var used = tix.filter(function (t) { return t.status === 'used'; }).slice(0, 3);
    if (used.length) card.appendChild(h('p.small.muted', { text: 'Recently used: ' + used.map(function (t) { return (t.emoji || '') + ' ' + (t.rewardText || '') + ' (' + when(t.usedAt || t.earnedAt) + ')'; }).join(' · ') }));
    return card;
  }
  // 1.4: tokens only: the balance, give or take tokens (applied once on his laptop), and the last requests
  function tokensCard() {
    var tok = withMirror(function () { return FW.tokens(); }) || {};
    var reqs = requestsOf([K.tokenReq || 'familyApps.tokenRequests.v1', K.tokenReq2 || 'familyApps.tokenRequests.v2']).filter(function (r) { return r.kind !== 'excuse' && r.amount; }).reverse(), d = done();
    var dr = ui.tokDraft || (ui.tokDraft = { amount: 1, reason: '' }); // kept across re-renders (a sync can redraw the Hub)
    var amount = h('input.inp.num', { type: 'number', id: 'tokamount', value: dr.amount, min: -50, max: 200, 'aria-label': 'Tokens (use minus to take away)', on: { input: function (e) { dr.amount = e.target.value; } } });
    var reason = h('input.inp', { type: 'text', id: 'tokreason', maxLength: 80, placeholder: 'Why (he sees this)', 'aria-label': 'Reason', value: dr.reason, on: { input: function (e) { dr.reason = e.target.value; } } });
    return h('div.card', { id: 'wallet' }, h('h3', { text: 'Tokens' }),
      h('p.balances', null, h('span.bal', { id: 'tokbal', text: '🪙 ' + (tok.balance || 0) + ' saved' }), h('span.small.muted', { text: 'He spends them on the rewards in step 2 (tickets above).' })),
      h('div.row.wrap.adjust', null, h('b', { text: '± Give or take tokens' }), amount, reason, h('button.btn', { id: 'toksend', text: 'Send', on: { click: function () {
        var n = Math.round(Number(amount.value) || 0);
        if (!n) { say('wallet', 'Choose an amount (use a minus sign to take away).', true); return route(); }
        var r = FS.request('tokens', { amount: n, reason: reason.value.trim() || 'From a grown-up' });
        if (r) ui.tokDraft = null;
        say('wallet', r ? 'Sent. It is applied once on his laptop.' : 'Could not send it.', !r); route();
      } } })), msgFor('wallet'),
      reqs.length ? h('p.small', null, 'Requests: ', reqs.slice(0, 5).map(function (r) { return h('span.pill' + (d[r.id] ? '' : '.wait'), { text: (r.amount > 0 ? '+' : '') + r.amount + ' 🪙' + (d[r.id] ? ' ✔' : ' · waiting') }); })) : null);
  }
  function codesCard() {
    var ta = h('textarea.inp.codes', { rows: 2, placeholder: 'Paste new MA1:… / MQ1:… codes', 'aria-label': 'New setup codes' });
    var mq = readJSON('musicQuest.myLessons.v1'), mx = mq ? Codes.music.extras(mq) : '';
    return h('div.card', { id: 'updatecodes' }, h('h3', { text: 'Update setup codes' }),
      mq ? h('p.small', { 'data-codes': 'music', text: 'Music Quest lessons: ' + (mq.pieces || []).length + ' pieces' + (mx ? ' · ' + mx : '') + (mq.importedAt ? ' · ' + when(mq.importedAt) : '') }) : null,
      h('p.small', { text: 'Paste new codes, or open an import link (…/family/#import=…) on this laptop.' }), ta,
      h('button.btn', { text: 'Import', on: { click: function () { importCodes(ta.value); route(); } } }), msgFor('codes'));
  }
  function saveDevMeta(fn) { var m = devMeta(); fn(m); m.v = 1; m.updatedAt = new Date().toISOString(); FS.setSetting(K.devices || 'familyApps.devices.v1', m); }
  function devicesCard() {
    var meta = devMeta(), kids = kidDevices(), me = (FS.config() || {}).deviceId;
    var grown = (FS.mirror().devices || []).filter(function (d) { return d.role !== 'kid' && !/^check-deploy/.test(d.id); });
    var hidden = allKids().filter(function (d) { return removedNow(d, meta); }).length;
    return h('div.card', { id: 'devices' }, h('h3', { text: 'His laptops' }),
      kids.length ? h('ul.devices.kids', null, kids.map(function (d) {
        var stale = staleMs(d) > DAY, hl = healthOf(d.id), big = hl && hl.state === 'paused' && hl.paused === 'too-big';
        var name = h('input.inp.devname', { value: ui.devDraft && ui.devDraft[d.id] != null ? ui.devDraft[d.id] : labelOf(d), maxLength: 30, 'aria-label': 'Name for this laptop', on: { input: function (e) { ui.devDraft = ui.devDraft || {}; ui.devDraft[d.id] = e.target.value; } } });
        return h('li' + (stale ? '.stale' : ''), { 'data-device': d.id },
          h('div.devrow', null, name,
            h('button.btn.small', { text: 'Rename', on: { click: function () { var v = (name.value || '').trim().slice(0, 30); saveDevMeta(function (m) { if (v) m.names[d.id] = v; else delete m.names[d.id]; }); if (ui.devDraft) delete ui.devDraft[d.id]; say('devices', 'Saved.'); route(); } } }),
            h('button.btn.small.link.danger', { text: 'Remove', on: { click: function () { if (!confirm('Remove "' + labelOf(d) + '" from this list? If he uses it again it comes back by itself. (The family link stays the same.)')) return; saveDevMeta(function (m) { m.removed[d.id] = new Date().toISOString(); }); say('devices', labelOf(d) + ' removed from the list.'); route(); } } })),
          h('small', { text: (d.name || 'laptop') + ' · ' + (stale ? '⚠ ' : '') + 'last seen ' + ago(d.lastSeen) + ' · last sync from it ' + (d.lastPush ? ago(d.lastPush) : '—') + (d.version ? ' · v' + String(d.version).split('/')[0] : '') }),
          big ? h('span.flag', { text: '⚠ sync paused: too big · ' + tooBigText(hl) }) : null);
      })) : h('p.muted', { text: 'No laptop connected yet (step 6).' }),
      hidden ? h('p.small.muted', { text: hidden + ' removed ' + (hidden === 1 ? 'laptop is' : 'laptops are') + ' hidden.' }) : null,
      msgFor('devices'),
      grown.length ? h('h4.lh', { text: 'Grown-up devices' }) : null,
      grown.length ? h('ul.devices', null, grown.map(function (d) {
        return h('li', { 'data-device': d.id }, h('b', { text: d.id === me ? 'This laptop (you)' : 'Grown-up device' }), h('span', { text: ' · ' + (d.name || 'device') }), h('small', { text: 'last seen ' + ago(d.lastSeen) }));
      })) : null);
  }
  function footer() {
    var s = FS.status();
    return h('footer.foot', null, h('span', { text: s.text + (s.lastSyncAt ? ' · ' + ago(s.lastSyncAt) : '') + (s.lastError ? ' · ' + s.lastError : '') }),
      h('button.btn.link', { text: 'Sync now', on: { click: function () { FS.syncNow().then(route); } } }),
      h('button.btn.link.danger', { text: 'Disconnect this laptop', on: { click: function () { if (confirm('Disconnect this laptop from the family? Your family data stays in your Sheet; you can reconnect with the family link.')) { FS.disconnect(); route(); } } } }),
      h('span.ver', { text: 'Hub ' + HUB_VERSION + ' · Family Sync ' + FS.VERSION + ' · Wallet ' + (FW.MODULE_VERSION || '') }));
  }

  // ---------- his laptop ----------
  function appButtons() {
    return h('div.appbtns', null, APPS.map(function (a) { return h('a.appbtn', { href: SITE + a.path, style: '--app:' + a.color, target: PREVIEW ? '_blank' : null }, appIcon(a, 56), h('b', { text: a.name })); }));
  }
  function micCard() {
    var state = h('p.msg', { id: 'micstate' });
    var btn = h('button.btn.primary.big', { text: '🎤 Allow microphone', id: 'micbtn', on: { click: function () {
      if (PREVIEW) { state.textContent = 'Preview: on his laptop Chrome asks once, for ' + allApps() + '.'; return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { state.textContent = 'This browser has no microphone access.'; return; }
      btn.disabled = true; state.textContent = 'Chrome is asking… click Allow.';
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { s.getTracks().forEach(function (t) { t.stop(); }); state.textContent = 'Microphone allowed ✔ (for ' + allApps() + ' on this site)'; btn.textContent = 'Microphone allowed ✔'; }, function () { btn.disabled = false; state.textContent = 'Not allowed. Click the 🔒 in the address bar › Microphone › Allow, then try again.'; });
    } } });
    if (navigator.permissions && navigator.permissions.query && !PREVIEW) navigator.permissions.query({ name: 'microphone' }).then(function (p) { if (p.state === 'granted') { btn.textContent = 'Microphone allowed ✔'; state.textContent = 'Already allowed for ' + allApps() + '.'; } }, function () {});
    return h('div.card.mic', null, h('h3', { text: 'Microphone' }), h('p', { text: 'Language Quest and Music Quest listen when he speaks or plays. One permission covers ' + allApps() + '.' }), btn, state);
  }
  function renderKidHome() {
    var main = shell('Family apps', 'This laptop is connected to the family', true);
    main.appendChild(h('section.card.hero.kidhero', null, h('h2', { text: 'All set ✔' }), h('p', { text: 'Settings come from the grown-up\'s Family Hub. Progress is saved here first and backed up automatically.' }), appButtons()));
    main.appendChild(micCard());
    main.appendChild(h('details.card.small', null, h('summary', { text: 'Not his laptop?' }), h('button.btn.link.danger', { text: 'Disconnect this browser', on: { click: function () { if (confirm('Disconnect this browser from the family? Progress stays on this laptop.')) { FS.disconnect(); route(); } } } })));
  }
  function renderJoin(force) {
    var main = shell('Connecting this laptop', 'One time per laptop · about 30 seconds', true);
    var j = stash.join;
    if (!j) { main.appendChild(h('div.card.bad', null, h('h2', { text: 'This link is not complete' }), h('p', { text: 'Copy the whole link from the Family Hub (Connect each laptop › Copy link) and open it again.' }))); return; }
    if (FS.role() === 'grownup' && !force) {
      main.appendChild(h('div.card.warn', null, h('h2', { text: 'This is your grown-up laptop' }), h('p', { text: 'Open this link on his laptop instead. Using it here would turn this browser into his device.' }),
        h('div.row', null, h('a.btn.primary', { href: HUB_URL, text: 'Open the Family Hub', on: { click: function (e) { e.preventDefault(); stash.join = null; route(); } } }),
          h('button.btn.link.danger', { text: 'This really is his laptop — connect it', on: { click: function () { if (confirm('Make this browser his laptop? It stops being a grown-up device.')) { FS.disconnect(); renderJoin(true); } } } }))));
      return;
    }
    var steps = h('ol.progress', null, h('li', { id: 'j1', text: 'Checking the family link…' }), h('li', { id: 'j2', text: 'Keeping his progress' }), h('li', { id: 'j3', text: 'Getting the settings' }));
    var box = h('section.card.hero', null, h('h2', { text: 'Connecting…' }), steps);
    main.appendChild(box);
    function mark(id, text, ok) { var li = document.getElementById(id); if (li) { li.textContent = text; li.className = ok === false ? 'bad' : 'ok'; } }
    FS.connect(Object.assign({}, j, { role: 'kid' })).then(function (rep) {
      mark('j1', 'Family link saved for ' + allApps() + ' ✔', true);
      var prog = rep.downloaded.length ? 'His progress restored from the family backup ✔' + (rep.backups.length ? ' (this laptop\'s older copy is kept)' : '') : rep.uploaded.length ? 'His progress on this laptop is kept and backed up ✔' : 'Progress ready ✔';
      mark('j2', prog, true);
      mark('j3', (rep.settings.length ? rep.settings.length + ' settings from the Family Hub ✔' : 'Settings ready ✔') + (FS.pinIsSet() ? ' · family PIN' : ''), true);
      box.querySelector('h2').textContent = 'All set!';
      main.appendChild(micCard());
      main.appendChild(h('section.card', null, h('h3', { text: 'Open an app' }), appButtons()));
    }, function (e) {
      var code = e && e.code;
      mark('j1', code === 'auth' ? 'This family link is no longer valid. Ask for a new link from the Family Hub.' : code === 'network' || code === 'timeout' ? 'Can\'t reach the family backend. Check the internet connection, then try again.' : (e && e.message) || 'Something went wrong.', false);
      box.querySelector('h2').textContent = 'Not connected yet';
      box.appendChild(h('button.btn.primary.big', { text: 'Try again', on: { click: function () { renderJoin(true); } } }));
    });
  }

  try { boot(); } catch (e) { (window.__hubError || function () {})(e); throw e; }
  window.__hub = { route: route, ui: ui };
})();
