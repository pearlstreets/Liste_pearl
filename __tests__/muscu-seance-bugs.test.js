// Séance de muscu : animation visible en haut, notification de fin du repos qui rouvre la séance,
// « Valider la série » après une séance rouverte, son seulement pendant la série.
const fs = require('fs');
const path = require('path');

jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async () => null),
  getItem: jest.fn(async () => null),
  removeItem: jest.fn(async () => null),
  multiRemove: jest.fn(async () => null),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, Alert: { alert: jest.fn() } }));
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => null),
  apiJsonWithStatus: jest.fn(async () => ({ ok: false, status: 500 })),
}));
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => null) }));
jest.mock('../lib/menus/storage', () => ({
  ...jest.requireActual('../lib/menus/storage'),
  loadMuscuActive: jest.fn(async () => null),
}));

let mockReponse = null;
let mockLast = null;
const mockClear = jest.fn(async () => null);
const mockNotif = {
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DATE: 'date' },
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelScheduledNotificationAsync: jest.fn(async () => null),
  scheduleNotificationAsync: jest.fn(async (n) => n.identifier),
  addNotificationResponseReceivedListener: jest.fn((fn) => {
    mockReponse = fn;
    return { remove: jest.fn() };
  }),
  getLastNotificationResponseAsync: jest.fn(async () => mockLast),
  clearLastNotificationResponseAsync: mockClear,
};
jest.mock('expo-notifications', () => mockNotif);

const service = require('../services/menuReminders');
const resume = require('../lib/menus/muscuResume');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const attendre = async (n = 5) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};
const reponseRepos = (date = 1, action = mockNotif.DEFAULT_ACTION_IDENTIFIER) => ({
  actionIdentifier: action,
  notification: {
    date,
    request: { identifier: 'muscu-fin-repos', content: { data: { muscuRepos: true } } },
  },
});

describe('1. animation de l’exercice en haut de la séance', () => {
  const src = lire('components/menus/muscu/WorkoutScreen.js');
  test('en haut, au-dessus du nom de l’exercice (lecteur), avant les consignes et les répétitions', () => {
    const anim = src.indexOf('<AnimLoop');
    const nom = src.indexOf('nom={exName(cx.exId)}');
    const notes = src.indexOf('<PastillesConseils ex={cx}');
    const reps = src.indexOf('<PastillesSeries');
    expect(anim).toBeGreaterThan(0);
    expect(nom).toBeGreaterThan(anim);
    expect(nom).toBeLessThan(reps);
    // consignes et flamme en bas, après les séries (rangement clair, 16/12)
    expect(notes).toBeGreaterThan(reps);
    expect(src.match(/<AnimLoop/g)).toHaveLength(1);
  });
  test('pleine largeur, entière et sans rien par-dessus (style lecteur vidéo, design 3 du 16/12)', () => {
    expect(src).not.toContain('<ColonneEtapes');
    expect(src).toMatch(/style=\{s\.animScene\}/);
    expect(src).toMatch(/resizeMode="contain"\s+style=\{s\.animScene\}/);
    expect(src).not.toMatch(/maxHeight: animH/);
    const ecran = src.slice(src.indexOf('<View style={[s.ecran,'), src.indexOf('<LecteurPortrait'));
    expect(ecran).not.toContain('<BoutonVideo');
    // seul le son est posé sur l'image, en bas à droite (demande du 16/12)
    expect(ecran).toContain('<BoutonSon t={t} size={34} style={s.sonEcran} />');
  });
  test('pied de page dans le flux : la fin de la liste n’est jamais dessous', () => {
    expect(src).not.toMatch(/footer: \{[^}]*position: 'absolute'/);
  });
});

