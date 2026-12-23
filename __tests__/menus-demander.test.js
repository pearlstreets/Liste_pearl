// Barres « Demander » : moteur local (phrases -> intentions, réponses Muscu).
import fr from '../locales/fr.json';
import {
  comprendre,
  construireLexique,
  repondreMuscu,
  seanceCourte,
  materielDe,
  aEviter,
  remplacantsDe,
  exercicesPour,
  ZONES_DOULEUR,
} from '../lib/menus/demander';
import { exerciseById, EXERCISES } from '../lib/menus/muscuExercises';
import { cleanProgram, swapInProgram } from '../lib/menus/muscuTraining';
import { lireCommande } from '../lib/menus/muscuCommandes';

const lire = (k) =>
  k.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), fr.menus);
const t = (k) => {
  const v = lire(k);
  return typeof v === 'string' ? v : `menus.${k}`;
};
const lexique = construireLexique(t);
const ING = [
  { key: 'poulet', name: 'Poulet' },
  { key: 'courgette', name: 'Courgette' },
  { key: 'riz', name: 'Riz' },
  { key: 'pomme-de-terre', name: 'Pomme de terre' },
];
const R = (phrase, extra = {}) =>
  comprendre(phrase, {
    domaine: 'recettes',
    lexique,
    ingredients: ING,
    mois: 5,
    aujourdhui: 2,
    ...extra,
  });
const M = (phrase, extra = {}) => comprendre(phrase, { domaine: 'muscu', lexique, ...extra });

describe('lexique', () => {
  test('lit les libellés traduits et ne plante pas sans traduction', () => {
    expect(lexique.tags.vegetarien).toEqual(['Végétarien']);
    expect(lexique.jours[3]).toEqual(['Jeudi']);
    expect(construireLexique(null).tags.leger).toEqual([]);
    expect(() =>
      construireLexique(() => {
        throw new Error('x');
      })
    ).not.toThrow();
  });
});

describe('recettes : comprendre', () => {
  test('phrase vide ou invalide', () => {
    expect(R('').vide).toBe(true);
    expect(R('   ').vide).toBe(true);
    expect(R(null).vide).toBe(true);
    expect(R(42).vide).toBe(true);
  });

  test('filtres : léger, rapide, végétarien', () => {
    const i = R('un dîner léger et rapide végétarien');
    expect(i.mode).toBe('chercher');
    expect(i.filtres.tags).toEqual(expect.arrayContaining(['vegetarien', 'leger']));
    expect(i.filtres.maxTimeMin).toBe(20);
    expect(i.cible.moment).toBe('soir');
  });

  test('durée en minutes', () => {
    expect(R('recettes en 15 minutes').filtres.maxTimeMin).toBe(15);
    expect(R('moins de 30 min').filtres.maxTimeMin).toBe(30);
    expect(R('une heure').filtres.maxTimeMin).toBe(60);
    expect(R('demi-heure').filtres.maxTimeMin).toBe(30);
  });

  test('sans gluten, protéines, économique, saison', () => {
    const i = R('plat sans gluten riche en protéines pas cher de saison');
    expect(i.filtres.tags).toEqual(expect.arrayContaining(['sans-gluten', 'economique']));
    expect(i.filtres.minProtein).toBe(25);
    expect(i.filtres.month).toBe(5);
  });

  test('avec ce que j’ai : mode frigo', () => {
    const i = R("recettes avec ce que j'ai");
    expect(i.mode).toBe('frigo');
    expect(i.avecFrigo).toBe(true);
    expect(i.compris).toBe(true);
  });

  test('ingrédients cités avec « j’ai » : frigo sur ces ingrédients', () => {
    const i = R("j'ai du poulet et des courgettes");
    expect(i.mode).toBe('frigo');
    expect(i.ingredients.sort()).toEqual(['courgette', 'poulet']);
    expect(i.avecFrigo).toBe(false);
  });

  test('ingrédient cité sans « j’ai » : mots-clés de recherche', () => {
    const i = R('recettes avec du poulet');
    expect(i.mode).toBe('chercher');
    expect(i.motsCles).toContain('poulet');
  });

  test('remplacer le dîner de jeudi par plus léger', () => {
    const i = R('remplace le dîner de jeudi par plus léger');
    expect(i.mode).toBe('remplacer');
    expect(i.cible).toEqual({ jour: 3, moment: 'soir' });
    expect(i.filtres.tags).toContain('leger');
    expect(i.filtres.course).toBe('plat');
  });

  test('ajouter 2 petits-déjeuners aux fruits', () => {
    const i = R('ajoute 2 petits-déjeuners aux fruits');
    expect(i.mode).toBe('ajouter');
    expect(i.quantite).toBe(2);
    expect(i.cible.moment).toBe('matin');
    expect(i.filtres.group).toBe('petit-dejeuner');
    expect(i.motsCles).toContain('fruit');
  });

  test('ajouter sans nombre : une seule recette ; nombre en lettres', () => {
    expect(R('ajoute un dîner végétarien').quantite).toBe(1);
    expect(R('ajoute trois déjeuners rapides').quantite).toBe(3);
  });

  test('ce soir et demain', () => {
    expect(R('remplace ce soir par une soupe').cible).toEqual({ jour: 2, moment: 'soir' });
    expect(R('remplace demain midi par une salade').cible).toEqual({ jour: 3, moment: 'midi' });
    expect(R('remplace ce soir par une soupe').filtres.group).toBe('soupes');
  });

  test('anglais', () => {
    const i = R('replace thursday dinner with something light');
    expect(i.mode).toBe('remplacer');
    expect(i.cible).toEqual({ jour: 3, moment: 'soir' });
    expect(i.filtres.tags).toContain('leger');
  });

  test('cuisine du monde et groupe', () => {
    expect(R('une salade italienne').filtres).toEqual(
      expect.objectContaining({ cuisine: 'italie', group: 'salades' })
    );
  });

  test('question ouverte', () => {
    expect(R('pourquoi mon repas est si cher ?').ouverte).toBe(true);
    expect(R('que puis-je cuisiner pour impressionner mes beaux-parents ce week-end').ouverte).toBe(
      true
    );
    expect(R('poulet').ouverte).toBe(false);
    expect(R('dîner léger').ouverte).toBe(false);
  });

  test('ne lève jamais', () => {
    for (const p of [undefined, {}, [], 'x'.repeat(5000), '%%%', '😀😀']) {
      expect(() => R(p)).not.toThrow();
    }
    expect(() => comprendre('a', {})).not.toThrow();
    expect(() => comprendre('a')).not.toThrow();
  });
});

