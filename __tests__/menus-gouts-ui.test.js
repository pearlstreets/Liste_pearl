// Écrans « goûts » des menus : minuteurs détectés dans les étapes, ligne « Pourquoi », fréquence du duel,
// invitation à noter, produits à utiliser vite, listes de « Remplacer », adaptateur du moteur.
const L = require('../components/menus/gouts/logique');

const jour = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0).getTime();

describe('minuteurs des étapes', () => {
  test('durée écrite dans les 13 langues', () => {
    expect(L.dureeDansTexte('Laisser mijoter 20 min à feu doux.')).toBe(1200);
    expect(L.dureeDansTexte('Cuire 10 à 12 minutes.')).toBe(600);
    expect(L.dureeDansTexte('Enfourner 1 h 30 à 180 °C.')).toBe(5400);
    expect(L.dureeDansTexte('Bake for 25 minutes.')).toBe(1500);
    expect(L.dureeDansTexte('Simmer 2 hours.')).toBe(7200);
    expect(L.dureeDansTexte('15 Minuten köcheln lassen.')).toBe(900);
    expect(L.dureeDansTexte('Cuocere per 8 minuti.')).toBe(480);
    expect(L.dureeDansTexte('Cocinar 5 minutos.')).toBe(300);
    expect(L.dureeDansTexte('Варить 7 минут.')).toBe(420);
    expect(L.dureeDansTexte('弱火で10分煮る。')).toBe(600);
    expect(L.dureeDansTexte('煮15分钟。')).toBe(900);
    expect(L.dureeDansTexte('ต้ม 12 นาที')).toBe(720);
    expect(L.dureeDansTexte('اطبخ لمدة ١٠ دقائق')).toBe(600);
    expect(L.dureeDansTexte('Laat 3 minuten rusten.')).toBe(180);
  });

  test('pas de faux minuteur', () => {
    expect(L.dureeDansTexte('Ajouter 200 g de farine et 4 œufs.')).toBe(0);
    expect(L.dureeDansTexte('Préchauffer le four à 200 °C (th. 6-7).')).toBe(0);
    expect(L.dureeDansTexte('Ajouter le persil 2 minutes avant la fin.')).toBe(0);
    expect(L.dureeDansTexte('4 hommes affamés')).toBe(0);
    expect(L.dureeDansTexte('')).toBe(0);
    expect(L.dureeDansTexte(null)).toBe(0);
  });

  test('de chaque côté : durée doublée', () => {
    expect(L.dureeDansTexte('Saisir 3 min de chaque côté.')).toBe(360);
  });

  test('durée d une étape : minuteur de la recette, durée, texte français, texte affiché ; bornes 1 min - 3 h', () => {
    const r = { stepTimers: { 2: 900 }, stepDurations: { 1: 300 } };
    expect(L.dureeEtape({ recette: r, index: 2, texte: 'x 5 min' })).toBe(900);
    expect(L.dureeEtape({ recette: r, index: 1, texte: 'x' })).toBe(300);
    expect(L.dureeEtape({ recette: r, index: 1, texteFr: 'Saisir de chaque côté' })).toBe(600);
    expect(L.dureeEtape({ recette: r, index: 0, texteFr: 'Cuire 8 min', texte: 'Cook 9 min' })).toBe(480);
    expect(L.dureeEtape({ recette: r, index: 0, texte: 'Cook 9 min' })).toBe(540);
    expect(L.dureeEtape({ recette: {}, index: 0, texte: 'Mariner 12 heures' })).toBe(0);
    expect(L.dureeEtape({ recette: {}, index: 0, texte: 'Cuire 30 secondes' })).toBe(0);
    expect(L.dureeEtape({})).toBe(0);
    expect(L.dureeEtape()).toBe(0);
    expect(L.idMinuteurEtape(3)).toBe('etape3');
  });
});

describe('ligne Pourquoi', () => {
  const raisons = [
    { type: 'frigo', label: 'utilise vos tomates' },
    { type: 'aime', label: 'vous avez aimé' },
    { type: 'saison', label: 'de saison' },
  ];
  test('au plus 2 raisons, séparées par un point', () => {
    expect(L.ligneRaisons(raisons, { prefixe: 'Pourquoi :' })).toBe(
      'Pourquoi : utilise vos tomates · vous avez aimé'
    );
  });
  test('types exclus, doublons, raisons invalides, traduction', () => {
    expect(L.ligneRaisons(raisons, { exclure: ['frigo'], prefixe: 'P :' })).toBe('P : vous avez aimé · de saison');
    expect(L.libellesRaisons([null, 'x', { type: 'a', label: ' A ' }, { type: 'b', label: 'a' }])).toEqual(['A']);
    expect(L.libellesRaisons(raisons, { traduire: (r) => r.type.toUpperCase(), max: 3 })).toEqual([
      'FRIGO',
      'AIME',
      'SAISON',
    ]);
    expect(
      L.libellesRaisons([{ type: 'x', label: 'repli' }], {
        traduire: () => {
          throw new Error('x');
        },
      })
    ).toEqual(['repli']);
    expect(L.ligneRaisons([])).toBe('');
    expect(L.ligneRaisons(undefined)).toBe('');
  });
});

