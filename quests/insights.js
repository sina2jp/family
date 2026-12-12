/*! insights.js - Quest Hub: turns each app's saved progress into "going well" and "practice next" lines.
 *  Pure functions, no storage, no network. Every reader is defensive: unknown or missing data gives fewer lines, never an error.
 *  QuestInsights.build(app, { raw, summary, lessons, index, now }) -> { started, stats:[{label,value}], good:[text], focus:[text], extra:{} }
 */
(function (root) {
  'use strict';
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function num(x) { x = Number(x); return isFinite(x) ? x : 0; }
  function pct(a, b) { return b > 0 ? Math.round((100 * a) / b) : null; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function times(n) { return n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'; }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function stat(list, label, value) { if (value !== null && value !== undefined && value !== '') list.push({ label: label, value: String(value) }); }
  function parse(v) { if (v && typeof v === 'object') return v; if (typeof v !== 'string' || !v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
  function empty() { return { started: false, stats: [], good: [], focus: [], extra: {} }; }

  // ---------- math: Codex pages (status, missed checks, re-teaches, forgotten), reading, contest areas, mocks ----------
  var GRADUATED = { learned: 1, mastered: 1, confirmed: 1 };
  function math(o) {
    var out = empty(), ix = obj(obj(o.index).math), pages = obj(ix.pages), strands = obj(ix.strands), areas = obj(ix.areas);
    var data = obj(parse(o.raw)), progress = obj(data.progress), codex = obj(progress.codex);
    var tot = obj(obj(o.summary).total), wk = obj(obj(o.summary).week);
    var by = {}, hard = [], counts = { learning: 0, learned: 0, mastered: 0 }, any = false;
    Object.keys(pages).forEach(function (id) {
      var r = obj(codex[id]), st = String(r.status || 'new'), strand = pages[id][0], title = pages[id][1];
      var s = by[strand] || (by[strand] = { started: 0, passed: 0 });
      if (st === 'new') return;
      any = true; s.started++;
      if (GRADUATED[st]) s.passed++;
      if (st === 'learning') counts.learning++; else if (st === 'learned') counts.learned++; else counts.mastered++;
      var missed = arr(r.exits).filter(function (e) { e = obj(e); return num(e.n) > 0 && num(e.right) < Math.ceil(num(e.n) * 0.8 - 1e-9); }).length;
      var rep = num(r.rep), forgot = num(r.forgotten), score = missed * 2 + rep + forgot * 2 + (st === 'learning' && missed ? 1 : 0);
      if (score > 0 && st !== 'confirmed') {
        var why = [];
        if (missed) why.push('missed the check ' + times(missed));
        if (forgot) why.push('forgot it at a memory check' + (forgot > 1 ? ' ' + times(forgot) : ''));
        if (!missed && !forgot && rep) why.push('needed a second explanation');
        hard.push({ score: score + (st === 'learning' ? 2 : 0), text: title + ': ' + why.join(', ') });
      }
    });
    if (!any && tot.codexPages) { any = true; counts.learning = num(tot.learning); counts.learned = num(tot.learned); counts.mastered = num(tot.mastered) + num(tot.confirmed); }
    var reports = arr(data.reports).filter(function (r) { return r && typeof r === 'object' && r.date; });
    var tried = Object.keys(obj(progress.seen)).length;
    var readN = num(obj(progress.reading).total) || num(tot.readN), readR = num(obj(progress.reading).right) || num(tot.readR), read = readN >= 8 ? pct(readR, readN) : null;
    out.started = any || num(wk.problems) > 0 || reports.length > 0 || tried > 0 || readN > 0;
    if (!out.started) return out;
    if (any) { stat(out.stats, 'Mastered', counts.mastered); stat(out.stats, 'Passed', counts.learned); stat(out.stats, 'Learning', counts.learning); }
    else if (tried) stat(out.stats, 'Problems tried', tried);
    // first-try accuracy over the newest sessions (quests, races, mocks)
    var rn = 0, rr = 0;
    reports.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 8).forEach(function (r) {
      var items = arr(r.items);
      rn += num(r.problems != null ? r.problems : r.questions != null ? r.questions : items.length);
      rr += num(r.solved != null ? r.solved : r.correct != null ? r.correct : items.filter(function (it) { return it && (it.solved || it.right); }).length);
    });
    var lately = rn >= 10 ? pct(Math.min(rr, rn), rn) : null;
    if (lately !== null) stat(out.stats, 'Right lately', lately + '%');
    // going well: the strands where most started pages are passed
    Object.keys(by).map(function (k) { return { k: k, s: by[k] }; })
      .filter(function (x) { return x.s.passed >= 2 && x.s.passed / x.s.started >= 0.75; })
      .sort(function (a, b) { return b.s.passed - a.s.passed; }).slice(0, 2)
      .forEach(function (x) { out.good.push((strands[x.k] || x.k) + ': ' + x.s.passed + ' of ' + x.s.started + ' pages passed'); });
    if (read !== null) { stat(out.stats, 'Careful reading', read + '%'); if (read >= 85) out.good.push('Careful reading: ' + read + '% of read-checks right'); }
    var mocks = obj(tot.mocks), bestMini = num(mocks.mini);
    if (bestMini) { stat(out.stats, 'Best mini mock', bestMini + '/12'); if (bestMini >= 9) out.good.push('Mini mock: best ' + bestMini + ' of 12'); }
    // practice next: pages he struggled with, then weak contest areas, then reading
    hard.sort(function (a, b) { return b.score - a.score; }).slice(0, 3).forEach(function (x) { out.focus.push(x.text); });
    var cb = obj(tot.comeback);
    Object.keys(areas).map(function (a) { return { a: a, v: cb[a] }; })
      .filter(function (x) { return typeof x.v === 'number' && x.v >= 80; })
      .sort(function (a, b) { return b.v - a.v; }).slice(0, 1)
      .forEach(function (x) { out.good.push(areas[x.a] + ': ' + Math.round(x.v) + '% right lately'); });
    if (lately !== null && lately >= 85) out.good.push('Recent sessions: ' + lately + '% right');
    Object.keys(areas).map(function (a) { return { a: a, v: cb[a] }; })
      .filter(function (x) { return typeof x.v === 'number' && x.v < 60; })
      .sort(function (a, b) { return a.v - b.v; }).slice(0, 2)
      .forEach(function (x) { out.focus.push(areas[x.a] + ': ' + Math.round(x.v) + '% right lately'); });
    if (read !== null && read < 75) out.focus.push('Careful reading: ' + read + '% of read-checks right. Restate what the question asks before solving');
    if (bestMini && bestMini < 7) out.focus.push('Mini mock: best ' + bestMini + ' of 12. Review the missed questions together');
    if (lately !== null && lately < 60) out.focus.push('Recent sessions: ' + lately + '% right. Go over the missed problems one by one');
    if (!any && !hard.length) out.focus.unshift('No lesson page passed yet. Do the 20-minute Today path each day and bring the first hard page to the session');
    return out;
  }

  // ---------- grammar & spelling: skills (missed checks, forgotten), spelling lists, missed words ----------
  function grammar(o) {
    var out = empty(), ix = obj(obj(o.index).grammar), skills = obj(ix.skills), lists = obj(ix.lists);
    var P = obj(parse(o.raw)), S = obj(P.skills), spell = obj(P.spell), L = obj(spell.lists), W = obj(spell.words);
    var tot = obj(obj(o.summary).total), wk = obj(obj(o.summary).week);
    var mastered = 0, learning = 0, passed = 0, hard = [], recent = [];
    function walk(map, names, kind) {
      Object.keys(map).forEach(function (id) {
        var r = obj(map[id]), st = String(r.st || 'new'), title = names[id] ? names[id][1] : id;
        if (st === 'new') return;
        if (st === 'mastered' || st === 'confirmed') { mastered++; recent.push({ at: String(r.masteredAt || r.grad || ''), text: title }); }
        else if (st === 'graduated') passed++; else learning++;
        var fails = num(r.fails), forgot = Object.keys(obj(r.memFail)).length;
        if ((fails > 0 && st === 'learning') || (forgot > 0 && st !== 'mastered' && st !== 'confirmed')) {
          var why = [];
          if (fails > 0 && st === 'learning') why.push(kind === 'list' ? 'posttest not passed yet' : 'missed the check ' + times(fails));
          if (forgot > 0) why.push('forgot it at a memory check');
          hard.push({ score: fails * 2 + forgot * 2, text: (kind === 'list' ? 'Spelling, ' : '') + title + ': ' + why.join(', ') });
        }
      });
    }
    walk(S, skills, 'skill'); walk(L, lists, 'list');
    var missed = Object.keys(W).filter(function (w) { var x = obj(W[w]); return num(x.x) > 0 && num(x.b) < 3; })
      .sort(function (a, b) { return String(obj(W[b]).m || '').localeCompare(String(obj(W[a]).m || '')); });
    out.started = mastered + learning + passed > 0 || missed.length > 0 || num(tot.lessons) > 0 || num(tot.learning) > 0;
    if (!out.started) return out;
    if (mastered + learning + passed === 0) { mastered = num(tot.mastered); learning = num(tot.learning); }
    stat(out.stats, 'Mastered', mastered); stat(out.stats, 'Passed', passed || null); stat(out.stats, 'Learning', learning);
    if (typeof wk.accuracy === 'number' && wk.accuracy > 0) stat(out.stats, 'Right this week', Math.round(wk.accuracy) + '%');
    recent.sort(function (a, b) { return b.at.localeCompare(a.at); });
    if (recent.length) out.good.push('Mastered: ' + recent.slice(0, 3).map(function (x) { return x.text; }).join(', '));
    if (typeof wk.accuracy === 'number' && wk.accuracy >= 85) out.good.push(Math.round(wk.accuracy) + '% of answers right this week');
    hard.sort(function (a, b) { return b.score - a.score; }).slice(0, 2).forEach(function (x) { out.focus.push(x.text); });
    if (missed.length) out.focus.push('Spelling words to drill: ' + missed.slice(0, 8).join(', ') + (missed.length > 8 ? ' (+' + (missed.length - 8) + ' more)' : ''));
    out.extra.missedWords = missed.slice(0, 30);
    return out;
  }

  // ---------- language: words learned, unit accuracy from the session reports, mistake types, speaking ----------
  var LANG_NAME = { es: 'Spanish', fa: 'Farsi' };
  function language(o) {
    var out = empty(), ix = obj(obj(o.index).language), MT = obj(ix.mistakes);
    var S = obj(parse(o.raw)), reports = arr(S.reports), tot = obj(obj(o.summary).total), wk = obj(obj(o.summary).week);
    var only = o.lang === 'es' || o.lang === 'fa' ? o.lang : null, active = [];
    ['es', 'fa'].forEach(function (code) {
      if (only && only !== code) return;
      var L = obj(S[code]), words = Object.keys(obj(L.srs)).filter(function (k) { return /^(es|fa)\d+w\d+$/.test(k); }).length;
      var units = obj(L.units), done = Object.keys(units).filter(function (n) { return obj(units[n]).done; }).length;
      if (!(words || done || num(L.quests) || L.placed)) return;
      active.push({ code: code, L: L, words: words, done: done });
    });
    out.started = active.length > 0 || num(tot.wordsLearned) > 0 || num(wk.lessons) > 0;
    if (!out.started) return out;
    var many = active.length > 1;
    active.forEach(function (a) {
      var name = LANG_NAME[a.code], pre = many ? name + ': ' : '', U = obj(ix[a.code]);
      stat(out.stats, many ? name + ' words' : 'Words learned', a.words);
      stat(out.stats, many ? name + ' units done' : 'Units done', a.done);
      if (a.words >= 10) out.good.push(pre + plural(a.words, 'word') + ' learned' + (a.done ? ', ' + plural(a.done, 'unit') + ' finished' : ''));
      // first-try accuracy per unit over the newest 30 sessions of this language
      var by = {};
      reports.filter(function (r) { return obj(r).lang === a.code; }).slice(0, 30).forEach(function (r) {
        var u = String(r.unit == null ? '' : r.unit); if (!u) return;
        var b = by[u] || (by[u] = { n: 0, r: 0 }); b.n += num(r.total); b.r += num(r.correct);
      });
      var rows = Object.keys(by).map(function (u) { return { u: u, n: by[u].n, p: pct(by[u].r, by[u].n) }; }).filter(function (x) { return x.n >= 10 && x.p !== null; });
      function unitName(u) { var t = U[String(parseInt(u, 10))]; return 'Unit ' + u + (t && t[0] ? ' (' + t[0] + ')' : ''); }
      rows.filter(function (x) { return x.p >= 85; }).sort(function (x, y) { return y.p - x.p; }).slice(0, 1).forEach(function (x) { out.good.push(pre + unitName(x.u) + ': ' + x.p + '% right on the first try'); });
      rows.filter(function (x) { return x.p < 70; }).sort(function (x, y) { return x.p - y.p; }).slice(0, 1).forEach(function (x) { out.focus.push(pre + unitName(x.u) + ': ' + x.p + '% right on the first try. Review its words and phrases'); });
      var mis = obj(a.L.mistakes);
      Object.keys(mis).map(function (k) { return { k: k, v: num(mis[k]) }; }).filter(function (x) { return x.v >= 3; })
        .sort(function (x, y) { return y.v - x.v; }).slice(0, 2)
        .forEach(function (x) { out.focus.push(pre + (MT[x.k] || x.k) + ': ' + plural(x.v, 'slip')); });
      var sp = obj(a.L.speak), tries = num(sp.tries), good = num(sp.good);
      if (tries >= 10) {
        var sr = pct(good, tries);
        if (sr >= 75) out.good.push(pre + 'Speaking: understood ' + sr + '% of the time');
        else if (sr < 55) out.focus.push(pre + 'Speaking: understood ' + sr + '% of the time. Practice saying answers out loud');
      }
      if (num(a.L.streak) >= 3) out.good.push(pre + (pre ? 'practiced ' : 'Practiced ') + num(a.L.streak) + ' days in a row');
    });
    if (!active.length) { stat(out.stats, 'Words learned', num(tot.wordsLearned) || null); if (tot.level) stat(out.stats, 'Level', clip(tot.level, 24)); }
    return out;
  }

  // ---------- music: the teacher's own lesson plan (pieces, notes, weekly goals) plus practice from the weekly summary ----------
  function lessonsOf(v) {
    var d = v;
    if (typeof d === 'string') {
      var t = d.trim();
      if (t.charAt(0) === '{' || t.charAt(0) === '"') { try { d = JSON.parse(t); } catch (e) { return null; } }
      if (typeof d === 'string') { try { var b = d.replace(/^MQ1:/, ''); d = JSON.parse(decodeURIComponent(escape(atob(b)))); } catch (e2) { return null; } }
    }
    return d && typeof d === 'object' && Array.isArray(d.pieces) ? d : null;
  }
  function music(o) {
    var out = empty(), L = lessonsOf(o.lessons), tot = obj(obj(o.summary).total), wk = obj(obj(o.summary).week);
    out.started = !!L || num(tot.lessons) > 0 || num(wk.practiceMin) > 0 || num(tot.practiceDays) > 0;
    if (!out.started) return out;
    var days = Object.keys(obj(wk.days)).filter(function (d) { return num(wk.days[d]) > 0; }).length;
    stat(out.stats, 'Lessons done', num(tot.lessons) || null);
    if (days >= 5) out.good.push('Practiced ' + days + ' days this week');
    if (num(tot.beltsEarned) > 0) out.good.push(plural(num(tot.beltsEarned), 'belt') + ' earned' + (tot.belt && tot.belt !== 'none yet' ? ' (latest: ' + clip(tot.belt, 30) + ')' : ''));
    if (L) {
      var pieces = arr(L.pieces).filter(function (p) { return p && p.title; });
      var ready = pieces.filter(function (p) { return p.status === 'ready'; }), learning = pieces.filter(function (p) { return p.status !== 'ready'; });
      stat(out.stats, 'Pieces ready', ready.length + ' of ' + pieces.length);
      if (ready.length) out.good.push('Ready to perform: ' + ready.slice(0, 3).map(function (p) { return clip(p.title, 40); }).join(', '));
      var party = L.partyPiece || L.recital, pt = typeof party === 'string' ? { title: party } : obj(party);
      if (pt.title || pt.pieceId) {
        var pp = pieces.filter(function (p) { return p.id === pt.pieceId || p.title === pt.title; })[0];
        out.extra.performance = { title: clip(pt.title || (pp && pp.title) || '', 60), date: /^\d{4}-\d{2}-\d{2}$/.test(String(pt.date || '')) ? pt.date : '', name: clip(pt.name || '', 40), ready: !!(pp && pp.status === 'ready') };
        if (out.extra.performance.title && !out.extra.performance.ready) out.focus.push('Performance piece, ' + out.extra.performance.title + ': run it start to finish every day, then from memory');
      }
      arr(L.weeklyGoals).slice(0, 2).forEach(function (g) { if (g) out.focus.push('Teacher’s goal: ' + clip(g, 90)); });
      learning.slice(0, 2).forEach(function (p) {
        var note = arr(p.pieceNotes)[0] || p.teacherNotes || '';
        out.focus.push(clip(p.title, 40) + (note ? ': ' + clip(note, 90) : ': still learning'));
      });
      if (!arr(L.weeklyGoals).length && L.teacherNotes) out.focus.push('Teacher’s note: ' + clip(L.teacherNotes, 110));
      if (L.lessonDay) out.extra.lessonDay = clip(L.lessonDay, 12);
    } else if (tot.focusPiece) out.focus.push('Focus piece: ' + clip(tot.focusPiece, 60));
    if (wk.practiceMin != null && days > 0 && days < 4) out.focus.push('Practice on more days: ' + plural(days, 'day') + ' this week. Short daily sessions beat one long one');
    return out;
  }

  // ---------- code & robotics: lessons, games, Robot Trials (missions, real-robot runs, contest practice) ----------
  function code(o) {
    var out = empty(), tot = obj(obj(o.summary).total), wk = obj(obj(o.summary).week), rt = obj(tot.robotTrials);
    out.started = num(tot.lessons) + num(tot.gamesBuilt) + num(tot.robotMissions) + num(rt.missions) + num(rt.units) > 0;
    if (!out.started) return out;
    stat(out.stats, 'Lessons', num(tot.lessons)); stat(out.stats, 'Games built', num(tot.gamesBuilt));
    var missions = Math.max(num(rt.missions), num(tot.robotMissions));
    stat(out.stats, 'Robot missions', missions);
    if (num(rt.realRuns)) stat(out.stats, 'Real-robot runs', num(rt.realRuns));
    var best = 0; Object.keys(rt).forEach(function (k) { if (/^contest_/.test(k)) best = Math.max(best, num(rt[k])); });
    if (best) stat(out.stats, 'Best contest practice', best);
    if (num(tot.gamesBuilt) >= 2) out.good.push(plural(num(tot.gamesBuilt), 'game') + ' built' + (wk.newGames ? ' (new this week: ' + clip(wk.newGames, 50) + ')' : ''));
    if (missions >= 3) out.good.push(plural(missions, 'robot mission') + ' passed' + (rt.bookletList ? ' (' + clip(rt.bookletList, 60) + ')' : ''));
    if (missions > 0 && !num(rt.realRuns)) out.focus.push('Run a passed mission on the real robot: none yet. Bring the robot to the session');
    if (missions >= 3 && !best) out.focus.push('Try one robot-contest practice round and note the score');
    if (num(wk.lessons) === 0 && num(wk.gamesBuilt) === 0 && num(wk.robotMissions) === 0) out.focus.push('No coding lessons this week. Pick one mission to finish with the tutor');
    return out;
  }

  // ---------- security: units started / passed / mastered ----------
  function security(o) {
    var out = empty(), ix = obj(obj(o.index).security), names = obj(ix.units);
    var P = obj(parse(o.raw)), U = obj(P.units), tot = obj(obj(o.summary).total), wk = obj(obj(o.summary).week);
    var mastered = [], passed = 0, open = [];
    Object.keys(U).forEach(function (u) {
      var T = obj(U[u]), title = names[u] || u, m = false, g = false, s = false;
      Object.keys(T).forEach(function (t) { var r = obj(T[t]); if (r.mastered || r.confirmed) m = true; if (r.graduated) g = true; if (r.pre || r.learned || r.seen || r.exit) s = true; });
      if (m) mastered.push(title); else if (g) passed++; else if (s) open.push(title);
    });
    out.started = mastered.length + passed + open.length > 0 || num(tot.lessons) + num(tot.learning) + num(tot.mastered) > 0;
    if (!out.started) return out;
    var hasRaw = mastered.length + passed + open.length > 0;
    stat(out.stats, 'Mastered', hasRaw ? mastered.length : num(tot.mastered)); stat(out.stats, 'Passed', hasRaw ? passed : null); stat(out.stats, 'Learning', hasRaw ? open.length : num(tot.learning));
    if (typeof wk.accuracy === 'number' && wk.accuracy > 0) stat(out.stats, 'Right', Math.round(wk.accuracy) + '%');
    if (mastered.length) out.good.push('Mastered: ' + mastered.slice(0, 3).join(', '));
    open.slice(0, 2).forEach(function (t) { out.focus.push(t + ': started, exit check not passed yet'); });
    return out;
  }

  var READERS = { math: math, grammar: grammar, language: language, music: music, code: code, security: security };
  function build(app, o) {
    var f = READERS[app];
    if (!f) return empty();
    try { var r = f(o || {}); r.good = r.good.slice(0, 3); r.focus = r.focus.slice(0, 3); return r; } catch (e) { var x = empty(); x.error = String((e && e.message) || e); return x; }
  }
  /** The app's storage keys a reader needs: raw progress (kid-owned) and, for music, the lesson plan (a grown-up setting). */
  var KEYS = {
    math: { raw: 'mathArena.v3.data.v1' }, grammar: { raw: 'grammarQuest.v1' }, language: { raw: 'langQuest.state' },
    music: { lessons: 'musicQuest.myLessons.v1' }, code: {}, security: { raw: 'securityQuest.v1' },
  };
  var API = { build: build, KEYS: KEYS, lessonsOf: lessonsOf, _t: { pct: pct, clip: clip } };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.QuestInsights = API;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
