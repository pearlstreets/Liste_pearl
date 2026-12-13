import {
  deductionCagnotte,
  repartirCagnotte,
  soldeDepuisResume,
  corpsCagnotte,
  montantPositif,
} from '../lib/cagnotte';

jest.mock('../services/api', () => ({ apiGet: jest.fn() }));

describe('deductionCagnotte (miroir de plan_wallet_spend)', () => {
  it('solde plus petit que le total : tout le solde est déduit', () => {
    expect(deductionCagnotte(5, 20)).toEqual({ deduit: 5, aPayer: 15 });
  });

  it('solde supérieur au total : couverture totale, rien à payer', () => {
    expect(deductionCagnotte(50, 20)).toEqual({ deduit: 20, aPayer: 0 });
  });

  it('solde égal au total : couverture totale', () => {
    expect(deductionCagnotte(20, 20)).toEqual({ deduit: 20, aPayer: 0 });
  });

  it('reste sous 0,50 € et solde insuffisant : il reste pile 0,50 € par carte', () => {
    expect(deductionCagnotte(19.8, 20)).toEqual({ deduit: 19.5, aPayer: 0.5 });
  });

  it('reste à exactement 0,50 € : laissé tel quel', () => {
    expect(deductionCagnotte(19.5, 20)).toEqual({ deduit: 19.5, aPayer: 0.5 });
  });

  it('total sous 0,50 € et solde insuffisant : rien de déduit en dessous de zéro', () => {
    expect(deductionCagnotte(0.2, 0.4)).toEqual({ deduit: 0, aPayer: 0.4 });
  });

  it('sous le minimum de commande : rien de déduit', () => {
    expect(deductionCagnotte(30, 9.99, 10)).toEqual({ deduit: 0, aPayer: 9.99 });
    expect(deductionCagnotte(30, 10, 10)).toEqual({ deduit: 10, aPayer: 0 });
  });

  it('solde nul : rien de déduit', () => {
    expect(deductionCagnotte(0, 20)).toEqual({ deduit: 0, aPayer: 20 });
  });

  it('entrées négatives ou illisibles : jamais de déduction ni de NaN', () => {
    expect(deductionCagnotte(-5, 20)).toEqual({ deduit: 0, aPayer: 20 });
    expect(deductionCagnotte('abc', 20)).toEqual({ deduit: 0, aPayer: 20 });
    expect(deductionCagnotte(10, -3)).toEqual({ deduit: 0, aPayer: 0 });
    expect(deductionCagnotte(null, undefined, NaN)).toEqual({ deduit: 0, aPayer: 0 });
    expect(deductionCagnotte({}, [], true)).toEqual({ deduit: 0, aPayer: 0 });
    expect(deductionCagnotte(Infinity, 20)).toEqual({ deduit: 0, aPayer: 20 });
  });

  it('montants en texte du serveur acceptés', () => {
    expect(deductionCagnotte('12.50', '30.00', '0.00')).toEqual({ deduit: 12.5, aPayer: 17.5 });
  });

  it('arrondi au centime', () => {
    expect(deductionCagnotte(0.1 + 0.2, 1)).toEqual({ deduit: 0.3, aPayer: 0.7 });
  });
});

describe('montantPositif', () => {
  it('ne rend que des nombres finis positifs', () => {
    expect(montantPositif('3.456')).toBe(3.46);
    expect(montantPositif(-1)).toBe(0);
    expect(montantPositif('')).toBe(0);
    expect(montantPositif(false)).toBe(0);
  });
});

describe('soldeDepuisResume', () => {
  it('lit available_balance et gift_min_order_total dans data', () => {
    expect(soldeDepuisResume({ status: true, data: { available_balance: '12.40', gift_min_order_total: '10.00' } }))
      .toEqual({ solde: 12.4, minimum: 10 });
  });

  it('accepte le corps sans enveloppe', () => {
    expect(soldeDepuisResume({ available_balance: '3.00' })).toEqual({ solde: 3, minimum: 0 });
  });

  it('refus, réponse vide ou illisible : solde 0', () => {
    expect(soldeDepuisResume({ status: false, message: 'Login required' })).toEqual({ solde: 0, minimum: 0 });
    expect(soldeDepuisResume(null)).toEqual({ solde: 0, minimum: 0 });
    expect(soldeDepuisResume('oops')).toEqual({ solde: 0, minimum: 0 });
    expect(soldeDepuisResume({ data: { available_balance: '-4' } })).toEqual({ solde: 0, minimum: 0 });
  });
});

