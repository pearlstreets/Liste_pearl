import {
  AUDIO,
  frameUri,
  animFor,
  hasAnim,
  persoDe,
  ANIM_IDS,
  VERSIONS,
  ANIM_ROOT,
} from '../lib/menus/muscuAnim';
import { EXERCISES } from '../lib/menus/muscuExercises';
import { cleanMuscu, defaultMuscu } from '../lib/menus/muscu';
import { prefetchAll, isReady } from '../lib/menus/muscuPrefetch';

describe('muscuAnim', () => {
  test('registre : affiche en ligne, nombre d’images et rythme', () => {
    const a = animFor('goblet-squat');
    expect(a).toMatchObject({ id: 'goblet-squat', perso: 'f', count: 24, fps: 10 });
    expect(a.poster.uri).toBe(`${ANIM_ROOT}/v${VERSIONS.f}/goblet-squat/affiche.webp`);
    expect(a.frames).toBeUndefined();
    ANIM_IDS.forEach((id) => expect([24, 36, 48, 72]).toContain(animFor(id).count));
  });

  test('chaque exercice de la bibliothèque a son animation, femme et homme', () => {
    expect(EXERCISES.length).toBeGreaterThan(700);
    ['f', 'm'].forEach((p) =>
      expect(EXERCISES.filter((x) => !animFor(x.id, p)).map((x) => x.id)).toEqual([])
    );
  });

  test('yoga : rythme lent de 6 i/s', () => {
    const yoga = ANIM_IDS.filter((id) => id.startsWith('yoga-'));
    expect(yoga.length).toBeGreaterThan(100);
    yoga.forEach((id) => expect(animFor(id)).toMatchObject({ id, fps: 6 }));
  });

  test('femme ou homme : deux séries, adresses différentes', () => {
    expect(animFor('burpees', 'm').perso).toBe('m');
    expect(frameUri('burpees', 0, 'm')).toBe(`${ANIM_ROOT}/v${VERSIONS.m}/burpees/f01.webp`);
    expect(frameUri('burpees', 0, 'm')).not.toBe(frameUri('burpees', 0, 'f'));
    expect(animFor('burpees', 'autre')).toBe(animFor('burpees', 'f'));
  });

  test('persoDe : le choix, sinon le sexe de la fiche, sinon la femme', () => {
    expect(persoDe({ animPerso: 'm', sex: 'f' })).toBe('m');
    expect(persoDe({ animPerso: null, sex: 'm' })).toBe('m');
    expect(persoDe({ animPerso: 'x' })).toBe('f');
    expect(persoDe(null)).toBe('f');
    expect(persoDe(undefined)).toBe('f');
  });

  test('fiche : le choix femme ou homme est gardé, une valeur inconnue est retirée', () => {
    expect(defaultMuscu().animPerso).toBeNull();
    expect(cleanMuscu({ ...defaultMuscu(), animPerso: 'm' }).animPerso).toBe('m');
    expect(cleanMuscu({ ...defaultMuscu(), animPerso: 'x' }).animPerso).toBeNull();
    expect(cleanMuscu({ ...defaultMuscu(), sex: 'm' }).animPerso).toBeNull();
  });

  test('bips de rythme toujours présents après régénération', () => {
    ['tic', 'tac', 'fin'].forEach((k) => expect(AUDIO.beat[k]).toBeTruthy());
  });

  test('versions courtes et ANIM_ROOT sur CloudFront', () => {
    ['f', 'm'].forEach((p) => expect(VERSIONS[p]).toMatch(/^[0-9a-f]{10}$/));
    expect(ANIM_ROOT).toBe('https://d24hrna6wu3lb7.cloudfront.net/uploads/list-muscu/anim');
  });

  test('frameUri : adresse versionnée, numérotée à partir de f01', () => {
    expect(frameUri('burpees', 0)).toBe(`${ANIM_ROOT}/v${VERSIONS.f}/burpees/f01.webp`);
    expect(frameUri('burpees', 23)).toBe(`${ANIM_ROOT}/v${VERSIONS.f}/burpees/f24.webp`);
  });

  test('frameUri : index hors limites ou exercice inconnu = null', () => {
    expect(frameUri('burpees', animFor('burpees').count)).toBeNull();
    expect(frameUri('burpees', -1)).toBeNull();
    expect(frameUri('burpees', 1.5)).toBeNull();
    expect(frameUri('inconnu', 0)).toBeNull();
    expect(frameUri(undefined, 0)).toBeNull();
  });

  test('animFor / hasAnim : id inconnu, vide ou hérité', () => {
    expect(animFor('inconnu')).toBeNull();
    expect(animFor(null)).toBeNull();
    expect(animFor('toString')).toBeNull();
    expect(hasAnim('burpees')).toBe(true);
    expect(hasAnim('inconnu')).toBe(false);
    expect(hasAnim('')).toBe(false);
  });
});