describe('duel A ou B : au plus une fois par jour', () => {
  test('une fois par jour', () => {
    const now = jour(2026, 12, 13);
    expect(L.duelAujourdhui(null, now)).toBe(true);
    const e = L.apresDuel(null, 'choisi', now);
    expect(L.duelAujourdhui(e, now)).toBe(false);
    expect(L.duelAujourdhui(e, jour(2026, 12, 14))).toBe(true);
  });
  test('fermé 3 jours de suite : pause d une semaine ; un choix remet le compteur à zéro', () => {
    let e = null;
    e = L.apresDuel(e, 'ignore', jour(2026, 12, 1));
    e = L.apresDuel(e, 'ignore', jour(2026, 12, 2));
    expect(e.refusSuite).toBe(2);
    e = L.apresDuel(e, 'ignore', jour(2026, 12, 3));
    expect(e.pauseJusque).toBe('2026-12-10');
    expect(L.duelAujourdhui(e, jour(2026, 12, 6))).toBe(false);
    expect(L.duelAujourdhui(e, jour(2026, 12, 10))).toBe(true);
    e = L.apresDuel(e, 'choisi', jour(2026, 12, 10));
    expect(e).toEqual({ jour: '2026-12-10', refusSuite: 0, pauseJusque: null });
  });
  test('état abîmé ou ancien : valeurs par défaut', () => {
    expect(L.nettoyerEtatDuel({ jour: 'hier', refusSuite: 'x', pauseJusque: 3 })).toEqual({
      jour: null,
      refusSuite: 0,
      pauseJusque: null,
    });
    expect(L.idDuel('a')).toBe('a');
    expect(L.idDuel({ id: 'b' })).toBe('b');
    expect(L.idDuel({})).toBe(null);
  });
});

describe('note privée', () => {
  const now = jour(2026, 12, 13);
  test('proposée après avoir cuisiné, une fois', () => {
    const cuit = { count: 1, last: now - 3600000 };
    expect(L.doitDemanderNote('r', cuit, {}, now)).toBe(true);
    expect(L.doitDemanderNote('r', cuit, { r: { at: now - 60000 } }, now)).toBe(false);
    // recuisinée depuis la dernière note : redemandée
    expect(L.doitDemanderNote('r', cuit, { r: { at: now - 5 * 3600000 } }, now)).toBe(true);
    // notée (ou écartée) à la fin du mode cuisine, juste avant « Terminé » : pas redemandée sur la fiche
    expect(L.doitDemanderNote('r', cuit, { r: { at: cuit.last - 10 * 60000 } }, now)).toBe(false);
    // trop ancien
    expect(L.doitDemanderNote('r', { last: now - 8 * 86400000 }, {}, now)).toBe(false);
    expect(L.doitDemanderNote('r', null, {}, now)).toBe(false);
    expect(L.doitDemanderNote('', cuit, {}, now)).toBe(false);
  });
  test('note lue dans l état du moteur, plusieurs formes', () => {
    expect(L.noteDepuisGouts({ notes: { a: 'aime' } }, 'a')).toBe('aime');
    // forme du moteur (lib/menus/goutsModele.js) : n = note du foyer, p = notes par personne
    expect(L.noteDepuisGouts({ notes: { a: { n: 'bof', u: 1, p: { x: { n: 'aime', u: 1 } } } } }, 'a')).toBe('bof');
    expect(L.noteDepuisGouts({ notes: { a: { u: 1, p: { x: { n: 'aime', u: 1 } } } } }, 'a')).toBe(null);
    expect(L.noteDepuisGouts({ notes: { a: { note: 'bof' } } }, 'a')).toBe('bof');
    expect(L.noteDepuisGouts({ recettes: { a: { note: 'pasAime' } } }, 'a')).toBe('pasAime');
    expect(L.noteDepuisGouts({ notes: { a: 'super' } }, 'a')).toBe(null);
    expect(L.noteDepuisGouts(null, 'a')).toBe(null);
  });
  test('vues relues : entrées invalides retirées', () => {
    expect(L.nettoyerVuesNote({ a: { at: 5, note: 'aime' }, b: { at: 'x' }, c: 3, d: { at: 2, note: 'z' } })).toEqual({
      a: { at: 5, note: 'aime' },
      d: { at: 2 },
    });
  });
});

