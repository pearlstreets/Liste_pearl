import {
  LIEUX,
  COUT_LIEU,
  WANT_ITEMS,
  cleanSport,
  lieuAffiche,
  choisirLieu,
  tempsParSemaine,
  heuresMinutes,
  delaiProgres,
  materielPossede,
  materielManquant,
  motsCles,
  normaliser,
  aplatirCatalogue,
  meilleurProduit,
  basculerMuscle,
  musclesDe,
  ZONES,
  MAX_FOCUS_CORPS,
} from '../lib/menus/sport';
import { buildProgram, estimateMinutes, focusPerDay } from '../lib/menus/muscuTraining';
import { EXERCISES, MUSCLES, exercisesFor, exerciseById } from '../lib/menus/muscuExercises';
import { FOCUS, cleanMuscu } from '../lib/menus/muscu';
import { RECOVERY_H } from '../lib/menus/muscuSetup';

const NOUVEAUX = ['avant-bras', 'trapezes', 'lombaires', 'adducteurs', 'obliques'];

describe('sport : lieu, coût, temps, délai', () => {
  test('lieux et coût', () => {
    expect(LIEUX).toEqual(['salle', 'maison', 'exterieur', 'mixte']);
    expect(COUT_LIEU.salle).toBe('payant');
    expect(COUT_LIEU.maison).toBe('gratuit');
    expect(COUT_LIEU.exterieur).toBe('gratuit');
  });

  test('préférences tolérantes', () => {
    expect(cleanSport(null)).toEqual({ lieu: null, souhaite: [] });
    expect(cleanSport('x')).toEqual({ lieu: null, souhaite: [] });
    expect(cleanSport({ lieu: 'lune', souhaite: ['corde', 'corde', 'fusee', 3] })).toEqual({
      lieu: null,
      souhaite: ['corde'],
    });
    expect(cleanSport({ lieu: 'exterieur' }).lieu).toBe('exterieur');
  });

  test("l'extérieur est rangé en « maison » dans la fiche", () => {
    expect(choisirLieu('exterieur')).toEqual({ place: 'maison', lieu: 'exterieur' });
    expect(choisirLieu('salle')).toEqual({ place: 'salle', lieu: null });
    expect(choisirLieu('???')).toEqual({ place: 'salle', lieu: null });
    expect(lieuAffiche('maison', { lieu: 'exterieur' })).toBe('exterieur');
    expect(lieuAffiche('salle', { lieu: 'exterieur' })).toBe('salle');
    expect(lieuAffiche('maison', null)).toBe('maison');
    // La fiche garde ses lieux connus : 'exterieur' n'y entre jamais.
    expect(cleanMuscu({ place: choisirLieu('exterieur').place }).place).toBe('maison');
  });

  test('temps par semaine = séances x durée estimée', () => {
    const r = tempsParSemaine({ days: 4, place: 'salle', trainMin: 60 });
    const p = buildProgram({ days: 4, place: 'salle', trainMin: 60 });
    const total = p.days.reduce((a, d) => a + estimateMinutes(d), 0);
    expect(r.seances).toBe(4);
    expect(r.total).toBe(total);
    expect(r.parSeance).toBeLessThanOrEqual(60);
    expect(tempsParSemaine({ days: 'x' }).seances).toBe(3);
    expect(heuresMinutes(245)).toEqual({ h: 4, min: 5 });
    expect(heuresMinutes(-3)).toEqual({ h: 0, min: 0 });
  });

  test('délai prudent selon niveau et objectif', () => {
    expect(delaiProgres({ level: 'debutant', goal: 'masse' })).toEqual({
      force: [3, 4],
      visible: [6, 8],
    });
    expect(delaiProgres({ level: 'avance', goal: 'masse' }).visible[0]).toBeGreaterThan(8);
    expect(delaiProgres({ level: 'debutant', goal: 'recompo' }).visible).toEqual([8, 10]);
    expect(delaiProgres({ goal: 'maintien' }).visible).toBeNull();
    expect(delaiProgres({ level: '??' }).force).toEqual([3, 4]);
  });
});

