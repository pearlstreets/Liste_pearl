// Lot 2 Muscu : repos calme, semaine dans le bilan, médailles fêtées une seule fois et jamais en rafale,
// programme en un seul écran. Fonctions pures, mémoire des fêtes, lecture de source.
const mockStock = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStock.has(k) ? mockStock.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStock.set(k, v);
  }),
}));
const mockPris = new Set();
jest.mock('../services/partageMenus', () => ({
  claimProposal: jest.fn(async (k) => {
    if (mockPris.has(k)) return false;
    mockPris.add(k);
    return true;
  }),
}));

const fs = require('fs');
const path = require('path');
const { messageElan } = require('../lib/menus/muscuSerie');
const { cleObjectif, objectifAFeter, resumeAccueil, sansHorsPlan } = require('../lib/menus/muscuAccueil');
const { cleanSession, dateKey } = require('../lib/menus/muscuTraining');
const { etatsMedailles, medaillesAFeter } = require('../lib/menus/muscuMedailles');
const F = require('../services/muscuFetes');

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const TODAY = '2026-12-14'; // lundi
const at = (date) => new Date(`${date}T10:00:00`).getTime();
const seance = (date, plus) => ({
  id: `s${date}`,
  dayId: 'j1',
  date,
  startedAt: at(date),
  endedAt: at(date) + 3600000,
  exercises: [{ exId: 'pompes', sets: [{ kg: 0, reps: 10, done: true }] }],
  ...plus,
});
/** Une séance chaque lundi, sur n semaines, la dernière le jour donné. */
const semaines = (n, fin = TODAY, plus) => {
  const [y, m, d] = fin.split('-').map(Number);
  return Array.from({ length: n }, (_, i) =>
    seance(dateKey(new Date(y, m - 1, d - 7 * (n - 1 - i), 12).getTime()), plus)
  );
};

describe('repos calme', () => {
  test('repos : série conservée ou à commencer, après le danger et l’objectif', () => {
    const base = { semaines: 3, seances: 1, objectif: 4, repos: true };
    expect(messageElan(base).cle).toBe('muscu.serie_repos');
    expect(messageElan({ ...base, semaines: 0, seances: 0 }).cle).toBe('muscu.serie_repos_zero');
    expect(messageElan({ ...base, seances: 4 }).cle).toBe('muscu.serie_accroche_ok');
    expect(messageElan({ ...base, danger: true }).cle).toBe('muscu.serie_danger');
  });
  test('objectif atteint grâce à une séance au repos : ni félicitation, ni or, ni partage', () => {
    const base = { semaines: 3, seances: 2, objectif: 2, fete: false };
    expect(messageElan(base)).toBeNull();
    expect(messageElan({ ...base, repos: true }).cle).toBe('muscu.serie_repos');
    expect(messageElan({ ...base, seances: 1 }).cle).not.toBe('muscu.serie_accroche_ok');
    const src = lire('components/menus/muscu/CarteSemaine.js');
    expect(src).toContain('const atteint = avecSerie && aFeter && seances >= objectif;');
    expect(src).toContain('const avecPartage = atteint &&');
    expect(lire('components/menus/muscu/WorkoutScreen.js')).toContain('atteint={aFeter}');
  });
  test('fête d’objectif : une par personne, clé d’origine pour la personne principale', () => {
    expect(cleObjectif(TODAY, null)).toBe(`muscu-objectif:${TODAY}`);
    expect(cleObjectif(TODAY, 'p2')).toBe(`muscu-objectif:${TODAY}:p2`);
    expect(lire('components/menus/muscu/CarteSemaine.js')).toContain(
      'claimProposal(cleObjectif(lundi, personneId))'
    );
  });
  test('séance « quand même » : marquée, gardée au journal, jamais fêtée', () => {
    expect(cleanSession(seance(TODAY, { horsPlan: true })).horsPlan).toBe(true);
    expect('horsPlan' in cleanSession(seance(TODAY, { horsPlan: 'oui' }))).toBe(false);
    const log = [seance(TODAY), seance('2026-12-15', { horsPlan: true })];
    expect(sansHorsPlan(log)).toHaveLength(1);
    expect(resumeAccueil(log, 2, '2026-12-15').seances).toBe(2);
    expect(objectifAFeter(log, 2, '2026-12-15')).toBe(false);
    expect(objectifAFeter([log[0], seance('2026-12-16')], 2, '2026-12-16')).toBe(true);
  });
  test('lien discret à la place du gros bouton', () => {
    const src = lire('components/menus/muscu/WeekPanel.js');
    expect(src).not.toMatch(/<(BlackButton|BoutonHeros)\s[^>]*?av_today_trainAnyway/);
    expect(src).toContain('setActive({ ...seance, horsPlan: true })');
  });
});