describe('2. notification de fin du repos touchée', () => {
  beforeEach(() => {
    service._resetMenuRemindersForTests();
    resume._resetMuscuResumeForTests();
    mockReponse = null;
    mockLast = null;
    mockClear.mockClear();
  });

  test('app ouverte : signalée une fois, sans destination de rappel Menus', async () => {
    await service.startMenuReminders(null, { t: (k) => k });
    const fn = jest.fn();
    service.onMuscuReposOpen(fn);
    mockReponse(reponseRepos(10));
    mockReponse(reponseRepos(10)); // même réponse deux fois : une seule ouverture
    expect(fn).toHaveBeenCalledTimes(1);
    expect(service.hasPendingMenuReminder()).toBe(false);
    expect(service.takePendingMuscuRepos()).toBe(true);
    expect(service.takePendingMuscuRepos()).toBe(false);
    expect(mockClear).toHaveBeenCalled();
  });

  test('lancement à froid : la dernière réponse est relue', async () => {
    mockLast = reponseRepos(20);
    await service.startMenuReminders(null, { t: (k) => k });
    await attendre();
    expect(service.hasPendingMuscuRepos()).toBe(true);
  });

  test('autre action que le toucher : ignorée', async () => {
    await service.startMenuReminders(null, { t: (k) => k });
    mockReponse(reponseRepos(30, 'autre'));
    expect(service.hasPendingMuscuRepos()).toBe(false);
  });

  test('reprise demandée : séance rouverte par l’écran Muscu, sauf si déjà à l’écran', async () => {
    resume.marquerSeanceAffichee(true);
    expect(resume.demanderRepriseMuscu()).toBe(false);
    expect(resume.takeMuscuResume()).toBe(false);
    resume.marquerSeanceAffichee(false);
    expect(resume.demanderRepriseMuscu()).toBe(true);
    // Lecture au lancement (aucune séance lue dans ce test) : la reprise demandée reste due.
    expect(await resume.muscuResumeAtLaunch()).toBe(true);
    expect(resume.takeMuscuResume()).toBe(true);
  });

  test('Racine ouvre l’onglet Muscu (écouteur et navigation prête)', () => {
    const src = lire('app/Racine.js');
    expect(src).toMatch(/onMuscuReposOpen\(ouvrirMuscuDepuisRepos\)/);
    expect(src).toMatch(/onReady=\{[^}]*ouvrirMuscuDepuisRepos\(\)/);
    expect(src).toMatch(/navRef\.navigate\(ROUTE_MUSCU\)/);
  });
});

