(function () {
  const L = window.Logic, PLAN = window.PLAN;
  const KEY = "wlp.v1", DRAFT = "wlp.draft.v1";
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let data = { workouts: [], weights: [] };
  try { data = Object.assign(data, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  const save = () => localStorage.setItem(KEY, JSON.stringify(data));
  const today = () => L.ymd(new Date());

  let tab = "train";
  let dayKey = PLAN.schedule[new Date().getDay()];
  let draft = null;
  let timer = { end: 0, id: null };

  function loadDraft() {
    try { const d = JSON.parse(localStorage.getItem(DRAFT) || "null"); if (d && d.date === today() && d.dayKey === dayKey) return d; } catch (e) {}
    return null;
  }
  function newDraft() {
    const day = PLAN.days[dayKey];
    const wk = L.weekNumber(today());
    return {
      date: today(), dayKey, pinkyOk: true, note: "", cardio: { type: PLAN.cardioTypes[0], minutes: "", distance: "" },
      exercises: day.exercises.map((e) => ({ name: e.name, rounds: e.rounds ? "" : undefined, sets: e.rounds ? [] : Array.from({ length: wk >= 3 ? e.b : e.a }, () => ({ w: "", r: "" })) })),
    };
  }
  const saveDraft = () => localStorage.setItem(DRAFT, JSON.stringify(draft));
  function ensureDraft() { if (!draft || draft.dayKey !== dayKey || draft.date !== today()) draft = loadDraft() || newDraft(); }

  // ---------- rendering
  function render() {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === tab));
    const main = $("#main");
    if (tab === "train") main.innerHTML = trainHtml();
    else if (tab === "weight") main.innerHTML = weightHtml();
    else main.innerHTML = historyHtml();
    if (tab === "weight") drawChart();
  }

  function trainHtml() {
    ensureDraft();
    const day = PLAN.days[dayKey];
    const wk = L.weekNumber(today());
    const opts = Object.keys(PLAN.days).map((k) => `<option value="${k}" ${k === dayKey ? "selected" : ""}>${esc(PLAN.days[k].title)}</option>`).join("");
    let h = `<div class="head"><div><div class="date">${esc(today())}</div><div class="sub">Week ${wk} (${wk >= 3 ? "4 sets on first two lifts" : "3 sets, ease back in"})</div></div>
      <select id="daySel" aria-label="Session">${opts}</select></div>
      <div class="warn">${esc(PLAN.banner)}</div>`;
    if (day.rest) return h + `<div class="card"><b>Rest day.</b> Walk, drink water, eat your protein. Log your weight in the Weight tab.</div>`;
    if (day.cardio) {
      const c = draft.cardio;
      h += `<div class="card"><label>Type<select data-f="cardio.type">${PLAN.cardioTypes.map((t) => `<option ${t === c.type ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
        <div class="row"><label>Minutes<input inputmode="decimal" data-f="cardio.minutes" value="${esc(c.minutes)}"></label>
        <label>Distance (km)<input inputmode="decimal" data-f="cardio.distance" value="${esc(c.distance)}"></label></div>
        <p class="hint">Easy pace. Do not grip rails or handles with the right pinky. Run only in short intervals.</p></div>`;
    } else {
      day.exercises.forEach((e, i) => {
        const d = draft.exercises[i];
        const last = L.lastSets(data.workouts, e.name, today());
        const lastTxt = last ? "Last (" + last.date + "): " + last.sets.map((s) => `${s.w || "?"}x${s.r || "?"}`).join(", ") : "No previous log";
        if (e.rounds) {
          h += `<div class="card"><div class="exname">${esc(e.name)}</div><div class="hint">${esc(e.hint)}</div>
            <label>Rounds done (target ${wk >= 3 ? e.b : e.a})<input inputmode="numeric" data-ex="${i}" data-k="rounds" value="${esc(d.rounds)}"></label></div>`;
          return;
        }
        h += `<div class="card"><div class="exname">${esc(e.name)}</div>
          <div class="target">${wk >= 3 ? e.b : e.a} x ${esc(e.reps)}</div>
          ${e.hint ? `<div class="hint">${esc(e.hint)}</div>` : ""}<div class="hint last">${esc(lastTxt)}</div>
          <div class="sets">${d.sets.map((s, j) => `<div class="set"><span>${j + 1}</span>
            <input inputmode="decimal" placeholder="${last && last.sets[j] ? esc(last.sets[j].w) : "kg"}" data-ex="${i}" data-set="${j}" data-k="w" value="${esc(s.w)}" aria-label="kg">
            <input inputmode="numeric" placeholder="${last && last.sets[j] ? esc(last.sets[j].r) : "reps"}" data-ex="${i}" data-set="${j}" data-k="r" value="${esc(s.r)}" aria-label="reps"></div>`).join("")}</div>
          <button class="ghost" data-add="${i}">+ Set</button></div>`;
      });
    }
    h += `<div class="card"><label class="chk"><input type="checkbox" data-f="pinkyOk" ${draft.pinkyOk ? "checked" : ""}> Right pinky felt fine</label>
      <label>Notes<textarea data-f="note" rows="2">${esc(draft.note)}</textarea></label>
      <button class="primary" id="saveSession">Save session</button></div><div class="pad"></div>`;
    return h;
  }

  function weightHtml() {
    const t = today();
    const ch = L.weeklyChange(data.weights, t);
    const last = data.weights.slice().sort((a, b) => b.date.localeCompare(a.date));
    let sum = "Log a few mornings to see your 7-day average.";
    if (ch.cur) {
      sum = `7-day average: <b>${ch.cur.avg.toFixed(1)} kg</b> (${ch.cur.n} entries).`;
      if (ch.delta != null) {
        const d = ch.delta, rate = -d;
        const msg = rate < 0.7 ? "Slower than the 0.7-1.0 kg/week target. Review at 2 weeks." : rate > 1.1 ? "Faster than 1%/week. Add 150-200 kcal." : "On target.";
        sum += ` Change vs previous week: <b>${d > 0 ? "+" : ""}${d.toFixed(2)} kg</b>. ${msg}`;
      }
    }
    return `<div class="card"><div class="exname">Morning weight</div>
      <p class="hint">First thing, after the bathroom, before eating or drinking.</p>
      <div class="row"><label>kg<input id="wKg" inputmode="decimal" placeholder="100.4"></label><label>Body fat % (optional)<input id="wBf" inputmode="decimal"></label></div>
      <label>Notes<input id="wNote" placeholder="e.g. unwell, late night"></label>
      <button class="primary" id="saveWeight">Save today's weight</button></div>
      <div class="card">${sum}<svg id="chart" viewBox="0 0 320 120" preserveAspectRatio="none"></svg></div>
      <div class="card"><div class="exname">Recent</div>${last.slice(0, 14).map((w) => `<div class="li"><span>${esc(w.date)}</span><b>${esc(w.kg)} kg</b><span>${w.bf != null ? esc(w.bf) + "%" : ""}</span><button class="x" data-delw="${esc(w.date)}" aria-label="Delete">x</button></div>`).join("") || '<p class="hint">No entries yet.</p>'}</div><div class="pad"></div>`;
  }

  function historyHtml() {
    const ws = data.workouts.slice().sort((a, b) => b.date.localeCompare(a.date));
    const sum = (w) => w.cardio ? `${w.cardio.type} ${w.cardio.minutes || "?"} min` : (w.exercises || []).filter((e) => (e.sets && e.sets.length) || e.rounds).map((e) => e.rounds ? e.name + " " + e.rounds + "r" : e.name).join(", ");
    return `<div class="card"><div class="exname">Daily reminders</div>
      <p class="hint">Adds your weigh-in, gym sessions (alerts 90 and 15 minutes before 17:00), cardio and rest days to the iPhone Calendar. Tap the link, then Add All.</p>
      <a class="ghost lnk" href="reminders.ics">Add reminders to Calendar</a></div>
      <div class="card"><div class="exname">Export</div>
      <p class="hint">Copy and paste these into a message to me, or save the backup file.</p>
      <div class="row"><button class="ghost" id="expW">Workouts CSV</button><button class="ghost" id="expG">Weights CSV</button></div>
      <div class="row"><button class="ghost" id="expB">Backup (JSON)</button><button class="ghost" id="impB">Restore backup</button></div>
      <textarea id="exportBox" rows="6" placeholder="Export text appears here"></textarea>
      <button class="primary" id="copyBox">Copy</button></div>
      <div class="card"><div class="exname">Sessions</div>${ws.map((w) => `<div class="li col"><div><b>${esc(w.date)}</b> ${esc(w.dayTitle)}${w.pinkyOk === false ? " (pinky not fine)" : ""}</div><div class="hint">${esc(sum(w))}</div><button class="x" data-delwk="${esc(w.id)}" aria-label="Delete">x</button></div>`).join("") || '<p class="hint">No sessions saved yet.</p>'}</div><div class="pad"></div>`;
  }

  function drawChart() {
    const pts = data.weights.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
    const svg = $("#chart");
    if (!svg || pts.length < 2) { if (svg) svg.innerHTML = '<text x="10" y="60" fill="#888" font-size="10">Need 2+ entries</text>'; return; }
    const ys = pts.map((p) => p.kg), min = Math.min(...ys) - 0.3, max = Math.max(...ys) + 0.3;
    const xy = pts.map((p, i) => [10 + (300 * i) / (pts.length - 1), 110 - (100 * (p.kg - min)) / (max - min || 1)]);
    svg.innerHTML = `<polyline fill="none" stroke="#0b3d5c" stroke-width="2" points="${xy.map((p) => p.join(",")).join(" ")}"/>` +
      xy.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="2.5" fill="#0b3d5c"/>`).join("") +
      `<text x="10" y="10" font-size="9" fill="#555">${max.toFixed(1)}</text><text x="10" y="118" font-size="9" fill="#555">${min.toFixed(1)}</text>`;
  }

  // ---------- events
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!draft || tab !== "train") return;
    if (t.dataset.ex != null) {
      const ex = draft.exercises[+t.dataset.ex];
      if (t.dataset.k === "rounds") ex.rounds = t.value;
      else ex.sets[+t.dataset.set][t.dataset.k] = t.value;
      saveDraft();
    } else if (t.dataset.f) {
      const f = t.dataset.f;
      const v = t.type === "checkbox" ? t.checked : t.value;
      if (f.startsWith("cardio.")) draft.cardio[f.slice(7)] = v; else draft[f] = v;
      saveDraft();
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "daySel") { dayKey = e.target.value; draft = null; render(); }
    if (e.target.dataset && e.target.dataset.f === "cardio.type") { draft.cardio.type = e.target.value; saveDraft(); }
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button, .tab");
    if (!b) return;
    if (b.classList.contains("tab")) { tab = b.dataset.tab; render(); return; }
    if (b.dataset.add != null) { draft.exercises[+b.dataset.add].sets.push({ w: "", r: "" }); saveDraft(); render(); return; }
    if (b.id === "saveSession") return saveSession();
    if (b.id === "saveWeight") return saveWeight();
    if (b.dataset.delw) { if (confirm("Delete this weight?")) { data.weights = data.weights.filter((w) => w.date !== b.dataset.delw); save(); render(); } return; }
    if (b.dataset.delwk) { if (confirm("Delete this session?")) { data.workouts = data.workouts.filter((w) => w.id !== b.dataset.delwk); save(); render(); } return; }
    if (b.id === "expW") { $("#exportBox").value = L.workoutsCsv(data.workouts); return; }
    if (b.id === "expG") { $("#exportBox").value = L.weightsCsv(data.weights); return; }
    if (b.id === "expB") { $("#exportBox").value = JSON.stringify(data); return; }
    if (b.id === "impB") {
      const box = $("#exportBox"); const txt = box.value.trim();
      if (!txt) { alert("Paste your backup JSON into the box first, then tap Restore backup."); return; }
      try { const d = JSON.parse(txt); if (!Array.isArray(d.workouts) || !Array.isArray(d.weights)) throw 0; if (confirm("Replace all data on this phone with the backup?")) { data = d; save(); render(); } } catch (err) { alert("That is not a valid backup."); }
      return;
    }
    if (b.id === "copyBox") { const box = $("#exportBox"); box.select(); try { navigator.clipboard.writeText(box.value); } catch (er) { document.execCommand("copy"); } b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1500); return; }
    if (b.dataset.rest) return startTimer(+b.dataset.rest);
    if (b.id === "timerStop") return stopTimer();
  });

  function saveSession() {
    const day = PLAN.days[dayKey];
    const w = { id: "w" + Date.now(), date: draft.date, day: dayKey, dayTitle: day.title, pinkyOk: draft.pinkyOk, note: draft.note.trim() };
    if (day.cardio) {
      if (!draft.cardio.minutes) { alert("Enter the minutes."); return; }
      w.cardio = { type: draft.cardio.type, minutes: L.num(draft.cardio.minutes), distance: L.num(draft.cardio.distance) };
    } else {
      w.exercises = draft.exercises.map((e) => e.rounds !== undefined
        ? { name: e.name, rounds: L.num(e.rounds) }
        : { name: e.name, sets: e.sets.filter((s) => s.w !== "" || s.r !== "").map((s) => ({ w: L.num(s.w), r: L.num(s.r) })) })
        .filter((e) => (e.rounds != null) || (e.sets && e.sets.length));
      if (!w.exercises.length) { alert("Log at least one set first."); return; }
    }
    data.workouts.push(w); save();
    localStorage.removeItem(DRAFT); draft = null;
    alert("Session saved.");
    tab = "history"; render();
  }
  function saveWeight() {
    const kg = L.num($("#wKg").value);
    if (kg == null || kg < 30 || kg > 400) { alert("Enter a weight in kg."); return; }
    const bf = L.num($("#wBf").value);
    data.weights = data.weights.filter((x) => x.date !== today());
    data.weights.push({ date: today(), kg, bf, note: $("#wNote").value.trim() });
    save(); render();
  }

  // ---------- rest timer
  function startTimer(sec) {
    stopTimer(true);
    timer.end = Date.now() + sec * 1000;
    timer.id = setInterval(tick, 250);
    tick();
  }
  function stopTimer(silent) {
    clearInterval(timer.id); timer.id = null;
    const el = $("#timerLabel"); if (el) el.textContent = "Rest timer";
    const s = $("#timerStop"); if (s) s.hidden = true;
  }
  function tick() {
    const left = Math.ceil((timer.end - Date.now()) / 1000);
    const el = $("#timerLabel"), s = $("#timerStop");
    if (left <= 0) { stopTimer(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); if (el) el.textContent = "Rest over"; return; }
    if (el) el.textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    if (s) s.hidden = false;
  }

  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
  render();
})();
