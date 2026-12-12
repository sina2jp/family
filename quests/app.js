/*! Quest Hub 1.0 - the family's front door: sign in, pick a quest, see each person's goals and what to practice next.
 *  It only reads the apps' saved progress; it never changes it. Its own data: who is in the family and the goals
 *  (two grown-up settings in the family's own store) and who is signed in on this device (this device only).
 *  No names, emails or keys live in this code. */
(function () {
  'use strict';
  var VERSION = '1.0.1';
  var FS = window.FamilySync, FW = window.FamilyWallet, QI = window.QuestInsights, IX = window.QUEST_INDEX || {};
  var root = document.getElementById('app');
  if (!FS || !FW || !QI || !root) { if (root) root.textContent = 'The Quest Hub could not load. Reload the page to try again.'; return; }

  var K_PEOPLE = 'familyApps.people.v1', K_GOALS = 'familyApps.goals.v1', K_SESSION = 'familyApps.questSession.v1';
  var GP_KEY = function (pid) { return 'familyApps.gp.' + pid + '.v1'; };
  var SITE = new URL('../../', location.href).href, HUB_URL = new URL('../', location.href).href;
  var SESSION_DAYS = 30, DAY = 86400000;
  var LOOK = {
    math: { name: 'Math Arena', short: 'Math', path: 'math-arena/', icon: 'medallion_light.webp', color: '#b8860b', coach: 'math tutor' },
    language: { name: 'Language Quest', short: 'Language', path: 'language-quest/', icon: 'medallion_forest.webp', color: '#2f7d3b', coach: 'Spanish tutor' },
    grammar: { name: 'Grammar & Spelling Quest', short: 'Grammar & Spelling', path: 'grammar-quest/', icon: 'lesson_scroll.webp', color: '#6e45ad', coach: 'writing tutor' },
    music: { name: 'Music Quest', short: 'Music', path: 'music-quest/', icon: 'medallion_water.webp', color: '#2e64a8', coach: 'piano teacher' },
    code: { name: 'Code Quest', short: 'Code & robots', path: 'code-quest/', icon: 'medallion_fire.webp', color: '#b8442e', coach: 'coding tutor' },
    security: { name: 'Security Quest', short: 'Security', path: 'security-quest/', icon: 'shield.svg', color: '#1d7f75', coach: 'coding tutor' },
  };
  var APP_IDS = Object.keys(LOOK);
  var KINDS = { contest: 'Contest', evaluation: 'Evaluation', performance: 'Performance', league: 'League or team' };
  // Ideas a grown-up can add as a goal. Dates change every year, so they are typed in, never assumed here.
  var IDEAS = [
    { title: 'AMC 8', kind: 'contest', app: 'math', note: 'Math contest each January. Register through a school or test center.' },
    { title: 'Math Kangaroo', kind: 'contest', app: 'math', note: 'Math contest each March. Registration opens in the fall.' },
    { title: 'Robotics team season', kind: 'league', app: 'code', note: 'For example FIRST LEGO League (grades 4-8) or VEX IQ. Teams usually form in late summer.' },
    { title: 'Robot contest', kind: 'contest', app: 'code', note: 'A one-day event such as a local line-follower or rescue challenge.' },
    { title: 'Honors recital', kind: 'performance', app: 'music', note: 'By teacher nomination, played from memory.' },
    { title: 'Piano evaluation', kind: 'evaluation', app: 'music', note: 'For example Certificate of Merit (evaluations in late winter) or a graded exam.' },
    { title: 'Spanish class check', kind: 'evaluation', app: 'language', note: 'A unit test, an oral check with the tutor, or a placement test.' },
    { title: 'School spelling test', kind: 'evaluation', app: 'grammar', note: 'This week’s list from school.' },
  ];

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
      else if (k === 'css') { for (var p in v) e.style.setProperty(p, v[p]); }
      else if (k in e && k !== 'list' && k !== 'type') { try { e[k] = v; } catch (x) { e.setAttribute(k, v); } }
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(e, c) { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(function (x) { add(e, x); }); else e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  function icon(app, size) { var l = LOOK[app] || {}; return h('img.qicon', { src: '../kit/' + (l.icon || 'lesson_scroll.webp'), alt: '', width: size || 44, height: size || 44 }); }

  // ---------- storage (this device) ----------
  var LS = (function () { try { var s = window.localStorage; s.getItem('x'); return s; } catch (e) { return null; } })();
  function raw(k) { try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } }
  function readJSON(k) { try { var v = raw(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function writeLocal(k, o) { try { if (LS) { if (o == null) LS.removeItem(k); else LS.setItem(k, JSON.stringify(o)); return true; } } catch (e) {} return false; }
  function safe(fn, dflt) { try { var v = fn(); return v === undefined ? dflt : v; } catch (e) { return dflt; } }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function dayKey(t) { var d = new Date(t == null ? Date.now() : t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parseDay(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null; }
  function daysUntil(s) { var d = parseDay(s), t = parseDay(dayKey()); return d ? Math.round((d - t) / DAY) : null; }
  function niceDate(s) { var d = parseDay(s); return d ? d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }) : ''; }
  function countdown(s) { var n = daysUntil(s); if (n === null) return ''; if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n > 1) return 'in ' + n + ' days'; return n === -1 ? 'yesterday' : -n + ' days ago'; }
  function newId(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }

  // ---------- the family: device role, people, goals ----------
  function connected() { return safe(function () { return FS.isConnected(); }, false); }
  function devRole() { return safe(function () { return FS.role(); }, null); } // 'kid' | 'grownup' | null
  function cleanEmail(e) {
    e = String(e || '').trim().toLowerCase();
    var m = /^([^@\s]+)@([^@\s]+\.[^@\s]+)$/.exec(e);
    if (!m) return '';
    var local = m[1], dom = m[2] === 'googlemail.com' ? 'gmail.com' : m[2];
    if (dom === 'gmail.com') local = local.split('+')[0].replace(/\./g, ''); // Gmail ignores dots and +tags
    return local + '@' + dom;
  }
  function people() {
    var v = readJSON(K_PEOPLE), list = v && Array.isArray(v.people) ? v.people : [];
    list = list.filter(function (p) { return p && typeof p.id === 'string' && (p.role === 'kid' || p.role === 'grownup'); })
      .map(function (p) { return { id: p.id, role: p.role, name: String(p.name || '').slice(0, 24) || (p.role === 'kid' ? 'Player' : 'Grown-up'), email: String(p.email || '').slice(0, 120) }; });
    return { clientId: v && typeof v.clientId === 'string' && /^[0-9A-Za-z._-]{20,120}$/.test(v.clientId) ? v.clientId : '', list: list };
  }
  function personById(id) { return people().list.filter(function (p) { return p.id === id; })[0] || null; }
  function kidPerson() { return people().list.filter(function (p) { return p.role === 'kid'; })[0] || null; }
  function goals() {
    var v = readJSON(K_GOALS), list = v && Array.isArray(v.goals) ? v.goals : null;
    if (!list) return null; // never set up
    return list.filter(function (g) { return g && typeof g.id === 'string' && typeof g.title === 'string'; }).map(function (g) {
      return { id: g.id, title: g.title.slice(0, 60), kind: KINDS[g.kind] ? g.kind : 'contest', date: parseDay(g.date) ? g.date : '', app: LOOK[g.app] ? g.app : '', coach: String(g.coach || '').slice(0, 30),
        who: typeof g.who === 'string' ? g.who : '', note: String(g.note || '').slice(0, 200), done: !!g.done, result: String(g.result || '').slice(0, 120) };
    });
  }
  function defaultGoals() {
    var kid = kidPerson(), who = kid ? kid.id : '';
    return [
      { id: 'g-amc8', title: 'AMC 8', kind: 'contest', date: '2027-01-24', app: 'math', coach: 'math tutor', who: who, note: '', done: false, result: '' },
      { id: 'g-kangaroo', title: 'Math Kangaroo', kind: 'contest', date: '2027-03-18', app: 'math', coach: 'math tutor', who: who, note: '', done: false, result: '' },
      { id: 'g-spanish', title: 'Spanish class', kind: 'evaluation', date: '', app: 'language', coach: 'Spanish tutor', who: who, note: '', done: false, result: '' },
      { id: 'g-piano', title: 'Piano performance', kind: 'performance', date: '', app: 'music', coach: 'piano teacher', who: who, note: '', done: false, result: '' },
      { id: 'g-robot', title: 'Robotics league', kind: 'league', date: '', app: 'code', coach: 'coding tutor', who: who, note: '', done: false, result: '' },
    ];
  }
  var registered = {};
  function registerKeys() {
    var keys = [K_PEOPLE, K_GOALS].concat(people().list.filter(function (p) { return p.role === 'grownup'; }).map(function (p) { return GP_KEY(p.id); }))
      .filter(function (k) { return !registered[k]; });
    if (!keys.length) return;
    safe(function () { if (FS.register('family', { settings: keys, current: false }) !== false) keys.forEach(function (k) { registered[k] = 1; }); });
  }
  function canEdit() { return connected() && devRole() === 'grownup'; }
  function saveSetting(key, value) {
    registerKeys();
    if (!canEdit()) return false;
    return safe(function () { return FS.setSetting(key, value) !== false; }, false);
  }
  function savePeople(list, clientId) {
    var ok = saveSetting(K_PEOPLE, { v: 1, clientId: clientId || '', people: list, updatedAt: new Date().toISOString() });
    if (ok) registerKeys();
    return ok;
  }
  function saveGoals(list) { return saveSetting(K_GOALS, { v: 1, goals: list, updatedAt: new Date().toISOString() }); }

  // ---------- who is signed in on this device ----------
  function session() {
    var s = readJSON(K_SESSION);
    if (!s || s.v !== 1 || !isNum(s.at) || Date.now() - s.at > SESSION_DAYS * DAY) return null;
    var p = personById(s.pid);
    if (!p) return null;
    // the kid's laptop goes back to him by itself after a while: then the grown-up signs in again
    if (p.role === 'grownup' && devRole() === 'kid' && playerNow() !== 'grownup') { writeLocal(K_SESSION, null); return null; }
    return { person: p, via: s.via === 'google' ? 'google' : 'pick' };
  }
  function setSession(p, via) { writeLocal(K_SESSION, p ? { v: 1, pid: p.id, via: via, at: Date.now() } : null); }
  function playerNow() { return safe(function () { return FW.player.current(); }, 'kid'); }
  function setPlayer(who, opts) {
    if (!FW.player || typeof FW.player.set !== 'function') return Promise.resolve({ ok: true });
    return Promise.resolve().then(function () { return FW.player.set(who, opts); }).then(function (r) { return r || { ok: true }; }, function () { return { ok: false, why: 'error' }; });
  }
  /** Finish a sign-in: the quests on this device open for that person. A grown-up on the kid's laptop needs the family PIN. */
  function enter(p, via) {
    var dev = devRole();
    if (p.role === 'kid') {
      return setPlayer('kid').then(function () { setSession(p, via); return { ok: true }; });
    }
    if (dev === 'kid' && playerNow() !== 'grownup') {
      return askPin(p).then(function (pin) {
        if (pin === null) return { ok: false, why: 'cancel' };
        return setPlayer('grownup', { pin: pin, checkPin: function () { return true; } }).then(function (r) {
          if (!r.ok) return { ok: false, why: r.why === 'pin' ? 'pin' : 'error' };
          setSession(p, via); return { ok: true };
        });
      });
    }
    return setPlayer('grownup').then(function () { setSession(p, via); return { ok: true }; });
  }
  function signOut() {
    setSession(null);
    safe(function () { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); });
    var back = setPlayer(devRole() === 'grownup' ? 'grownup' : 'kid'); // each device goes back to its own default player
    return back.then(function () { ui.tab = ''; render(); });
  }

  // ---------- the kid's saved data (this laptop if it is his; otherwise the family's copy) ----------
  var remote = { at: 0, items: {}, busy: false, failed: false };
  function kidKeys() { var out = []; APP_IDS.forEach(function (a) { var k = QI.KEYS[a] || {}; if (k.raw) out.push(k.raw); }); return out; }
  function refreshRemote(force) {
    if (devRole() !== 'grownup' || remote.busy) return;
    if (!force && Date.now() - remote.at < 5 * 60000) return;
    var call = FS._t && typeof FS._t.call === 'function' ? FS._t.call : null;
    if (!call) { remote.failed = true; return; }
    remote.busy = true;
    Promise.resolve().then(function () { return call('get', { keys: kidKeys() }, { timeoutMs: 15000 }); }).then(function (res) {
      var items = {};
      ((res && res.items) || []).forEach(function (it) { if (it && typeof it.key === 'string' && typeof it.value === 'string') items[it.key] = it.value; });
      remote = { at: Date.now(), items: items, busy: false, failed: false };
      schedule();
    }, function () { remote.busy = false; remote.failed = true; remote.at = Date.now() - 4 * 60000; });
  }
  /** One person's saved value of an app key: the kid's (local or family copy) or a grown-up's own run on this device. */
  function valueFor(person, key) {
    if (!key) return null;
    if (person && person.role === 'grownup') return raw(key + '@gp');
    if (devRole() === 'grownup') return remote.items[key] != null ? remote.items[key] : safe(function () { return FS.kidValue(key); }, null);
    return raw(key);
  }
  function summaryFor(person, app) {
    if (person && person.role === 'grownup') return null;
    var v = safe(function () { return FS.kidValue(FS.summaryKey(app)); }, null);
    return safe(function () { return v ? JSON.parse(v) : null; }, null);
  }
  function insightFor(person, app, opts) {
    var k = QI.KEYS[app] || {};
    return QI.build(app, { index: IX, raw: valueFor(person, k.raw), summary: summaryFor(person, app), lessons: k.lessons ? raw(k.lessons) : null, lang: opts && opts.lang });
  }
  function mirrorStore() {
    var m = FS.mirror(), map = {}, rules = FS.rules();
    for (var k in m.items) map[k] = m.items[k].raw;
    return { getItem: function (k) { if (Object.prototype.hasOwnProperty.call(map, k)) return map[k]; return rules[k] && rules[k].owner === 'kid' ? null : raw(k); }, setItem: function () {}, removeItem: function () {} };
  }
  /** Run a wallet read against the kid's data: directly on his laptop, through the family's copy on a grown-up device. */
  function kidWallet(fn, dflt) {
    if (devRole() !== 'grownup') return safe(fn, dflt);
    try { FW.configure({ storage: mirrorStore() }); return fn(); } catch (e) { return dflt; } finally { safe(function () { FW.configure({ storage: null }); }); }
  }
  function kidWeek() {
    var wk = kidWallet(function () { return FW.timeWeek(0); }, null), out = { apps: {}, days: {}, minutes: 0 };
    ((wk && wk.days) || []).forEach(function (d) {
      var apps = (d && d.apps) || {};
      for (var a in apps) { var m = Math.round(Number(apps[a]) || 0); if (m > 0) { out.apps[a] = (out.apps[a] || 0) + m; (out.days[a] = out.days[a] || {})[d.day] = 1; out.minutes += m; } }
    });
    return out;
  }
  function myStats() { return safe(function () { var s = FW.player.stats(); return s && typeof s === 'object' ? s : null; }, null); }
  function publishMyStats(p) {
    if (!p || p.role !== 'grownup' || !canEdit()) return;
    var s = myStats(); if (!s) return;
    var t = s.today || {}, w = s.week || {}, snap = { v: 1, day: dayKey(), today: { minutes: Math.round(Number(t.minutes) || 0), lessons: Math.round(Number(t.lessons) || 0) }, week: { minutes: Math.round(Number(w.minutes) || 0), lessons: Math.round(Number(w.lessons) || 0) } };
    var old = readJSON(GP_KEY(p.id));
    if (old && old.day === snap.day && JSON.stringify(old.today) === JSON.stringify(snap.today) && JSON.stringify(old.week) === JSON.stringify(snap.week)) return;
    if (!snap.week.minutes && !snap.today.minutes && !old) return;
    snap.at = new Date().toISOString();
    saveSetting(GP_KEY(p.id), snap);
  }

  // ---------- rendering ----------
  var ui = { tab: '', dialog: null, msg: '', picker: false, gis: 'idle' };
  var pending = null;
  function schedule() {
    if (pending) return;
    pending = setTimeout(function () {
      pending = null;
      var a = document.activeElement;
      if (ui.dialog || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && root.contains(a))) return schedule();
      render();
    }, 300);
  }
  function shell(sub) {
    clear(root);
    var s = session();
    var right = h('div.topright', null);
    if (s) right.appendChild(h('button.who', { type: 'button', title: 'Switch person', 'aria-label': 'Signed in as ' + s.person.name + '. Switch person', on: { click: function () { signOut(); } } },
      h('span.avatar', { text: s.person.name.charAt(0).toUpperCase() }), h('span', { text: s.person.name }), h('span.switch', { text: 'Switch' })));
    var top = h('header.top', null,
      h('div.brand', null, h('img.brandimg', { src: '../kit/compass.webp', alt: '', width: 44, height: 44 }), h('div', null, h('h1', { text: 'Quest Hub' }), sub ? h('p.sub', { text: sub }) : null)), right);
    root.appendChild(top);
    var main = h('main');
    root.appendChild(main);
    return main;
  }
  function footer(main) {
    var bits = [h('a', { href: HUB_URL, text: 'Family setup' }), ' · Quest Hub ' + VERSION];
    var dot = h('span.syncdot');
    main.appendChild(h('footer.foot', null, bits, ' · ', dot));
    safe(function () { if (connected()) FS.mountStatus(dot); });
  }
  function render() {
    registerKeys();
    if (!connected()) return renderConnect();
    var ppl = people(), s = session();
    if (!ppl.list.length) return devRole() === 'grownup' ? renderSetup() : renderHome(null);
    if (!s) return renderSignIn();
    renderHome(s.person);
  }

  // ---------- not connected ----------
  function renderConnect() {
    var main = shell('One place for every quest');
    main.appendChild(h('section.card.hero', null, h('h2', { text: 'Connect this device first' }),
      h('p', { text: 'The Quest Hub shows your family’s quests and progress. This browser is not connected to your family yet.' }),
      h('p', null, h('a.btn.primary', { href: HUB_URL, text: 'Open Family setup' })),
      h('p.muted.small', { text: 'A grown-up sets the family up once. Every other laptop or phone joins with the family link.' })));
    main.appendChild(questGrid(null, 'Quests'));
    footer(main);
  }

  // ---------- first run on the grown-up's device ----------
  function renderSetup() {
    var main = shell('One place for every quest');
    main.appendChild(h('section.card.hero', null, h('h2', { text: 'Who is in the family?' }),
      h('p', { text: 'Add each person once. They then sign in here and see their own quests, goals and progress.' }),
      h('p', null, h('button.btn.primary', { type: 'button', text: 'Add people', on: { click: function () { openPeople(); } } }))));
    main.appendChild(questGrid(null, 'Quests'));
    footer(main);
  }

  // ---------- sign in ----------
  function decodeJwt(t) {
    try {
      var p = String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); while (p.length % 4) p += '=';
      return JSON.parse(decodeURIComponent(Array.prototype.map.call(atob(p), function (c) { return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2); }).join('')));
    } catch (e) { return null; }
  }
  function onGoogle(resp, clientId) {
    var c = decodeJwt(resp && resp.credential);
    var okIss = c && (c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com');
    if (!c || !okIss || c.aud !== clientId || !(Number(c.exp) * 1000 > Date.now() - 60000) || c.email_verified === false || !c.email) { ui.msg = 'Google sign-in did not finish. Try again.'; return render(); }
    var mail = cleanEmail(c.email), p = people().list.filter(function (x) { return x.email && cleanEmail(x.email) === mail; })[0];
    if (!p) { ui.msg = 'That Google account is not on the family list. A grown-up can add it under People.'; safe(function () { google.accounts.id.disableAutoSelect(); }); return render(); }
    ui.msg = '';
    enter(p, 'google').then(function (r) {
      if (!r.ok) ui.msg = r.why === 'pin' ? 'That PIN is not right.' : r.why === 'cancel' ? '' : 'Could not switch the player. Try again.';
      render();
    });
  }
  function mountGoogle(host, clientId) {
    function draw() {
      try {
        google.accounts.id.initialize({ client_id: clientId, callback: function (r) { onGoogle(r, clientId); }, auto_select: false, cancel_on_tap_outside: true, use_fedcm_for_prompt: true });
        clear(host);
        google.accounts.id.renderButton(host, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', width: 280 });
        ui.gis = 'ready';
      } catch (e) { ui.gis = 'failed'; host.textContent = 'Google sign-in is not available right now.'; ui.picker = true; schedule(); }
    }
    if (window.google && google.accounts && google.accounts.id) return draw();
    if (ui.gis === 'failed') { host.textContent = 'Google sign-in is not available right now.'; return; }
    host.textContent = 'Loading Google sign-in…';
    if (ui.gis === 'loading') { var iv = setInterval(function () { if (!host.isConnected) return clearInterval(iv); if (window.google && google.accounts && google.accounts.id) { clearInterval(iv); draw(); } else if (ui.gis === 'failed') { clearInterval(iv); host.textContent = 'Google sign-in is not available right now.'; } }, 300); return; }
    ui.gis = 'loading';
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    var fail = function () { if (ui.gis !== 'ready') { ui.gis = 'failed'; ui.picker = true; schedule(); } };
    s.onload = function () { if (host.isConnected) draw(); else ui.gis = 'idle'; };
    s.onerror = fail;
    setTimeout(function () { if (ui.gis === 'loading') fail(); }, 8000);
    document.head.appendChild(s);
  }
  function renderSignIn() {
    var ppl = people(), main = shell('One place for every quest');
    var card = h('section.card.hero.signin', null, h('h2', { text: 'Who is learning today?' }));
    if (ui.msg) card.appendChild(h('p.msg.bad', { role: 'alert', text: ui.msg }));
    var useGoogle = !!ppl.clientId && !ui.picker;
    if (useGoogle) {
      var host = h('div.gbtn', { id: 'gbtn' });
      card.appendChild(host);
      card.appendChild(h('p.muted.small', { text: 'Use your own Google account. Only family accounts can come in.' }));
      card.appendChild(h('p', null, h('button.btn.link', { type: 'button', text: 'Google not working? Choose your name instead', on: { click: function () { ui.picker = true; ui.msg = ''; render(); } } })));
      main.appendChild(card);
      mountGoogle(host, ppl.clientId);
    } else {
      card.appendChild(h('div.pick', null, ppl.list.map(function (p) {
        return h('button.person', { type: 'button', 'data-role': p.role, on: { click: function () {
          ui.msg = '';
          enter(p, 'pick').then(function (r) { if (!r.ok) ui.msg = r.why === 'pin' ? 'That PIN is not right.' : r.why === 'cancel' ? '' : 'Could not switch the player. Try again.'; render(); });
        } } }, h('span.avatar.big', { text: p.name.charAt(0).toUpperCase() }), h('b', { text: p.name }), h('small', { text: p.role === 'kid' ? 'Player' : 'Grown-up' }));
      })));
      if (ppl.clientId) card.appendChild(h('p', null, h('button.btn.link', { type: 'button', text: 'Sign in with Google instead', on: { click: function () { ui.picker = false; ui.gis = ui.gis === 'failed' ? 'idle' : ui.gis; ui.msg = ''; render(); } } })));
      else if (devRole() === 'grownup') card.appendChild(h('p.muted.small', null, 'Google sign-in is not set up yet. ', h('button.btn.link', { type: 'button', text: 'Open People', on: { click: function () { openPeople(); } } })));
      main.appendChild(card);
    }
    footer(main);
  }

  // ---------- the family PIN (a grown-up on the kid's laptop) ----------
  function dialog(title, body, onClose) {
    var prev = document.activeElement;
    var box = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', { text: title }), body);
    var ov = h('div.overlay', { on: { mousedown: function (e) { if (e.target === ov) close(null); }, keydown: function (e) { if (e.key === 'Escape') close(null); } } }, box);
    function close(v) { if (!ov.parentNode) return; ov.parentNode.removeChild(ov); ui.dialog = null; if (prev && prev.focus) safe(function () { prev.focus(); }); if (onClose) onClose(v); }
    ui.dialog = { close: close };
    document.body.appendChild(ov);
    var f = box.querySelector('input,select,textarea,button'); if (f) f.focus();
    return close;
  }
  function askPin(p) {
    return new Promise(function (resolve) {
      var input = h('input.inp.pin', { type: 'password', inputMode: 'numeric', autocomplete: 'off', maxLength: 8, 'aria-label': 'Family PIN' });
      var go = function () { if (input.value.trim()) close(input.value.trim()); };
      var body = h('form', { noValidate: true, on: { submit: function (e) { e.preventDefault(); go(); } } },
        h('p', { text: 'Hi ' + p.name + '. This is the kid’s laptop, so type the family PIN to use the quests as yourself.' }), input,
        h('div.row.end', null, h('button.btn', { type: 'button', text: 'Cancel', on: { click: function () { close(null); } } }), h('button.btn.primary', { type: 'submit', text: 'Continue' })));
      var close = dialog('Family PIN', body, resolve);
    });
  }

  // ---------- home ----------
  function renderHome(me) {
    var ppl = people(), kid = kidPerson();
    var grown = !!me && me.role === 'grownup';
    var main = shell(me ? 'Hi, ' + me.name : 'One place for every quest');
    if (ui.msg) { main.appendChild(h('p.msg.bad', { role: 'alert', text: ui.msg })); ui.msg = ''; }
    if (!grown) { // the kid (or a device with no people yet): what is next, today, all quests
      var kidOnGrownDevice = devRole() === 'grownup';
      if (kidOnGrownDevice && me) main.appendChild(h('p.note', { text: 'This is a grown-up’s device, so your quests are view-only here. Play on your own laptop.' }));
      var up = upcoming(me || kid, 2);
      if (up.length) main.appendChild(h('section.next', null, up.map(function (g) { return h('div.chip.goal', { css: { '--app': (LOOK[g.app] || {}).color || '#5a6b62' } }, h('b', { text: g.title }), g.date ? h('span', { text: countdown(g.date) }) : null); })));
      main.appendChild(todayCard());
      main.appendChild(questGrid(me || kid, 'All quests'));
      return footer(main);
    }
    // a grown-up: pick a person, see their goals and progress
    refreshRemote(false);
    publishMyStats(me);
    var tabs = ppl.list.slice().sort(function (a, b) { return (a.role === 'kid' ? 0 : a.id === me.id ? 1 : 2) - (b.role === 'kid' ? 0 : b.id === me.id ? 1 : 2); });
    var cur = personById(ui.tab) || kid || me;
    main.appendChild(h('nav.tabs', { 'aria-label': 'Whose progress' }, tabs.map(function (p) {
      return h('button.tab' + (p.id === cur.id ? '.on' : ''), { type: 'button', 'aria-pressed': p.id === cur.id ? 'true' : 'false', on: { click: function () { ui.tab = p.id; render(); } } }, p.id === me.id ? 'Me' : p.name);
    })));
    if (cur.role === 'kid') kidView(main, cur);
    else if (cur.id === me.id) myView(main, me);
    else otherView(main, cur);
    main.appendChild(h('div.row.tools', null,
      canEdit() ? h('button.btn', { type: 'button', text: 'People & sign-in', on: { click: function () { openPeople(); } } }) : null,
      h('a.btn', { href: HUB_URL, text: 'Rewards, plan & setup' })));
    footer(main);
  }
  function goalsOf(p) {
    var list = goals();
    if (list === null) list = defaultGoals();
    var kid = kidPerson();
    return list.filter(function (g) { return p ? (g.who ? g.who === p.id : !!kid && p.id === kid.id) : false; });
  }
  function upcoming(p, n) {
    return goalsOf(p).filter(function (g) { return !g.done && g.date && daysUntil(g.date) >= 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, n);
  }
  function todayCard() {
    var plan = kidWallet(function () { return FW.todayPlan(); }, null);
    if (!plan || !Array.isArray(plan.items) || !plan.items.length) return h('section.card.today', null, h('h2', { text: 'Today' }), h('p.muted', { text: 'No plan for today. Pick any quest below.' }));
    var total = Number(plan.minutes) || 0, done = Number(plan.doneMinutes) || 0, pct = total > 0 ? Math.min(100, Math.round(100 * done / total)) : 0;
    var card = h('section.card.today', null, h('h2', { text: plan.complete ? 'Today is done ✔' : 'Today' }),
      h('div.bar', { role: 'img', 'aria-label': done + ' of ' + total + ' minutes done' }, h('i', { css: { width: pct + '%' } })),
      h('p.muted', { text: done + ' of ' + total + ' minutes' }));
    if (plan.next && LOOK[plan.next.app]) {
      var l = LOOK[plan.next.app];
      card.appendChild(h('a.btn.primary.big', { href: SITE + l.path, css: { '--app': l.color } }, '▶ ' + (done > 0 ? 'Continue' : 'Start') + ': ' + l.name + ' · ' + plan.next.remaining + ' min'));
    }
    return card;
  }
  function questGrid(person, title) {
    var plan = kidWallet(function () { return FW.todayPlan(); }, null), by = {};
    if (plan && Array.isArray(plan.items) && (!person || person.role === 'kid')) plan.items.forEach(function (x) { by[x.app] = x; });
    var order = APP_IDS.slice().sort(function (a, b) { return (by[a] ? 0 : 1) - (by[b] ? 0 : 1); });
    return h('section.quests', null, h('h2', { text: title }), h('div.grid', null, order.map(function (a) {
      var l = LOOK[a], x = by[a];
      var line = x ? (x.complete ? 'Done today ✔' : Math.round(x.done) + ' of ' + x.minutes + ' min today') : person && person.role === 'grownup' ? 'Your own run' : 'Bonus';
      return h('a.quest' + (x && x.complete ? '.done' : ''), { href: SITE + l.path, css: { '--app': l.color } }, icon(a, 56), h('b', { text: l.name }), h('small', { text: line }));
    })));
  }

  // ---------- a kid's goals, as a grown-up sees them ----------
  function coachOf(g) { return g.coach || (LOOK[g.app] || {}).coach || 'tutor'; }
  function briefText(g, ins, wk) {
    var l = LOOK[g.app] || {}, lines = [g.title + (g.date ? ' — ' + niceDate(g.date) + ' (' + countdown(g.date) + ')' : '')];
    if (ins.good.length) { lines.push('', 'Going well:'); ins.good.forEach(function (t) { lines.push('- ' + t); }); }
    if (ins.focus.length) { lines.push('', 'Please practice:'); ins.focus.forEach(function (t, i) { lines.push((i + 1) + '. ' + t); }); }
    var m = wk.apps[g.app] || 0, d = Object.keys(wk.days[g.app] || {}).length;
    lines.push('', 'This week in ' + (l.name || 'the app') + ': ' + m + ' min' + (d ? ' on ' + d + (d === 1 ? ' day' : ' days') : '') + '.');
    return lines.join('\n');
  }
  function copyText(text, btn) {
    var done = function (ok) { var old = btn.textContent; btn.textContent = ok ? 'Copied ✔' : 'Could not copy'; setTimeout(function () { btn.textContent = old; }, 1800); };
    function legacy() { try { var ta = h('textarea', { value: text }); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); document.body.removeChild(ta); done(ok); } catch (e) { done(false); } }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, legacy); else legacy();
  }
  function langOf(g) { return g.app !== 'language' ? '' : /farsi|persian/i.test(g.title) ? 'fa' : /spanish|espa/i.test(g.title) ? 'es' : ''; }
  function goalCard(g, person, wk, opt) {
    opt = opt || {};
    var l = LOOK[g.app] || null, ins = l ? insightFor(person, g.app, { lang: langOf(g) || null }) : null;
    var perf = opt.perf && ins && ins.extra ? ins.extra.performance : null;
    var date = g.date || (perf && perf.date) || '';
    var card = h('article.card.goalcard', { css: { '--app': l ? l.color : '#5a6b62' } });
    card.appendChild(h('div.ghead', null, l ? icon(g.app, 40) : null,
      h('div.gtitle', null, h('h3', { text: g.title }), h('p.muted.small', { text: KINDS[g.kind] + (l ? ' · ' + l.name : '') })),
      h('div.gdate', null, date ? [h('b', { text: countdown(date) }), h('small', { text: niceDate(date) })] : h('small.muted', { text: 'No date yet' }))));
    if (g.note) card.appendChild(h('p.small.muted', { text: g.note }));
    if (perf && perf.title) card.appendChild(h('p.small', null, h('b', { text: 'Piece: ' }), perf.title + (perf.ready ? ' · ready ✔' : '')));
    if (ins && opt.sameAs) { card.appendChild(h('p.muted', { text: 'Same practice as “' + opt.sameAs + '” above.' })); ins = null; }
    if (ins) {
      if (!ins.started) card.appendChild(h('p.muted', { text: 'No practice recorded yet in ' + l.name + '.' }));
      else {
        var m = wk.apps[g.app] || 0, d = Object.keys(wk.days[g.app] || {}).length;
        var chips = [h('span.stat', null, h('b', { text: m + ' min' }), ' this week' + (d ? ' · ' + d + (d === 1 ? ' day' : ' days') : ''))];
        ins.stats.slice(0, 4).forEach(function (s) { chips.push(h('span.stat', null, h('b', { text: s.value }), ' ' + s.label.toLowerCase())); });
        card.appendChild(h('div.stats', null, chips));
        if (ins.good.length) card.appendChild(h('div.block.good', null, h('h4', { text: 'Going well' }), h('ul', null, ins.good.map(function (t) { return h('li', { text: t }); }))));
        card.appendChild(h('div.block.focus', null, h('h4', { text: 'Practice with the ' + coachOf(g) }),
          ins.focus.length ? h('ol', null, ins.focus.map(function (t) { return h('li', { text: t }); })) : h('p.muted.small', { text: 'Nothing stands out yet. Keep the daily plan going.' })));
      }
    }
    var row = h('div.row', null);
    if (ins && ins.started) { var cb = h('button.btn', { type: 'button', text: 'Copy for the ' + coachOf(g), on: { click: function () { copyText(briefText(g, ins, wk), cb); } } }); row.appendChild(cb); }
    if (l) row.appendChild(h('a.btn', { href: SITE + l.path, text: 'Open ' + l.short }));
    if (canEdit()) row.appendChild(h('button.btn.link', { type: 'button', text: 'Edit', on: { click: function () { openGoal(g, person); } } }));
    card.appendChild(row);
    return card;
  }
  function kidView(main, kid) {
    var all = goalsOf(kid), wk = kidWeek();
    var open = all.filter(function (g) { return !g.done; }).sort(function (a, b) { return (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : 0; });
    var done = all.filter(function (g) { return g.done; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    main.appendChild(h('div.sechead', null, h('h2', { text: 'Goals' }), canEdit() ? h('button.btn.primary', { type: 'button', text: '+ Add a goal', on: { click: function () { openGoal(null, kid); } } }) : null));
    if (devRole() === 'grownup' && remote.failed && !Object.keys(remote.items).length) main.appendChild(h('p.note', { text: 'Showing the last synced summary. The detailed skill list needs a connection.' }));
    if (!open.length) main.appendChild(h('div.card.empty', { text: 'No goals yet. Add the next contest, evaluation or performance.' }));
    var shown = {}, perfDone = false; // one report per quest (on its nearest goal); the lesson plan's performance on one goal
    open.forEach(function (g) {
      var key = g.app ? g.app + ':' + langOf(g) : '', opt = {};
      if (key && shown[key]) opt.sameAs = shown[key]; else if (key) shown[key] = g.title;
      if (g.app === 'music' && g.kind === 'performance' && !g.date && !perfDone) { opt.perf = true; perfDone = true; }
      main.appendChild(goalCard(g, kid, wk, opt));
    });
    main.appendChild(h('div.sechead', null, h('h2', { text: 'Achievements' }), done.length ? (function () { var b = h('button.btn', { type: 'button', text: 'Copy list', on: { click: function () { copyText(done.map(function (g) { return (g.date ? g.date.slice(0, 4) + ' · ' : '') + g.title + (g.result ? ' · ' + g.result : ''); }).join('\n'), b); } } }); return b; })() : null));
    if (!done.length) main.appendChild(h('div.card.empty', { text: 'Finished goals land here with their result: the list for school applications.' }));
    else main.appendChild(h('ul.card.achievements', null, done.map(function (g) {
      return h('li', null, h('b', { text: g.title }), h('span', { text: [g.date ? niceDate(g.date) : '', g.result].filter(Boolean).join(' · ') || 'Done' }), canEdit() ? h('button.btn.link', { type: 'button', text: 'Edit', on: { click: function () { openGoal(g, kid); } } }) : null);
    })));
    var total = wk.minutes, parts = APP_IDS.filter(function (a) { return wk.apps[a]; }).map(function (a) { return LOOK[a].short + ' ' + wk.apps[a]; });
    main.appendChild(h('section.card.week', null, h('h3', { text: 'This week' }), h('p', { text: total ? total + (total === 1 ? ' active minute: ' : ' active minutes: ') + parts.join(' · ') : 'No active minutes yet this week.' })));
    main.appendChild(questGrid(null, 'All quests'));
  }
  function statLine(s) { var t = (s && s.today) || {}, w = (s && s.week) || {}; return 'Today ' + (Math.round(Number(t.minutes) || 0)) + ' min · this week ' + (Math.round(Number(w.minutes) || 0)) + ' min, ' + (Math.round(Number(w.lessons) || 0)) + ' lessons'; }
  function masteryLines(s) {
    var m = (s && s.mastery) || {}, rows = APP_IDS.filter(function (a) { return m[a] && typeof m[a] === 'object'; }).map(function (a) {
      var x = m[a], bits = [];
      if (isNum(x.mastered)) bits.push('mastered ' + x.mastered + (isNum(x.of) ? ' of ' + x.of : ''));
      if (isNum(x.learning)) bits.push('learning ' + x.learning);
      if (isNum(x.lessons)) bits.push(x.lessons + (x.lessons === 1 ? ' lesson' : ' lessons'));
      return bits.length ? h('li', null, h('b', { text: LOOK[a].short + ': ' }), bits.join(' · ')) : null;
    }).filter(Boolean);
    return rows.length ? h('ul.plain', null, rows) : null;
  }
  function myView(main, me) {
    var s = myStats(), wkNone = { apps: {}, days: {}, minutes: 0 };
    main.appendChild(h('section.card.week', null, h('h3', { text: 'My own run' }), h('p', { text: s ? statLine(s) : 'No practice yet on this device.' }),
      masteryLines(s),
      h('p.muted.small', { text: 'Your run is separate from the kid’s: it earns nothing and never changes his progress. It is kept on the device you play on.' })));
    var mine = goalsOf(me).filter(function (g) { return !g.done; });
    if (mine.length || canEdit()) main.appendChild(h('div.sechead', null, h('h2', { text: 'My goals' }), canEdit() ? h('button.btn', { type: 'button', text: '+ Add a goal', on: { click: function () { openGoal(null, me); } } }) : null));
    mine.forEach(function (g) { main.appendChild(goalCard(g, me, wkNone)); });
    main.appendChild(questGrid(me, 'My quests'));
  }
  function otherView(main, p) {
    var snap = readJSON(GP_KEY(p.id));
    main.appendChild(h('section.card.week', null, h('h3', { text: p.name + '’s own run' }),
      h('p', { text: snap && snap.week ? statLine(snap) + (snap.day ? ' (as of ' + niceDate(snap.day) + ')' : '') : 'Nothing shared yet. It shows up after ' + p.name + ' signs in here on their own device.' })));
    goalsOf(p).filter(function (g) { return !g.done; }).forEach(function (g) { main.appendChild(goalCard(Object.assign({}, g, { app: '' }), p, { apps: {}, days: {}, minutes: 0 })); });
  }

  // ---------- edit a goal ----------
  function field(label, control, hint) { return h('label.field', null, h('span', { text: label }), control, hint ? h('small.muted', { text: hint }) : null); }
  function openGoal(g, person) {
    var isNew = !g, d = g ? Object.assign({}, g) : { id: newId('g'), title: '', kind: 'contest', date: '', app: 'math', coach: '', who: person ? person.id : '', note: '', done: false, result: '' };
    var title = h('input.inp', { type: 'text', maxLength: 60, value: d.title, placeholder: 'For example AMC 8', required: true });
    var kind = h('select.inp', null, Object.keys(KINDS).map(function (k) { return h('option', { value: k, text: KINDS[k], selected: d.kind === k }); }));
    var date = h('input.inp', { type: 'date', value: d.date });
    var app = h('select.inp', null, [h('option', { value: '', text: 'No quest', selected: !d.app })].concat(APP_IDS.map(function (a) { return h('option', { value: a, text: LOOK[a].name, selected: d.app === a }); })));
    var coach = h('input.inp', { type: 'text', maxLength: 30, value: d.coach, placeholder: 'For example math tutor' });
    var note = h('input.inp', { type: 'text', maxLength: 200, value: d.note, placeholder: 'Where, how to register, what to bring' });
    var doneBox = h('input', { type: 'checkbox', checked: d.done });
    var result = h('input.inp', { type: 'text', maxLength: 120, value: d.result, placeholder: 'For example 17 of 25, Honor Roll' });
    var resultRow = field('Result', result, 'Shown under Achievements.');
    resultRow.hidden = !d.done;
    doneBox.addEventListener('change', function () { resultRow.hidden = !doneBox.checked; });
    var msg = h('p.msg.bad', { role: 'alert' });
    var ideas = isNew ? h('select.inp', { 'aria-label': 'Ideas', on: { change: function () { var it = IDEAS[Number(ideas.value)]; if (!it) return; title.value = it.title; kind.value = it.kind; app.value = it.app; note.value = it.note; coach.value = ''; } } },
      [h('option', { value: '', text: 'Pick an idea…' })].concat(IDEAS.map(function (it, i) { return h('option', { value: String(i), text: it.title }); }))) : null;
    function save(remove) {
      var list = goals(); if (list === null) list = defaultGoals();
      if (remove) list = list.filter(function (x) { return x.id !== d.id; });
      else {
        var t = title.value.trim(); if (!t) { msg.textContent = 'Give the goal a name.'; title.focus(); return; }
        var next = { id: d.id, title: t, kind: kind.value, date: date.value || '', app: app.value, coach: coach.value.trim(), who: d.who || (person ? person.id : ''), note: note.value.trim(), done: doneBox.checked, result: doneBox.checked ? result.value.trim() : '' };
        var i = -1; list.forEach(function (x, j) { if (x.id === d.id) i = j; });
        if (i >= 0) list[i] = next; else list.push(next);
      }
      if (!saveGoals(list)) { msg.textContent = 'Could not save. Goals are edited on a grown-up’s connected device.'; return; }
      close(true);
    }
    var body = h('form', { noValidate: true, on: { submit: function (e) { e.preventDefault(); save(false); } } },
      ideas ? field('Ideas', ideas) : null, field('Goal', title), h('div.two', null, field('Type', kind), field('Date', date, 'Leave empty if not set yet.')),
      h('div.two', null, field('Quest that prepares for it', app), field('Who helps', coach, 'Used in “Practice with the…”')),
      field('Note', note), isNew ? null : h('label.check', null, doneBox, ' Finished'), isNew ? null : resultRow, msg,
      h('div.row.end', null, isNew ? null : h('button.btn.link.danger', { type: 'button', text: 'Delete', on: { click: function () { if (window.confirm('Delete this goal?')) save(true); } } }),
        h('button.btn', { type: 'button', text: 'Cancel', on: { click: function () { close(null); } } }), h('button.btn.primary', { type: 'submit', text: 'Save' })));
    var close = dialog(isNew ? 'Add a goal' : 'Edit goal', body, function (v) { if (v) render(); });
  }

  // ---------- people & Google sign-in (a grown-up's device) ----------
  function openPeople() {
    var ppl = people(), rows = ppl.list.length ? ppl.list.map(function (p) { return Object.assign({}, p); }) : [{ id: newId('p'), role: 'grownup', name: '', email: '' }, { id: newId('p'), role: 'kid', name: '', email: '' }];
    var listEl = h('div.people'), msg = h('p.msg.bad', { role: 'alert' });
    var cid = h('input.inp', { type: 'text', value: ppl.clientId, maxLength: 120, placeholder: '1234567890-abc.apps.googleusercontent.com', spellcheck: false, autocomplete: 'off' });
    function draw() {
      clear(listEl);
      rows.forEach(function (r, i) {
        var name = h('input.inp', { type: 'text', maxLength: 24, value: r.name, placeholder: r.role === 'kid' ? 'Nickname' : 'Name', 'aria-label': 'Name', on: { input: function () { r.name = name.value; } } });
        var role = h('select.inp', { 'aria-label': 'Role', on: { change: function () { r.role = role.value; } } }, h('option', { value: 'kid', text: 'Player (kid)', selected: r.role === 'kid' }), h('option', { value: 'grownup', text: 'Grown-up', selected: r.role === 'grownup' }));
        var mail = h('input.inp', { type: 'email', maxLength: 120, value: r.email, placeholder: 'Google account email', 'aria-label': 'Google account email', autocomplete: 'off', on: { input: function () { r.email = mail.value; } } });
        listEl.appendChild(h('div.prow', null, name, role, mail, h('button.btn.link.danger', { type: 'button', text: 'Remove', 'aria-label': 'Remove ' + (r.name || 'person'), on: { click: function () { rows.splice(i, 1); draw(); } } })));
      });
    }
    draw();
    function save() {
      var out = [], kids = 0, bad = '';
      rows.forEach(function (r) {
        var n = String(r.name || '').trim(), e = String(r.email || '').trim();
        if (!n && !e) return;
        if (!n) bad = 'Every person needs a name.';
        if (e && !cleanEmail(e)) bad = 'Check the email for ' + (n || 'that person') + '.';
        if (r.role === 'kid') kids++;
        out.push({ id: r.id, role: r.role, name: n.slice(0, 24), email: e.toLowerCase() });
      });
      if (!bad && kids > 1) bad = 'The apps keep one player’s progress, so add one kid.';
      var c = cid.value.trim();
      if (!bad && c && !/^[0-9A-Za-z._-]{20,120}$/.test(c)) bad = 'That client ID does not look right. Copy it again from Google Cloud.';
      if (bad) { msg.textContent = bad; return; }
      if (!savePeople(out, c)) { msg.textContent = 'Could not save. People are edited on a grown-up’s connected device.'; return; }
      close(true);
    }
    var body = h('form', { noValidate: true, on: { submit: function (e) { e.preventDefault(); save(); } } },
      h('p.muted.small', { text: 'Names and emails stay in your family’s own store. They are never part of this site’s code.' }), listEl,
      h('p', null, h('button.btn', { type: 'button', text: '+ Add a person', on: { click: function () { rows.push({ id: newId('p'), role: 'grownup', name: '', email: '' }); draw(); } } })),
      field('Google sign-in client ID', cid, 'From Google Cloud › Clients › Web application, with ' + location.origin + ' as an authorized JavaScript origin. Leave empty to sign in by choosing a name.'),
      msg, h('div.row.end', null, h('button.btn', { type: 'button', text: 'Cancel', on: { click: function () { close(null); } } }), h('button.btn.primary', { type: 'submit', text: 'Save' })));
    var close = dialog('People & sign-in', body, function (v) { if (v) { ui.picker = false; render(); } });
  }

  // ---------- boot ----------
  function boot() {
    registerKeys(); // before the first pull and the first write
    safe(function () { FS.start({ app: 'hub' }); });
    safe(function () { FS.onUpdate(function () { schedule(); }); });
    window.addEventListener('storage', function (e) { if (e && (e.key === K_SESSION || e.key === K_PEOPLE || e.key === K_GOALS)) schedule(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { refreshRemote(false); schedule(); } });
    render();
  }
  window.QuestHub = { VERSION: VERSION, _t: { cleanEmail: cleanEmail, decodeJwt: decodeJwt, daysUntil: daysUntil, people: people, goals: goals, render: render, onGoogle: onGoogle, refresh: function () { refreshRemote(true); } } };
  try { boot(); } catch (e) { if (window.__questError) window.__questError(e); else throw e; }
})();
