// Courses et cuisine qui finissent : calculs purs et contrôles sur le source.
import fs from 'fs';
import path from 'path';
import {
  capRepasAFeter,
  repasDejaFait,
  semaineCuisine,
  segmentsSemaine,
  repasDuSoirAVenir,
} from '../lib/menus/menusElan';
import { cleAjout, lotAjouts, ligneAAnimer, AJOUT_RECENT_MS } from '../screens/list/logiqueListe';
import { fusionnerArticles } from '../lib/fusionListe';

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const plan = {
  weekStart: '2026-12-14',
  meals: [
    { key: '0-soir', day: 0, recipeId: 'r1' },
    { key: '1-midi', day: 1, recipeId: 'r2' },
    { key: '1-soir', day: 1, recipeId: 'r3' },
    { key: '2-soir', day: 2, free: true },
    { key: '3-soir', day: 3, recipeId: 'r4' },
  ],
};
const mange = (key, id) => ({ id: `menu:${key}`, recetteId: id, source: 'menu', mange: true });
const suivi = { jours: { '2026-12-14': { repas: [mange('0-soir', 'r1')] } } };

describe('cap de repas : une seule fois, jamais les anciens', () => {
  test('première lecture après la mise à jour : anciens caps mémorisés sans fête', () => {
    expect(capRepasAFeter({ vu: null, total: 31, ajout: true })).toEqual({ cap: 0, memoire: 25 });
    expect(capRepasAFeter({ vu: null, total: 3, ajout: true })).toEqual({ cap: 0, memoire: 0 });
  });
  test('ce repas franchit le cap, même à la première lecture', () => {
    expect(capRepasAFeter({ vu: null, total: 10, ajout: true })).toEqual({ cap: 10, memoire: 10 });
    expect(capRepasAFeter({ vu: null, total: 10, ajout: false })).toEqual({ cap: 0, memoire: 10 });
    expect(capRepasAFeter({ vu: '10', total: 25, ajout: true })).toEqual({ cap: 25, memoire: 25 });
    expect(capRepasAFeter({ vu: '0', total: 50, ajout: true }).cap).toBe(50);
  });
  test('jamais rejoué, même si un repas est décoché puis recoché', () => {
    expect(capRepasAFeter({ vu: '10', total: 10, ajout: true }).cap).toBe(0);
    expect(capRepasAFeter({ vu: '10', total: 9, ajout: true })).toEqual({ cap: 0, memoire: 10 });
    expect(capRepasAFeter({ vu: '50', total: 80, ajout: true }).cap).toBe(0);
  });
});

describe('semaine en fin de cuisine', () => {
  test('compte le repas terminé une seule fois', () => {
    expect(semaineCuisine(plan, suivi, '2026-12-15', '1-soir')).toEqual({ faits: 2, prevus: 4 });
    expect(semaineCuisine(plan, suivi, '2026-12-15', '0-soir')).toEqual({ faits: 1, prevus: 4 });
    expect(repasDejaFait(plan, suivi, '0-soir')).toBe(true);
    expect(repasDejaFait(plan, suivi, '1-soir')).toBe(false);
    expect(repasDejaFait(plan, suivi, null)).toBe(false);
  });
  test('rien hors de la semaine du plan ni à zéro', () => {
    expect(semaineCuisine(plan, suivi, '2026-12-21', '1-soir')).toBe(null);
    expect(semaineCuisine(plan, { jours: {} }, '2026-12-15')).toBe(null);
    expect(semaineCuisine(null, suivi, '2026-12-15')).toBe(null);
  });
  test('barre : 7 segments au plus, pleine seulement quand tout est fait', () => {
    expect(segmentsSemaine(3, 5)).toEqual({ segments: 5, pleins: 3 });
    expect(segmentsSemaine(1, 21)).toEqual({ segments: 7, pleins: 1 });
    expect(segmentsSemaine(20, 21)).toEqual({ segments: 7, pleins: 6 });
    expect(segmentsSemaine(21, 21)).toEqual({ segments: 7, pleins: 7 });
    expect(segmentsSemaine(0, 0)).toEqual({ segments: 0, pleins: 0 });
  });
});

test('repas de ce soir : seulement un plat prévu aujourd’hui, pas encore mangé', () => {
  expect(repasDuSoirAVenir(plan, suivi, '2026-12-15')).toMatchObject({ key: '1-soir' });
  expect(repasDuSoirAVenir(plan, suivi, '2026-12-14')).toBe(null);
  expect(repasDuSoirAVenir(plan, suivi, '2026-12-16')).toBe(null);
  expect(repasDuSoirAVenir(plan, null, '2026-12-22')).toBe(null);
  expect(repasDuSoirAVenir(null, null, '2026-12-15')).toBe(null);
});

