// Pure logic, no DOM. Works in the browser (window.Logic) and in Node for tests.
(function (root) {
  const START = "2026-12-27";
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
  const weekNumber = (date) => Math.max(1, Math.floor(diffDays(date, START) / 7) + 1);
  const weekStart = (date) => addDays(date, -((parse(date).getDay() + 6) % 7));

  function avgWindow(weights, endDate, days) {
    const from = addDays(endDate, -(days - 1));
    const xs = weights.filter((w) => w.date >= from && w.date <= endDate).map((w) => w.kg);
    if (!xs.length) return null;
    return { avg: xs.reduce((a, b) => a + b, 0) / xs.length, n: xs.length };
  }
  function weeklyChange(weights, today) {
    const cur = avgWindow(weights, today, 7);
    const prev = avgWindow(weights, addDays(today, -7), 7);
    return { cur, prev, delta: cur && prev ? cur.avg - prev.avg : null };
  }
  const csvCell = (v) => {
    v = v == null ? "" : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  function workoutsCsv(workouts) {
    const rows = [["date", "day", "exercise", "set", "weight_kg", "reps", "minutes", "pinky_ok", "notes"]];
    for (const w of workouts.slice().sort((a, b) => a.date.localeCompare(b.date))) {
      const ok = w.pinkyOk === true ? "yes" : w.pinkyOk === false ? "no" : "";
      if (w.cardio) {
        rows.push([w.date, w.dayTitle, "Cardio: " + w.cardio.type, "", "", "", w.cardio.minutes || "", ok, [w.cardio.distance ? w.cardio.distance + " km" : "", w.note || ""].filter(Boolean).join("; ")]);
      }
      for (const ex of w.exercises || []) {
        if (ex.rounds != null) { rows.push([w.date, w.dayTitle, ex.name, "", "", "", "", ok, ex.rounds + " rounds" + (w.note ? "; " + w.note : "")]); continue; }
        ex.sets.forEach((s, i) => rows.push([w.date, w.dayTitle, ex.name, i + 1, s.w, s.r, "", ok, i === 0 ? w.note || "" : ""]));
      }
    }
    return rows.map((r) => r.map(csvCell).join(",")).join("\n");
  }
  function weightsCsv(weights) {
    const rows = [["date", "weight_kg", "body_fat_pct", "notes"]];
    for (const w of weights.slice().sort((a, b) => a.date.localeCompare(b.date))) rows.push([w.date, w.kg, w.bf == null ? "" : w.bf, w.note || ""]);
    return rows.map((r) => r.map(csvCell).join(",")).join("\n");
  }
  function lastSets(workouts, name, beforeDate) {
    const list = workouts.filter((w) => w.date < beforeDate).sort((a, b) => b.date.localeCompare(a.date));
    for (const w of list) {
      const ex = (w.exercises || []).find((e) => e.name === name && e.sets && e.sets.length);
      if (ex) return { date: w.date, sets: ex.sets };
    }
    return null;
  }
  const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : null; };

  // Merge a remote copy into a local copy. Local wins on conflicts. Workouts match by id, weights by date.
  function mergeData(local, remote) {
    local = local || {}; remote = remote || {};
    const wk = new Map();
    for (const w of (remote.workouts || []).concat(local.workouts || [])) wk.set(w.id, w);
    const wt = new Map();
    for (const w of (remote.weights || []).concat(local.weights || [])) wt.set(w.date, w);
    const checks = {};
    for (const src of [remote.checks || {}, local.checks || {}]) for (const d of Object.keys(src)) checks[d] = Object.assign({}, checks[d], src[d]);
    return {
      workouts: Array.from(wk.values()).sort((a, b) => a.date.localeCompare(b.date)),
      weights: Array.from(wt.values()).sort((a, b) => a.date.localeCompare(b.date)),
      checks,
    };
  }

  // Human-readable progress summary written to GitHub for review.
  function progressMarkdown(data, today) {
    const f1 = (n) => Math.round(n * 10) / 10;
    const ws = (data.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const wk = (data.workouts || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const out = ["# Training progress", "", "Updated: " + new Date().toISOString(), "Plan week: " + weekNumber(today), "", "## Weight"];
    if (!ws.length) out.push("- No weights logged yet.");
    else {
      const last = ws[ws.length - 1], first = ws[0], ch = weeklyChange(ws, today);
      out.push(`- Latest: ${last.kg} kg on ${last.date}${last.bf != null ? " (body fat " + last.bf + "%)" : ""}`);
      out.push(`- First entry: ${first.kg} kg on ${first.date}. Change since then: ${f1(last.kg - first.kg)} kg`);
      if (ch.cur) out.push(`- 7-day average: ${f1(ch.cur.avg)} kg (${ch.cur.n} entries)`);
      if (ch.delta != null) out.push(`- Change vs previous 7 days: ${ch.delta > 0 ? "+" : ""}${ch.delta.toFixed(2)} kg (target: lose 0.7 to 1.0 kg a week)`);
    }
    const ws0 = weekStart(today);
    const thisWeek = wk.filter((w) => w.date >= ws0);
    out.push("", "## Sessions", `- This week: ${thisWeek.length} sessions logged (plan: 4 gym sessions plus 2 cardio)`, `- Total logged: ${wk.length}`);
    if (wk.length) out.push(`- Last session: ${wk[wk.length - 1].date} ${wk[wk.length - 1].dayTitle || ""}`);
    const best = {};
    for (const w of wk) for (const e of w.exercises || []) {
      const mx = Math.max(0, ...((e.sets || []).map((s) => s.w || 0)));
      if (!mx) continue;
      const b = best[e.name] || (best[e.name] = { first: mx, best: mx, last: mx, n: 0 });
      b.best = Math.max(b.best, mx); b.last = mx; b.n++;
    }
    out.push("", "## Strongest lifts (top weight per exercise)");
    const names = Object.keys(best).sort();
    if (!names.length) out.push("- Nothing logged yet.");
    else { out.push("| Exercise | First | Best | Latest | Sessions |", "|---|---|---|---|---|"); for (const n of names) out.push(`| ${n} | ${best[n].first} | ${best[n].best} | ${best[n].last} | ${best[n].n} |`); }
    const sore = wk.filter((w) => w.pinkyOk === false);
    out.push("", "## Right pinky", sore.length ? "- Sessions where the pinky was sore or swollen: " + sore.map((w) => w.date).join(", ") : "- No sessions flagged with a sore pinky.");
    out.push("", "## Recent weights");
    for (const w of ws.slice(-14)) out.push(`- ${w.date}: ${w.kg} kg${w.bf != null ? ", " + w.bf + "% fat" : ""}`);
    out.push("", "## Recent sessions");
    for (const w of wk.slice(-8).reverse()) {
      const body = w.cardio ? `${w.cardio.type} ${w.cardio.minutes} min` : (w.exercises || []).map((e) => e.rounds != null ? `${e.name} ${e.rounds} rounds` : `${e.name}: ${(e.sets || []).map((s) => (s.w == null ? "-" : s.w) + "x" + (s.r == null ? "-" : s.r)).join(", ")}`).join("; ");
      out.push(`- ${w.date} ${w.dayTitle || ""}${w.pinkyOk === false ? " (pinky sore)" : ""}${w.note ? ' - "' + w.note + '"' : ""}: ${body}`);
    }
    const checks = data.checks || {};
    const days = Object.keys(checks).sort().slice(-7);
    if (days.length) { out.push("", "## Daily checklist (last 7 days)"); for (const d of days) out.push(`- ${d}: ${Object.keys(checks[d]).filter((k) => checks[d][k]).join(", ") || "none"}`); }
    return out.join("\n") + "\n";
  }

  const api = { START, ymd, parse, addDays, diffDays, weekNumber, weekStart, avgWindow, weeklyChange, workoutsCsv, weightsCsv, lastSets, csvCell, num, mergeData, progressMarkdown };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== "undefined" ? window : globalThis);
