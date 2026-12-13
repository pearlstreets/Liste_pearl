// Logique pure des fonctions natives 1.0.18 : code-barres, dictée, partage entrant, calendrier de la semaine.
import {
  normaliserCode,
  estCodeProduit,
  formesDuCode,
  chercherDansBoutiques,
  lireFicheOFF,
  chercherOpenFoodFacts,
  produitDepuisCode,
} from '../lib/codeBarres';
import { texteDicteVersListe, articlesDictes } from '../lib/dicteeTexte';
import { langueComplete } from '../lib/langueVoix';
import {
  analyserPartage,
  poserPartage,
  prendrePartage,
  partageEnAttente,
  onPartage,
} from '../lib/partageEntrant';
import {
  heuresDesCreneaux,
  evenementsSemaine,
  planSynchro,
  HEURES_DEFAUT,
} from '../lib/menus/calendrierSemaine';

describe('code-barres', () => {
  test('clé de contrôle et longueurs', () => {
    expect(estCodeProduit('3017620422003')).toBe(true); // EAN-13
    expect(estCodeProduit('3017620422004')).toBe(false);
    expect(estCodeProduit('96385074')).toBe(true); // EAN-8
    expect(estCodeProduit('036000291452')).toBe(true); // UPC-A
    expect(estCodeProduit('12345')).toBe(false);
    expect(normaliserCode(' 301-7620 ')).toBe('3017620');
    expect(normaliserCode(null)).toBe('');
  });

  test('UPC-A et EAN-13 équivalents', () => {
    expect(formesDuCode('036000291452')).toContain('0036000291452');
    expect(formesDuCode('0036000291452')).toContain('036000291452');
  });

  test('catalogue des boutiques en cache', () => {
    const boutiques = [
      {
        id: 1,
        products: [
          { name: 'Lait', gtin: '' },
          { name: '  Pâte à tartiner  ', gtin: '3017620422003' },
        ],
      },
    ];
    expect(chercherDansBoutiques('3017620422003', boutiques).nom).toBe('Pâte à tartiner');
    expect(
      chercherDansBoutiques('0036000291452', [{ products: [{ name: 'X', gtin: '036000291452' }] }])
        .nom
    ).toBe('X');
    expect(chercherDansBoutiques('3017620422003', null)).toBeNull();
    expect(chercherDansBoutiques('111', boutiques)).toBeNull();
  });

  test('fiche Open Food Facts', () => {
    const f = lireFicheOFF(
      {
        status: 1,
        product: {
          product_name: 'Nutella',
          product_name_de: 'Nuss',
          brands: 'Ferrero, X',
          nutriments: { 'energy-kcal_100g': 539.4, proteins_100g: 6.3 },
        },
      },
      'fr'
    );
    expect(f).toEqual({ nom: 'Nutella', marque: 'Ferrero', kcal100: 539, prot100: 6.3 });
    expect(lireFicheOFF({ product: { product_name_de: 'Nuss' } }, 'de').nom).toBe('Nuss');
    expect(
      lireFicheOFF({ product: { product_name: 'A', nutriments: { energy_100g: 418.4 } } }).kcal100
    ).toBe(100);
    expect(lireFicheOFF({ status: 0, product: { product_name: 'A' } })).toBeNull();
    expect(lireFicheOFF({ product: {} })).toBeNull();
    expect(lireFicheOFF(null)).toBeNull();
  });

  test('Open Food Facts : réponse, erreur, délai de 8 s', async () => {
    const ok = jest.fn(async () => ({
      ok: true,
      json: async () => ({ status: 1, product: { product_name: 'Lait' } }),
    }));
    expect((await chercherOpenFoodFacts('3017620422003', { fetchImpl: ok, lang: 'fr' })).nom).toBe(
      'Lait'
    );
    expect(ok.mock.calls[0][0]).toMatch(
      /^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/3017620422003\.json/
    );
    const ko = jest.fn(async () => {
      throw new Error('hors ligne');
    });
    expect(await chercherOpenFoodFacts('3017620422003', { fetchImpl: ko })).toBeNull();
    const non = jest.fn(async () => ({ ok: false }));
    expect(await chercherOpenFoodFacts('3017620422003', { fetchImpl: non })).toBeNull();
    const lent = jest.fn(() => new Promise(() => {}));
    expect(
      await chercherOpenFoodFacts('3017620422003', { fetchImpl: lent, delaiMs: 20 })
    ).toBeNull();
  });

  test('ordre de recherche : catalogue, puis Open Food Facts, puis rien', async () => {
    const off = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        product: { product_name: 'Off', nutriments: { 'energy-kcal_100g': 50 } },
      }),
    }));
    const boutiques = [{ products: [{ name: 'Cat', gtin: '3017620422003' }] }];
    expect(await produitDepuisCode('3017620422003', { boutiques, fetchImpl: off })).toEqual({
      source: 'catalogue',
      nom: 'Cat',
      kcal100: null,
      prot100: null,
    });
    expect(off).not.toHaveBeenCalled();
    expect(
      (await produitDepuisCode('3017620422003', { boutiques, fetchImpl: off, avecNutrition: true }))
        .kcal100
    ).toBe(50);
    const rien = jest.fn(async () => ({ ok: false }));
    expect(await produitDepuisCode('96385074', { boutiques, fetchImpl: rien })).toBeNull();
    expect(
      (
        await produitDepuisCode('3017620422003', {
          boutiques,
          fetchImpl: rien,
          avecNutrition: true,
        })
      ).source
    ).toBe('catalogue');
    expect(await produitDepuisCode('', {})).toBeNull();
  });
});

