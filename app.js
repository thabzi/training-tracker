(function () {
  "use strict";
  const L = window.Logic, PLAN = window.PLAN, Sync = window.Sync;
  const KEY = "wlp.v1", DRAFT = "wlp.draft.v2";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = (n) => (n == null || !isFinite(n) ? "-" : String(Math.round(n * 10) / 10));
  const today = () => L.ymd(new Date());

  const I = {
    check: '<svg class="ico" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    x: '<svg class="ico" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    back: '<svg class="ico" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    shield: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>',
    clock: '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    play: '<svg class="ico" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>',
  };

  let data = { workouts: [], weights: [], checks: {} };
  try { data = Object.assign(data, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  if (!data.checks) data.checks = {};
  const save = () => { localStorage.setItem(KEY, JSON.stringify(data)); scheduleSync(); };

  const state = { tab: "today", view: "home", ex: 0, dayKey: PLAN.schedule[new Date().getDay()] };
  let draft = null, wLock = null;
  let timer = { end: 0, id: null, hideId: null };

  const dayTitle = (k) => PLAN.days[k].title.replace(/^[A-Za-z]+: /, "");
  const wkNum = () => L.weekNumber(today());
  const setsFor = (e) => (wkNum() >= 3 ? e.b : e.a);

  // ---------- draft
  function newDraft() {
    const day = PLAN.days[state.dayKey];
    return {
      date: today(), dayKey: state.dayKey, startedAt: Date.now(), pinkyOk: true, note: "",
      cardio: { type: PLAN.cardioTypes[0], minutes: 20 },
      exercises: day.exercises.map((e) => {
        if (e.rounds) return { name: e.name, rounds: true, target: setsFor(e), count: 0 };
        const last = L.lastSets(data.workouts, e.name, today());
        const repStart = parseInt(e.reps, 10);
        const sets = Array.from({ length: setsFor(e) }, (_, i) => {
          const src = last && (last.sets[i] || last.sets[last.sets.length - 1]);
          if (src) return { w: src.w == null ? "" : String(src.w), r: src.r == null ? "" : String(src.r), done: false };
          return { w: e.start ? String(e.start) : "", r: isFinite(repStart) ? String(repStart) : "", done: false };
        });
        return { name: e.name, sets };
      }),
    };
  }
  const saveDraft = () => { if (draft) localStorage.setItem(DRAFT, JSON.stringify(draft)); };
  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null");
      if (d && d.date === today() && d.dayKey === state.dayKey && d.exercises && d.exercises.length === PLAN.days[state.dayKey].exercises.length) return d;
    } catch (e) {}
    return null;
  }
  function ensureDraft() { if (!draft || draft.dayKey !== state.dayKey || draft.date !== today()) draft = loadDraft() || newDraft(); }
  const doneSets = () => draft.exercises.reduce((n, e) => n + (e.sets ? e.sets.filter((s) => s.done).length : 0), 0);
  const volume = (d) => d.exercises.reduce((v, e) => v + (e.sets || []).filter((s) => s.done).reduce((a, s) => a + (L.num(s.w) || 0) * (L.num(s.r) || 0), 0), 0);
  const inProgress = () => { const d = loadDraft(); return d && (d.exercises.some((e) => (e.sets && e.sets.some((s) => s.done)) || e.count > 0)); };

  // ---------- views
  function weekStrip() {
    const now = new Date(), off = (now.getDay() + 6) % 7;
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - off);
    const names = ["M", "T", "W", "T", "F", "S", "S"];
    let h = '<div class="week">';
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i), ds = L.ymd(d);
      const done = data.workouts.some((w) => w.date === ds);
      const plan = PLAN.schedule[d.getDay()];
      const gym = !PLAN.days[plan].rest;
      const cls = "dot" + (done ? " done" : gym && ds >= today() ? " plan" : "") + (ds === today() ? " today" : "");
      h += `<div class="wd"><span>${names[i]}</span><span class="${cls}">${done ? I.check : d.getDate()}</span></div>`;
    }
    return h + "</div>";
  }

  function homeView() {
    const day = PLAN.days[state.dayKey], t = today();
    const hr = new Date().getHours();
    const hello = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const doneToday = data.workouts.filter((w) => w.date === t);
    const opts = Object.keys(PLAN.days).map((k) => `<option value="${k}" ${k === state.dayKey ? "selected" : ""}>${esc(PLAN.days[k].title)}</option>`).join("");
    let sub, cta = "";
    if (day.rest) sub = "Walk, drink water and hit your protein. No lifting.";
    else if (day.cardio) { sub = "30 minutes at an easy pace."; cta = `<button class="btn primary" data-action="start">${I.play} Log cardio</button>`; }
    else {
      sub = `${day.exercises.length} exercises, about 60 minutes. Gym at 17:00.`;
      const prog = inProgress();
      cta = `<button class="btn primary" data-action="${prog ? "resume" : "start"}">${I.play} ${prog ? "Resume workout" : "Start workout"}</button>`;
    }
    if (doneToday.length && !day.rest) {
      const w = doneToday[doneToday.length - 1];
      const n = (w.exercises || []).reduce((a, e) => a + (e.sets ? e.sets.length : 0), 0);
      sub = w.cardio ? `Done: ${esc(w.cardio.type)}, ${esc(w.cardio.minutes)} min.` : `Done: ${n} sets logged. Nice work.`;
    }
    let h = `<div class="eyebrow">${hello}</div><h1>${new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</h1><div class="gap"></div>${syncChip()}
      <div class="hero"><div class="eyebrow">Week ${wkNum()} &middot; ${esc(day.title.split(":")[0])}</div><h1>${esc(dayTitle(state.dayKey))}</h1><p>${sub}</p>${cta}
      <select data-change="day" aria-label="Choose a different session">${opts}</select></div>`;
    h += `<div class="card"><div class="row between"><h2>This week</h2><span class="small mut">${data.workouts.filter((w) => w.date >= weekStartYmd()).length} sessions</span></div>${weekStrip()}</div>`;
    if (!day.rest && !day.cardio) {
      h += `<div class="card"><h2>Today's session</h2><ul class="ol">${day.exercises.map((e) => `<li><span>${esc(e.name)}</span><span class="mut">${e.rounds ? setsFor(e) + " rounds" : setsFor(e) + " x " + esc(e.reps)}</span></li>`).join("")}</ul></div>`;
    }
    const chk = data.checks[t] || {};
    const weighed = data.weights.some((w) => w.date === t);
    h += `<div class="card"><h2>Daily checklist</h2>
      <button class="check ${weighed ? "on" : ""}" data-action="tab" data-tab="weight"><span class="box">${weighed ? I.check : ""}</span><span class="t">Weigh in${weighed ? "" : " (tap to log)"}</span></button>
      ${PLAN.checks.map(([k, label]) => `<button class="check ${chk[k] ? "on" : ""}" data-action="check" data-k="${k}"><span class="box">${chk[k] ? I.check : ""}</span><span class="t">${esc(label)}</span></button>`).join("")}</div>`;
    return h;
  }
  function weekStartYmd() { const n = new Date(), off = (n.getDay() + 6) % 7; return L.ymd(new Date(n.getFullYear(), n.getMonth(), n.getDate() - off)); }

  function stepper(ex, si, k, val, step, label) {
    return `<div class="stepper"><button data-action="step" data-ex="${ex}" data-set="${si}" data-k="${k}" data-d="${-step}" aria-label="Less ${label}">&minus;</button>
      <input inputmode="decimal" data-input="set" data-ex="${ex}" data-set="${si}" data-k="${k}" value="${esc(val)}" placeholder="-" aria-label="${label}">
      <button data-action="step" data-ex="${ex}" data-set="${si}" data-k="${k}" data-d="${step}" aria-label="More ${label}">+</button></div>`;
  }

  function workoutView() {
    ensureDraft();
    const day = PLAN.days[state.dayKey];
    if (day.cardio) {
      return `<div class="topbar"><button class="iconbtn" data-action="exit" aria-label="Back">${I.back}</button><h2 style="margin:0">Log cardio</h2></div>
        <div class="card"><div class="eyebrow">Type</div><div class="pills">${PLAN.cardioTypes.map((t) => `<button class="pill ${t === draft.cardio.type ? "on" : ""}" data-action="ctype" data-v="${esc(t)}">${esc(t)}</button>`).join("")}</div>
        <div class="eyebrow">Minutes</div><div class="counter"><button class="round" data-action="cmin" data-d="-5" aria-label="Less">&minus;</button><b>${esc(draft.cardio.minutes)}</b><button class="round" data-action="cmin" data-d="5" aria-label="More">+</button></div>
        <p class="small mut">Easy pace. Do not grip rails or handles with the right pinky.</p></div>
        <div class="dock"><div class="in one"><button class="btn primary" data-action="finish">Save cardio</button></div></div>`;
    }
    const n = day.exercises.length, i = Math.min(state.ex, n - 1), e = day.exercises[i], d = draft.exercises[i];
    let h = `<div class="topbar"><button class="iconbtn" data-action="exit" aria-label="Leave workout">${I.x}</button><div class="pbar"><i style="width:${Math.round(((i) / n) * 100)}%"></i></div><span class="small mut">${i + 1}/${n}</span></div>
      <div class="eyebrow">${esc(dayTitle(state.dayKey))}</div><div class="exname">${esc(e.name)}</div>`;
    const chips = [];
    if (e.rounds) chips.push(`<span class="chip accent">${d.target} rounds</span>`); else chips.push(`<span class="chip accent">${setsFor(e)} x ${esc(e.reps)}</span>`);
    if (e.hint) chips.push(`<span class="chip">${esc(e.hint)}</span>`);
    if (e.pinky) chips.push(`<span class="chip warn">${I.shield} ${esc(e.pinky)}</span>`);
    h += `<div>${chips.join("")}</div>`;
    if (e.rounds) {
      h += `<div class="card"><div class="counter"><button class="round" data-action="rounds" data-d="-1" aria-label="Less">&minus;</button><b>${d.count}</b><button class="round" data-action="rounds" data-d="1" aria-label="More">+</button></div><p class="small mut" style="text-align:center">Rounds done (target ${d.target})</p></div>`;
    } else {
      const last = L.lastSets(data.workouts, e.name, today());
      const step = e.step === undefined ? 2.5 : e.step;
      h += `<div class="cols"><span>#</span><span>kg</span><span>reps</span><span></span></div><div class="card" style="padding:10px">`;
      d.sets.forEach((s, si) => {
        h += `<div class="setrow ${s.done ? "done" : ""}"><span class="setno">${si + 1}</span>${stepper(i, si, "w", s.w, step || 2.5, "kg")}${stepper(i, si, "r", s.r, 1, "reps")}
          <button class="tick" data-action="setdone" data-ex="${i}" data-set="${si}" aria-label="Mark set ${si + 1} done">${I.check}</button></div>`;
      });
      h += `<button class="btn ghost small" data-action="addset" data-ex="${i}" style="margin:4px auto 0">+ Add set</button></div>`;
      h += `<p class="last">${last ? "Last time (" + esc(last.date) + "): " + last.sets.map((s) => `${s.w == null ? "-" : s.w}x${s.r == null ? "-" : s.r}`).join(", ") : "First time logging this exercise."}</p>`;
    }
    const lastEx = i === n - 1;
    h += `<div class="dock"><div class="in">${i > 0 ? `<button class="btn ghost" data-action="prev">Back</button>` : `<button class="btn ghost" data-action="exit">Leave</button>`}
      <button class="btn ${lastEx ? "green" : "primary"}" data-action="${lastEx ? "finish" : "next"}">${lastEx ? "Finish workout" : "Next exercise"}</button></div></div>`;
    return h;
  }

  function summaryView() {
    ensureDraft();
    const day = PLAN.days[state.dayKey];
    if (day.cardio) {
      return `<div class="topbar"><button class="iconbtn" data-action="back-workout" aria-label="Back">${I.back}</button><h2 style="margin:0">Cardio summary</h2></div>
        <div class="card"><div class="bignum">${esc(draft.cardio.minutes)}<small>min</small></div><p class="mut">${esc(draft.cardio.type)}</p>${notesBlock()}</div>
        <div class="dock"><div class="in one"><button class="btn green" data-action="save-session">Save</button></div></div>`;
    }
    const n = doneSets(), vol = Math.round(volume(draft));
    const mins = Math.max(1, Math.round((Date.now() - (draft.startedAt || Date.now())) / 60000));
    const lines = draft.exercises.map((e) => {
      if (e.rounds) return e.count ? `<li><span>${esc(e.name)}</span><span class="mut">${e.count} rounds</span></li>` : "";
      const ds = e.sets.filter((s) => s.done);
      return ds.length ? `<li><span>${esc(e.name)}</span><span class="mut">${ds.map((s) => `${s.w || "-"}x${s.r || "-"}`).join(", ")}</span></li>` : "";
    }).join("");
    return `<div class="topbar"><button class="iconbtn" data-action="back-workout" aria-label="Back">${I.back}</button><h2 style="margin:0">Workout summary</h2></div>
      <div class="tiles"><div class="tile"><b>${n}</b><span>sets done</span></div><div class="tile"><b>${vol.toLocaleString()}</b><span>kg lifted</span></div></div>
      <div class="card"><h2>${esc(dayTitle(state.dayKey))}</h2><ul class="ol">${lines || '<li class="mut">No sets ticked yet. Go back and tick the sets you finished.</li>'}</ul></div>
      <div class="card">${notesBlock()}</div>
      <div class="dock"><div class="in one"><button class="btn green" data-action="save-session" ${n || draft.exercises.some((e) => e.count) ? "" : "disabled"}>Save workout (${mins} min)</button></div></div>`;
  }
  function notesBlock() {
    return `<div class="eyebrow">Right pinky</div><div class="pills"><button class="pill ${draft.pinkyOk ? "on" : ""}" data-action="pinky" data-v="1">Felt fine</button><button class="pill ${draft.pinkyOk ? "" : "on"}" data-action="pinky" data-v="0">Sore or swollen</button></div>
      <div class="eyebrow">Notes</div><textarea class="box2" data-input="note" placeholder="How did it feel?">${esc(draft.note)}</textarea>`;
  }

  function lineChart(pts) {
    if (pts.length < 2) return '<p class="mut small">Log two or more mornings to see your trend.</p>';
    const W = 320, H = 140, pad = 8;
    const ys = pts.map((p) => p.kg), min = Math.min(...ys) - 0.4, max = Math.max(...ys) + 0.4;
    const xy = pts.map((p, i) => [pad + ((W - 2 * pad) * i) / (pts.length - 1), H - 22 - ((H - 44) * (p.kg - min)) / (max - min || 1)]);
    const line = xy.map((p) => p.join(",")).join(" ");
    const area = `${pad},${H - 20} ${line} ${W - pad},${H - 20}`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polygon points="${area}" fill="rgba(20,120,166,.14)"/><polyline points="${line}" fill="none" stroke="#1478a6" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      ${xy.length < 15 ? xy.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#1478a6"/>`).join("") : ""}
      <text x="${pad}" y="12" font-size="11" fill="#8da0af">${r1(max)} kg</text><text x="${pad}" y="${H - 4}" font-size="11" fill="#8da0af">${r1(min)} kg</text></svg>`;
  }

  function weightView() {
    const t = today(), ws = data.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
    const latest = ws[ws.length - 1], ch = L.weeklyChange(data.weights, t);
    const val = state.wVal != null ? state.wVal : latest ? latest.kg : 100;
    let deltaHtml = '<span class="mut">Log a few mornings to see your trend.</span>';
    if (ch.cur && ch.delta != null) {
      const good = ch.delta < 0;
      deltaHtml = `<span class="delta ${good ? "good" : "bad"}">${ch.delta > 0 ? "+" : ""}${ch.delta.toFixed(2)} kg</span> <span class="mut">vs last week (7-day average ${r1(ch.cur.avg)} kg)</span>`;
    } else if (ch.cur) deltaHtml = `<span class="mut">7-day average ${r1(ch.cur.avg)} kg</span>`;
    const todays = ws.find((w) => w.date === t);
    return `<h1>Weight</h1><div class="gap"></div>
      <div class="card"><div class="eyebrow">${latest ? "Latest (" + esc(latest.date) + ")" : "No entries yet"}</div><div class="bignum">${latest ? r1(latest.kg) : "-"}<small>kg</small></div><p>${deltaHtml}</p></div>
      <div class="card"><h2>${todays ? "Update today's weight" : "Log this morning"}</h2><p class="small mut">First thing, after the bathroom, before eating or drinking.</p>
        <div class="stepper" style="margin:8px 0 12px"><button data-action="wstep" data-d="-0.1" aria-label="Less">&minus;</button><input id="wKg" inputmode="decimal" value="${esc(r1(val))}" aria-label="Weight in kg"><button data-action="wstep" data-d="0.1" aria-label="More">+</button></div>
        <input class="box2" id="wBf" inputmode="decimal" placeholder="Body fat % (optional)" style="margin-bottom:10px">
        <button class="btn primary" data-action="save-weight">${todays ? "Update" : "Save"} weight</button></div>
      <div class="card"><h2>Trend</h2>${lineChart(ws.slice(-30))}</div>
      <div class="card"><h2>Recent</h2>${ws.slice().reverse().slice(0, 14).map((w) => `<div class="li"><span class="grow">${esc(w.date)}</span><b>${esc(w.kg)} kg</b><span class="mut small">${w.bf != null ? esc(w.bf) + "%" : ""}</span><button class="x" data-action="del-w" data-d="${esc(w.date)}" aria-label="Delete">&times;</button></div>`).join("") || '<p class="mut">Nothing yet.</p>'}</div>`;
  }

  function progressView() {
    const ws = data.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
    const first = ws[0], last = ws[ws.length - 1];
    const lost = first && last ? first.kg - last.kg : null;
    const week = data.workouts.filter((w) => w.date >= weekStartYmd()).length;
    const best = {};
    for (const w of data.workouts.slice().sort((a, b) => a.date.localeCompare(b.date))) {
      for (const e of w.exercises || []) {
        const mx = Math.max(0, ...((e.sets || []).map((s) => s.w || 0)));
        if (!mx) continue;
        const b = best[e.name] || (best[e.name] = { first: mx, best: mx, n: 0 });
        b.best = Math.max(b.best, mx); b.n++;
      }
    }
    const lifts = Object.entries(best).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
    return `<h1>Progress</h1><div class="gap"></div>
      <div class="tiles"><div class="tile"><b>${lost == null ? "-" : (lost > 0 ? "-" : "+") + r1(Math.abs(lost))}</b><span>kg since start</span></div><div class="tile"><b>${week}/4</b><span>sessions this week</span></div>
      <div class="tile"><b>${data.workouts.length}</b><span>sessions logged</span></div><div class="tile"><b>${last ? r1(last.kg) : "-"}</b><span>kg now</span></div></div>
      <div class="card"><h2>Weight</h2>${lineChart(ws.slice(-60))}</div>
      <div class="card"><h2>Strongest lifts</h2>${lifts.map(([n, b]) => `<div class="li"><span class="grow">${esc(n)}</span><b>${b.best} kg</b><span class="mut small">${b.n > 1 ? (b.best >= b.first ? "+" : "") + r1(b.best - b.first) : "new"}</span></div>`).join("") || '<p class="mut">Finish a workout to see your best weights here.</p>'}</div>`;
  }

  function moreView() {
    const ws = data.workouts.slice().sort((a, b) => b.date.localeCompare(a.date));
    const sum = (w) => w.cardio ? `${w.cardio.type} ${w.cardio.minutes || "?"} min` : (w.exercises || []).filter((e) => (e.sets && e.sets.length) || e.rounds).map((e) => e.name).join(", ");
    return `<h1>More</h1><div class="gap"></div>${syncCard()}
      <div class="card"><h2>Daily reminders</h2><p class="small mut">Weigh-in, morning walk, gym sessions (alerts 90 and 15 minutes before 17:00), cardio and rest days in your iPhone Calendar. Tap, then Add All.</p>
        <a class="btn ghost" href="reminders.ics">Add reminders to Calendar</a></div>
      <div class="card"><h2>Right pinky rules</h2><p class="small">${esc(PLAN.banner)}</p></div>
      <div class="card"><h2>Export and backup</h2><p class="small mut">Copy the text and paste it into a message to me, or keep the backup somewhere safe. Clearing Safari data erases this app's data.</p>
        <div class="row" style="flex-wrap:wrap;margin-bottom:10px"><button class="btn ghost small" data-action="exp" data-k="w">Workouts CSV</button><button class="btn ghost small" data-action="exp" data-k="g">Weights CSV</button><button class="btn ghost small" data-action="exp" data-k="b">Backup</button><button class="btn ghost small" data-action="imp">Restore</button></div>
        <textarea class="box2" id="exportBox" placeholder="Export text appears here. To restore, paste a backup here and tap Restore."></textarea>
        <button class="btn primary" data-action="copy" style="margin-top:10px">Copy</button></div>
      <div class="card"><h2>Sessions</h2>${ws.map((w) => `<div class="li"><div class="grow"><b>${esc(w.date)}</b> ${esc(w.dayTitle)}<div class="small mut">${esc(sum(w))}${w.pinkyOk === false ? " &middot; pinky sore" : ""}</div></div><button class="x" data-action="del-wk" data-d="${esc(w.id)}" aria-label="Delete">&times;</button></div>`).join("") || '<p class="mut">No sessions saved yet.</p>'}</div>`;
  }

  // ---------- render
  function render() {
    const focus = state.tab === "today" && (state.view === "workout" || state.view === "summary");
    document.body.classList.toggle("focus", focus);
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === state.tab));
    let h;
    if (state.tab === "today") h = state.view === "workout" ? workoutView() : state.view === "summary" ? summaryView() : homeView();
    else if (state.tab === "weight") h = weightView();
    else if (state.tab === "progress") h = progressView();
    else h = moreView();
    $("#app").innerHTML = h;
  }

  // ---------- helpers
  function toast(msg) {
    const el = $("#toast"); if (!el) return;
    el.textContent = msg; el.hidden = false;
    clearTimeout(toast.id); toast.id = setTimeout(() => { el.hidden = true; }, 2400);
  }
  async function keepAwake(on) {
    try {
      if (on && navigator.wakeLock && !wLock) wLock = await navigator.wakeLock.request("screen");
      else if (!on && wLock) { await wLock.release(); wLock = null; }
    } catch (e) { wLock = null; }
  }
  function startRest(sec) {
    stopRest(true);
    timer.end = Date.now() + sec * 1000;
    timer.id = setInterval(tick, 250); tick();
  }
  function stopRest() {
    clearInterval(timer.id); timer.id = null; clearTimeout(timer.hideId);
    const el = $("#rest"); if (el) el.hidden = true;
  }
  function tick() {
    const el = $("#rest"), left = Math.ceil((timer.end - Date.now()) / 1000);
    if (!el) return;
    if (left <= 0) {
      clearInterval(timer.id); timer.id = null;
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      el.innerHTML = "<b>Rest over. Go!</b>"; el.hidden = false;
      timer.hideId = setTimeout(() => { el.hidden = true; }, 3000);
      return;
    }
    el.hidden = false;
    el.innerHTML = `<span>Rest</span><b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</b><button data-action="rest-add">+15s</button><button data-action="rest-stop">Skip</button>`;
  }
  const bump = (v, d, min) => { const n = (L.num(v) || 0) + d; return String(Math.max(min, Math.round(n * 100) / 100)); };

  function buildWorkout() {
    const day = PLAN.days[state.dayKey];
    const w = { id: "w" + Date.now(), date: draft.date, day: state.dayKey, dayTitle: day.title, pinkyOk: draft.pinkyOk, note: (draft.note || "").trim() };
    if (day.cardio) { w.cardio = { type: draft.cardio.type, minutes: L.num(draft.cardio.minutes), distance: null }; return w; }
    w.exercises = draft.exercises.map((e) => e.rounds
      ? { name: e.name, rounds: e.count }
      : { name: e.name, sets: e.sets.filter((s) => s.done).map((s) => ({ w: L.num(s.w), r: L.num(s.r) })) })
      .filter((e) => (e.rounds != null ? e.rounds > 0 : e.sets.length));
    return w;
  }

  // ---------- events
  document.addEventListener("input", (e) => {
    const t = e.target, k = t.dataset && t.dataset.input;
    if (!k || !draft) return;
    if (k === "set") draft.exercises[+t.dataset.ex].sets[+t.dataset.set][t.dataset.k] = t.value;
    else if (k === "note") draft.note = t.value;
    saveDraft();
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.change === "day") { state.dayKey = t.value; draft = null; render(); }
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const a = b.dataset.action, ds = b.dataset;
    const day = PLAN.days[state.dayKey];
    switch (a) {
      case "tab": state.tab = ds.tab; if (state.tab !== "today") keepAwake(false); render(); window.scrollTo(0, 0); break;
      case "start": case "resume": ensureDraft(); state.view = "workout"; state.ex = a === "resume" ? firstOpen() : 0; keepAwake(true); render(); window.scrollTo(0, 0); break;
      case "exit": saveDraft(); stopRest(); keepAwake(false); state.view = "home"; render(); break;
      case "next": state.ex = Math.min(state.ex + 1, day.exercises.length - 1); render(); window.scrollTo(0, 0); break;
      case "prev": state.ex = Math.max(state.ex - 1, 0); render(); window.scrollTo(0, 0); break;
      case "finish": state.view = "summary"; render(); window.scrollTo(0, 0); break;
      case "back-workout": state.view = "workout"; render(); break;
      case "step": {
        const s = draft.exercises[+ds.ex].sets[+ds.set];
        s[ds.k] = bump(s[ds.k], +ds.d, 0); saveDraft(); render(); break;
      }
      case "setdone": {
        const s = draft.exercises[+ds.ex].sets[+ds.set];
        s.done = !s.done; saveDraft();
        if (s.done) { startRest(90); const next = draft.exercises[+ds.ex].sets[+ds.set + 1]; if (next && !next.done && !next.w && s.w) next.w = s.w; }
        else stopRest();
        render(); break;
      }
      case "addset": { const ss = draft.exercises[+ds.ex].sets; const l = ss[ss.length - 1] || { w: "", r: "" }; ss.push({ w: l.w, r: l.r, done: false }); saveDraft(); render(); break; }
      case "rounds": { const e0 = draft.exercises[state.ex]; e0.count = Math.max(0, e0.count + +ds.d); saveDraft(); render(); break; }
      case "ctype": draft.cardio.type = ds.v; saveDraft(); render(); break;
      case "cmin": draft.cardio.minutes = Math.max(5, (L.num(draft.cardio.minutes) || 0) + +ds.d); saveDraft(); render(); break;
      case "pinky": draft.pinkyOk = ds.v === "1"; saveDraft(); render(); break;
      case "save-session": {
        const w = buildWorkout();
        data.workouts.push(w); save();
        localStorage.removeItem(DRAFT); draft = null; stopRest(); keepAwake(false);
        state.view = "home"; state.ex = 0; toast("Workout saved. Nice work!"); render(); window.scrollTo(0, 0); break;
      }
      case "check": { const t = today(); const c = data.checks[t] || (data.checks[t] = {}); c[ds.k] = !c[ds.k]; save(); render(); break; }
      case "wstep": { const inp = $("#wKg"); state.wVal = Math.max(30, Math.round(((L.num(inp.value) || 100) + +ds.d) * 10) / 10); render(); break; }
      case "save-weight": {
        const kg = L.num($("#wKg").value);
        if (kg == null || kg < 30 || kg > 400) { toast("Enter your weight in kg."); break; }
        const bf = L.num($("#wBf").value);
        data.weights = data.weights.filter((x) => x.date !== today());
        data.weights.push({ date: today(), kg, bf, note: "" });
        state.wVal = null; save(); toast("Weight saved."); render(); break;
      }
      case "del-w": if (confirm("Delete this weight?")) { data.weights = data.weights.filter((w) => w.date !== ds.d); save(); render(); } break;
      case "del-wk": if (confirm("Delete this session?")) { data.workouts = data.workouts.filter((w) => w.id !== ds.d); save(); render(); } break;
      case "exp": $("#exportBox").value = ds.k === "w" ? L.workoutsCsv(data.workouts) : ds.k === "g" ? L.weightsCsv(data.weights) : JSON.stringify(data); break;
      case "imp": {
        const txt = $("#exportBox").value.trim();
        if (!txt) { toast("Paste your backup into the box first."); break; }
        try {
          const d = JSON.parse(txt);
          if (!Array.isArray(d.workouts) || !Array.isArray(d.weights)) throw new Error("bad");
          if (confirm("Replace all data on this phone with the backup?")) { data = Object.assign({ checks: {} }, d); save(); toast("Backup restored."); render(); }
        } catch (err) { toast("That is not a valid backup."); }
        break;
      }
      case "copy": { const box = $("#exportBox"); box.select(); try { navigator.clipboard.writeText(box.value); toast("Copied."); } catch (er) { document.execCommand("copy"); toast("Copied."); } break; }
      case "sync-connect": {
        const c = { owner: $("#sOwner").value.trim(), repo: $("#sRepo").value.trim(), token: $("#sToken").value.trim(), branch: "main" };
        if (!c.owner || !c.repo || !c.token) { toast("Fill in all three boxes."); break; }
        toast("Connecting...");
        Sync.test(c).then(() => { Sync.setCfg(c); localStorage.setItem("wlp.dirty", "1"); return runSync(true); }).then(() => render()).catch((er) => toast(er.message || "Could not connect."));
        break;
      }
      case "sync-now": runSync(true); break;
      case "sync-pull":
        Sync.pull(Sync.cfg()).then((remote) => {
          if (!remote) { toast("Nothing in GitHub yet."); return; }
          data = L.mergeData(data, remote); save(); toast("Pulled and merged."); render();
        }).catch((er) => toast(er.message || "Could not pull."));
        break;
      case "sync-off": if (confirm("Disconnect and forget the token on this phone?")) { Sync.setCfg(null); localStorage.removeItem("wlp.dirty"); sync.status = "idle"; render(); } break;
      case "rest-add": timer.end += 15000; tick(); break;
      case "rest-stop": stopRest(); break;
    }
  });
  // ---------- GitHub sync
  const sync = { status: "idle", msg: "", timer: null, busy: false, rev: 0 };
  const syncAt = () => localStorage.getItem("wlp.sync.at");
  const hhmm = (ms) => new Date(+ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  function syncChip() {
    const c = Sync.cfg();
    let cls = "off", txt = "Sync off. Tap to set up";
    if (c) {
      if (sync.status === "error") { cls = "bad"; txt = "Sync failed. Tap for details"; }
      else if (localStorage.getItem("wlp.dirty") === "1") { cls = "wait"; txt = "Waiting to sync"; }
      else if (syncAt()) { cls = "ok"; txt = "Synced " + hhmm(syncAt()); }
      else { cls = "ok"; txt = "Connected"; }
    }
    return `<button class="syncchip ${cls}" data-action="tab" data-tab="more"><i></i>${esc(txt)}</button>`;
  }
  function syncCard() {
    const c = Sync.cfg();
    if (!c) {
      return `<div class="card"><h2>Sync with GitHub</h2><p class="small mut">Saves your logs to your private <b>training-data</b> repository so your progress can be checked. Create a token limited to that repository (Contents: read and write), then paste it here once.</p>
        <input class="box2" id="sOwner" value="thabzi" autocapitalize="off" autocomplete="off" style="margin-bottom:8px" aria-label="GitHub username">
        <input class="box2" id="sRepo" value="training-data" autocapitalize="off" autocomplete="off" style="margin-bottom:8px" aria-label="Repository">
        <input class="box2" id="sToken" type="password" placeholder="Paste token" autocomplete="off" style="margin-bottom:10px" aria-label="Token">
        <button class="btn primary" data-action="sync-connect">Connect and sync</button></div>`;
    }
    const state2 = sync.status === "error" ? `<span style="color:var(--red)">${esc(sync.msg)}</span>` : syncAt() ? "last synced " + esc(new Date(+syncAt()).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) : "not synced yet";
    return `<div class="card"><h2>Sync with GitHub</h2><p class="small mut">${esc(c.owner)}/${esc(c.repo)} &middot; ${state2}</p>
      <div class="row" style="flex-wrap:wrap"><button class="btn primary small" data-action="sync-now">Sync now</button><button class="btn ghost small" data-action="sync-pull">Pull from GitHub</button><button class="btn ghost small" data-action="sync-off">Disconnect</button></div></div>`;
  }
  function syncFiles() {
    return [["data/backup.json", JSON.stringify(data)], ["data/workouts.csv", L.workoutsCsv(data.workouts)], ["data/weights.csv", L.weightsCsv(data.weights)], ["data/progress.md", L.progressMarkdown(data, today())]];
  }
  function scheduleSync() {
    if (!Sync || !Sync.cfg()) return;
    sync.rev++; localStorage.setItem("wlp.dirty", "1");
    clearTimeout(sync.timer); sync.timer = setTimeout(() => runSync(false), 2500);
  }
  async function runSync(manual) {
    const c = Sync.cfg();
    if (!c || sync.busy) return;
    if (navigator.onLine === false) { sync.status = "wait"; refreshSyncUI(); return; }
    sync.busy = true;
    const rev = sync.rev;
    try {
      await Sync.push(c, syncFiles());
      localStorage.setItem("wlp.sync.at", String(Date.now()));
      if (rev === sync.rev) localStorage.removeItem("wlp.dirty"); else { clearTimeout(sync.timer); sync.timer = setTimeout(() => runSync(false), 1500); }
      sync.status = "ok"; sync.msg = "";
      if (manual) toast("Synced to GitHub.");
    } catch (e) {
      sync.status = "error"; sync.msg = e && e.message ? e.message : "Sync failed";
      if (manual) toast(sync.msg);
    }
    sync.busy = false; refreshSyncUI();
  }
  function refreshSyncUI() { if (state.tab === "more" || (state.tab === "today" && state.view === "home")) render(); }
  window.addEventListener("online", () => { if (localStorage.getItem("wlp.dirty") === "1") scheduleSync(); });

  function firstOpen() {
    if (!draft) return 0;
    const i = draft.exercises.findIndex((e) => (e.sets ? e.sets.some((s) => !s.done) : e.count === 0));
    return i < 0 ? 0 : i;
  }

  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
  render();
  if (Sync.cfg() && localStorage.getItem("wlp.dirty") === "1") scheduleSync();
})();