describe('prefetchAll', () => {
  test('tout prêt : vrai, mémorisé, limite de concurrence respectée', async () => {
    let enCours = 0;
    let max = 0;
    const prefetch = jest.fn(async () => {
      enCours++;
      max = Math.max(max, enCours);
      await new Promise((r) => setTimeout(r, 1));
      enCours--;
      return true;
    });
    const uris = Array.from({ length: 10 }, (_, i) => `https://x/a/f${i}.webp`);
    expect(await prefetchAll(uris, prefetch, { limit: 3 })).toBe(true);
    expect(prefetch).toHaveBeenCalledTimes(10);
    expect(max).toBeLessThanOrEqual(3);
    expect(isReady(uris[0])).toBe(true);
    // Déjà prêt : aucun nouveau téléchargement.
    expect(await prefetchAll(uris, prefetch)).toBe(true);
    expect(prefetch).toHaveBeenCalledTimes(10);
  });

  test('un échec (hors ligne) : faux, sans rejet, plus de nouveaux téléchargements', async () => {
    const prefetch = jest.fn(async (u) => {
      if (u.endsWith('f1.webp')) throw new Error('offline');
      return true;
    });
    const uris = Array.from({ length: 8 }, (_, i) => `https://x/b/f${i}.webp`);
    expect(await prefetchAll(uris, prefetch, { limit: 1 })).toBe(false);
    expect(prefetch).toHaveBeenCalledTimes(2);
    expect(isReady(uris[0])).toBe(false);
  });

  test('abandon (démontage) : arrêt et faux', async () => {
    let cancelled = false;
    const prefetch = jest.fn(async () => {
      cancelled = true;
      return true;
    });
    const uris = Array.from({ length: 5 }, (_, i) => `https://x/c/f${i}.webp`);
    expect(await prefetchAll(uris, prefetch, { limit: 1, isCancelled: () => cancelled })).toBe(
      false
    );
    expect(prefetch).toHaveBeenCalledTimes(1);
    expect(isReady(uris[0])).toBe(false);
  });

  test('sans Image.prefetch ou liste vide : faux', async () => {
    expect(await prefetchAll(['https://x/d/f0.webp'], undefined)).toBe(false);
    expect(await prefetchAll([], async () => true)).toBe(false);
  });

  test('délai dépassé : faux', async () => {
    const prefetch = () => new Promise(() => {});
    expect(await prefetchAll(['https://x/e/f0.webp'], prefetch, { timeoutMs: 5 })).toBe(false);
  });
});

describe('animation du mouvement le plus proche', () => {
  test('tractions négatives : image des tractions', () => {
    expect(animFor('tractions-negatives')).toBe(animFor('tractions'));
    expect(hasAnim('tractions-negatives')).toBe(true);
    expect(frameUri('tractions-negatives', 0)).toBe(frameUri('tractions', 0));
    expect(ANIM_IDS).not.toContain('tractions-negatives');
  });

  test('un exercice qui a sa propre animation ne prend pas celle du voisin', () => {
    expect(animFor('curl-inverse-barre').id).toBe('curl-inverse-barre');
    expect(animFor('shrug-barre').id).toBe('shrug-barre');
    expect(animFor('pompes-genoux').id).toBe('pompes-genoux');
    expect(animFor('tractions-elastique').id).toBe('tractions-elastique');
    expect(animFor('squat-bulgare-poids-corps').id).toBe('squat-bulgare-poids-corps');
  });
});