describe('médailles', () => {
  test('états : obtenues, une seule suivante, puis à venir', () => {
    expect(etatsMedailles({ semaines: 3, record: 5 }).map((x) => x.etat)).toEqual([
      'atteint',
      'atteint',
      'proche',
      'verrou',
      'verrou',
    ]);
    expect(etatsMedailles({ semaines: 3, record: 5 })[2]).toMatchObject({ progres: 3 / 8, reste: 5 });
    expect(etatsMedailles({ semaines: 0, record: 26 }).every((x) => x.etat === 'atteint')).toBe(true);
    expect(etatsMedailles()[0]).toEqual({ palier: 2, etat: 'proche', progres: 0, reste: 2 });
  });
  test('première lecture : acquis mémorisé, rien à fêter', () => {
    expect(medaillesAFeter({ log: semaines(5), today: TODAY })).toEqual({ nouveaux: [], vu: 5 });
  });
  test('cap franchi : fêté ; ancien, déjà vu ou obtenu un jour de repos : non', () => {
    expect(medaillesAFeter({ log: semaines(4), today: TODAY, vu: 3 }).nouveaux).toEqual([4]);
    expect(medaillesAFeter({ log: semaines(4), today: TODAY, vu: 4 }).nouveaux).toEqual([]);
    // Journal reçu d'un autre téléphone : les caps franchis il y a longtemps ne reviennent pas.
    expect(medaillesAFeter({ log: semaines(8, '2026-09-07'), today: TODAY, vu: 0 })).toEqual({
      nouveaux: [],
      vu: 8,
    });
    const log = [...semaines(1, '2026-12-07'), seance(TODAY, { horsPlan: true })];
    expect(medaillesAFeter({ log, today: TODAY, vu: 1 }).nouveaux).toEqual([]);
  });
});

