// Partage : textes (semaine, recette, progrès), liens, parrainage, une seule proposition par événement.
import {
  recipeLink,
  weekLink,
  inviteLink,
  weekShareText,
  withLink,
  progressShareText,
  cleanReferral,
  claimEvent,
  cleanProposed,
} from '../lib/menus/partage';
import { claimProposal, PROPOSED_KEY, fetchReferral } from '../services/partageMenus';
import { apiJsonWithStatus, getTokens } from '../services/api';

const mem = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (k in mem ? mem[k] : null)),
  setItem: jest.fn(async (k, v) => {
    mem[k] = v;
  }),
}));
jest.mock('../services/api', () => ({ apiJsonWithStatus: jest.fn(), getTokens: jest.fn() }));

describe('liens', () => {
  test('recette : lien canonique, jamais pour un identifiant douteux', () => {
    expect(recipeLink('boeuf-carottes')).toBe('https://pearlstreets.com/list/recette/boeuf-carottes');
    expect(recipeLink('a/../b')).toBe('');
    expect(recipeLink('')).toBe('');
    expect(recipeLink(null)).toBe('');
  });
  test('semaine et invitation : seulement avec un code valide', () => {
    expect(weekLink('Ab3_xY9z')).toBe('https://pearlstreets.com/list/semaine/Ab3_xY9z');
    expect(weekLink(undefined)).toBe('');
    expect(weekLink('a b')).toBe('');
    expect(inviteLink('K4mN8p2Q')).toBe('https://pearlstreets.com/list/invitation/K4mN8p2Q');
    expect(inviteLink('x')).toBe('');
  });
});

describe('textes partagés', () => {
  const base = {
    title: 'Ma semaine Pearl List',
    range: '2 au 8 novembre',
    days: [
      { label: 'Lundi', dishes: ['Boeuf carottes', 'Tarte'] },
      { label: 'Mardi', dishes: [] },
      { label: 'Mercredi', dishes: ['Soupe'] },
    ],
    kcal: '2100 kcal par jour en moyenne',
    price: 'Environ 54 €',
    signature: 'Composé avec Pearl List',
  };
  test('semaine : jours remplis seulement, bilan sur une ligne, signature en pied', () => {
    const txt = weekShareText({ ...base, link: 'https://pearlstreets.com/list/semaine/AbCd1234' });
    expect(txt.split('\n')).toEqual([
      'Ma semaine Pearl List',
      '2 au 8 novembre',
      '',
      'Lundi : Boeuf carottes, Tarte',
      'Mercredi : Soupe',
      '',
      '2100 kcal par jour en moyenne · Environ 54 €',
      '',
      'https://pearlstreets.com/list/semaine/AbCd1234',
      '',
      'Composé avec Pearl List',
    ]);
  });
  test('semaine sans lien : aucun trou, aucun « undefined »', () => {
    const txt = weekShareText({ ...base, link: '' });
    expect(txt).not.toMatch(/undefined|null|\n{3,}/);
    expect(txt.endsWith('Composé avec Pearl List')).toBe(true);
    expect(txt).not.toContain('pearlstreets.com');
  });
  test('aucun tiret cadratin ni flèche', () => {
    expect(weekShareText({ ...base, link: '' })).not.toMatch(/[—→]/);
  });
  test('recette : le lien est ajouté en pied, ou rien', () => {
    expect(withLink('Texte', 'https://x.test/a')).toBe('Texte\n\nhttps://x.test/a');
    expect(withLink('Texte', '')).toBe('Texte');
  });
  test('progrès : phrase, lien éventuel, signature', () => {
    expect(progressShareText({ message: 'Record !', signature: 'Pearl List' })).toBe('Record !\n\nPearl List');
    expect(progressShareText({ message: 'Record !', link: 'https://x.test', signature: 'S' })).toBe(
      'Record !\n\nhttps://x.test\n\nS'
    );
  });
});

describe('parrainage', () => {
  test('lit la réponse du serveur, refuse le reste', () => {
    expect(
      cleanReferral({ data: { referral_code: 'ABCD1234', referral_link: 'https://pearlstreets.com/?iref=ABCD1234' } })
    ).toEqual({ code: 'ABCD1234', link: 'https://pearlstreets.com/?iref=ABCD1234' });
    expect(cleanReferral({ data: { has_code: false, suggestion: 'MARIE24' } })).toBeNull();
    expect(cleanReferral({ data: { referral_code: 'AB', referral_link: 'https://a.test/x' } })).toBeNull();
    expect(cleanReferral({ data: { referral_code: 'ABCD1234', referral_link: 'javascript:alert(1)' } })).toBeNull();
    expect(cleanReferral(null)).toBeNull();
  });
  test('sans compte : aucun appel réseau', async () => {
    getTokens.mockResolvedValueOnce(null);
    expect(await fetchReferral()).toBeNull();
    expect(apiJsonWithStatus).not.toHaveBeenCalled();
  });
  test('sans création demandée : ?create=0 ; sur demande : crée', async () => {
    getTokens.mockResolvedValue({ access: 'a' });
    apiJsonWithStatus.mockResolvedValue({ ok: false, data: null });
    await fetchReferral();
    expect(apiJsonWithStatus.mock.calls[0][1]).toBe('/users/wallet/referral-link/?create=0');
    await fetchReferral({ create: true });
    expect(apiJsonWithStatus.mock.calls[1][1]).toBe('/users/wallet/referral-link/');
  });
});

describe('une seule proposition par événement', () => {
  test('claimEvent : vrai une fois, faux ensuite, clés invalides refusées', () => {
    const a = claimEvent([], 'muscu-record:7');
    expect(a.ok).toBe(true);
    expect(claimEvent(a.list, 'muscu-record:7').ok).toBe(false);
    expect(claimEvent(a.list, 'muscu-record:8').ok).toBe(true);
    expect(claimEvent(a.list, '').ok).toBe(false);
    expect(claimEvent(a.list, 'x'.repeat(81)).ok).toBe(false);
  });
  test('la liste reste bornée et ne garde que du texte', () => {
    const l = Array.from({ length: 300 }, (_, i) => `k${i}`);
    expect(cleanProposed(l)).toHaveLength(200);
    expect(cleanProposed([1, null, 'ok'])).toEqual(['ok']);
    expect(cleanProposed('x')).toEqual([]);
  });
  test('claimProposal : une seule réponse vraie, même en parallèle et après relance', async () => {
    delete mem[PROPOSED_KEY];
    const r = await Promise.all([claimProposal('suivi-jour:2026-11-02'), claimProposal('suivi-jour:2026-11-02')]);
    expect(r.filter(Boolean)).toHaveLength(1);
    expect(await claimProposal('suivi-jour:2026-11-02')).toBe(false);
    expect(await claimProposal('suivi-jour:2026-11-03')).toBe(true);
  });
  test('stockage corrompu : on repart proprement', async () => {
    mem[PROPOSED_KEY] = '{pas du json';
    expect(await claimProposal('muscu-semaine:2026-11-02')).toBe(true);
    expect(await claimProposal('muscu-semaine:2026-11-02')).toBe(false);
  });
});
