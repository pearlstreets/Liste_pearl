// Étapes de cuisine découpées en actions courtes : exemples réels, repères, puis gardes sur tout le catalogue.
import { GESTES_ACTION, actionsDeRecette } from '../lib/menus/actions';
import { FORMES, coupesDeRecette } from '../lib/menus/coupes';
import { premierePhrase } from '../lib/menus/phrases';
import { getCatalog, getRecipes, getTexts } from '../lib/menus/recipes';
import FR from '../data/menus/i18n/fr.json';

const cle = (x) => (typeof x === 'string' ? x : x.key);
const lire = (frSteps, cles) =>
  actionsDeRecette({ frSteps, ingredients: cles.map((key) => ({ key })), nomFr: FR.ingredients });
const une = (texte, ...cles) => lire([texte], cles)[0];
/** Forme courte : « couper oignon:lamelles ail:hache ». */
const court = (l) =>
  l.map((a) =>
    [a.geste, ...a.lignes.map((x) => (a.geste === 'couper' ? `${x.key}:${x.forme}` : x.key))].join(
      ' '
    )
  );
const RECIPES = getRecipes();
const etapesDe = (id) => getTexts('fr').recipeSteps(id);
const reelle = (id, n) => {
  const r = RECIPES.find((x) => x.id === id);
  return actionsDeRecette({
    frSteps: etapesDe(id),
    ingredients: r.ingredients,
    nomFr: FR.ingredients,
  })[n];
};

describe('actionsDeRecette : étapes réelles', () => {
  test('gyros : couper, mélanger, laisser reposer 1 heure au frais', () => {
    const l = reelle('gyros-pita-tzatziki', 0);
    expect(court(l)).toEqual([
      'couper porc-echine:tranches oignon:rape ail:ecrase',
      'melanger porc-echine oignon ail origan paprika cumin citron huile-olive sel poivre',
      'repos',
    ]);
    expect(l[2].reperes).toEqual({
      min: 60,
      minMax: null,
      temp: null,
      feu: null,
      couvert: false,
      frais: true,
    });
    expect(l.map((a) => a.phrase)).toEqual([0, 0, 1]);
  });

  test('poule au pot halal : une seule coupe, dans la phrase où elle sert', () => {
    const l = court(reelle('poule-au-pot-halal', 0));
    expect(l.filter((x) => x.startsWith('couper'))).toEqual([
      'couper dinde-jambon:hache foie-volaille:hache ail:hache echalote:hache persil:hache',
    ]);
    expect(l[l.length - 1]).toBe('melanger pain-mie oeuf muscade sel poivre');
  });

  test('thon à la basquaise : tout se coupe, puis deux cuissons séparées', () => {
    expect(court(reelle('thon-a-la-basquaise', 0))).toEqual([
      'eplucher tomate',
      'couper poivron:lamelles oignon:lamelles ail:hache tomate:des',
    ]);
    const l = reelle('thon-a-la-basquaise', 1);
    expect(court(l)).toEqual([
      'cuire oignon poivron huile-olive',
      'ajouter ail tomate thym laurier piment-espelette sel',
      'cuire',
      'cuire riz',
    ]);
    expect(l.map((a) => a.reperes.min)).toEqual([10, null, 15, null]);
    expect(l.map((a) => a.reperes.couvert)).toEqual([false, false, true, false]);
  });

  test('fattouch et soupe aux gnocchi : une forme pour chaque aliment', () => {
    expect(court(reelle('fattouch-pita-grillee', 1))).toEqual([
      'couper tomate:quartiers concombre:rondelles radis:moitie salade:hache menthe:hache persil:hache',
    ]);
    expect(court(reelle('soupe-gnocchi-pesto-haricots-verts', 0))).toEqual([
      'couper oignon:lamelles courgette:des haricot-vert:morceaux tomate-cerise:moitie',
    ]);
  });
});