describe('anti-gaspi', () => {
  const now = jour(2026, 12, 13, 9);
  test('produits du frigo à utiliser dans les 2 jours, triés', () => {
    const p = { yaourt: '2026-12-14', courgette: '2026-12-13', lait: '2026-12-20', pain: '2026-12-12', oeuf: '2026-12-15' };
    expect(L.aUtiliserVite(p, ['yaourt', 'courgette', 'lait', 'pain', 'oeuf|frais'], now)).toEqual([
      { key: 'courgette', date: '2026-12-13', dans: 0 },
      { key: 'yaourt', date: '2026-12-14', dans: 1 },
      { key: 'oeuf', date: '2026-12-15', dans: 2 },
    ]);
    // plus dans le frigo : ignoré
    expect(L.aUtiliserVite(p, ['lait'], now)).toEqual([]);
    expect(L.aUtiliserVite(p, [], now)).toEqual([]);
    expect(L.aUtiliserVite(null, null, now)).toEqual([]);
  });
  test('dates relues : invalides et trop vieilles retirées', () => {
    expect(
      L.nettoyerPeremptions({ a: '2026-12-14', b: '2026-02-31', c: 'demain', d: '2026-11-01', '': '2026-12-14' }, now)
    ).toEqual({ a: '2026-12-14' });
  });
  test('rappel la veille à 18 h, un par date, seulement à venir', () => {
    const p = { yaourt: '2026-12-14', creme: '2026-12-14', courgette: '2026-12-13', lait: '2026-12-16' };
    const r = L.rappelsAntiGaspi(p, ['yaourt', 'creme', 'courgette', 'lait'], now);
    expect(r.map((x) => [x.date, x.keys])).toEqual([
      ['2026-12-14', ['creme', 'yaourt']],
      ['2026-12-16', ['lait']],
    ]);
    expect(r[0].at).toBe(new Date(2026, 11, 13, 18, 0, 0).getTime());
    // après 18 h la veille : plus de rappel pour demain
    expect(L.rappelsAntiGaspi(p, ['yaourt'], jour(2026, 12, 13, 19))).toEqual([]);
  });
  test('dates locales', () => {
    expect(L.jourISO(jour(2026, 1, 5))).toBe('2026-01-05');
    expect(L.ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
    expect(L.ajouterJours('x', 1)).toBe(null);
    expect(L.joursEntre('2026-12-13', '2026-12-15')).toBe(2);
  });
});

describe('feuille Remplacer : favoris et déjà cuisinés appréciés', () => {
  test('favoris récents d abord, pas aimés retirés, appréciés classés, sans doublon ni exclus', () => {
    const notes = { b: 'pasAime', d: 'aime', e: 'bof' };
    const l = L.listesRemplacement({
      favoris: ['a', 'b', 'c', 'x'],
      cuits: { a: { count: 3 }, d: { count: 1, last: 1 }, e: { count: 5 }, f: { count: 4, last: 2 }, g: { count: 4, last: 9 }, cur: { count: 9 } },
      noteDe: (id) => notes[id] || null,
      exclus: ['cur'],
      existe: (id) => id !== 'x',
    });
    expect(l.favoris).toEqual(['c', 'a']);
    expect(l.apprecies).toEqual(['d', 'g', 'f']);
  });
  test('données absentes ou abîmées : listes vides', () => {
    expect(L.listesRemplacement()).toEqual({ favoris: [], apprecies: [] });
    expect(L.listesRemplacement({ favoris: 'a', cuits: [1], noteDe: () => { throw new Error('x'); } })).toEqual({
      favoris: [],
      apprecies: [],
    });
  });
});

describe('adaptateur du moteur de goûts', () => {
  const api = require('../components/menus/gouts/api');
  afterEach(() => api._moteurPourTests(null));

  test('vrai moteur branché : valeurs sûres, jamais d erreur', async () => {
    const g = await api.lireGouts();
    expect(g && typeof g === 'object' && g.refus && typeof g.refus === 'object').toBe(true);
    await expect(api.raisonsRepas(null, {})).resolves.toEqual([]);
    await expect(api.duelSuivant({ recettes: [] })).resolves.toBe(null);
    await expect(api.listeRefusDefinitifs()).resolves.toEqual([]);
    await expect(api.passerDuel('a', 'a')).resolves.toBe(false);
  });

  test('fonction absente du moteur : valeur de repli', async () => {
    api._moteurPourTests({});
    await expect(api.noterRecette('a', 'aime')).resolves.toBe(false);
    await expect(api.passerDuel('a', 'b')).resolves.toBe(false);
    await expect(api.listeRefusDefinitifs()).resolves.toEqual([]);
  });

  test('moteur en erreur ou incomplet : valeurs de repli', async () => {
    api._moteurPourTests({
      raisonsRepas: () => {
        throw new Error('x');
      },
      lireGouts: () => Promise.reject(new Error('y')),
      duelSuivant: () => 'pas un objet',
    });
    await expect(api.raisonsRepas({ id: 'a' })).resolves.toEqual([]);
    await expect(api.lireGouts()).resolves.toEqual({});
    await expect(api.duelSuivant()).resolves.toBe(null);
    await expect(api.listeRefusDefinitifs()).resolves.toEqual([]);
  });

  test('arguments transmis au moteur, entrées invalides refusées', async () => {
    const appels = [];
    api._moteurPourTests({
      noterRecette: (...a) => appels.push(['noter', ...a]),
      refuserRecette: (...a) => appels.push(['refuser', ...a]),
      enregistrerDuel: (...a) => appels.push(['duel', ...a]),
    });
    await api.noterRecette('r', 'aime');
    await api.noterRecette('r', 'bof', 'p1');
    await api.noterRecette('r', 'super');
    await api.refuserRecette('r', { definitif: 1 });
    await api.enregistrerDuel('a', 'a');
    await api.enregistrerDuel('a', 'b');
    expect(appels).toEqual([
      ['noter', 'r', 'aime'],
      ['noter', 'r', 'bof', 'p1'],
      ['refuser', 'r', { definitif: true }],
      ['duel', 'a', 'b'],
    ]);
  });

  test('formes du vrai moteur (réponses synchrones, recettes entières, raisons avec clé)', async () => {
    api._moteurPourTests({
      lireGouts: () => ({ notes: { r: { n: 'aime', u: 1 } }, refus: {} }),
      listeRefusDefinitifs: () => [{ id: 'x', u: 2 }],
      duelSuivant: () => ({ a: { id: 'a', course: 'plat' }, b: { id: 'b', course: 'plat' } }),
      raisonsRepas: () => [{ type: 'rapide', key: 'menus.raisons.rapide', label: 'Prêt en {{count}} min', count: 15 }],
    });
    const g = await api.lireGouts();
    expect(L.noteDepuisGouts(g, 'r')).toBe('aime');
    await expect(api.listeRefusDefinitifs()).resolves.toEqual([{ id: 'x', u: 2 }]);
    const d = await api.duelSuivant({});
    expect([L.idDuel(d.a), L.idDuel(d.b)]).toEqual(['a', 'b']);
    const rs = await api.raisonsRepas({ id: 'r' }, {});
    const ligne = L.ligneRaisons(rs, {
      traduire: (r) => r.label.replace('{{count}}', String(r.count)),
      prefixe: 'Pourquoi :',
    });
    expect(ligne).toBe('Pourquoi : Prêt en 15 min');
  });
});

describe('carte « Par portion » et minuteurs de la fiche', () => {
  test('seules les valeurs connues et positives', () => {
    expect(L.resumePortion({ kcal: 512.4, proteines: 31.6, prix: 2.456 })).toEqual([
      { cle: 'kcal', valeur: 512 },
      { cle: 'proteines', valeur: 32 },
      { cle: 'prix', valeur: 2.46 },
    ]);
    expect(L.resumePortion({ kcal: 0, proteines: 'x', prix: 1.2 })).toEqual([{ cle: 'prix', valeur: 1.2 }]);
    expect(L.resumePortion()).toEqual([]);
    expect(L.resumePortion({ kcal: -5, prix: NaN })).toEqual([]);
  });
  test('une durée par étape, texte français prioritaire, jamais d erreur', () => {
    const r = { stepTimers: { 2: 300 } };
    expect(
      L.dureesEtapes(r, ['Couper les oignons.', 'Simmer 20 minutes.', 'Servir.'], ['Couper.', 'Mijoter 25 min.'])
    ).toEqual([0, 1500, 300]);
    expect(L.dureesEtapes(null, ['Cuire 10 min'], null)).toEqual([600]);
    expect(L.dureesEtapes(r, null, null)).toEqual([]);
  });
});
