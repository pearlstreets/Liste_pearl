// Commande rapide de la feuille « Demander » : l'annulation n'est offerte au bandeau Muscu (8 s) qu'à la
// fermeture de la feuille, seulement si la commande est encore appliquée.
import { creerAnnulationFermeture } from '../lib/menus/muscuAnnulerFermeture';

describe('annulation offerte à la fermeture de la feuille', () => {
  test("rien n'est offert tant que la feuille est ouverte, puis une seule fois à la fermeture", () => {
    const a = creerAnnulationFermeture();
    const offerUndo = jest.fn();
    const run = jest.fn();
    a.garder('mp_undoCmd_duree', run, { n: 45 });
    expect(offerUndo).not.toHaveBeenCalled();
    expect(a.offrir(offerUndo)).toBe(true);
    expect(offerUndo).toHaveBeenCalledWith('mp_undoCmd_duree', run, { n: 45 });
    expect(a.offrir(offerUndo)).toBe(false);
    expect(offerUndo).toHaveBeenCalledTimes(1);
  });

  test('commande annulée dans la feuille : aucun bandeau à la fermeture', () => {
    const a = creerAnnulationFermeture();
    const offerUndo = jest.fn();
    const run = jest.fn();
    a.garder('mp_undoCmd_sans', run, { liste: 'Biceps' });
    a.oublier(run);
    expect(a.offrir(offerUndo)).toBe(false);
    expect(offerUndo).not.toHaveBeenCalled();
  });

  test("deux commandes : la dernière est offerte ; annuler l'ancienne ne retire pas la dernière", () => {
    const a = creerAnnulationFermeture();
    const offerUndo = jest.fn();
    const r1 = jest.fn();
    const r2 = jest.fn();
    a.garder('mp_undoCmd_duree', r1, { n: 30 });
    a.garder('mp_undoCmd_plus', r2, {});
    a.oublier(r1);
    a.offrir(offerUndo);
    expect(offerUndo).toHaveBeenCalledWith('mp_undoCmd_plus', r2, {});
  });

  test('sans bandeau ou bandeau en panne : pas de plantage', () => {
    const a = creerAnnulationFermeture();
    a.garder('mp_undoCmd_duree', () => {}, null);
    expect(a.offrir(undefined)).toBe(false);
    a.garder('mp_undoCmd_duree', () => {}, null);
    expect(
      a.offrir(() => {
        throw new Error('x');
      })
    ).toBe(false);
    expect(a.offrir(jest.fn())).toBe(false);
  });
});
