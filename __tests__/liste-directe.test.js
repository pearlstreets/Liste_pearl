// Liste en direct : fusion champ par champ, article confié, versions lues, conflit entre deux comptes.
import { toListItems } from '../lib/menus/shopping';
import { ajouterArticle } from '../lib/rechercheGlobale';
import { fusionnerArticles, fusionnerSynchro, memeContenuListe } from '../lib/fusionListe';
import {
  annulerEdition, appliquerOps, changementsDirect, confier, estConflitVersion, fusionConflit, lireVersion, nomPersonne, personnesListe,
} from '../screens/list/logiqueListe';

const art = (id, name, plus) => ({ id, name, qty: 1, unit: 'u', crossed: false, selected: true, ...plus });
const noms = (l) => l.map((x) => x.name);

describe('fusion champ par champ', () => {
  const base = [art('a', 'Lait')];
  test('quantité changée ici, coché et confié ailleurs : tout est gardé, identifiant d\'ici', () => {
    const r = fusionnerSynchro([art('a', 'Lait', { qty: 3 })], [art('z', 'Lait', { crossed: true, selected: false, crossedAt: 9, assigne: 7 })], base);
    expect(r).toEqual([{ id: 'a', name: 'Lait', qty: 3, unit: 'u', crossed: true, selected: false, crossedAt: 9, assigne: 7 }]);
  });
  test('même champ changé des deux côtés : la valeur d\'ici', () => {
    expect(fusionnerSynchro([art('a', 'Lait', { qty: 3 })], [art('a', 'Lait', { qty: 5 })], base)[0].qty).toBe(3);
    expect(fusionnerSynchro([art('a', 'Lait', { assigne: 1 })], [art('a', 'Lait', { assigne: 2 })], base)[0].assigne).toBe(1);
  });
  test('plus confié ici, quantité changée ailleurs : la personne reste retirée', () => {
    const r = fusionnerSynchro([art('a', 'Lait')], [art('a', 'Lait', { assigne: 7, qty: 2 })], [art('a', 'Lait', { assigne: 7 })])[0];
    expect(r.qty).toBe(2);
    expect('assigne' in r).toBe(false);
  });
  test('la date de coche suit l\'état coché', () => {
    const r = fusionnerSynchro([art('a', 'Lait', { crossed: true, crossedAt: 5 })], [art('a', 'Lait', { qty: 2, crossedAt: 1 })], base)[0];
    expect(r).toMatchObject({ crossed: true, crossedAt: 5, qty: 2, selected: false });
  });
  test('supprimé ailleurs : disparaît, sauf modifié ici ; supprimé ici : ne revient pas', () => {
    expect(fusionnerSynchro(base, [], base)).toEqual([]);
    expect(fusionnerSynchro([art('a', 'Lait', { qty: 2 })], [], base)).toHaveLength(1);
    expect(fusionnerSynchro([], base, base)).toEqual([]);
  });
  test('ajouté des deux côtés : un seul article, avec la personne choisie ailleurs', () => {
    const r = fusionnerSynchro([art('a', 'Pain')], [art('b', 'pain', { assigne: 7 })], []);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: 'a', assigne: 7 });
  });
  test('ordre du serveur, sauf si l\'ordre a été changé ici', () => {
    const [a, b, c] = [art('a', 'A'), art('b', 'B'), art('c', 'C')];
    expect(noms(fusionnerSynchro([a, b, c], [c, a, b], [a, b, c]))).toEqual(['C', 'A', 'B']);
    expect(noms(fusionnerSynchro([b, a, c], [c, a, b], [a, b, c]))).toEqual(['B', 'A', 'C']);
    // Ajouté ici derrière A : reste derrière A.
    expect(noms(fusionnerSynchro([a, art('n', 'N'), b, c], [c, a, b], [a, b, c]))).toEqual(['C', 'A', 'N', 'B']);
  });
  test('entrées jamais modifiées', () => {
    const l = [art('a', 'Lait', { qty: 2 })];
    const s = [art('a', 'Lait', { assigne: 3 })];
    const avant = JSON.stringify([l, s, base]);
    fusionnerSynchro(l, s, base);
    expect(JSON.stringify([l, s, base])).toBe(avant);
  });
});