describe('sport : matériel souhaité et manquant', () => {
  test('possédé d’après l’inventaire', () => {
    const owned = materielPossede({
      items: ['tapis', 'traction'],
      halteres: 'fixes',
      fixes: [10],
      kettlebells: [],
    });
    expect([...owned].sort()).toEqual(['halteres', 'tapis', 'traction']);
    // Haltères fixes sans poids renseigné : non comptés, comme dans ownedAt.
    expect(materielPossede({ halteres: 'fixes', fixes: [] }).has('halteres')).toBe(false);
    expect(materielPossede(null).size).toBe(0);
  });

  test('manquant = souhaité ou utile, non possédé', () => {
    expect(materielManquant({ place: 'salle', home: null, souhaite: [] })).toEqual([]);
    expect(materielManquant({ place: 'salle', souhaite: ['corde'] })).toEqual(['corde']);
    expect(
      materielManquant({ place: 'maison', home: { items: ['tapis'] }, souhaite: ['kettlebell'] })
    ).toEqual(['traction', 'elastiques', 'kettlebell']);
    expect(WANT_ITEMS).toEqual(
      expect.arrayContaining(['corde', 'traction', 'halteres', 'elastiques', 'tapis', 'kettlebell'])
    );
  });

  test('mots-clés : langue puis français, sans accents', () => {
    expect(normaliser(' Haltères  Réglables ')).toBe('halteres reglables');
    const m = motsCles('corde', 'Jump rope, skipping rope, ab');
    expect(m[0]).toBe('jump rope');
    expect(m).toContain('corde a sauter');
    expect(m).not.toContain('ab');
  });

  test('catalogue mis à plat et produit le moins cher', () => {
    const shops = [
      {
        id: 7,
        name: 'Sport Plus',
        products: [
          { id: 1, name: 'Corde à sauter pro', price: 19.9 },
          { id: 2, name: 'Corde à sauter', price: 9.5 },
          { id: 3, name: 'Tapis de yoga', price: 0 },
          { id: 4, name: 'Corde à sauter enfant', price: 5, surPlaceSeul: true },
          { id: 5, name: 'Corde a sauter lestée', price: 7, options: { options: [{}, {}] } },
        ],
      },
    ];
    const bruts = [{ id: 9, productname: 'Corde à sauter vitesse', price: 8, company_id: 3 }];
    const produits = aplatirCatalogue(shops, bruts);
    expect(produits.find((p) => p.id === 9)).toMatchObject({ shopId: 3, price: 8 });
    const mots = motsCles('corde');
    const choix = (o) => (o.length === 1 ? o[0] : null);
    const best = meilleurProduit(produits, mots, choix);
    expect(best).toMatchObject({ id: 9, price: 8 });
    expect(meilleurProduit(produits, motsCles('kettlebell'))).toBeNull();
    expect(meilleurProduit(produits, motsCles('tapis'))).toBeNull(); // prix nul écarté
    expect(meilleurProduit(null, mots)).toBeNull();
  });
});

describe('nouveaux muscles et priorités', () => {
  test('muscles ajoutés partout, avec 2 à 3 exercices et une récupération', () => {
    NOUVEAUX.forEach((m) => {
      expect(MUSCLES).toContain(m);
      expect(FOCUS).toContain(m);
      const n = EXERCISES.filter((x) => x.muscle === m && !x.biblio).length;
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(3);
      expect(RECOVERY_H[m]).toBeGreaterThan(0);
    });
    expect(cleanMuscu({ focus: ['lombaires', 'obliques', 'xx'] }).focus).toEqual([
      'lombaires',
      'obliques',
    ]);
  });

  test('chaque nouveau muscle a un exercice à la salle et à la maison', () => {
    NOUVEAUX.forEach((m) => {
      expect(exercisesFor('salle').some((x) => x.muscle === m)).toBe(true);
      expect(exercisesFor('maison').some((x) => x.muscle === m)).toBe(true);
    });
  });

  test('une priorité est travaillée au moins deux fois par semaine quand le découpage le permet', () => {
    for (const days of [2, 3, 4, 5, 6]) {
      for (const m of NOUVEAUX) {
        const p = buildProgram({ days, place: 'salle', focus: [m] });
        const fois = p.days.filter((d) =>
          d.exercises.some((x) => exerciseById(x.exId).muscle === m)
        ).length;
        expect(fois).toBeGreaterThanOrEqual(2);
      }
    }
  });

  test('4 priorités réparties, 2 au plus par séance', () => {
    const f = ['biceps', 'avant-bras', 'trapezes', 'mollets'];
    const r = focusPerDay(['fullA', 'fullB', 'fullC'], f);
    r.forEach((x) => expect(x.length).toBeLessThanOrEqual(2));
    f.forEach((m) => expect(r.filter((x) => x.includes(m)).length).toBeGreaterThanOrEqual(1));
    // 2 priorités ou moins : comportement d'avant (toutes, dans l'ordre choisi).
    expect(focusPerDay(['haut', 'bas'], ['biceps', 'quadriceps'])).toEqual([
      ['biceps'],
      ['quadriceps'],
    ]);
    const p = buildProgram({ days: 3, focus: f, trainMin: 60 });
    expect(p.days).toHaveLength(3);
  });
});

describe('corps cliquable', () => {
  test('bascule et maximum de 4', () => {
    expect(MAX_FOCUS_CORPS).toBe(4);
    let f = [];
    ['dos', 'abdos', 'lombaires', 'trapezes', 'mollets'].forEach((m) => {
      f = basculerMuscle(f, m);
    });
    expect(f).toEqual(['dos', 'abdos', 'lombaires', 'trapezes']);
    expect(basculerMuscle(f, 'abdos')).toEqual(['dos', 'lombaires', 'trapezes']);
    expect(basculerMuscle(null, 'dos')).toEqual(['dos']);
  });

  test('toutes les zones sont des muscles connus, et tous les muscles sont touchables', () => {
    const tous = new Set([...musclesDe('face'), ...musclesDe('dos')]);
    [...ZONES.face, ...ZONES.dos].forEach(([m]) => expect(FOCUS).toContain(m));
    FOCUS.forEach((m) => expect(tous.has(m)).toBe(true));
  });
});
