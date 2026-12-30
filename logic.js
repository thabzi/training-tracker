// Pure logic, no DOM. Works in the browser (window.Logic) and in Node for tests.
(function (root) {
  const START = "2026-12-27";
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
  const weekNumber = (date) => Math.max(1, Math.floor(diffDays(date, START) / 7) + 1);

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
    const list = workouts.filter((w) => w.date < beforeDate || (w.date === beforeDate && false)).sort((a, b) => b.date.localeCompare(a.date));
    for (const w of list) {
      const ex = (w.exercises || []).find((e) => e.name === name && e.sets && e.sets.length);
      if (ex) return { date: w.date, sets: ex.sets };
    }
    return null;
  }
  const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : null; };

  const api = { START, ymd, parse, addDays, diffDays, weekNumber, avgWindow, weeklyChange, workoutsCsv, weightsCsv, lastSets, csvCell, num };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== "undefined" ? window : globalThis);
