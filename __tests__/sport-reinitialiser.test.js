const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
  multiRemove: jest.fn(async (ks) => {
    ks.forEach((k) => mockStore.delete(k));
  }),
  multiSet: jest.fn(async (kvs) => {
    kvs.forEach(([k, v]) => mockStore.set(k, v));
  }),
  multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.has(k) ? mockStore.get(k) : null])),
  getAllKeys: jest.fn(async () => [...mockStore.keys()]),
}));
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async () => null),
  setSecureItem: jest.fn(async () => {}),
}));
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => null),
  apiJsonWithStatus: jest.fn(async () => ({ ok: false, status: 0 })),
}));

import { bornes, datesPeriode, pertes } from '../lib/menus/reinitPeriode';
import { cleanSuivi, effacerJours } from '../lib/menus/suivi';
import { EXERCISES } from '../lib/menus/muscuExercises';
import { mergeSync } from '../lib/menus/sync';
import { addMuscuSession, loadMuscuLog, removeMuscuSessionsPeriode } from '../lib/menus/storage';

const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// Mercredi 23 décembre 2026.
const T = '2026-12-23';
const suivi = () =>
  cleanSuivi({
    v: 1,
    jours: { '2026-12-20': { eau: 3 }, '2026-12-21': { eau: 4, poids: 75 }, [T]: { eau: 5, sommeilH: 7 } },
  });

// Fusion avec le compte, comme au premier échange ou après deux modifications en parallèle.
const unirSuivi = (a, b) =>
  mergeSync({ suivi: { v: a, u: 1000 } }, { suivi: { v: b, u: 2000 } }, { dirty: { suivi: true } }).data.suivi.v;

test('périodes : du premier jour à aujourd’hui', () => {
  expect(bornes('jour', T)).toEqual({ debut: T, fin: T });
  expect(bornes('semaine', T)).toEqual({ debut: '2026-12-21', fin: T });
  expect(bornes('mois', T)).toEqual({ debut: '2026-12-01', fin: T });
  expect(bornes('annee', T)).toEqual({ debut: '2026-01-01', fin: T, annee: '2026' });
});

test('dates en clair de chaque période, dans la langue de l’app', () => {
  const d = (p, l) => datesPeriode(p, bornes(p, T), l);
  expect(d('jour', 'fr')).toBe('mercredi 23 décembre');
  expect(d('semaine', 'fr')).toBe('21 décembre - 23 décembre');
  expect(d('mois', 'fr')).toBe('décembre 2026');
  expect(d('annee', 'fr')).toBe('2026');
  expect(d('mois', 'de')).toBe('Dezember 2026');
  // Lundi : la semaine n'a qu'un jour.
  expect(datesPeriode('semaine', bornes('semaine', '2026-12-21'), 'fr')).toBe('lundi 21 décembre');
});

test('ce qui sera perdu : seulement ce qui existe, compté', () => {
  const d = {
    suivi: suivi(),
    log: [{ id: 'a', date: '2026-12-22' }, { id: 'b', date: '2026-11-02' }],
    fiche: { weights: [{ date: '2026-12-21', kg: 75 }], water: {} },
    active: null,
  };
  expect(pertes(d, bornes('jour', T))).toEqual([{ cle: 'eau', n: 1 }, { cle: 'sommeil', n: 1 }]);
  // La même pesée dans la fiche et le suivi ne compte qu'une fois.
  expect(pertes(d, bornes('semaine', T))).toEqual([
    { cle: 'seances', n: 1 }, { cle: 'poids', n: 1 }, { cle: 'eau', n: 2 }, { cle: 'sommeil', n: 1 },
  ]);
  expect(pertes(d, bornes('annee', T))[0]).toEqual({ cle: 'seances', n: 2 });
  expect(pertes({}, bornes('annee', T))).toEqual([]);
});

test('jours effacés : partis, et l’ancienne copie du compte ne les ramène pas', () => {
  const avant = suivi();
  const apres = effacerJours(avant, '2026-12-21', T, 1000);
  expect(Object.keys(apres.jours)).toEqual(['2026-12-20']);
  expect(Object.keys(unirSuivi(avant, apres).jours)).toEqual(['2026-12-20']);
  expect(Object.keys(unirSuivi(apres, avant).jours)).toEqual(['2026-12-20']);
  // Noté de nouveau après l'effacement : gardé dans les deux sens.
  const refait = cleanSuivi({ ...apres, jours: { ...apres.jours, [T]: { eau: 1 } } });
  expect(unirSuivi(avant, refait).jours[T].eau).toBe(1);
  expect(unirSuivi(refait, avant).jours[T].eau).toBe(1);
});

test('séances de la période retirées du journal, les autres gardées', async () => {
  const seance = (id, date) => ({
    id, date, dayId: 'd', name: 'Séance',
    startedAt: new Date(`${date}T10:00:00`).getTime(),
    endedAt: new Date(`${date}T10:30:00`).getTime(),
    exercises: [{ exId: EXERCISES[0].id, sets: [{ reps: 8, kg: 20, done: true }] }],
  });
  await addMuscuSession(seance('a', '2026-11-02'));
  await addMuscuSession(seance('b', T));
  const r = await removeMuscuSessionsPeriode('2026-12-01', T, null);
  expect(r).toMatchObject({ ok: true, ids: ['b'] });
  const log = await loadMuscuLog();
  expect((Array.isArray(log) ? log : log.value).map((x) => x.id)).toEqual(['a']);
});

test('la fenêtre prévient, demande oui ou non, et « programme seulement » n’efface rien', () => {
  const f = lire('components/menus/muscu/FeuilleReinitialiser.js');
  expect(f).toContain("t('muscu.rz_perdre')");
  expect(f).toContain("t('muscu.rz_oui')");
  expect(f).toContain("t('muscu.rz_non')");
  const hub = lire('components/menus/MuscuScreen.js');
  expect(hub).toContain('onProgramme={reposerQuestions}');
  expect(hub).toContain('onPeriode={effacerPeriode}');
  expect(hub).toContain('const reinitialiser = useCallback(() => setChoixReinit(true), []);');
});