describe('actionsDeRecette : règles', () => {
  test('les participes se coupent en tête, et un aliment déjà coupé ne se recoupe pas', () => {
    const l = lire(
      [
        "Faire revenir l'oignon émincé dans l'huile 5 minutes, puis ajouter les tomates en dés.",
        "Ajouter l'oignon émincé et mélanger.",
      ],
      ['oignon', 'huile-olive', 'tomate']
    );
    expect(court(l[0])).toEqual([
      'couper oignon:lamelles tomate:des',
      'cuire oignon huile-olive',
      'ajouter tomate',
    ]);
    expect(court(l[1])).toEqual(['melanger oignon']);
    expect(l[0][0].lignes[0]).toEqual({
      key: 'oignon',
      forme: 'lamelles',
      taille: null,
      nouvelle: true,
      premiere: true,
    });
    expect(l[0][1].lignes[0]).toMatchObject({ key: 'oignon', nouvelle: false, premiere: false });
  });

  test('ce qui se coupe une fois cuit reste après la cuisson', () => {
    expect(
      court(
        une(
          'Cuire les pommes de terre 20 minutes, les écraser avec le beurre, puis ajouter la farine.',
          'pomme-de-terre',
          'beurre',
          'farine'
        )
      )
    ).toEqual(['cuire pomme-de-terre', 'couper pomme-de-terre:ecrase', 'ajouter beurre farine']);
  });

  test('une liste puis « coupés en … » : la coupe vaut pour toute la liste', () => {
    expect(
      court(
        une(
          'Préparer la garniture : champignons et chèvre, coupés en morceaux ou en tranches fines.',
          'champignon',
          'chevre'
        )
      )
    ).toEqual(['couper champignon:morceaux chevre:morceaux']);
  });

  test('durées, température, feu, couvercle', () => {
    const rep = (t, ...c) => une(t, ...c)[0].reperes;
    expect(rep('Cuire 10 à 12 minutes à feu doux.')).toMatchObject({
      min: 10,
      minMax: 12,
      feu: 'doux',
    });
    expect(rep('Cuire le saumon 3 minutes par face.', 'saumon').min).toBe(3);
    expect(rep('Laisser reposer 1 h 30.').min).toBe(90);
    expect(rep('Réfrigérer 2 heures avant de servir.')).toMatchObject({ min: 120, frais: true });
    expect(rep('Couvrir et laisser mijoter 50 minutes.')).toMatchObject({ min: 50, couvert: true });
    const four = une('Préchauffer le four à 180 °C. Enfourner 25 minutes.');
    expect(court(four)).toEqual(['prechauffer', 'four']);
    expect(four[0].reperes.temp).toBe(180);
    expect(four[1].reperes.min).toBe(25);
  });

  test('« 1 heure 30 à 180 °C » : la durée entière et la bonne température', () => {
    const rep = (t) => une(t)[0].reperes;
    expect(rep('Cuire 1 heure 30 à 180 °C.')).toMatchObject({ min: 90, minMax: null, temp: 180 });
    expect(rep('Laisser frémir 1 h 15 à couvert.')).toMatchObject({ min: 75, couvert: true });
    expect(rep('Mijoter 1 h 30 à 1 h 45.')).toMatchObject({ min: 90, minMax: 105 });
    expect(rep('Cuire au four à 170 à 180 °C.').temp).toBe(170);
  });

  test('deux cuissons à des réglages différents restent séparées', () => {
    const l = reelle('gyros-pita-tzatziki', 2).filter((a) => a.geste === 'cuire');
    expect(l.map((a) => [a.reperes.min, a.reperes.minMax, a.reperes.temp])).toEqual([
      [6, 7, 170],
      [2, null, 180],
      [5, 6, null],
    ]);
  });

  test('noms courants et durée d’un participe', () => {
    expect(
      court(une('Réchauffer les pitas, puis les garnir de tomate.', 'pain-pita', 'tomate'))[0]
    ).toBe('cuire pain-pita');
    expect(court(une('Poser la volaille dans une marmite.', 'poulet-entier'))).toEqual([
      'ajouter poulet-entier',
    ]);
    expect(
      une('Ajouter le chou en quartiers, blanchi 5 minutes.', 'chou-vert').map((a) => a.reperes.min)
    ).toEqual([null, null]);
  });

  test('subordonnées et négations ne sont pas des actions', () => {
    expect(court(une("Chauffer le lait sans le faire bouillir jusqu'à épaissir.", 'lait'))).toEqual(
      ['cuire lait']
    );
    expect(
      court(une('Mélanger la farine et le sucre pour former une pâte.', 'farine', 'sucre'))
    ).toEqual(['melanger farine sucre']);
  });

  test('verbe inconnu : la phrase, pas un geste faux', () => {
    const l = une('Laver la tomate. Bichonner la tomate.', 'tomate');
    expect(l.map((a) => [a.geste, a.phrase])).toEqual([
      ['laver', 0],
      ['autre', 1],
    ]);
  });

  test('entrées étranges : jamais d’erreur, une action par étape au moins', () => {
    for (const x of [undefined, null, 3, 'a', [], {}, { frSteps: 'a' }])
      expect(actionsDeRecette(x)).toEqual([]);
    const l = actionsDeRecette({ frSteps: [null, '', 5, {}, '...'], ingredients: [null, 3, {}] });
    expect(l).toHaveLength(5);
    l.forEach((a) => expect(a.length).toBeGreaterThan(0));
  });
});