describe('memeContenuListe', () => {
  test('identifiant, date de coche et valeurs par défaut ne comptent pas', () => {
    expect(memeContenuListe([art('a', 'Lait', { crossedAt: 1 })], [{ id: 'z', name: 'Lait', qty: 1, selected: true, assigne: null }])).toBe(true);
    expect(memeContenuListe(null, [])).toBe(true);
  });
  test('personne, quantité ou ordre différents : listes différentes', () => {
    expect(memeContenuListe([art('a', 'Lait')], [art('a', 'Lait', { assigne: 7 })])).toBe(false);
    expect(memeContenuListe([art('a', 'Lait')], [art('a', 'Lait', { qty: 2 })])).toBe(false);
    expect(memeContenuListe([art('a', 'A'), art('b', 'B')], [art('b', 'B'), art('a', 'A')])).toBe(false);
  });
});

describe('opération assign', () => {
  test('confie, change de personne, puis plus personne ; nom sans casse', () => {
    const un = appliquerOps([art('a', 'Lait')], [{ op: 'assign', name: 'lait', to: 7 }]);
    expect(un[0].assigne).toBe(7);
    expect(appliquerOps(un, [{ op: 'assign', name: 'Lait', to: 8 }])[0].assigne).toBe(8);
    expect('assigne' in appliquerOps(un, [{ op: 'assign', name: 'Lait', to: null }])[0]).toBe(false);
  });
  test('même nom dans deux unités : confiés ensemble, comme le serveur', () => {
    const deux = [art('a', 'Lait', { unit: 'L' }), art('b', 'Lait')];
    expect(appliquerOps(deux, [{ op: 'assign', name: 'lait', to: 7 }]).map((x) => x.assigne)).toEqual([7, 7]);
  });
  test('même nom dans deux unités : `unit` les départage ; article seul : confié même si son unité a changé', () => {
    const deux = [art('a', 'Lait', { unit: 'L', assigne: 8 }), art('b', 'Lait')];
    expect(appliquerOps(deux, [{ op: 'assign', name: 'lait', unit: 'u', to: 7 }]).map((x) => x.assigne)).toEqual([8, 7]);
    expect(appliquerOps(deux.slice(0, 1), [{ op: 'assign', name: 'lait', unit: 'u', to: 7 }])[0].assigne).toBe(7);
  });
  test('acheté puis remis : plus confié ; encore à acheter : inchangé', () => {
    const add = [{ op: 'add', item: { name: 'Lait', qty: 2, unit: 'u' } }];
    expect('assigne' in appliquerOps([art('a', 'Lait', { crossed: true, assigne: 7 })], add)[0]).toBe(false);
    expect(appliquerOps([art('a', 'Lait', { assigne: 7 })], add)[0].assigne).toBe(7);
    const ajout = [{ name: 'Lait', qty: 2, unit: 'u' }];
    expect('assigne' in fusionnerArticles([art('a', 'Lait', { crossed: true, assigne: 7 })], ajout)[0]).toBe(false);
    expect(fusionnerArticles([art('a', 'Lait', { assigne: 7 })], ajout)[0].assigne).toBe(7);
  });
  test('remis par la recherche ou par Menus : plus confié s\'il était acheté, sinon inchangé', () => {
    const ligne = [{ key: 'ail', name: 'Ail', buyQty: 1, unit: 'u' }];
    for (const crossed of [true, false]) {
      const items = [art('a', 'Ail', { crossed, assigne: 7 })];
      const attendu = crossed ? undefined : 7;
      expect(ajouterArticle(items, 'ail').items[0].assigne).toBe(attendu);
      const r = toListItems(ligne, () => 'Ail', items);
      const l = Array.isArray(r) ? r : r.items;
      expect(l).toHaveLength(1);
      expect(l[0].crossed).toBe(false);
      expect(l[0].assigne).toBe(attendu);
    }
  });
  test('« Annuler » ne remet que ce qui a été changé dans la feuille', () => {
    const avant = { id: 'a', qty: 1, unit: 'u', assigne: null };
    // Une autre personne a changé la quantité et confié l'article pendant ce temps.
    const recu = [art('a', 'Lait', { qty: 5, unit: 'L', assigne: 7 }), art('b', 'Pain')];
    expect(annulerEdition(recu, avant, new Set())).toBe(recu);
    expect(annulerEdition(recu, avant, new Set(['unit']))[0]).toMatchObject({ qty: 5, unit: 'u', assigne: 7 });
    expect(annulerEdition(recu, avant, new Set(['qty']))[0]).toMatchObject({ qty: 1, unit: 'L', assigne: 7 });
    const r = annulerEdition(recu, avant, new Set(['assigne']));
    expect('assigne' in r[0]).toBe(false);
    expect(r[0].qty).toBe(5);
    expect(r[1]).toBe(recu[1]);
  });
  test('article absent : rien ; article confié : le reste ne bouge pas', () => {
    expect(appliquerOps([], [{ op: 'assign', name: 'Lait', to: 7 }])).toEqual([]);
    const it = art('a', 'Lait', { qty: 4, crossed: true });
    expect(confier(it, 7)).toEqual({ ...it, assigne: 7 });
    expect(it.assigne).toBeUndefined();
  });
  test('personnes : vide si je suis seul ou si le serveur est plus ancien', () => {
    expect(personnesListe(undefined)).toEqual([]);
    expect(personnesListe([{ id: 1 }])).toEqual([]);
    expect(personnesListe([{ id: 1 }, null, { id: 2 }, { name: 'x' }])).toEqual([{ id: 1 }, { id: 2 }]);
    expect(nomPersonne({ username: 'u', display_name: 'Léa' })).toBe('Léa');
    expect(nomPersonne(null)).toBe('');
  });
});