describe('article ajouté : ligne éclairée', () => {
  test('nouvelle ligne et quantité augmentée ont la même clé que l’ajout', () => {
    const avant = [{ id: '1', name: 'Tomates', qty: 1, unit: 'u' }];
    const ajouts = [{ name: 'tomate', qty: 2 }, { name: 'lait', qty: 1, unit: 'l' }];
    const lot = lotAjouts(ajouts, 1000);
    const apres = fusionnerArticles(avant, ajouts);
    expect(apres).toHaveLength(2);
    for (const it of apres) expect(ligneAAnimer(lot, cleAjout(it), 1100)).toBe(true);
    expect(ligneAAnimer(lot, cleAjout({ name: 'pain' }), 1100)).toBe(false);
  });
  test('une fois par ajout, jamais plus tard au défilement', () => {
    const lot = lotAjouts([{ name: 'pain' }], 1000);
    const cle = cleAjout({ name: 'Pain' });
    expect(ligneAAnimer(lot, cle, 1000 + AJOUT_RECENT_MS)).toBe(false);
    lot.jouees.add(cle);
    expect(ligneAAnimer(lot, cle, 1001)).toBe(false);
    expect(ligneAAnimer(null, cle, 1001)).toBe(false);
    expect(lotAjouts([])).toBe(null);
  });
});

describe('sources', () => {
  const ecran = lire('screens/list/ListScreen.js');
  const fin = lire('components/menus/cuisine/Fin.js');

  test('liste terminée : une seule vibration de réussite, bandeau, carte et confettis de la palette', () => {
    expect(ecran).not.toMatch(/succes\(\)/);
    expect(ecran).toMatch(/son !== 'liste_terminee'\) leger\(\)/);
    expect(lire('screens/list/LigneGlissable.js')).toMatch(/son !== 'liste_terminee'\) leger\(\)/);
    expect(ecran).toMatch(/<Toast visible=\{bandeauFini\}/);
    expect(ecran).toMatch(/<CarteCoursesFinies/);
    for (const s of [ecran, fin]) {
      expect(s).toMatch(/couleurs=\{CONFETTIS\}/);
      expect(s).toMatch(/CONFETTIS = \[MARCHE\.accent, '#3A4048', '#FFFFFF'\]/);
    }
  });

  test('fête une seule fois par geste, notée pour la demande d’avis', () => {
    expect(ecran).toMatch(/dernierGesteRef\.current = 0;\s+setListeFinie\(true\);\s+setBandeauFini\(true\);\s+noterFete\(\);/);
  });

  test('liste reçue modifiable : carte seule, sans lien pour vider ni repas du soir', () => {
    expect(ecran).toMatch(/carteFinie = listeFinie && \(!readOnly \|\| partageEditable\)/);
    expect(ecran).toMatch(/if \(!carteFinie \|\| readOnly\) \{ setCeSoir\(false\)/);
    expect(lire('screens/list/CarteCoursesFinies.js')).toMatch(/\{onVider \? \(/);
  });

  test('cap de repas mémorisé avec le repas, pas à l’affichage', () => {
    expect(fin).toMatch(/cap && ajout \? capRepasAFeter\(\{ vu, total: total - 1 \}\)\.memoire : memoire/);
    expect(lire('components/menus/useCuisineFinie.js')).toMatch(
      /await marquerRepasPlan\([\s\S]*?\);\s+await memoriserCapRepas\(await lireSuivi\(\)\);/
    );
    // dixième repas fermé sans enregistrer : seul le cap d'avant est mémorisé, la médaille revient
    const { memoire } = capRepasAFeter({ vu: null, total: 9 });
    expect(memoire).toBe(0);
    expect(capRepasAFeter({ vu: String(memoire), total: 10, ajout: true })).toEqual({ cap: 10, memoire: 10 });
  });

  test('« Vider les achetés » réutilise la suppression annulable', () => {
    expect(ecran).toMatch(/const viderAchetes = \(\) => supprimerAvecAnnulation\(/);
    expect(ecran).toMatch(/onVider=\{readOnly \? null : viderAchetes\}/);
  });

  test('ajout : un son et une vibration, coupés pour un texte partagé vers l’app', () => {
    expect(ecran.match(/jouerSon\('plop'\)/g)).toHaveLength(1);
    expect(ecran).toMatch(/ajouterArticlesRef\.current\(ajouts, false\)/);
  });

  test('ingrédients ajoutés : son et rebond seulement si « ok »', () => {
    const s = lire('components/menus/Sheets.js');
    const bloc = s.slice(s.indexOf('export const AddedSheet'), s.indexOf('export const PickProductsSheet'));
    expect(bloc).toMatch(/if \(!ok\) return;\s+setAjoute\(true\);\s+leger\(\);\s+jouerSon\('ok'\);/);
    expect(bloc).toMatch(/usePop\(ajoute\)/);
  });

  test('fin de cuisine : le son vient du seul écran de fin', () => {
    expect(fin).toMatch(/jouerSon\(medaille \? 'medaille' : 'bravo'\)/);
    for (const f of ['CookMode', 'KitchenMode']) {
      const s = lire(`components/menus/${f}.js`);
      expect(s).not.toMatch(/'bravo'/);
      expect(s).toMatch(/plan=\{planSemaine\}\s+mealKey=\{mealKey\}/);
    }
  });
});