describe('muscu : comprendre', () => {
  test('épaules sans matériel, séance de 20 minutes', () => {
    const i = M('épaules sans matériel, séance de 20 min');
    expect(i.muscles).toEqual(['epaules']);
    expect(i.sansMateriel).toBe(true);
    expect(i.minutes).toBe(20);
    expect(i.mode).toBe('seance');
    expect(i.zone).toBe(null);
  });

  test('synonymes : pecs, fessiers, bras, abdos', () => {
    expect(M('pecs').muscles).toEqual(['pectoraux']);
    expect(M('fessiers').muscles).toEqual(['fessiers']);
    expect(M('mes bras').muscles).toEqual(expect.arrayContaining(['biceps', 'triceps']));
    expect(M('abdos à la maison').lieu).toBe('maison');
    expect(M('haut du corps').muscles).toEqual(
      expect.arrayContaining(['pectoraux', 'dos', 'epaules'])
    );
  });

  test('matériel : haltères, barre de traction, élastique', () => {
    expect(M('dos avec haltères').equip).toContain('halteres');
    const i = M('dos avec barre de traction');
    expect(i.traction).toBe(true);
    expect(i.equip).not.toContain('barre');
    expect(M('jambes avec élastique').equip).toContain('elastique');
  });

  test('douleur : genou et remplacer les squats', () => {
    const i = M("j'ai mal au genou, remplace les squats");
    expect(i.mode).toBe('remplacer');
    expect(i.zone).toBe('genou');
    expect(i.cibles).toEqual(expect.arrayContaining(['squat', 'squat-bulgare']));
  });

  test('mal à l’épaule : la zone ne devient pas un muscle visé', () => {
    const i = M("j'ai mal à l'épaule, séance pectoraux");
    expect(i.zone).toBe('epaule');
    expect(i.muscles).toEqual(['pectoraux']);
  });

  test('mal au dos', () => {
    const i = M('mal au dos, remplace le soulevé de terre');
    expect(i.zone).toBe('dos');
    expect(i.muscles).toEqual([]);
    expect(i.cibles).toEqual(expect.arrayContaining(['souleve-de-terre']));
  });

  test('anglais', () => {
    const i = M('shoulders no equipment 20 minutes');
    expect(i.muscles).toEqual(['epaules']);
    expect(i.sansMateriel).toBe(true);
    expect(i.minutes).toBe(20);
  });

  test('lister par défaut, ajouter', () => {
    expect(M('exercices pour les pecs').mode).toBe('lister');
    expect(M('ajoute des pompes').mode).toBe('ajouter');
  });
});

