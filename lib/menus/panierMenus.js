// Ce que les Menus ont mis au panier de cet appareil, par semaine : { '<lundi>': [{ key, q, n, art, u, c, p }] }.
//   q quantité demandée par le menu, n quantité du produit mise au panier pour elle
//   c { commande: quantité du produit payée }, p part de q déjà notée comme achetée au registre du compte
// Rien n'est supposé acheté : à chaque lecture, l'article est cherché dans les commandes passées depuis (payé, noté
// au registre), puis dans le panier, pour la quantité qui s'y trouve vraiment. Une commande annulée ou remboursée
// ne compte plus, même après coup. Ni payé ni au panier : de nouveau à prendre.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { estObjet, arr } from './util';
import { memeArticle } from '../panier';
import { commandeAnnulee, articleAnnule } from '../annulation';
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
const nombre = (v) => (Number(v) > 0 ? Number(v) : 1);
const idCommande = (c) => String(c.id != null ? c.id : c.date);
const somme = (o) => Object.values(o).reduce((a, n) => a + n, 0);

// Prend jusqu'à `max` dans des lots { it, reste } : une même quantité ne sert jamais deux fois.
function prendre(lots, max, surPrise) {
  let pris = 0;
  for (const l of lots) {
    const x = Math.min(l.reste, max - pris);
    if (!(x > 0)) continue;
    l.reste -= x;
    pris += x;
    if (surPrise) surPrise(l, x);
  }
  return pris;
}

// Répartit commandes et panier entre les notes : c (payé par commande) à jour, et `la` = encore au panier.
function repartir(notes, panier, commandes) {
  const achats = commandes.flatMap((c) => {
    const annulee = commandeAnnulee(c);
    return arr(c.items)
      .filter(estObjet)
      .map((it) => ({
        id: idCommande(c),
        date: new Date(c.date).getTime(),
        it,
        reste: annulee || articleAnnule(c, it) ? 0 : nombre(it.qty),
      }));
  });
  const lots = arr(panier).map((it) => ({ it, reste: nombre(it.qty) }));
  // Ce qui est déjà attribué d'abord. Commande sortie de l'historique : elle reste payée.
  for (const x of notes)
    for (const [id, n] of Object.entries(x.c)) {
      const siens = achats.filter((a) => a.id === id && memeArticle(a.it, x.art));
      if (!siens.length) continue;
      const reste = prendre(siens, n);
      if (reste > 0) x.c[id] = reste;
      else delete x.c[id];
    }
  // Du plus récent au plus ancien : une note restée d'une semaine passée (article retiré du panier sans être
  // commandé) ne prend pas ce qui vient d'être mis au panier.
  for (const x of [...notes].sort((a, b) => (b.u || 0) - (a.u || 0))) {
    prendre(
      achats.filter((a) => a.date >= x.u && memeArticle(a.it, x.art)),
      nombre(x.n) - somme(x.c),
      (a, n) => {
        x.c[a.id] = (x.c[a.id] || 0) + n;
      }
    );
    const manque = nombre(x.n) - somme(x.c);
    // Panier illisible : compté comme présent, pour ne jamais doubler.
    x.la = panier
      ? prendre(
          lots.filter((l) => memeArticle(l.it, x.art)),
          manque
        )
      : Math.max(0, manque);
  }
}

/** Quantités encore dans le panier : { clé: n }. Ce qui a été payé passe au registre des achats. */
export function encoreAuPanier(week) {
  return aLaSuite(async () => {
    const semaine = String(week || '');
    // Toutes les semaines ensemble : elles se partagent le même panier.
    const notes = Object.entries(await loadPanierMenus()).flatMap(([w, l]) =>
      l.map((x) => ({ ...x, w, c: { ...(estObjet(x.c) ? x.c : {}) } }))
    );
    const out = {};
    if (!notes.length) return out;
    const avant = notes.map((x) => JSON.stringify(x.c));
    repartir(notes, await lireTableau(KEY_CART), (await lireTableau(KEY_ORDER_HISTORY)) || []);
    const ecarts = [];
    notes.forEach((x, i) => {
      const n = nombre(x.n);
      if (x.w === semaine && x.la > 0)
        out[x.key] = (out[x.key] || 0) + (x.la >= n ? x.q : (x.q * x.la) / n);
      const paye = somme(x.c);
      // Le registre compte des unités entières.
      const p = paye >= n ? Math.ceil(x.q) : Math.floor((x.q * paye) / n + 1e-9);
      if (p !== (x.p || 0) || JSON.stringify(x.c) !== avant[i])
        ecarts.push({ x, delta: p - (x.p || 0), p });
    });
    if (!ecarts.length) return out;
    const r = await updateEnvois((all) => {
      const suite = { ...all };
      for (const { x, delta } of ecarts) {
        if (!delta) continue;
        const e = entreeDe(suite, PANIER, x.w);
        const champ = delta > 0 ? e.p : e.y;
        champ[x.key] = (champ[x.key] || 0) + Math.abs(delta);
        suite[cleEnvoi(PANIER, x.w)] = e;
      }
      return suite;
    });
    if (r.ok)
      await updatePanierMenus((all) =>
        Object.fromEntries(
          Object.entries(all).map(([w, l]) => [
            w,
            l.map((x) => {
              const v = ecarts.find((y) => y.x.w === w && memeNote(y.x, x));
              return v ? { ...x, c: v.x.c, p: v.p } : x;
            }),
          ])
        )
      );
    return out;
  });
}

/** Retient ce qui vient d'être mis au panier : entrees = [{ key, q, item }] ; `avant` = panier d'avant l'ajout. */
export function noterAuPanier(week, entrees, avant, u = Date.now()) {
  return aLaSuite(() =>
    updatePanierMenus((all) => {
      const k = String(week || '');
      const deja = arr(avant).filter(estObjet);
      // Une note déjà payée, même en partie, est gardée : sa commande peut encore être annulée.
      const remplacee = (x, key, item) =>
        x.key === key && !(x.p > 0) && memeArticle(item, x.art);
      const nouvelles = entrees.map(({ key, q, item }) => {
        const la = deja
          .filter((it) => memeArticle(it, item))
          .reduce((a, it) => a + nombre(it.qty), 0);
        const note = { key, q, n: nombre(item.qty), u };
        // Article déjà au panier pour cette ligne : ce qui s'y trouvait encore s'ajoute.
        for (const x of (all[k] || []).filter((y) => remplacee(y, key, item))) {
          const n = Math.min(nombre(x.n), la);
          note.q += (x.q * n) / nombre(x.n);
          note.n += n;
        }
        note.art = {
          name: item.name,
          shop: item.shop,
          productId: item.productId,
          ...(item.variant ? { variant: item.variant } : {}),
        };
        return note;
      });
      const gardes = (all[k] || []).filter((x) => !nouvelles.some((n) => remplacee(x, n.key, n.art)));
      return { ...all, [k]: [...gardes, ...nouvelles] };
    })
  );
}
