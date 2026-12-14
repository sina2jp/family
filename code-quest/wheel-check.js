/* Code Quest robot test bench (for grown-ups). Opens only with ?wheels=1 in the address.
   1. Connect robot (a person picks the robot in Chrome's list).
   2. Tick "Wheels will be in the air" (robot on an upside-down mug, jar or small box, or held up by hand).
   3. Run all tests: Bluetooth tests (Hello, a big program sent while the robot restarts, Stop), then the
      wheel-sensor test: each motor turns both ways at 30% power for 1.5 s while both wheel sensors are read
      over Bluetooth in Live mode. The result and a copy-ready report stay on this page.
   window.CQWheelCheck lets a helper run the same steps from the console. */
(function () {
  "use strict";
  if (!/[?&]wheels=1(&|$)/.test(location.search) || window.CQWheelCheck) return;

  var STORE = "codeQuest.wheelCheck.v1";
  var POWER = 30; // % power for the wheel runs
  var RUN_MS = 1500; // how long each wheel turns
  var SETTLE_MS = 500; // let the wheel coast to a stop before the last reading
  var MIN_COUNT = 40; // degrees: less than this counts as "no count"
  var STEPS = [
    { id: "L+", motor: "EM1", side: "left", dir: "forward", p: [POWER, 0] },
    { id: "L-", motor: "EM1", side: "left", dir: "backward", p: [-POWER, 0] },
    { id: "R+", motor: "EM2", side: "right", dir: "forward", p: [0, -POWER] },
    { id: "R-", motor: "EM2", side: "right", dir: "backward", p: [0, POWER] }
  ];
  var BUSY_KINDS = /^(sending|saving|stopping|connecting)$/;

  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var now = function () { return Date.now(); };
  var L = function () { return window.CQRobotLink; };
  var sgn = function (v) { return (v > 0 ? "+" : "") + Math.round(v); };
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var pct = function (x) { return Math.round(x * 100) + "%"; };

  var busy = false, watching = false, wheelsUp = false, abort = false;
  var last = null;
  try { last = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { last = null; }
  var logLines = [];

  // ---------- panel ----------
  var css =
    ".wcb{position:fixed;top:64px;right:12px;width:390px;max-height:86vh;overflow:auto;z-index:2147483000;background:#fffdf7;color:#1d2a22;" +
    "border:2px solid #2f6b45;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);font:14px/1.4 system-ui,-apple-system,Segoe UI,sans-serif}" +
    ".wcb *{box-sizing:border-box}.wcb-head{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#2f6b45;color:#fff;border-radius:11px 11px 0 0;cursor:default}" +
    ".wcb-head b{flex:1;font-size:15px}.wcb-head button{background:transparent;border:1px solid rgba(255,255,255,.6);color:#fff;border-radius:8px;padding:2px 9px;cursor:pointer}" +
    ".wcb-body{padding:10px 12px 12px}.wcb-note{margin:0 0 8px;color:#55624f;font-size:13px}.wcb-status{margin:0 0 8px;font-weight:600}" +
    ".wcb-row{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.wcb button.wcb-b{border:1px solid #2f6b45;background:#fff;color:#1d2a22;border-radius:9px;padding:7px 10px;font-weight:600;cursor:pointer}" +
    ".wcb button.wcb-b:disabled{opacity:.45;cursor:default}.wcb button.wcb-go{background:#2f6b45;color:#fff}.wcb button.wcb-stop{border-color:#a3261b;color:#a3261b}" +
    ".wcb-check{display:flex;gap:8px;align-items:flex-start;margin:8px 0;font-weight:600}.wcb-check input{margin-top:3px;transform:scale(1.2)}" +
    ".wcb-live{font:600 15px/1.3 ui-monospace,Menlo,monospace;margin:6px 0;color:#174d8c}" +
    ".wcb table{border-collapse:collapse;width:100%;margin:8px 0;font-size:13px}.wcb th,.wcb td{border:1px solid #cfd8c9;padding:4px 6px;text-align:left;vertical-align:top}" +
    ".wcb th{background:#eef3ea}.wcb .ok{color:#1f7a3a;font-weight:700}.wcb .bad{color:#a3261b;font-weight:700}" +
    ".wcb-sum{margin:6px 0;padding:8px;border-radius:9px;background:#f3f0e4}" +
    ".wcb-log{white-space:pre-wrap;background:#14201a;color:#d8f0dd;border-radius:9px;padding:8px;font:12px/1.35 ui-monospace,Menlo,monospace;max-height:210px;overflow:auto;margin:8px 0}" +
    ".wcb textarea{width:100%;height:150px;font:12px/1.35 ui-monospace,Menlo,monospace;border:1px solid #cfd8c9;border-radius:9px;padding:6px}";

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  var ui = {};
  function build() {
    var st = el("style", { text: css });
    document.head.appendChild(st);
    ui.status = el("p", { class: "wcb-status", id: "wcb-status", role: "status", text: "Loading the robot link…" });
    ui.connect = el("button", { class: "wcb-b", id: "wcb-connect", text: "1. Connect robot" });
    ui.up = el("input", { type: "checkbox", id: "wcb-up" });
    ui.all = el("button", { class: "wcb-b wcb-go", id: "wcb-all", text: "3. Run all tests" });
    ui.wheels = el("button", { class: "wcb-b", id: "wcb-wheels", text: "Wheel test only" });
    ui.watch = el("button", { class: "wcb-b", id: "wcb-watch", text: "Watch wheels live" });
    ui.stop = el("button", { class: "wcb-b wcb-stop", id: "wcb-stop", text: "■ Stop motors" });
    ui.live = el("p", { class: "wcb-live", id: "wcb-live" });
    ui.result = el("div", { id: "wcb-result" });
    ui.log = el("pre", { class: "wcb-log", id: "wcb-log" });
    ui.copy = el("button", { class: "wcb-b", id: "wcb-copy", text: "Copy report" });
    ui.copied = el("span", { id: "wcb-copied" });
    ui.report = el("textarea", { id: "wcb-report", readonly: "readonly", "aria-label": "Report" });
    ui.min = el("button", { id: "wcb-min", "aria-label": "Minimize", text: "–" });
    ui.body = el("div", { class: "wcb-body" }, [
      el("p", { class: "wcb-note", text: "For grown-ups. USB cable out. The wheel test spins both wheels, so they must touch nothing: set the robot on an upside-down mug, jar or small box, or hold it up by its body when the countdown starts (fingers away from the wheels)." }),
      ui.status,
      el("div", { class: "wcb-row" }, [ui.connect]),
      el("label", { class: "wcb-check" }, [ui.up, el("span", { text: "2. Wheels will be in the air for the wheel test (robot on a mug/box, or held up)" })]),
      el("div", { class: "wcb-row" }, [ui.all, ui.wheels, ui.watch, ui.stop]),
      ui.live,
      ui.result,
      ui.log,
      el("div", { class: "wcb-row" }, [ui.copy, ui.copied]),
      ui.report
    ]);
    ui.panel = el("div", { class: "wcb", id: "wcb", role: "dialog", "aria-label": "Robot test bench" }, [
      el("div", { class: "wcb-head" }, [el("b", { text: "\u{1F6E0} Robot test bench" }), ui.min]),
      ui.body
    ]);
    document.body.appendChild(ui.panel);

    ui.min.addEventListener("click", function () {
      var hide = ui.body.style.display !== "none";
      ui.body.style.display = hide ? "none" : "";
      ui.min.textContent = hide ? "+" : "–";
    });
    ui.connect.addEventListener("click", function () { connect(); });
    ui.up.addEventListener("change", function () { wheelsUp = !!ui.up.checked; setButtons(); });
    ui.all.addEventListener("click", function () { api.runAll(); });
    ui.wheels.addEventListener("click", function () { api.runWheels(); });
    ui.watch.addEventListener("click", function () { api.watch(!watching); });
    ui.stop.addEventListener("click", function () { api.stopMotors(); });
    ui.copy.addEventListener("click", copyReport);
    if (last) render(last);
    setButtons();
    setInterval(showStatus, 500);
  }

  function log(t) {
    var d = new Date();
    var line = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + ":" + ("0" + d.getSeconds()).slice(-2) + "  " + t;
    logLines.push(line);
    if (logLines.length > 300) logLines.splice(0, logLines.length - 300);
    if (ui.log) {
      ui.log.textContent = logLines.slice(-40).join("\n");
      ui.log.scrollTop = ui.log.scrollHeight;
    }
  }
  function state() { var l = L(); return (l && l.state) || null; }
  function connected() { var s = state(); return !!(s && s.portOpen); }
  function idle() { var s = state(); return !!(s && s.portOpen && !BUSY_KINDS.test(s.kind)); }
  function showStatus() {
    var s = state();
    if (!ui.status) return;
    ui.status.textContent = !L() ? "Loading the robot link…" : s ? (s.portOpen ? "\u{1F7E2} " : "⚪ ") + (s.message || s.kind) : "…";
    setButtons();
  }
  function setButtons() {
    if (!ui.all) return;
    var have = !!(L() && typeof L().live === "function");
    ui.connect.disabled = !have || connected() || busy;
    ui.all.disabled = !have || busy || !connected();
    ui.wheels.disabled = !have || busy || !connected() || !wheelsUp;
    ui.watch.disabled = !have || (busy && !watching) || !connected();
    ui.watch.textContent = watching ? "Stop watching" : "Watch wheels live";
    ui.up.checked = wheelsUp;
  }

  // ---------- link helpers ----------
  // Load Robot Trials directly (with ?wheels=1 it creates the robot link as soon as it loads), so the bench also
  // works on a device that is still on Code Quest's first "What should I call you?" screen.
  var loadAsked = false;
  async function needLink(ms) {
    var t = now();
    while (now() - t < (ms || 25000)) {
      if (L() && typeof L().live === "function") return L();
      if (!loadAsked && typeof window.CQ_LOAD_TRIALS === "function") {
        loadAsked = true;
        try { window.CQ_LOAD_TRIALS().catch(function (e) { log("Robot Trials did not load: " + ((e && e.message) || e)); }); } catch (e) {}
      }
      await sleep(250);
    }
    throw new Error("The robot link did not load. Check the internet connection, then reload this page.");
  }
  async function waitIdle(ms) {
    var t = now();
    while (now() - t < ms) {
      if (idle()) return true;
      await sleep(200);
    }
    return idle();
  }
  async function live(script, ms) {
    for (var i = 0; i < 4; i++) {
      var r = await L().live(script, ms);
      if (r && r.reason === "busy") { await sleep(400); continue; }
      return r || { ok: false, reason: "no-answer" };
    }
    return { ok: false, reason: "busy" };
  }
  async function must(script, ms) {
    if (abort) throw new Error("stopped");
    var r = await live(script, ms);
    if (!r.ok) throw new Error(script.replace("cyberpi.mbot2.", "") + " got no answer (" + (r.reason || r.value) + ")");
    return r;
  }
  async function num(script) {
    var r = await must(script);
    var v = parseFloat(r.value);
    if (!isFinite(v)) throw new Error(script.replace("cyberpi.mbot2.", "") + " answered " + r.value + ", not a number");
    return v;
  }
  var angle = function (port) { return num("cyberpi.mbot2.EM_get_angle('" + port + "',)"); };
  var speed = function (port) { return num("cyberpi.mbot2.EM_get_speed('" + port + "',)"); };
  async function motorsOff() {
    try { await live("cyberpi.mbot2.drive_power(0, 0)", 2500); } catch (e) {}
    try { await live("cyberpi.mbot2.EM_stop('all',)", 2500); } catch (e) {}
  }
  async function liveExit() {
    try {
      var r = await L().liveExit();
      log(r && r.ok ? "Robot back in upload mode" + (r.restarted ? " (it restarted)" : "") : "Could not switch the robot back to upload mode (" + (r && r.reason) + ")");
      return r;
    } catch (e) {
      return { ok: false, reason: e.message };
    }
  }
  function robotName() {
    try {
      var m = (L().log() || "").match(/bluetooth connected (\S+)/g);
      return m ? m[m.length - 1].replace("bluetooth connected ", "") : "";
    } catch (e) {
      return "";
    }
  }

  function connect() {
    if (!L() || !L().connect) { log("The robot link is still loading."); return; }
    log("Connect: pick “Makeblock_LE…” in Chrome's list, then Pair.");
    L().connect().then(function (r) {
      log(r && r.ok ? "✔ Robot connected" : "Not connected (" + ((r && (r.reason || r.message)) || "cancelled") + ")");
      setButtons();
    });
  }

  // ---------- Bluetooth tests ----------
  async function runBluetooth() {
    var out = [];
    async function step(name, fn) {
      var t = now(), r;
      try { r = await fn(); } catch (e) { r = { ok: false, reason: e.message }; }
      var res = { name: name, ok: !!(r && r.ok), s: +((now() - t) / 1000).toFixed(1), reason: (r && r.reason) || "" };
      out.push(res);
      log((res.ok ? "✔ " : "✘ ") + name + " (" + res.s + " s" + (res.ok ? "" : ", " + res.reason) + ")");
      return res;
    }
    log("Bluetooth tests…");
    await step("Hello program", function () { return L().test("hello"); });
    await step("Big program (2.6 KB), sent while the robot restarts", function () { return L().test("big"); });
    await waitIdle(20000);
    await step("Stop", function () { return L().stop(); });
    await waitIdle(20000);
    return out;
  }

  // ---------- wheel test ----------
  async function oneRun(st) {
    await must("cyberpi.mbot2.EM_reset_angle('EM1',)");
    await must("cyberpi.mbot2.EM_reset_angle('EM2',)");
    await sleep(150);
    var a0 = [await angle("EM1"), await angle("EM2")];
    var t0 = now(), samples = [], spd = null;
    try {
      await must("cyberpi.mbot2.drive_power(" + st.p[0] + ", " + st.p[1] + ")");
      while (now() - t0 < RUN_MS) {
        if (abort) throw new Error("stopped");
        samples.push([now() - t0, Math.round(await angle("EM1")), Math.round(await angle("EM2"))]);
        if (!spd && now() - t0 > RUN_MS / 2) spd = [Math.round(await speed("EM1")), Math.round(await speed("EM2"))];
        await sleep(60);
      }
    } finally {
      await live("cyberpi.mbot2.drive_power(0, 0)", 2500);
    }
    await sleep(SETTLE_MS);
    var a1 = [await angle("EM1"), await angle("EM2")];
    var d = [Math.round(a1[0] - a0[0]), Math.round(a1[1] - a0[1])];
    log("   → left (EM1) " + sgn(d[0]) + "°, right (EM2) " + sgn(d[1]) + "°");
    return { id: st.id, motor: st.motor, side: st.side, dir: st.dir, p: st.p, d: d, spd: spd, samples: samples };
  }

  function classify(dp, dm) {
    if (!isFinite(dp) || !isFinite(dm)) return { code: "missing", bad: true, text: "no reading" };
    var ap = Math.abs(dp), am = Math.abs(dm);
    if (ap < MIN_COUNT && am < MIN_COUNT) return { code: "silent", bad: true, text: "no count in either direction (sensor silent, or the wheel did not turn)" };
    if (ap >= MIN_COUNT && am >= MIN_COUNT && (dp > 0) === (dm > 0))
      return { code: "oneway", bad: true, text: "counts the same way (" + (dp < 0 ? "down" : "up") + ") whichever way the wheel turns" };
    if (ap < MIN_COUNT || am < MIN_COUNT) return { code: "onedir", bad: true, text: "counts only when the motor runs " + (ap >= MIN_COUNT ? "at +" : "at −") + POWER + "%" };
    if (dp < 0 && dm > 0) return { code: "reversed", bad: true, text: "counts backwards both ways" };
    if (Math.min(ap, am) < 0.6 * Math.max(ap, am)) return { code: "uneven", bad: true, text: "counts unevenly: " + ap + "° one way, " + am + "° the other" };
    return { code: "ok", bad: false, text: "normal" };
  }

  function judge(runs, plan) {
    var m = { EM1: { side: "left" }, EM2: { side: "right" } };
    runs.forEach(function (r) {
      var i = r.motor === "EM1" ? 0 : 1, k = r.p[i] > 0 ? "plus" : "minus";
      m[r.motor][k] = r.d[i];
      m[r.motor][k + "Other"] = r.d[1 - i];
      if (r.spd) m[r.motor][k + "Speed"] = r.spd[i];
    });
    var mag = function (x) { return (Math.abs(x.plus) + Math.abs(x.minus)) / 2; };
    ["EM1", "EM2"].forEach(function (k) { m[k].verdict = classify(m[k].plus, m[k].minus); });
    var a = m.EM1, b = m.EM2;
    if (!a.verdict.bad && !b.verdict.bad) {
      var ma = mag(a), mb = mag(b);
      if (Math.min(ma, mb) < 0.6 * Math.max(ma, mb)) {
        var w = ma < mb ? a : b;
        w.verdict = { code: "weak", bad: true, text: "counts only " + pct(Math.min(ma, mb) / Math.max(ma, mb)) + " of the other wheel" };
      }
    } else if (a.verdict.bad !== b.verdict.bad) {
      var bad = a.verdict.bad ? a : b, good = a.verdict.bad ? b : a;
      if (mag(good) > 0 && bad.verdict.code !== "missing") bad.verdict.text += "; about " + pct(mag(bad) / mag(good)) + " of the other wheel's count";
    }
    ["EM1", "EM2"].forEach(function (k) {
      var x = m[k];
      if (Math.abs(x.plusOther) >= MIN_COUNT || Math.abs(x.minusOther) >= MIN_COUNT)
        x.note = "the other wheel's count moved too (" + sgn(x.plusOther) + "°/" + sgn(x.minusOther) + "°): check that the motor plugs are in EM1 (left) and EM2 (right)";
    });
    var badOnes = ["EM1", "EM2"].filter(function (k) { return m[k].verdict.bad; });
    var name = function (k) { return "the " + m[k].side + " motor's wheel sensor (port " + k + ")"; };
    var summary;
    if (!badOnes.length) summary = "Both wheel sensors are normal: each counts up when its motor runs at +" + POWER + "% and down at −" + POWER + "%, by similar amounts.";
    else if (badOnes.length === 1) {
      var k = badOnes[0], o = k === "EM1" ? "EM2" : "EM1";
      summary = cap(name(k)) + " is faulty: it " + m[k].verdict.text + ". The " + m[o].side + " wheel sensor is normal.";
      if (m[k].verdict.code === "oneway") summary += " This matches one dead signal channel in the " + m[k].side + " motor's sensor or its cable.";
    } else summary = "Both wheel sensors look wrong. Left: " + a.verdict.text + ". Right: " + b.verdict.text + ".";
    return { ok: true, plan: plan, at: new Date().toISOString(), power: POWER, runMs: RUN_MS, motors: m, bad: badOnes, summary: summary, runs: runs };
  }

  async function planB() {
    log("Plan B: the robot runs the wheel test on its own (it starts 4 s after the send) and shows the numbers on its screen.");
    if (ui.live) ui.live.textContent = "\u23F3 Lift the robot now: it spins its wheels on its own in about 10 s, for about 10 s";
    var r = await L().test("wheels");
    if (!r || !r.ok) {
      log("Plan B send failed (" + (r && r.reason) + ")");
      return { ok: false, plan: "B", reason: "send-failed" };
    }
    var t = now(), rows = null;
    while (now() - t < 30000) {
      rows = parseWC(L().sinceSend || L().lastSays);
      if (rows && rows.length >= 4) break;
      await sleep(500);
    }
    if (ui.live) ui.live.textContent = "\u2714 Wheel test done: you can put the robot down.";
    if (rows && rows.length >= 4) {
      log("Plan B numbers came back over Bluetooth.");
      return judge(
        rows.map(function (x) {
          var st = STEPS.filter(function (s) { return s.p[0] === x[0] && s.p[1] === x[1]; })[0] || STEPS[0];
          return { id: st.id, motor: st.motor, side: st.side, dir: st.dir, p: st.p, d: [x[2], x[3]], spd: null, samples: [] };
        }),
        "B"
      );
    }
    log("The numbers did not come back over Bluetooth. They are on the robot's screen: 4 lines like “30 0: left right”.");
    return { ok: false, plan: "B", reason: "screen-only" };
  }
  function parseWC(says) {
    var lines = (says || []).join("\n").split(/\r?\n/).map(function (l) { return l.trim(); });
    var start = -1;
    lines.forEach(function (l, i) { if (/^WC start\b/.test(l)) start = i; });
    var out = [];
    lines.slice(start + 1).forEach(function (l) {
      var x = /^WC (-?\d+) (-?\d+) (-?\d+) (-?\d+)/.exec(l);
      if (x) out.push(x.slice(1).map(Number));
    });
    return out.length ? out.slice(-4) : null;
  }

  async function runWheels() {
    if (!wheelsUp) {
      log("Tick “Wheels will be in the air” first: the wheels will spin.");
      return { ok: false, reason: "wheels-not-up" };
    }
    abort = false;
    log("Wheel test: switching the robot to Live mode…");
    var probe = await live("1+1", 4000);
    if (!probe.ok) {
      log("No answer yet (" + probe.reason + "); trying once more");
      await sleep(1500);
      probe = await live("1+1", 6000);
    }
    if (!probe.ok) {
      log("Live mode did not answer (" + probe.reason + ").");
      await liveExit();
      await waitIdle(15000);
      return planB();
    }
    for (var c = 5; c > 0; c--) {
      if (abort) return { ok: false, plan: "A", reason: "stopped" };
      var msg = "\u23F3 Lift the robot now: wheels spin in " + c + " s";
      log(msg);
      if (ui.live) ui.live.textContent = msg;
      await sleep(1000);
    }
    if (ui.live) ui.live.textContent = "\u{1F6DE} Wheels spinning\u2026 keep the robot up until \u201CDone\u201D";
    var runs = [];
    try {
      for (var i = 0; i < STEPS.length; i++) {
        var st = STEPS[i];
        log(cap(st.side) + " wheel " + st.dir + " (" + st.motor + " at " + (st.p[0] || st.p[1]) + "%)…");
        runs.push(await oneRun(st));
      }
    } catch (e) {
      log("Wheel test stopped: " + e.message);
      await motorsOff();
      await liveExit();
      if (ui.live) ui.live.textContent = "Wheel test stopped: you can put the robot down.";
      return { ok: false, plan: "A", reason: e.message, runs: runs };
    }
    await motorsOff();
    await liveExit();
    if (ui.live) ui.live.textContent = "\u2714 Wheel test done: you can put the robot down.";
    return judge(runs, "A");
  }

  // ---------- results ----------
  function save(r) {
    last = r;
    try { localStorage.setItem(STORE, JSON.stringify(r)); } catch (e) {}
    render(r);
  }
  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
    } catch (e) {
      return iso;
    }
  }
  function reportText(r) {
    if (!r) return "";
    var lines = ["mBot2 wheel sensor check (Code Quest test bench)", "When: " + fmtDate(r.at)];
    if (r.robot) lines.push("Robot: Makeblock mBot2, Bluetooth name " + r.robot);
    var w = r.wheels;
    if (w && w.ok) {
      lines.push(
        "How: robot lifted so both wheels turned freely in the air; each motor driven at +" + w.power + "% and −" + w.power + "% power for " + w.runMs / 1000 + " s;",
        "     the motor's built-in encoder angle was read over Bluetooth before and after each run" + (w.plan === "B" ? " (by a program on the robot)" : "") + ".",
        "",
        "Motor (port)".padEnd(16) + ("+" + w.power + "% power").padEnd(12) + ("−" + w.power + "% power").padEnd(12) + "Result"
      );
      ["EM1", "EM2"].forEach(function (k) {
        var x = w.motors[k];
        var row = (cap(x.side) + " (" + k + ")").padEnd(16) + (sgn(x.plus) + "°").padEnd(12) + (sgn(x.minus) + "°").padEnd(12);
        lines.push(row + (x.verdict.bad ? "FAULT: " + x.verdict.text : "OK"));
        if (x.note) lines.push("                " + x.note);
      });
      lines.push("", "Summary: " + w.summary);
    } else if (w) {
      lines.push("Wheel test: did not finish (" + (w.reason || "unknown") + ").");
    }
    if (r.bluetooth && r.bluetooth.length)
      lines.push(
        "",
        "Bluetooth: " +
          r.bluetooth
            .map(function (b) { return b.name + " " + (b.ok ? "OK" : "FAILED (" + b.reason + ")") + " (" + b.s + " s)"; })
            .join("; ")
      );
    return lines.join("\n");
  }
  function render(r) {
    if (!ui.result) return;
    ui.result.textContent = "";
    var w = r && r.wheels;
    if (w && w.ok) {
      var t = el("table", {}, [
        el("tr", {}, [el("th", { text: "Wheel" }), el("th", { text: "+" + w.power + "%" }), el("th", { text: "−" + w.power + "%" }), el("th", { text: "Result" })])
      ]);
      ["EM1", "EM2"].forEach(function (k) {
        var x = w.motors[k];
        t.appendChild(
          el("tr", {}, [
            el("td", { text: cap(x.side) + " (" + k + ")" }),
            el("td", { text: sgn(x.plus) + "°" }),
            el("td", { text: sgn(x.minus) + "°" }),
            el("td", { class: x.verdict.bad ? "bad" : "ok", text: x.verdict.bad ? "✘ " + x.verdict.text : "✔ normal" })
          ])
        );
      });
      ui.result.appendChild(t);
      ui.result.appendChild(el("p", { class: "wcb-sum", text: w.summary }));
    } else if (w) {
      ui.result.appendChild(el("p", { class: "wcb-sum", text: "Wheel test did not finish: " + (w.reason || "unknown") }));
    }
    ui.report.value = reportText(r);
  }
  function copyReport() {
    var text = ui.report.value || "";
    var done = function (ok) { ui.copied.textContent = ok ? " Copied." : " Select the report and copy it."; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { ui.report.select(); done(document.execCommand && document.execCommand("copy")); });
    else { ui.report.select(); done(document.execCommand && document.execCommand("copy")); }
  }

  // ---------- public API (for a helper at the console) ----------
  async function guarded(fn) {
    if (busy) return { ok: false, reason: "busy" };
    busy = true;
    setButtons();
    try {
      await needLink();
      if (!connected()) {
        log("Connect the robot first (button 1).");
        return { ok: false, reason: "not-connected" };
      }
      return await fn();
    } catch (e) {
      log("Error: " + e.message);
      return { ok: false, reason: e.message };
    } finally {
      busy = false;
      setButtons();
    }
  }
  var api = {
    runAll: function () {
      return guarded(async function () {
        var r = { at: new Date().toISOString(), robot: robotName() };
        r.bluetooth = await runBluetooth();
        if (wheelsUp) r.wheels = await runWheels();
        else log("Wheel test skipped: tick “Wheels will be in the air”, then press “Wheel test only”.");
        save(r);
        log("Done. The report is below.");
        return r;
      });
    },
    runBluetooth: function () {
      return guarded(async function () {
        var r = Object.assign({}, last || {}, { at: new Date().toISOString(), robot: robotName() });
        r.bluetooth = await runBluetooth();
        save(r);
        return r;
      });
    },
    runWheels: function () {
      return guarded(async function () {
        var r = Object.assign({}, last || {}, { at: new Date().toISOString(), robot: robotName() });
        r.wheels = await runWheels();
        save(r);
        log("Done. The report is below.");
        return r;
      });
    },
    watch: function (on) {
      if (!on) {
        watching = false;
        return Promise.resolve({ ok: true });
      }
      if (watching) return Promise.resolve({ ok: true });
      return guarded(async function () {
        watching = true;
        setButtons();
        log("Watching both wheel sensors: turn a wheel by hand. Press “Stop watching” to end.");
        try {
          await must("cyberpi.mbot2.EM_reset_angle('EM1',)");
          await must("cyberpi.mbot2.EM_reset_angle('EM2',)");
          while (watching) {
            var a = [await angle("EM1"), await angle("EM2")];
            ui.live.textContent = "Left (EM1) " + sgn(a[0]) + "°    Right (EM2) " + sgn(a[1]) + "°";
            await sleep(120);
          }
        } catch (e) {
          log("Watching stopped: " + e.message);
        } finally {
          watching = false;
          await liveExit();
        }
        return { ok: true };
      });
    },
    stopMotors: async function () {
      abort = true;
      watching = false;
      if (busy) {
        log("Stopping…");
        return { ok: true, queued: true };
      }
      if (!L()) return { ok: false, reason: "no-link" };
      log("Stopping the motors…");
      var r = await live("cyberpi.mbot2.drive_power(0, 0)", 2500);
      if (r && r.ok) {
        await motorsOff();
        await liveExit();
        return { ok: true };
      }
      var s = await L().stop();
      log(s && s.ok ? "Stop program sent" : "Stop failed (" + (s && s.reason) + ")");
      return s;
    },
    setWheelsUp: function (v) {
      wheelsUp = !!v;
      setButtons();
      return wheelsUp;
    },
    report: function () { return reportText(last); },
    log: function () { return logLines.slice(); },
    get last() { return last; },
    get busy() { return busy; },
    get watching() { return watching; },
    get wheelsUp() { return wheelsUp; },
    _judge: judge,
    _classify: classify,
    _parseWC: parseWC
  };
  Object.defineProperty(window, "CQWheelCheck", { value: Object.freeze(api), writable: false, configurable: false });

  function start() {
    build();
    log("Test bench ready. " + (connected() ? "Robot connected." : "Press 1. Connect robot."));
    needLink().catch(function (e) { log(e.message); });
  }
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