describe('changementsDirect', () => {
  const rep = (d) => ({ status: true, data: { mine: 4, lists: { 9: 2 }, granted: 1, interval_ms: 3000, ...d } });
  const connu = { mine: 4, listes: [{ share_id: 9, version: 2 }] };
  test('rien de neuf', () => {
    expect(changementsDirect(rep(), connu)).toEqual({ maListe: false, recues: false, donnees: 1, partage: true, intervalle: 3000, signature: '4|9:2' });
  });
  test('ma liste, une liste reçue, un partage gagné ou perdu', () => {
    expect(changementsDirect(rep({ mine: 5 }), connu)).toMatchObject({ maListe: true, recues: false });
    expect(changementsDirect(rep({ lists: { 9: 3 } }), connu)).toMatchObject({ maListe: false, recues: true });
    expect(changementsDirect(rep({ lists: { 9: 2, 10: 1 } }), connu).recues).toBe(true);
    expect(changementsDirect(rep({ lists: {}, granted: 0 }), connu)).toMatchObject({ recues: true, partage: false });
  });
  test('ma liste pas encore lue : pas de relecture', () => {
    expect(changementsDirect(rep({ mine: 9 }), { ...connu, mine: null }).maListe).toBe(false);
  });
  test('réponse illisible : null ; intervalle absent : arrêt', () => {
    for (const r of [null, {}, { status: false, data: rep().data }, rep({ mine: 'x' }), rep({ lists: null })]) expect(changementsDirect(r, connu)).toBeNull();
    expect(changementsDirect(rep({ interval_ms: undefined }), connu).intervalle).toBe(0);
  });
});

