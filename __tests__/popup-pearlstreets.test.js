import { lireEtat, doitAfficher, apresAffichage, DELAI_RAPPEL_MS, MAX_AFFICHAGES } from '../lib/popupPearlStreets';

describe('pop-up Continuer avec Pearl Streets', () => {
  test('premier lancement : affichée', () => {
    expect(doitAfficher(lireEtat(null), 1000)).toBe(true);
  });
  test('une seule fois de plus, au moins un jour après', () => {
    const t0 = 1_000_000;
    const e1 = apresAffichage(lireEtat(null), t0);
    expect(doitAfficher(e1, t0 + 1000)).toBe(false);
    expect(doitAfficher(e1, t0 + DELAI_RAPPEL_MS)).toBe(true);
    const e2 = apresAffichage(e1, t0 + DELAI_RAPPEL_MS);
    expect(e2.vues).toBe(MAX_AFFICHAGES);
    expect(doitAfficher(e2, t0 + 100 * DELAI_RAPPEL_MS)).toBe(false);
  });
  test('état illisible : comme un premier lancement', () => {
    expect(lireEtat('{oups')).toEqual({ vues: 0, derniere: 0 });
    expect(lireEtat(JSON.stringify({ vues: 1, derniere: 5 }))).toEqual({ vues: 1, derniere: 5 });
  });
});