describe('2 bis. app déjà ouverte : l’écran Muscu monté rouvre la séance', () => {
  beforeEach(() => resume._resetMuscuResumeForTests());

  test('onglet monté et chargé : séance rouverte tout de suite, rien ne reste dû', () => {
    const ouvrir = jest.fn(() => 'ouverte');
    const stop = resume.onDemandeRepriseMuscu(ouvrir);
    expect(resume.demanderRepriseMuscu()).toBe(true);
    expect(ouvrir).toHaveBeenCalledTimes(1);
    expect(resume.takeMuscuResume()).toBe(false);
    stop();
  });

  test('aucune séance à rouvrir (ou autre personne) : rien ne reste dû pour un montage plus tard', () => {
    const stop = resume.onDemandeRepriseMuscu(() => false);
    expect(resume.demanderRepriseMuscu()).toBe(false);
    expect(resume.takeMuscuResume()).toBe(false);
    stop();
  });

  test('écran monté mais pas encore chargé : due pour sa lecture au chargement', () => {
    const stop = resume.onDemandeRepriseMuscu(() => 'attente');
    expect(resume.demanderRepriseMuscu()).toBe(true);
    expect(resume.takeMuscuResume()).toBe(true);
    expect(resume.takeMuscuResume()).toBe(false);
    stop();
  });

  test('séance déjà à l’écran : rien', () => {
    const ouvrir = jest.fn(() => 'ouverte');
    resume.onDemandeRepriseMuscu(ouvrir);
    resume.marquerSeanceAffichee(true);
    expect(resume.demanderRepriseMuscu()).toBe(false);
    expect(ouvrir).not.toHaveBeenCalled();
  });

  test('MuscuScreen s’abonne (personne principale, chargement fini, séance en cours)', () => {
    const src = lire('components/menus/MuscuScreen.js');
    expect(src).toMatch(/onDemandeRepriseMuscu\(\(\) => \{/);
    expect(src).toMatch(/if \(!repriseFaite\.current\) return 'attente';/);
    expect(src).toMatch(/setWorkout\(true\);\s*return 'ouverte';/);
  });
});

describe('3. « Valider la série » : décision de l’appui (extraite de onDonePress)', () => {
  const regles = require('../components/menus/muscu/seanceRegles');
  const cursor = { i: 0, j: 1 };
  const T0 = 1_000_000;
  beforeEach(() => regles._resetEchauffementsForTests());

  test('série en cours, pas de repos : validée', () => {
    expect(regles.actionValider({ cursor, busy: false, rest: null, inWarm: false, now: T0 })).toBe(
      'serie'
    );
  });
  test('double appui (moins de 800 ms après la série validée) : ignoré', () => {
    const rest = { at: T0, end: T0 + 90000, warm: false };
    expect(regles.actionValider({ cursor, rest, inWarm: false, now: T0 + 300 })).toBe('rien');
  });
  test('appui pendant le repos, après 800 ms : la série suivante est validée', () => {
    const rest = { at: T0, end: T0 + 90000, warm: false };
    expect(regles.actionValider({ cursor, rest, inWarm: false, now: T0 + 801 })).toBe('serie');
    expect(regles.actionValider({ cursor, rest, inWarm: false, now: T0 + 60000 })).toBe('serie');
  });
  test('appui juste après la fin du repos (repos terminé, écran revenu) : validée', () => {
    const rest = { at: T0, end: T0 + 1000, warm: false };
    expect(regles.actionValider({ cursor, rest, inWarm: false, now: T0 + 5000 })).toBe('serie');
  });
  test('pendant un repos d’échauffement : échauffement suivant, puis la série', () => {
    const rest = { at: T0, end: T0 + 45000, warm: true };
    expect(regles.actionValider({ cursor, rest, inWarm: true, now: T0 + 2000 })).toBe(
      'echauffement'
    );
    expect(regles.actionValider({ cursor, rest, inWarm: false, now: T0 + 2000 })).toBe('serie');
  });
  test('horloge reculée (rest.at dans le futur) : jamais bloqué', () => {
    const rest = { at: T0 + 60000, end: T0 + 150000 };
    expect(regles.actionValider({ cursor, rest, inWarm: false, now: T0 })).toBe('serie');
  });
  test('enregistrement en cours ou aucune série : rien', () => {
    expect(regles.actionValider({ cursor, busy: true, rest: null, now: T0 })).toBe('rien');
    expect(regles.actionValider({ cursor: null, busy: false, rest: null, now: T0 })).toBe('rien');
  });

  test('séance rouverte : les échauffements faits sont relus, « Valider » valide la série', () => {
    const cle = 's1:squat';
    // 3 échauffements faits, puis l’écran se ferme (réduction, notification) et se rouvre.
    regles.noterEchauffements(cle, 1);
    regles.noterEchauffements(cle, 2);
    regles.noterEchauffements(cle, 3);
    const relu = regles.lireEchauffements();
    const wCount = relu[cle] || 0;
    const inWarm = wCount < 3;
    expect(inWarm).toBe(false);
    expect(regles.actionValider({ cursor, rest: null, inWarm, now: T0 })).toBe('serie');
  });
  test('nouvelle séance : les échauffements de l’ancienne sont oubliés', () => {
    regles.noterEchauffements('s1:squat', 3);
    regles.noterEchauffements('s2:squat', 1);
    expect(regles.lireEchauffements()).toEqual({ 's2:squat': 1 });
  });
  test('WorkoutScreen passe par la décision et écrit les échauffements hors de l’updater', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    expect(src).toMatch(/actionValider\(\{ cursor, busy, rest, inWarm \}\)/);
    expect(src).toMatch(/useState\(lireEchauffements\)/);
    expect(src).toMatch(/setWDone\(noterEchauffements\(wKey, wCount \+ 1\)\)/);
    expect(src).not.toMatch(/setWDone\(\(d\) =>/);
  });
});

describe('4. son seulement pendant la série', () => {
  const { sonPendantSerie } = require('../components/menus/muscu/seanceRegles');
  const base = { dispo: true, pret: true, reglage: true, enSerie: true, enPause: false };
  test('règle : joue pendant la série, coupé au repos, en pause, réglage éteint', () => {
    expect(sonPendantSerie(base)).toBe(true);
    expect(sonPendantSerie({ ...base, enSerie: false })).toBe(false);
    expect(sonPendantSerie({ ...base, enPause: true })).toBe(false);
    expect(sonPendantSerie({ ...base, reglage: false })).toBe(false);
    expect(sonPendantSerie({ ...base, pret: false })).toBe(false);
    expect(sonPendantSerie({ ...base, dispo: false })).toBe(false);
  });
  test('séance portrait : coupé au repos, voix en cours arrêtée au début du repos', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    expect(src).toMatch(/enSerie: hasCursor && !ended && !rest/);
    expect(src).toMatch(/voiceOn\.current = sonPendantSerie/);
    expect(src).toMatch(/if \(enRepos\) stopAll\(\);/);
  });
  test('lecteur plein écran : seulement en phase de série, tout arrêté au repos, « bravo » de fin gardé', () => {
    const src = lire('components/menus/muscu/PlayerLandscape.js');
    expect(src).toMatch(/enSerie = lance && phase === 'work'/);
    expect(src).toMatch(/setMusic\(musicOn\)/);
    expect(src).toMatch(/if \(phase === 'rest'\) stopAll\(\);/);
    expect(src).toMatch(/sayPhrase\('bravo'\)/);
  });
  test('services/muscuAudio.js inchangé (règle dans seanceRegles.js)', () => {
    expect(lire('services/muscuAudio.js')).not.toMatch(/sonPendantSerie/);
  });
});

describe('fenêtre « Déjà fini ? » maison (choix B du 16/12)', () => {
  const fs = require('fs');
  const path = require('path');
  const lireF = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  test('plus d’alerte Apple pour terminer avant la fin : anneau, Continuer puis Terminer quand même', () => {
    const src = lireF('components/menus/muscu/WorkoutScreen.js');
    const fin = src.slice(
      src.indexOf('const onFinish = () => {'),
      src.indexOf('const onDiscard = () => {')
    );
    expect(fin).toContain('anneau: { done, total }');
    expect(fin).toContain("t('muscu.wk_finish_ring_text', { count: total - done })");
    expect(fin.indexOf("t('muscu.wk_keep_going')")).toBeLessThan(
      fin.indexOf("t('muscu.wk_finish_anyway')")
    );
    expect(fin).not.toContain("t('muscu.wk_finish_confirm_title')");
    expect(src).toContain('<RingTimer');
  });
  test.each(['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'])(
    '%s : textes présents',
    (l) => {
      const m = JSON.parse(lireF(`locales/${l}.json`)).menus.muscu;
      for (const k of [
        'wk_finish_ring_title',
        'wk_finish_anyway',
        'wk_keep_going',
        'wk_finish_ring_text_other',
      ]) {
        expect(typeof m[k]).toBe('string');
        expect(m[k].trim().length).toBeGreaterThan(0);
      }
      expect(m.wk_finish_ring_text_other).toContain('{{count}}');
    }
  );
});

describe('carte Répétitions en anneau (choix A du 16/12)', () => {
  const src = require('fs').readFileSync(
    require('path').join(__dirname, '../components/menus/muscu/WorkoutScreen.js'),
    'utf8'
  );
  test('anneau qui se remplit avec le compte, chiffre au centre, plus de barre', () => {
    const c = src.slice(src.indexOf('anneau={'), src.indexOf('{lastTxt || whyTxt ? ('));
    expect(c).toContain('<RingTimer');
    expect(c).toContain('progress={clockOn ? partSerie(repCount, repTarget) : 0}');
    expect(c).toContain(': Math.min(clockOn ? repCount : 0, repTarget)}');
    expect(c).not.toContain('s.compteurBarre');
  });
});

describe('plein écran : « Précédent » à la place de « Répétition faite » (16/12)', () => {
  const lireF = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  test('bouton Précédent style Suivant, exercice d’avant, grisé au premier', () => {
    const pl = lireF('components/menus/muscu/PlayerLandscape.js');
    const btns = pl.slice(
      pl.indexOf("{phase === 'work' ? (\n                    <View style={s.btns}>")
    );
    expect(btns.indexOf("'muscu.wk_col_prev')")).toBeGreaterThan(-1);
    expect(btns.indexOf("'muscu.wk_col_prev')")).toBeLessThan(
      btns.indexOf("t('muscu.av_wk_p_next')")
    );
    expect(btns.slice(0, btns.indexOf("t('muscu.av_wk_p_next')"))).not.toContain(
      "t('muscu.rep_done')"
    );
    expect(pl).toContain('style={[s.btnBlack, flecheOff && s.btnOff]}');
    const ws = lireF('components/menus/muscu/WorkoutScreen.js');
    const p = ws.slice(ws.indexOf('<PlayerLandscape'));
    expect(p).toContain('onPrev={() => prevEx >= 0 && jumpTo(prevEx)}');
    expect(p).toContain('prevOff={prevEx < 0}');
  });
});

describe('ronds des séries : titre et centrage (16/12)', () => {
  const lireF = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  test('titre « Séries » + aide au-dessus des ronds, ronds centrés, 13 langues', () => {
    const ws = lireF('components/menus/muscu/WorkoutScreen.js');
    expect(ws.indexOf("t('muscu.sx.series_titre'")).toBeLessThan(ws.indexOf('<PastillesSeries'));
    expect(ws.indexOf("t('muscu.sx.series_aide'")).toBeLessThan(ws.indexOf('<PastillesSeries'));
    expect(lireF('components/menus/muscu/PastillesSeries.js')).toContain(
      "justifyContent: 'center'"
    );
    for (const l of [
      'ar',
      'de',
      'en',
      'es',
      'fr',
      'it',
      'ja',
      'nl',
      'pt',
      'ru',
      'sv',
      'th',
      'zh',
    ]) {
      const sx = JSON.parse(lireF(`locales/${l}.json`)).menus.muscu.sx;
      expect(sx.series_titre).toBeTruthy();
      expect(sx.series_aide).toBeTruthy();
    }
  });
});

describe('anneau des répétitions à gauche du nom et de la ligne (16/12)', () => {
  const lireF = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  test('anneau passé au lecteur, plus dans la carte', () => {
    const ws = lireF('components/menus/muscu/WorkoutScreen.js');
    const lp = ws.slice(ws.indexOf('<LecteurPortrait'), ws.indexOf('<Card style={s.now}>'));
    expect(lp).toContain('anneau={');
    expect(lp).toContain('progress={clockOn ? partSerie(repCount, repTarget) : 0}');
    const carte = ws.slice(
      ws.indexOf('<Card style={s.now}>'),
      ws.indexOf('{lastTxt || whyTxt ? (')
    );
    expect(carte).not.toContain('<RingTimer');
    // « Répétitions / Compteur automatique » retiré de la carte, conseil vert gardé
    expect(carte).not.toContain('muscu.sx.auto_reps');
    expect(ws).toContain('style={[s.lastBox, !showKg && { marginTop: 0 }]}');
    const l = lireF('components/menus/muscu/LecteurPortrait.js');
    expect(l.indexOf('{anneau}')).toBeLessThan(l.indexOf('{nom}'));
  });
});

describe('récupération dans le lecteur portrait (design validé du 16/12)', () => {
  const lireF = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  const ws = lireF('components/menus/muscu/WorkoutScreen.js');
  const lp = lireF('components/menus/muscu/LecteurPortrait.js');
  test('anneau rouge du chrono de repos qui se vide, « m:ss » au centre, horloge nettoyée', () => {
    const lect = ws.slice(ws.indexOf('<LecteurPortrait'), ws.indexOf('<Card style={s.now}>'));
    expect(lect).toContain(
      '<AnneauRepos repos={{ end: rest.end, total: rest.total, gel: rest.gel }} t={t} lisse={anneauV} />'
    );
    expect(lect.indexOf('<AnneauRepos')).toBeLessThan(lect.indexOf('<RingTimer'));
    const a = lp.slice(lp.indexOf('export function AnneauRepos'));
    expect(a).toContain('color={bordeaux()}');
    expect(a).toContain('progress={Math.min(1, resteMs / totalMs)}');
    expect(a).toContain('if (!end || gel != null) return undefined;');
    expect(a).toContain('return () => clearInterval(id);');
    expect(a).toContain('{minSec(reste)}');
    expect(lp).toContain(
      "import { bordeaux, secondesRestantes, secondesTexte } from './ChronoRepos';"
    );
    expect(lp).toContain(
      "export const minSec = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;"
    );
  });
  test('ligne sur une ligne : prochaine série ou ensuite l’exercice suivant', () => {
    expect(ws).toContain('ligne={rest ? ligneRepos : `${serieLect} · ${cibleLect}`}');
    expect(ws).toContain("t('muscu.sx.recup_prochaine', {");
    expect(ws).toContain(
      "t('muscu.sx.recup_ensuite', { defaultValue: 'Récupération · ensuite {{nom}}', nom: restNext })"
    );
    expect(lp).toMatch(/style=\{\[s\.ligne[^\n]*numberOfLines=\{1\} adjustsFontSizeToFit/);
  });
  test('zone image au repos : vidéo figée et voilée, badge « À suivre », plus de grand chrono', () => {
    const ecran = ws.slice(ws.indexOf('<View style={[s.ecran,'), ws.indexOf('<LecteurPortrait'));
    expect(ecran).not.toContain('<ChronoRepos');
    expect(ws).not.toContain("import ChronoRepos from './ChronoRepos';");
    expect(ecran).toContain('playing={!player && !rest}');
    expect(ecran).toContain(
      '<View style={[s.voileRepos, !cAnim && s.voileVide]} pointerEvents="none">'
    );
    expect(ecran).toContain("t('muscu.sx.recup_a_suivre', 'À suivre')");
    expect(ecran).toContain("t('muscu.sx.recup_apres', 'Après la récupération')");
    expect(ecran.indexOf("t('muscu.sx.recup_a_suivre'")).toBeLessThan(
      ecran.indexOf("t('muscu.sx.recup_apres'")
    );
    expect(ws).toContain("backgroundColor: 'rgba(255,255,255,0.6)',");
  });
  test('fondu ~300 ms sur l’image et le contenu de l’anneau, animation arrêtée au démontage', () => {
    expect(ws).toContain("<Fondu cle={rest ? 'repos' : 'serie'} style={s.ecranFondu}>");
    expect(ws).toContain('<Fondu cle="serie" entree style={s.compteurFondu}>');
    expect(lp).toContain('<Fondu cle="repos" entree>');
    const f = lp.slice(lp.indexOf('export function Fondu'), lp.indexOf('export const minSec'));
    expect(f).toContain('duration: 300');
    expect(f).toContain('useNativeDriver');
    expect(f).toContain('return () => a.stop();');
  });
  test('clés de la récupération dans les 13 langues', () => {
    for (const l of [
      'ar',
      'de',
      'en',
      'es',
      'fr',
      'it',
      'ja',
      'nl',
      'pt',
      'ru',
      'sv',
      'th',
      'zh',
    ]) {
      const sx = JSON.parse(lireF(`locales/${l}.json`)).menus.muscu.sx;
      expect(sx.recup_prochaine).toContain('{{n}}/{{total}}');
      expect(sx.recup_ensuite).toContain('{{nom}}');
      expect(sx.recup_a_suivre).toBeTruthy();
      expect(sx.recup_apres).toBeTruthy();
    }
  });
});

describe('passage fluide série ↔ récupération (16/12)', () => {
  const lireF = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  const ws = lireF('components/menus/muscu/WorkoutScreen.js');
  const lp = lireF('components/menus/muscu/LecteurPortrait.js');
  const kit = lireF('components/menus/muscu/kit.js');
  test('anneau : une valeur animée partagée par les deux anneaux, ~300 ms, arrêtée au changement et au démontage', () => {
    expect(ws).toContain('const anneauV = useRef(new Animated.Value(0)).current;');
    const c = ws.slice(
      ws.indexOf('anneau={'),
      ws.indexOf('part={clockOn ? partSerie(repCount, repTarget) : 0}')
    );
    expect(c).toContain('lisse={anneauV} />');
    expect(c.match(/lisse=\{anneauV\}/g)).toHaveLength(2);
    const a = lp.slice(lp.indexOf('export function AnneauRepos'));
    expect(a).toContain('lisse={lisse}');
    const r = kit.slice(
      kit.indexOf('export const RingTimer'),
      kit.indexOf('export const ProgressSegments')
    );
    expect(r).toContain('Animated.timing(lisse, {');
    expect(r).toContain('duration: 300,');
    expect(r).toContain('return () => a.stop();');
    expect(r).toContain('}, [anime, lisse, p]);');
    expect(r).toContain("outputRange: ['-135deg', '45deg', '45deg']");
    expect(r).toContain("outputRange: ['-135deg', '-135deg', '45deg']");
    // Sans lisse : rendu d'avant, inchangé
    expect(r).toContain('`${-135 + Math.min(deg, 180)}deg`');
    expect(r).toContain('`${-135 + Math.max(deg - 180, 0)}deg`');
  });
  test('image : fondu enchaîné, l’ancien contenu reste monté par-dessus et s’efface, sans passer par 0', () => {
    const f = lp.slice(lp.indexOf('export function Fondu'), lp.indexOf('export const minSec'));
    expect(f).not.toContain('v.setValue(0)');
    expect(f).toContain(
      'if (vue.cle !== cle) setVue({ cle, sortant: { cle: vue.cle, children: dernier.current } });'
    );
    expect(f).toContain('w.setValue(1);');
    expect(f).toContain('Animated.timing(w, { toValue: 0, duration: 300');
    expect(f).toContain('<Animated.View key={String(vue.cle)} style={style}>');
    expect(f).toContain('key={String(sortant.cle)}');
    expect(f).toContain('style={[style, StyleSheet.absoluteFill, { opacity: w }]}');
    expect(f.indexOf('key={String(vue.cle)}')).toBeLessThan(f.indexOf('key={String(sortant.cle)}'));
  });
});