const owned = materielDe({}, undefined);
describe('muscu : exercices et séances', () => {
  test('exercices pour un muscle, sans matériel = poids du corps seulement', () => {
    const i = M('épaules sans matériel');
    const l = exercicesPour(i, { owned: materielDe(i, owned) });
    expect(l.length).toBeGreaterThan(0);
    for (const ex of l) {
      expect(ex.equip).toBe('poids-corps');
      expect(ex.needs || []).toEqual([]);
    }
    expect(l.map((x) => x.id)).toContain('pompes-pike');
  });

  test('matériel de la maison par défaut respecté', () => {
    const maison = new Set(['poids-corps', 'halteres']);
    const l = exercicesPour(M('dos'), { owned: maison });
    for (const ex of l) expect(maison.has(ex.equip)).toBe(true);
  });

  test('séance courte : durée raisonnable, exercices faisables, variés', () => {
    const i = M('séance de 20 minutes');
    const s = seanceCourte(i, { owned: materielDe(i, owned) });
    expect(s.length).toBeGreaterThanOrEqual(2);
    expect(s.length).toBeLessThanOrEqual(4);
    const muscles = new Set(s.map((x) => exerciseById(x.exerciceId).muscle));
    expect(muscles.size).toBeGreaterThan(1);
    for (const x of s) {
      expect(exerciseById(x.exerciceId)).toBeTruthy();
      expect(x.series).toBe(3);
      expect(x.reps).toBeGreaterThan(0);
    }
    expect(seanceCourte(M('séance de 60 minutes'), { owned }).length).toBeGreaterThan(s.length);
  });

  test('séance sur un muscle ciblé', () => {
    const i = M('épaules sans matériel, séance de 20 min');
    const s = seanceCourte(i, { owned: materielDe(i) });
    expect(s.length).toBeGreaterThanOrEqual(2);
    for (const x of s) expect(exerciseById(x.exerciceId).equip).toBe('poids-corps');
  });

  test('séance : zone douloureuse évitée', () => {
    const evite = aEviter('genou');
    const s = seanceCourte(M('séance 45 minutes'), { owned, evite });
    for (const x of s) expect(evite.has(x.exerciceId)).toBe(false);
  });

  test('toutes les zones nomment des exercices qui existent', () => {
    for (const [zone, ids] of Object.entries(ZONES_DOULEUR))
      for (const id of ids) expect([zone, id, !!exerciseById(id)]).toEqual([zone, id, true]);
  });

  test('remplaçants : jamais dans la zone, jamais l’exercice lui-même', () => {
    const evite = aEviter('genou');
    const r = remplacantsDe('squat', { owned, evite });
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) {
      expect(x.id).not.toBe('squat');
      expect(evite.has(x.id)).toBe(false);
    }
  });
});

const programme = cleanProgram({
  place: 'salle',
  level: 'debutant',
  days: [
    {
      id: 'j1',
      split: 'full',
      name: 'A',
      exercises: [
        { exId: 'squat', sets: 4, repsMin: 6, repsMax: 10, rest: 120 },
        { exId: 'developpe-couche', sets: 3, repsMin: 8, repsMax: 12, rest: 90 },
      ],
    },
    {
      id: 'j2',
      split: 'full',
      name: 'B',
      exercises: [{ exId: 'squat-bulgare', sets: 3, repsMin: 8, repsMax: 12, rest: 90 }],
    },
  ],
});