describe('dictée', () => {
  test('« 2 pommes et du lait » donne 2 articles', () => {
    expect(texteDicteVersListe('2 pommes et du lait', 'fr')).toBe('2 pommes, lait');
    const a = articlesDictes('2 pommes et du lait', 'fr');
    expect(a).toHaveLength(2);
    expect(a[0].qty).toBe(2);
    expect(a[1].qty).toBe(1);
  });
  test('nombres en lettres, articles et autres langues', () => {
    expect(texteDicteVersListe('trois yaourts, de la farine puis des œufs', 'fr')).toBe(
      '3 yaourts, farine, œufs'
    );
    expect(texteDicteVersListe('two apples and some milk', 'en')).toBe('2 apples, milk');
    expect(texteDicteVersListe('zwei Äpfel und Milch', 'de')).toBe('2 Äpfel, Milch');
    expect(texteDicteVersListe('牛乳と卵', 'ja')).toBe('牛乳, 卵');
    expect(texteDicteVersListe('苹果和牛奶', 'zh')).toBe('苹果, 牛奶');
    expect(texteDicteVersListe('', 'fr')).toBe('');
    expect(texteDicteVersListe(null, 'fr')).toBe('');
    expect(articlesDictes(undefined, 'fr')).toEqual([]);
  });
  test('langue complète', () => {
    expect(langueComplete('fr')).toBe('fr-FR');
    expect(langueComplete('zh')).toBe('zh-CN');
    expect(langueComplete('pt_BR')).toBe('pt-BR');
    expect(langueComplete('xx')).toBe('en-US');
    expect(langueComplete(undefined)).toBe('en-US');
  });
});

describe('partage entrant', () => {
  test('lien -> recette, texte -> liste', () => {
    expect(analyserPartage({ webUrl: 'https://cuisine.fr/tarte', text: 'x' })).toEqual({
      type: 'recette',
      url: 'https://cuisine.fr/tarte',
    });
    expect(analyserPartage({ text: 'Regarde : https://cuisine.fr/a).' })).toEqual({
      type: 'recette',
      url: 'https://cuisine.fr/a',
    });
    expect(analyserPartage({ text: ' 2 pommes, lait ' })).toEqual({
      type: 'liste',
      texte: '2 pommes, lait',
    });
    expect(analyserPartage({ text: '' })).toBeNull();
    expect(analyserPartage(null)).toBeNull();
  });
  test('destination en attente, prise par type, abonnés prévenus', () => {
    const vu = jest.fn();
    const fin = onPartage(vu);
    poserPartage({ type: 'liste', texte: 'lait' });
    expect(vu).toHaveBeenCalledTimes(1);
    expect(partageEnAttente('recette')).toBe(false);
    expect(prendrePartage('recette')).toBeNull();
    expect(prendrePartage('liste').texte).toBe('lait');
    expect(prendrePartage('liste')).toBeNull();
    poserPartage({ type: 'autre' });
    expect(vu).toHaveBeenCalledTimes(1);
    fin();
    poserPartage({ type: 'recette', url: 'https://a.b' });
    expect(vu).toHaveBeenCalledTimes(1);
    expect(prendrePartage().url).toBe('https://a.b');
  });
});

describe('calendrier de la semaine', () => {
  const plan = {
    weekStart: '2026-12-14',
    meals: [
      { key: '0-soir', day: 0, slot: 'soir', recipeId: 'r2' },
      { key: '0-midi', day: 0, slot: 'midi', recipeId: 'r1' },
      { key: '1-midi', day: 1, slot: 'midi', free: true },
      { key: '2-midi', day: 2, slot: 'midi' },
      { key: 'x', day: 9, slot: 'midi', recipeId: 'r3' },
    ],
  };
  const titreDe = (m) =>
    m.free ? { titre: 'Repas libre' } : m.recipeId ? { titre: `Plat ${m.recipeId}` } : null;

  test('heures des créneaux', () => {
    expect(heuresDesCreneaux(null)).toEqual(HEURES_DEFAUT);
    const h = heuresDesCreneaux({ wakeHour: 6, sleepHour: 23 });
    expect(h.matin).toBe(6 * 60 + 30);
    expect(h.midi).toBe(12 * 60 + 30);
  });

  test('un événement par repas avec plat, aux heures des créneaux', () => {
    const ev = evenementsSemaine({ plan, heures: HEURES_DEFAUT, titreDe });
    expect(ev.map((e) => e.cle)).toEqual([
      '2026-12-14|0-midi',
      '2026-12-14|0-soir',
      '2026-12-14|1-midi',
    ]);
    expect(ev[0].debut).toEqual(new Date(2026, 11, 14, 12, 30));
    expect(ev[0].fin).toEqual(new Date(2026, 11, 14, 13, 30));
    expect(ev[2].debut).toEqual(new Date(2026, 11, 15, 12, 30));
    expect(evenementsSemaine({ plan: { weekStart: 'x', meals: [] }, titreDe })).toEqual([]);
    expect(evenementsSemaine({ plan: null, titreDe })).toEqual([]);
  });

  test('refaire = mettre à jour, sans doublon', () => {
    const ev = evenementsSemaine({ plan, heures: HEURES_DEFAUT, titreDe });
    const poses = {
      '2026-12-14|0-midi': 'e1',
      '2026-12-14|9-soir': 'e9',
      '2026-12-07|0-midi': 'vieux',
    };
    const p = planSynchro(poses, ev, '2026-12-14');
    expect(p.maj).toEqual([{ id: 'e1', evt: ev[0] }]);
    expect(p.creer.map((e) => e.cle)).toEqual(['2026-12-14|0-soir', '2026-12-14|1-midi']);
    expect(p.supprimer).toEqual([{ cle: '2026-12-14|9-soir', id: 'e9' }]);
    expect(planSynchro(null, null, '2026-12-14')).toEqual({ creer: [], maj: [], supprimer: [] });
  });
});
