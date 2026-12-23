import { AUDIO, frameUri, animFor, hasAnim, ANIM_IDS, VERSION, ANIM_ROOT } from '../lib/menus/muscuAnim';
import { prefetchAll, isReady } from '../lib/menus/muscuPrefetch';

describe('muscuAnim', () => {
  test('registre : 90 exercices, poster, 24 images à 10 i/s', () => {
    expect(ANIM_IDS.length).toBe(90);
    const a = animFor('goblet-squat');
    expect(a).toMatchObject({ id: 'goblet-squat', count: 24, fps: 10 });
    expect(a.poster).toBeTruthy();
    expect(a.frames).toBeUndefined();
  });

  test('yoga : les 12 postures ont leur image, au rythme lent de 6 i/s', () => {
    const yoga = ANIM_IDS.filter((id) => id.startsWith('yoga-'));
    expect(yoga).toHaveLength(12);
    yoga.forEach((id) => expect(animFor(id)).toMatchObject({ id, count: 24, fps: 6 }));
  });

  test('bips de rythme toujours présents après régénération', () => {
    ['tic', 'tac', 'fin'].forEach((k) => expect(AUDIO.beat[k]).toBeTruthy());
  });

  test('VERSION courte et ANIM_ROOT sur CloudFront', () => {
    expect(VERSION).toMatch(/^[0-9a-f]{10}$/);
    expect(ANIM_ROOT).toBe('https://d24hrna6wu3lb7.cloudfront.net/uploads/list-muscu/anim');
  });

  test('frameUri : adresse versionnée, numérotée à partir de f01', () => {
    expect(frameUri('burpees', 0)).toBe(`${ANIM_ROOT}/v${VERSION}/burpees/f01.webp`);
    expect(frameUri('burpees', 23)).toBe(`${ANIM_ROOT}/v${VERSION}/burpees/f24.webp`);
  });

  test('frameUri : index hors limites ou exercice inconnu = null', () => {
    expect(frameUri('burpees', 24)).toBeNull();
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
  test('tractions avec élastique et négatives : image des tractions', () => {
    expect(animFor('tractions-elastique')).toBe(animFor('tractions'));
    expect(animFor('tractions-negatives')).toBe(animFor('tractions'));
    expect(hasAnim('tractions-elastique')).toBe(true);
    expect(frameUri('tractions-elastique', 0)).toBe(frameUri('tractions', 0));
    expect(ANIM_IDS).not.toContain('tractions-elastique');
  });

  test('variantes du même geste : image de la version de base, jamais un autre mouvement', () => {
    expect(animFor('pompes-genoux')).toBe(animFor('pompes'));
    expect(animFor('pompes-pike-surelevees')).toBe(animFor('pompes-pike'));
    expect(animFor('squat-bulgare-poids-corps')).toBe(animFor('squat-bulgare'));
    expect(animFor('mollets-une-jambe')).toBe(animFor('mollets-poids-corps'));
    expect(animFor('shrug-barre')).toBeNull();
    expect(animFor('adduction-machine')).toBeNull();
  });
});