describe('conflit 409', () => {
  test('fusion à partir de la version dont on partait : suppression et coche de l\'autre gardées', () => {
    const avant = [art('a', 'Lait'), art('b', 'Pain'), art('c', 'Riz')];
    const local = [art('a', 'Lait', { qty: 2 }), art('b', 'Pain'), art('c', 'Riz'), art('d', 'Sel')];
    const serveur = [art('a', 'Lait', { crossed: true, selected: false }), art('c', 'Riz', { assigne: 7 })];
    const r = fusionConflit(local, serveur, avant);
    expect(noms(r)).toEqual(['Lait', 'Riz', 'Sel']);
    expect(r[0]).toMatchObject({ qty: 2, crossed: true });
    expect(r[1].assigne).toBe(7);
  });
  test('version de départ inconnue : union, rien de perdu', () => {
    expect(noms(fusionConflit([art('a', 'Lait')], [art('b', 'Pain')])).sort()).toEqual(['Lait', 'Pain']);
  });

  // Deux téléphones, un serveur en mémoire qui refuse une version dépassée.
  const serveur = () => {
    let etat = { items: [], version: 1 };
    return {
      lire: () => JSON.parse(JSON.stringify({ status: true, data: etat })),
      ecrire: (items, base) => {
        if (base !== etat.version) return { status: false, conflict: true, data: { ...etat, conflict: true } };
        etat = { items: JSON.parse(JSON.stringify(items)), version: etat.version + 1 };
        return { status: true, data: etat };
      },
    };
  };
  const synchro = (srv, tel, pendant) => {
    const lu = srv.lire();
    let vue = lu.data.items;
    let f = fusionnerSynchro(tel.items, vue, tel.base);
    if (pendant) pendant();
    if (!memeContenuListe(f, vue)) {
      let env = srv.ecrire(f, lireVersion(lu));
      if (env.status === false) {
        f = fusionConflit(f, env.data.items, vue);
        vue = env.data.items;
        env = srv.ecrire(f, env.data.version);
      }
      expect(env.status).toBe(true);
    }
    tel.items = f;
    tel.base = f;
  };
  test('deux comptes modifient en même temps : tout est gardé et les deux finissent pareils', () => {
    const srv = serveur();
    const A = { items: [art('a1', 'Lait'), art('a2', 'Pain')], base: [] };
    const B = { items: [], base: [] };
    synchro(srv, A);
    synchro(srv, B);
    expect(noms(B.items)).toEqual(['Lait', 'Pain']);
    A.items = A.items.map((x) => (x.name === 'Lait' ? confier({ ...x, qty: 6 }, 2) : x));
    B.items = B.items.map((x) => (x.name === 'Lait' ? { ...x, crossed: true, selected: false, crossedAt: 8 } : x)).filter((x) => x.name !== 'Pain');
    synchro(srv, A, () => synchro(srv, B)); // B écrit entre la lecture et l'envoi de A : 409
    synchro(srv, B);
    expect(memeContenuListe(A.items, B.items)).toBe(true);
    expect(A.items).toHaveLength(1);
    expect(A.items[0]).toMatchObject({ name: 'Lait', qty: 6, assigne: 2, crossed: true });
    // Plus rien à envoyer : pas d'aller-retour sans fin.
    const v = srv.lire().data.version;
    synchro(srv, A);
    synchro(srv, B);
    expect(srv.lire().data.version).toBe(v);
  });
  test('reconnu seulement sur une réponse de conflit', () => {
    expect(estConflitVersion({ status: true, data: { items: [], version: 2 } })).toBe(false);
    expect(estConflitVersion(null)).toBeFalsy();
  });
});

describe('branchements de l écran Ma liste', () => {
  const src = require('fs').readFileSync(`${__dirname}/../screens/list/ListScreen.js`, 'utf8').replace(/\r/g, '');
  test('direct actif dès que l invité accepte, sans quitter l écran', () => {
    expect(src).toMatch(/useListeDirecte\(ecranVisible && isLoggedIn && \([^\n]*\|\| membres\.length > 0\)/);
  });
  test('article confié par un invité dans ma liste : « Ma liste » s ouvre', () => {
    const f = src.slice(src.indexOf('const ouvrirListeConfiee ='), src.indexOf('}, [monId]);'));
    expect(f).toMatch(/String\(monId\) === owner\) \{\s*oublierListeConfiee\(\);\s*switchOwnListRef\.current\(DEFAULT_LIST_ID\)/);
  });
  test('déconnexion et changement de compte : personnes et version oubliées', () => {
    for (const ev of ["addListener('USER_DATA_CLEARED'", 'addListener(EVENEMENT_CHANGEMENT_COMPTE']) {
      const i = src.indexOf(ev);
      expect(i).toBeGreaterThan(0);
      const f = src.slice(i, src.indexOf('return () =>', i));
      expect(f).toContain('setMembres([])');
      expect(f).toContain('maVersionRef.current = null');
    }
  });
});
