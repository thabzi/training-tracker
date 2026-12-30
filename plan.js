// Training plan data. a = sets in weeks 1-2, b = sets from week 3.
// start = suggested first weight (kg), step = stepper size (kg).
window.PLAN = {
  banner: "Right pinky: keep it off every handle and bar. Use straps on pulls. Stop any exercise that makes the finger throb, swell or hurt.",
  schedule: { 1: "lowerA", 2: "chestBackA", 3: "cardio", 4: "lowerB", 5: "chestBackB", 6: "cardio", 0: "rest" },
  days: {
    lowerA: { title: "Mon: Lower A", exercises: [
      { name: "Leg press", a: 3, b: 4, reps: "10-12", step: 5, hint: "Pick a weight where 12 reps leave 3 in reserve" },
      { name: "Smith squat", a: 3, b: 4, reps: "10-12", step: 5, start: 50, hint: "50 kg total (30 kg plates + 20 kg bar)", pinky: "Pinky off the bar" },
      { name: "Leg curl", a: 3, b: 3, reps: "10-12", step: 2.5, start: 42 },
      { name: "Calf raise", a: 3, b: 3, reps: "12-15", step: 5 },
      { name: "Trunk circuit", a: 2, b: 3, rounds: true, hint: "Plank 40 s, reverse crunch 12-15, knee raise 10-15, dead bug 10 per side, ab machine 15 (45 kg)" },
    ] },
    chestBackA: { title: "Tue: Chest + Back", exercises: [
      { name: "Machine chest press", a: 3, b: 4, reps: "10-12", step: 2.5, start: 24, pinky: "Pinky off the handle" },
      { name: "Chest-supported row", a: 3, b: 4, reps: "10-12", step: 2.5, pinky: "Strap on the right hand" },
      { name: "Incline press", a: 3, b: 3, reps: "10-12", step: 1, start: 8, hint: "Dumbbells, kg per hand, neutral grip" },
      { name: "Lat pulldown", a: 3, b: 3, reps: "10-12", step: 2.5, pinky: "Straps, pinky off" },
      { name: "Cable or pec-deck fly", a: 3, b: 3, reps: "12-15", step: 1, start: 7, hint: "Aim for 7-8 kg per side", pinky: "Strap loop, no pinky grip" },
      { name: "Lateral raise", a: 2, b: 3, reps: "12-15", step: 1, start: 4, hint: "4-6 kg per hand", pinky: "Thumb and three fingers, pinky stays in the splint" },
      { name: "Triceps pushdown", a: 2, b: 3, reps: "12-15", step: 2.5, pinky: "Rope or wrist cuff, pinky off" },
      { name: "Trunk circuit", a: 2, b: 2, rounds: true, hint: "Plank 40 s, reverse crunch, knee raise, dead bug, ab machine" },
    ] },
    lowerB: { title: "Thu: Lower B", exercises: [
      { name: "Romanian deadlift", a: 3, b: 4, reps: "8-10", step: 2.5, hint: "Light. Push the hips back", pinky: "Hooks or straps" },
      { name: "Hip thrust", a: 3, b: 4, reps: "8-12", step: 5 },
      { name: "Leg press (feet high)", a: 3, b: 3, reps: "10-12", step: 5, hint: "Feet high and wide" },
      { name: "Lying leg curl", a: 3, b: 3, reps: "10-12", step: 2.5, start: 42 },
      { name: "Back extension", a: 2, b: 3, reps: "12-15", step: 2.5, hint: "Arms crossed on chest" },
      { name: "Trunk circuit", a: 2, b: 3, rounds: true, hint: "Plank 40 s, reverse crunch, knee raise, dead bug, ab machine" },
    ] },
    chestBackB: { title: "Fri: Chest + Back", exercises: [
      { name: "Machine chest press (Fri)", a: 3, b: 4, reps: "10-12", step: 2.5, start: 24, hint: "Or Smith incline press", pinky: "Pinky off" },
      { name: "Machine row", a: 3, b: 4, reps: "10-12", step: 2.5, hint: "Different handle position", pinky: "Straps" },
      { name: "Neutral-grip lat pulldown", a: 3, b: 3, reps: "10-12", step: 2.5, pinky: "Straps" },
      { name: "Push-up (fists or plates)", a: 3, b: 3, reps: "to 2 short of failure", step: 0, hint: "Bodyweight, leave kg empty", pinky: "Never on the splinted finger" },
      { name: "Cable row", a: 2, b: 3, reps: "12-15", step: 2.5, pinky: "Strap on the right hand" },
      { name: "Lateral raise (Fri)", a: 2, b: 3, reps: "12-15", step: 1, start: 4 },
      { name: "Triceps pushdown (Fri)", a: 2, b: 3, reps: "12-15", step: 2.5, pinky: "Rope or wrist cuff" },
      { name: "Trunk circuit", a: 2, b: 2, rounds: true, hint: "Plank 40 s, reverse crunch, knee raise, dead bug, ab machine" },
    ] },
    cardio: { title: "Easy cardio", cardio: true, exercises: [] },
    rest: { title: "Rest day", rest: true, exercises: [] },
  },
  cardioTypes: ["Bike", "Incline walk", "Run-walk", "Rower", "Cross-trainer", "Walk"],
  checks: [["walk", "Morning walk"], ["protein", "Protein 160 g+"], ["water", "Water 2 litres"], ["steps", "8,000+ steps"]],
};