describe('muscu : réponses', () => {
  test('mal au genou : remplace les squats du programme par des variantes sûres', () => {
    const i = M("j'ai mal au genou, remplace les squats");
    const r = repondreMuscu(i, { owned, programme });
    expect(r.avertir).toBe(true);
    expect(r.actions.length).toBeGreaterThanOrEqual(2);
    for (const a of r.actions) {
      expect(a.type).toBe('remplacer_exercice');
      expect(['squat', 'squat-bulgare']).toContain(a.ancienId);
      expect(aEviter('genou').has(a.nouveauId)).toBe(false);
      expect(exerciseById(a.nouveauId)).toBeTruthy();
    }
    // les deux remplacements ne choisissent pas le même exercice par défaut
    const nouveaux = r.actions.map((a) => a.nouveauId);
    expect(new Set(nouveaux).size).toBe(nouveaux.length);
  });

  test('mal au genou sans exercice cité : tout le programme exposé est visé', () => {
    const i = M("j'ai mal au genou, remplace ce qui charge le genou");
    const r = repondreMuscu(i, { owned, programme });
    expect(r.actions.map((a) => a.ancienId).sort()).toEqual(['squat', 'squat-bulgare']);
  });

  test('sans programme : variantes à voir seulement, jamais d’erreur', () => {
    const r = repondreMuscu(M('remplace les squats'), { owned, programme: null });
    expect(r.actions.length).toBeGreaterThan(0);
    expect(r.actions.every((a) => a.type === 'voir_exercice')).toBe(true);
    const v = repondreMuscu(M('remplace ce qui charge le genou mal au genou'), {
      owned,
      programme: null,
    });
    expect(v.vide).toBe(true);
    expect(v.cle).toBe('rep.sansProgramme');
  });

  test('exercice absent du programme : variantes à voir', () => {
    const r = repondreMuscu(M('remplace les pompes'), { owned, programme });
    expect(r.actions.every((a) => a.type === 'voir_exercice')).toBe(true);
  });

  test('séance et liste', () => {
    const s = repondreMuscu(M('séance de 20 minutes sans matériel'), { owned, programme });
    expect(s.actions[0].type).toBe('seance');
    expect(s.actions[0].exercices.length).toBeGreaterThan(1);
    const l = repondreMuscu(M('exercices pour les pecs'), { owned, programme });
    expect(l.actions.every((a) => a.type === 'voir_exercice')).toBe(true);
    expect(l.actions.length).toBeLessThanOrEqual(8);
  });

  test('ajouter : jour à choisir (null)', () => {
    const r = repondreMuscu(M('ajoute des pompes'), { owned, programme });
    expect(r.actions[0]).toEqual(expect.objectContaining({ type: 'ajouter_exercice', jour: null }));
  });

  test('lieu maison : matériel des lieux fourni', () => {
    const lieux = { maison: new Set(['poids-corps']), salle: owned };
    const r = repondreMuscu(M('dos à la maison'), { owned, lieux, programme });
    for (const a of r.actions) expect(exerciseById(a.exerciceId).equip).toBe('poids-corps');
  });

  test('chaque exercice de la bibliothèque a un nom dans le lexique français', () => {
    const manquants = EXERCISES.filter((e) => !(lexique.exos[e.id] || []).length).map((e) => e.id);
    expect(manquants).toEqual([]);
  });

  test('swapInProgram reste utilisable avec la sortie', () => {
    const p = swapInProgram(programme, 'j1', 0, 'pont-fessier');
    expect(p.days[0].exercises[0].exId).toBe('pont-fessier');
  });
});

describe('yoga', () => {
  const muscle = (id) => exerciseById(id).muscle;
  const yogas = EXERCISES.filter((e) => e.muscle === 'yoga').map((e) => e.id);
  test('« yoga » liste seulement des postures', () => {
    const r = repondreMuscu(M('yoga'), {});
    expect(r.actions.length).toBeGreaterThan(3);
    r.actions.forEach((a) => expect(muscle(a.exerciceId)).toBe('yoga'));
  });
  test('« séance de yoga pour le dos » reste une séance de yoga', () => {
    const [a] = repondreMuscu(M('séance de yoga pour le dos'), {}).actions;
    a.exercices.forEach((x) => expect(muscle(x.exerciceId)).toBe('yoga'));
  });
  test('une séance de yoga ne mélange rien et ne change pas la durée de la fiche', () => {
    const [a] = repondreMuscu(M('séance de yoga de 20 min'), {}).actions;
    expect(a.type).toBe('seance');
    expect(a.exercices.length).toBeGreaterThan(3);
    a.exercices.forEach((x) => {
      expect(muscle(x.exerciceId)).toBe('yoga');
      expect(x).toMatchObject({ series: 2, reps: 30 });
    });
    expect(lireCommande('séance de yoga de 20 min')).toBeNull();
    expect(lireCommande('séance de 45 min')).toEqual({ type: 'duree', min: 45 });
  });
  test('jamais proposé sans être demandé', () => {
    for (const p of ['sans matériel', 'séance de 30 min', 'fentes', 'exercices à la maison', 'abdos']) {
      const i = M(p);
      const ids = [
        ...exercicesPour(i, { limite: 200 }).map((x) => x.id),
        ...seanceCourte(i).map((x) => x.exerciceId),
      ];
      expect(ids.filter((id) => yogas.includes(id))).toEqual([]);
    }
  });
  test('« dips sur une chaise » vise les dips, « posture du guerrier » la posture', () => {
    expect(M('dips sur une chaise').cibles).not.toContain('yoga-chaise');
    expect(M('posture du guerrier').cibles).toEqual(['yoga-guerrier']);
  });
  test('une posture se remplace par une posture, un exercice jamais', () => {
    const r = remplacantsDe('yoga-cobra');
    expect(r).toHaveLength(yogas.length - 1);
    r.forEach((x) => expect(x.muscle).toBe('yoga'));
    remplacantsDe('squat').forEach((x) => expect(x.muscle).not.toBe('yoga'));
  });
  test('douleur : les postures qui appuient sur la zone sont écartées', () => {
    const i = M('yoga mal au poignet');
    const ids = exercicesPour(i, { evite: aEviter(i.zone), limite: 20 }).map((x) => x.id);
    expect(ids).toContain('yoga-arbre');
    expect(ids).not.toContain('yoga-cobra');
  });
});
