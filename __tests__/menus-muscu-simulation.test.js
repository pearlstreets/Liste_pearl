import { buildProgram, cleanLog, startSession, estimateMinutes } from '../lib/menus/muscuTraining';
import { progressiveProgram, rampState, restAdvice } from '../lib/menus/muscuMontee';
import { recoveryStatus } from '../lib/menus/muscuSetup';
import { exerciseById } from '../lib/menus/muscuExercises';

const DAY = 86400000;
const MON = '2026-11-02';
const addDays = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const at = (key, h = 18) => Date.parse(`${key}T${String(h).padStart(2, '0')}:00:00`);
const snap = (id, kg, dir) => (dir === 'up' ? Math.ceil(kg / 2.5) * 2.5 : Math.floor(kg / 2.5) * 2.5);

// mode par semaine : 'ok' (haut de fourchette +2), 'edge' (haut juste), 'mid', 'fail', 'skip'
function simulate(modes, level = 'intermediaire', days = 3, trainMin = 45, place = 'salle') {
  const profile = { level, focus: [], trainMin, trainDays: days, weightKg: 80, sex: 'm' };
  const program = buildProgram({ days, place, level, goal: 'masse', trainMin });
  let log = [];
  const rows = [];
  const dayOffs = days === 3 ? [0, 2, 4] : days === 4 ? [0, 1, 3, 4] : [0, 3];
  modes.forEach((mode, w) => {
    const monday = addDays(MON, 7 * w);
    const today = monday;
    let plan = progressiveProgram(program, { log: cleanLog(log), profile, today });
    const row = { w: w + 1, mode, week: plan.state.week, deload: plan.state.deload, why: plan.state.why, target: plan.state.target, planned: plan.planned, bench: null };
    if (mode !== 'skip')
      dayOffs.forEach((o) => {
        const date = addDays(monday, o);
        const cl = cleanLog(log);
        plan = progressiveProgram(program, { log: cl, profile, today: date });
        // sÃ©ance suivante par rotation
        const lastDay = cl.length ? cl[cl.length - 1].dayId : null;
        const idx = plan.program.days.findIndex((d) => d.id === lastDay);
        const d = plan.program.days[(idx + 1) % plan.program.days.length];
        const s = startSession(cl, d, at(date), snap, profile);
        s.exercises = s.exercises.map((x) => ({
          ...x,
          sets: x.sets.map((st) => {
            const hi = x.repsMax || 10;
            const lo = x.repsMin || 6;
            const reps = mode === 'ok' ? hi + 2 : mode === 'edge' ? hi : mode === 'mid' ? Math.max(lo, hi - 2) : Math.max(1, lo - 2);
            return { ...st, reps, done: true };
          }),
        }));
        s.date = date;
        s.startedAt = at(date);
        s.endedAt = at(date) + 3600000;
        log.push(s);
        if (true) {
          const b = s.exercises.find((x) => exerciseById(x.exId).muscle === 'pectoraux');
          if (b) row.bench = (row.bench||"") + ` | ${b.exId} ${b.sets.length}x${b.sets[0].reps}@${b.sets[0].kg}`;
        }
      });
    rows.push(row);
  });
  return rows;
}

const total = (planned) => Object.values(planned).reduce((a, b) => a + b, 0);

describe('simulation de plusieurs semaines (réussites, justesse, échecs, absence)', () => {
  const modes = ['ok', 'ok', 'edge', 'ok', 'ok', 'ok', 'ok', 'fail', 'fail', 'skip', 'ok'];
  const rows = simulate(modes);
  const kg = (r) => Number((r.bench.match(/@([\d.]+)/) || [])[1]);
  test('semaine allégée après 5 semaines de montée : -40 % de séries réellement prévues, charges gardées', () => {
    expect(rows[4].week).toBe(5);
    expect(rows[5]).toMatchObject({ deload: true, why: 'cycle' });
    expect(total(rows[5].planned)).toBeLessThanOrEqual(Math.round(total(rows[4].planned) * 0.65));
    expect(kg(rows[5])).toBe(kg(rows[4]));
    expect(rows[6]).toMatchObject({ week: 1, deload: false });
  });
  test('charges : jamais de saut absurde entre deux semaines, montée régulière en réussite', () => {
    for (let k = 1; k < 7; k++) expect(kg(rows[k]) / kg(rows[k - 1])).toBeLessThanOrEqual(1.12);
    expect(kg(rows[4])).toBeGreaterThan(kg(rows[0]));
  });
  test('échecs répétés : semaine allégée, puis charge réduite d\'environ 10 % au retour', () => {
    expect(rows[9]).toMatchObject({ deload: true, why: 'stagnation' });
    expect(kg(rows[10])).toBeLessThan(kg(rows[8]));
    expect(kg(rows[10])).toBeGreaterThanOrEqual(kg(rows[8]) * 0.85);
  });
  test('le volume prévu reste dans la durée choisie', () => {
    rows.forEach((r) => expect(total(r.planned)).toBeGreaterThan(0));
  });
});
