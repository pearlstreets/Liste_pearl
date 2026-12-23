// Ce que les Menus ont mis au panier de cet appareil, par semaine : { '<lundi>': [{ key, q, art, u }] }.
// Rien n'est supposé acheté : à chaque lecture, l'article est cherché dans le panier (il compte), puis dans les
// commandes passées depuis (il est payé, noté au registre du compte). Ni l'un ni l'autre : il ne compte plus.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { estObjet } from './util';
import { memeArticle } from '../panier';
import { KEY_CART, KEY_ORDER_HISTORY } from '../constants';
import { loadPanierMenus, updatePanierMenus, updateEnvois } from './storage';
import { PANIER, cleEnvoi, entreeDe } from './envois';

let chaine = Promise.resolve();
const aLaSuite = (fn) => {
  const r = chaine.then(fn, fn);
  chaine = r.then(
    () => undefined,
    () => undefined
  );
  return r;
};

// Tableau enregistré, ou null si la lecture échoue.
async function lireTableau(cle) {
  try {
    const raw = await AsyncStorage.getItem(cle);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter(estObjet) : null;
  } catch {
    return null;
  }
}

const memeNote = (a, b) => a.key === b.key && a.u === b.u && memeArticle(a.art, b.art);

/** Quantités encore dans le panier : { clé: n }. Ce qui a été payé passe au registre des achats. */
export function encoreAuPanier(week) {
  return aLaSuite(async () => {
    const notes = (await loadPanierMenus())[String(week || '')] || [];
    const out = {};
    if (!notes.length) return out;
    const panier = await lireTableau(KEY_CART);
    const commandes = (await lireTableau(KEY_ORDER_HISTORY)) || [];
    const payes = [];
    for (const x of notes) {
      // Panier illisible : compté comme présent, pour ne jamais doubler.
      if (!panier || panier.some((it) => memeArticle(it, x.art)))
        out[x.key] = (out[x.key] || 0) + x.q;
      else if (
        commandes.some(
          (c) =>
            new Date(c.date).getTime() >= x.u &&
            Array.isArray(c.items) &&
            c.items.some((it) => memeArticle(it, x.art))
        )
      )
        payes.push(x);
    }
    if (payes.length) {
      const k = cleEnvoi(PANIER, week);
      const r = await updateEnvois((all) => {
        const e = entreeDe(all, PANIER, week);
        for (const x of payes) e.p[x.key] = (e.p[x.key] || 0) + x.q;
        return { ...all, [k]: e };
      });
      if (r.ok)
        await updatePanierMenus((all) => ({
          ...all,
          [String(week || '')]: (all[String(week || '')] || []).filter(
            (x) => !payes.some((p) => memeNote(p, x))
          ),
        }));
    }
    return out;
  });
}

/** Retient ce qui vient d'être mis au panier : entrees = [{ key, q, item }] ; `avant` = panier d'avant l'ajout. */
export function noterAuPanier(week, entrees, avant, u = Date.now()) {
  return aLaSuite(() =>
    updatePanierMenus((all) => {
      const k = String(week || '');
      const deja = Array.isArray(avant) ? avant : [];
      const meme = (x, key, item) => x.key === key && memeArticle(item, x.art);
      const nouvelles = entrees.map(({ key, q, item }) => ({
        key,
        // Article déjà au panier pour cette ligne : la quantité s'ajoute. Retiré du panier entre-temps : remplacée.
        q:
          q +
          (deja.some((it) => memeArticle(it, item))
            ? (all[k] || []).filter((x) => meme(x, key, item)).reduce((a, x) => a + x.q, 0)
            : 0),
        u,
        art: {
          name: item.name,
          shop: item.shop,
          productId: item.productId,
          ...(item.variant ? { variant: item.variant } : {}),
        },
      }));
      const gardes = (all[k] || []).filter((x) => !nouvelles.some((n) => meme(x, n.key, n.art)));
      return { ...all, [k]: [...gardes, ...nouvelles] };
    })
  );
}