describe('repartirCagnotte (plusieurs commandes payées à la suite)', () => {
  it('le solde est réparti dans l’ordre sans jamais le dépasser', () => {
    const r = repartirCagnotte(25, [20, 15, 10]);
    expect(r.parts.map((p) => p.deduit)).toEqual([20, 5, 0]);
    expect(r.totalDeduit).toBe(25);
    expect(r.totalAPayer).toBe(20);
    expect(r.parts.reduce((s, p) => s + p.demande, 0)).toBeLessThanOrEqual(25);
  });

  it('la dernière commande demande tout le reste (le serveur borne au total réel)', () => {
    const r = repartirCagnotte(100, [20, 15]);
    expect(r.parts.map((p) => p.deduit)).toEqual([20, 15]);
    expect(r.parts.map((p) => p.demande)).toEqual([20, 80]);
    expect(r.totalAPayer).toBe(0);
  });

  it('une seule commande : demande tout le solde, comme AppUser', () => {
    const r = repartirCagnotte(8, [20]);
    expect(r.parts).toEqual([{ deduit: 8, aPayer: 12, demande: 8 }]);
  });

  it('plancher de 0,50 € appliqué à chaque commande', () => {
    const r = repartirCagnotte(29.8, [10, 20]);
    expect(r.parts[0]).toEqual({ deduit: 10, aPayer: 0, demande: 10 });
    expect(r.parts[1]).toEqual({ deduit: 19.5, aPayer: 0.5, demande: 19.8 });
    expect(r.totalDeduit).toBe(29.5);
  });

  it('commande sous le minimum sautée, la suivante en profite', () => {
    const r = repartirCagnotte(10, [5, 30], 10);
    expect(r.parts[0]).toEqual({ deduit: 0, aPayer: 5, demande: 0 });
    expect(r.parts[1]).toEqual({ deduit: 10, aPayer: 20, demande: 10 });
    expect(r.sousMinimum).toBe(false);
  });

  it('aucune commande au minimum : sousMinimum, rien de demandé', () => {
    const r = repartirCagnotte(10, [5, 6], 10);
    expect(r.totalDeduit).toBe(0);
    expect(r.sousMinimum).toBe(true);
    expect(r.parts.every((p) => p.demande === 0)).toBe(true);
  });

  it('solde nul : rien de déduit, pas de sousMinimum', () => {
    const r = repartirCagnotte(0, [5, 6], 10);
    expect(r.totalDeduit).toBe(0);
    expect(r.totalAPayer).toBe(11);
    expect(r.sousMinimum).toBe(false);
  });

  it('total inconnu : demande le reste, total à payer inconnu', () => {
    const r = repartirCagnotte(10, [null, 4]);
    expect(r.parts[0]).toEqual({ deduit: 0, aPayer: null, demande: 10 });
    expect(r.totalAPayer).toBeNull();
  });

  it('entrées illisibles : jamais d’erreur', () => {
    expect(repartirCagnotte('x', 'pas une liste')).toEqual({ parts: [], totalDeduit: 0, totalAPayer: 0, sousMinimum: false });
    const r = repartirCagnotte(5, [-3, 'abc', 2]);
    expect(r.parts[0].aPayer).toBeNull();
    expect(r.parts[1].aPayer).toBeNull();
    expect(Number.isNaN(r.totalDeduit)).toBe(false);
  });
});

describe('corpsCagnotte', () => {
  it('ajoute use_wallet et wallet_amount seulement quand il y a quelque chose à demander', () => {
    expect(corpsCagnotte({ demande: 12.5 })).toEqual({ use_wallet: true, wallet_amount: 12.5 });
    expect(corpsCagnotte({ demande: 0 })).toEqual({});
    expect(corpsCagnotte(undefined)).toEqual({});
  });
});

describe('services/cagnotte', () => {
  const { apiGet } = require('../services/api');
  const { lireCagnotte, rafraichirCagnotte } = require('../services/cagnotte');

  it('lit le résumé de la cagnotte sans créer de code de parrainage', async () => {
    apiGet.mockResolvedValueOnce({ status: true, data: { available_balance: '7.00', gift_min_order_total: '0.00' } });
    await expect(lireCagnotte()).resolves.toEqual({ solde: 7, minimum: 0 });
    expect(apiGet).toHaveBeenCalledWith('/users/wallet/summary/?create=0');
  });

  it('hors ligne : rafraichirCagnotte rend null sans lever', async () => {
    apiGet.mockRejectedValueOnce(new Error('Network request failed'));
    await expect(rafraichirCagnotte()).resolves.toBeNull();
  });
});