describe('actionsDeRecette : tout le catalogue', () => {
  const recettes = RECIPES.map((r) => ({
    id: r.id,
    frSteps: etapesDe(r.id) || [],
    ingredients: r.ingredients,
    nomFr: FR.ingredients,
  }));
  const nbPhrases = (t) => {
    let n = 0;
    let reste = String(t).trim();
    while (reste && n < 40) {
      reste = premierePhrase(reste, 'fr').suite;
      n++;
    }
    return n;
  };

  test('contrat tenu à chaque étape, aucun aliment perdu, « autre » reste rare', () => {
    const fautes = [];
    let etapes = 0;
    let autres = 0;
    let perdus = 0;
    recettes.forEach((r) => {
      const l = actionsDeRecette(r);
      const cites = coupesDeRecette(r);
      const cles = new Set(r.ingredients.map(cle));
      if (l.length !== r.frSteps.length) fautes.push(`${r.id} : longueur`);
      l.forEach((actions, n) => {
        const ou = `${r.id}#${n}`;
        etapes++;
        if (actions.some((a) => a.geste === 'autre')) autres++;
        if (actions.length < 1 || actions.length > 4)
          fautes.push(`${ou} : ${actions.length} actions`);
        const phrases = nbPhrases(r.frSteps[n]);
        const montres = new Set();
        actions.forEach((a) => {
          const k = a.lignes.map((x) => x.key);
          k.forEach((x) => montres.add(x));
          if (!GESTES_ACTION.includes(a.geste)) fautes.push(`${ou} : geste ${a.geste}`);
          if (new Set(k).size !== k.length) fautes.push(`${ou} : doublon`);
          if (k.some((x) => !cles.has(x))) fautes.push(`${ou} : aliment étranger`);
          if (/^(couper|melanger|ajouter|assaisonner)$/.test(a.geste) && !k.length)
            fautes.push(`${ou} : ${a.geste} sans aliment`);
          if (a.geste === 'couper' && a.lignes.some((x) => !FORMES.includes(x.forme)))
            fautes.push(`${ou} : coupe sans forme`);
          if (a.geste === 'couper' && k.some((x) => /^(sel|poivre|lait|yaourt|huile-.*)$/.test(x)))
            fautes.push(`${ou} : coupe impossible`);
          if (!(a.phrase >= 0 && a.phrase < Math.max(1, phrases))) fautes.push(`${ou} : phrase`);
          const { min, minMax } = a.reperes;
          if ((min !== null && !(min > 0)) || (minMax !== null && !(minMax > min)))
            fautes.push(`${ou} : durée`);
        });
        perdus += cites[n].lignes.filter((x) => !montres.has(x.key)).length;
      });
    });
    expect(fautes.slice(0, 10)).toEqual([]);
    expect(etapes).toBeGreaterThan(3000);
    expect(autres / etapes).toBeLessThan(0.16);
    // seulement ce qu'on retire du plat (« retirer le laurier »)
    expect(perdus / etapes).toBeLessThan(0.01);
  });

  test('« pendant la cuisson de la viande : » : la viande n’est pas dans l’action', () => {
    const [a] = une(
      'Pendant la cuisson de la viande : laver la salade.',
      'cuisse-poulet',
      'salade'
    );
    expect([a.geste, a.lignes.map((x) => x.key)]).toEqual(['laver', ['salade']]);
  });

  test('chemiser un moule n’est pas une cuisson', () => {
    const l = une('Préchauffer le four à 180 °C et chemiser un moule à cake de papier cuisson.');
    expect(l.map((a) => a.geste)).toEqual(['prechauffer', 'autre']);
  });

  test('recettes générées : jamais vides, quatre actions au plus, chaque coupe a sa forme', () => {
    const fautes = [];
    const catalogue = getCatalog();
    const generees = [];
    for (let n = 0; n < catalogue.size; n += 9) {
      const r = catalogue.get(catalogue.idOf(n));
      if (r && /^g-/.test(r.id)) generees.push(r);
    }
    expect(generees.length).toBeGreaterThan(10);
    generees.forEach(({ id, ingredients }) => {
      const l = actionsDeRecette({
        frSteps: etapesDe(id),
        ingredients,
        nomFr: FR.ingredients,
      });
      l.forEach((actions, n) => {
        if (
          !actions.length ||
          actions.length > 4 ||
          actions.some(
            (a) => a.geste === 'couper' && a.lignes.some((x) => !FORMES.includes(x.forme))
          )
        )
          fautes.push(`${id}#${n}`);
      });
    });
    expect(fautes.slice(0, 10)).toEqual([]);
  });
});