describe('une seule fête par visite', () => {
  const prendre = (over) =>
    F.prendreMedailles({
      personneId: null,
      log: semaines(2),
      today: TODAY,
      libre: () => true,
      ...over,
    });
  beforeEach(async () => {
    mockStock.clear();
    mockPris.clear();
    F._resetFetesForTests();
    await F.initierFetes({ personneId: null, log: semaines(1, '2026-12-07'), today: TODAY });
  });

  test('après un bilan : attend la visite suivante, puis une seule fois', async () => {
    F.noterBilan();
    expect(await prendre()).toEqual([]);
    F.finVisite();
    expect(await prendre()).toEqual([2]);
    F.finVisite();
    expect(await prendre()).toEqual([]);
    expect(F.jourDerniereFete()).toBe(TODAY);
  });
  test('écran occupé : rien n’est consommé', async () => {
    expect(await prendre({ libre: () => false })).toEqual([]);
    expect(await prendre()).toEqual([2]);
  });
  test('une seule fenêtre par jour, chaque personne sa mémoire', async () => {
    await F.initierFetes({ personneId: 'p2', log: [], today: TODAY });
    expect(await prendre()).toEqual([2]);
    F.finVisite();
    expect(await prendre({ personneId: 'p2' })).toEqual([]);
    expect(await prendre({ personneId: 'p2', today: '2026-12-15' })).toEqual([2]);
  });
  test('pas encore initialisé : aucune ancienne médaille rejouée', async () => {
    expect(await prendre({ personneId: 'inconnue', log: semaines(8) })).toEqual([]);
  });
  test('jour de fête relu après un redémarrage', async () => {
    expect(await F.lireJourFete()).toBeNull();
    await F.noterFete(TODAY);
    F._resetFetesForTests();
    expect(F.jourDerniereFete()).toBeNull();
    expect(await F.lireJourFete()).toBe(TODAY);
  });
  test('fenêtre de l’écran parent ouverte : la médaille attend', () => {
    expect(lire('components/menus/muscu/WeekPanel.js')).toMatch(/libre=\{\s*!fenetreOuverte &&/);
  });
  test('fête notée : les abonnés sont prévenus', async () => {
    const vu = jest.fn();
    const fin = F.ecouterFetes(vu);
    await F.noterFete('2026-12-16');
    expect(vu).toHaveBeenCalledWith('2026-12-16');
    fin();
  });
});

describe('écrans', () => {
  test('bilan : semaine sous le trophée, clé réservée, sobre hors plan', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    expect(src).toMatch(/\{sobre \? null : \(\s+<SemaineBilan session=\{session\} reduit=\{reduit\} onDecision=/);
    expect(src).toContain('claimProposal(cleObjectif(lundi, personneId))');
    expect(src).toContain('visible={!sobre && pret && reduit === false}');
    const bloc = src.slice(src.indexOf('function SemaineBilan'), src.indexOf('function Summary'));
    expect(bloc).not.toMatch(/jouerSon\(|succes\(|leger\(/);
    expect(lire('components/menus/muscu/CarteSemaine.js')).toContain('seanceEstAffichee()');
  });
  test('Progrès : carrousel des médailles ; fenêtre sans voile', () => {
    expect(lire('components/menus/muscu/ProgressPanel.js')).toContain(
      '<MedaillesSerie semaines={stats.streakWeeks} record={stats.recordWeeks} />'
    );
    const src = lire('components/menus/muscu/MedaillesSerie.js');
    expect(src).not.toMatch(/rgba\(0, ?0, ?0/);
    expect(src.match(/jouerSon\(/g)).toHaveLength(1);
  });
  test('programme en un écran : composer dès le premier, le second est facultatif', () => {
    const src = lire('components/menus/muscu/Onboarding.js');
    const premier = src.slice(src.indexOf('{etape === 0 ? ('), src.indexOf("t('muscu.compo_ajouter'"));
    expect(premier).toContain("t('muscu.compo_voir', 'Voir mon programme')");
    expect(premier).toContain('onPress={composer}');
    expect(src).not.toContain('muscu.compo_continuer');
  });
  test('« Réinitialiser » repose toutes les questions, sur Aujourd’hui et Programme', () => {
    const hub = lire('components/menus/MuscuScreen.js');
    expect(hub).toContain("tab === 'aujourdhui' && program && !p.lecture");
    expect(hub).toContain('<ProgramPanel onReinitialiser={reinitialiser} />');
    expect(hub).toContain('reprise={reprise}');
    // « Annuler » rend aussi les réponses d'avant (jours, lieu, objectif), relevées avant de les réécrire.
    expect(hub.indexOf('avant[k] = profile[k]')).toBeLessThan(hub.indexOf('patchProfile(patch) || patch'));
    expect(hub).toContain('regenerate(fiche, program ? avant : null, rendreLieu)');
    expect(lire('components/menus/muscu/MuscuContext.js')).toContain('patchProfile(ficheAvant)');
    const src = lire('components/menus/muscu/Onboarding.js');
    expect(src).toContain("label={t('muscu.av_hub_continue')} onPress={() => setEtape(1)}");
    expect(lire('components/menus/muscu/ProgramPanel.js')).not.toContain('pg_regenerate');
  });
});
