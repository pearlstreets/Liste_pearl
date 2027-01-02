// Données de l'écran Rayons et de « Votre liste magique » : produits des
// boutiques (cache partagé lib/shopsCache), favoris produits, quantités déjà
// au panier, commandes réelles. Ajout au panier comme l'onglet Boutiques.
import React from 'react';
import { DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { peekShops, loadShops, hydrateShops, subscribeShops } from '../../../lib/shopsCache';
import { getProductOptions } from '../../../services/products';
import { getMarketplaceOrdersBrut } from '../../../services/orders';
import { KEY_CART, KEY_FAV_PRODUCTS, KEY_ORDER_HISTORY } from '../../../lib/constants';
import { modifierFavoris, onFavorisChange } from '../../../lib/favorisCompte';
import { ajouterAuPanier } from '../../../lib/panier';
import { modifierPanier } from '../../../lib/panierServeur';
import { optionDOffice, varianteDeLOption } from '../../../lib/variantes';
import { sousCategorie } from '../../../lib/sousCategorie';
import {
  aplatirProduits,
  extraireAchats,
  produitsHabituels,
  basculerFavori,
  quantitesAuPanier,
  articleDepuisProduit,
} from '../../../lib/rayons';
import { prixSurDemande, panierAvecProduit } from '../logiqueAcheter';
import { noterEtape } from '../../../services/ecransUsage';

const SLUG = 'product_purchase';
const DUREE_ACHATS_MS = 5 * 60 * 1000;
let _achats = null; // { at, promise }

const lireJson = async (cle) => {
  try {
    const raw = await AsyncStorage.getItem(cle);
    const v = raw ? JSON.parse(raw) : null;
    return Array.isArray(v) ? v : [];
  } catch (_) {
    return [];
  }
};

// Achats réels (serveur + appareil), gardés 5 minutes.
function lireAchats(force) {
  if (!force && _achats && Date.now() - _achats.at < DUREE_ACHATS_MS) return _achats.promise;
  const promise = Promise.all([getMarketplaceOrdersBrut(), lireJson(KEY_ORDER_HISTORY)])
    .then(([serveur, local]) => extraireAchats(serveur, local))
    .catch(() => []);
  _achats = { at: Date.now(), promise };
  return promise;
}

// Produits des boutiques proches, à plat. { produits, chargement, incomplet, erreur, recharger }.
// `partiel` : premières boutiques montrées dès leur arrivée (`incomplet` jusqu'à la liste entière).
export function useProduitsBoutiques(actif = true, { partiel = false } = {}) {
  const [boutiques, setBoutiques] = React.useState(() => peekShops(SLUG) || []);
  const [chargement, setChargement] = React.useState(() => !(peekShops(SLUG) || []).length);
  const [incomplet, setIncomplet] = React.useState(false);
  const [erreur, setErreur] = React.useState(false);
  const charger = React.useCallback(async (force) => {
    setErreur(false);
    try {
      const deja = await hydrateShops(SLUG);
      if (deja && deja.length) {
        setBoutiques(deja);
        setChargement(false);
      }
      const premieres = partiel && !(deja && deja.length) ? (arr) => {
        setIncomplet(true);
        setBoutiques((prev) => (prev.length ? prev : arr));
        setChargement(false);
      } : null;
      const l = await loadShops(SLUG, { force: !!force, onPartiel: premieres });
      if (Array.isArray(l) && l.length) setBoutiques(l);
    } catch (_) {
      setErreur(true);
    } finally {
      setIncomplet(false);
      setChargement(false);
    }
  }, [partiel]);
  React.useEffect(() => {
    if (!actif) return undefined;
    charger(false);
    return subscribeShops(SLUG, (d) => {
      if (Array.isArray(d) && d.length) setBoutiques(d);
    });
  }, [actif, charger]);
  const produits = React.useMemo(() => aplatirProduits(boutiques), [boutiques]);
  return {
    produits,
    chargement: chargement && !produits.length,
    incomplet,
    erreur: erreur && !produits.length,
    recharger: () => charger(true),
  };
}

// Favoris produits (par nom) : { favoris, estFavori, basculer }.
export function useFavorisProduits(actif = true) {
  const [favoris, setFavoris] = React.useState([]);
  React.useEffect(() => {
    if (!actif) return undefined;
    const relire = () => { lireJson(KEY_FAV_PRODUCTS).then(setFavoris); };
    relire();
    return onFavorisChange(relire); // changés par le compte
  }, [actif]);
  const noms = React.useMemo(() => new Set(favoris.map((f) => f && f.name)), [favoris]);
  const basculer = React.useCallback(async (p) => {
    try {
      setFavoris(await modifierFavoris(KEY_FAV_PRODUCTS, (l) => basculerFavori(l, p), p));
    } catch (_) {}
  }, []);
  return { favoris, estFavori: (p) => !!p && noms.has(p.name), basculer };
}

// Quantités déjà au panier, relues à chaque ajout.
export function useQuantitesPanier() {
  const [qtes, setQtes] = React.useState({});
  React.useEffect(() => {
    let vivant = true;
    // Aucune mise à jour après le démontage (lecture encore en cours).
    const relire = () =>
      lireJson(KEY_CART).then((c) => {
        if (vivant) setQtes(quantitesAuPanier(c));
      });
    relire();
    const a = DeviceEventEmitter.addListener('CART_UPDATED', relire);
    const b = DeviceEventEmitter.addListener('CART_COUNT_CHANGED', relire);
    return () => {
      vivant = false;
      a.remove();
      b.remove();
    };
  }, []);
  return qtes;
}

// Produits habituels : { habituels, pret } (pret = commandes lues).
export function useProduitsHabituels(produits, favoris, actif = true) {
  const [achats, setAchats] = React.useState(null);
  React.useEffect(() => {
    if (!actif) return undefined;
    let vivant = true;
    lireAchats(false).then((a) => {
      if (vivant) setAchats(a);
    });
    return () => {
      vivant = false;
    };
  }, [actif]);
  const habituels = React.useMemo(
    () => (achats ? produitsHabituels({ achats, favoris, produits }) : []),
    [achats, favoris, produits]
  );
  return { habituels, pret: achats !== null };
}

// Ajout au panier d'un produit. Sans option ou avec une seule option
// disponible : ajouté tout de suite (rend { ajoute: true }). Plusieurs
// options : rend { options } pour que l'écran fasse choisir.
export async function ajouterProduit(p, option) {
  // Produit sans prix (« Prix sur demande ») : jamais au panier.
  if (prixSurDemande(p)) return { ajoute: false };
  let opt = option || null;
  if (!opt) {
    let o = p.options;
    if (o === undefined) {
      try {
        o = await getProductOptions(p.id, p.shopId);
      } catch (_) {
        o = null;
      }
    }
    const liste = o && Array.isArray(o.options) ? o.options : [];
    if (liste.length) {
      opt = optionDOffice(liste);
      if (!opt) return { options: o };
    }
  }
  const stock = opt && opt.stock !== null && opt.stock !== undefined ? opt.stock : null;
  const article = articleDepuisProduit(p, {
    variant: varianteDeLOption(opt),
    stock,
    detail: sousCategorie(p) || p.description || '',
  });
  // Panier illisible : l'erreur remonte, rien n'est écrit (jamais un panier écrasé).
  await modifierPanier((panier) => ajouterAuPanier(panier, [article]));
  DeviceEventEmitter.emit('CART_UPDATED');
  noterEtape('article_panier');
  return { ajoute: true };
}

// Ajout depuis la fiche produit (Boutiques, Rayons) : quantité, option et
// instructions spéciales, règle de panierAvecProduit. Rend true si le panier a
// été écrit ; false sans rien écrire (produit sans prix, panier illisible).
export async function enregistrerDansPanier(shop, product, { qty = 1, option = null, note = '' } = {}) {
  if (prixSurDemande(product)) return false;
  let suite = null;
  await modifierPanier((panier) => {
    suite = panierAvecProduit(panier, shop, product, {
      qty,
      option,
      note,
      detail: sousCategorie(product) || product.description || '',
    });
    return suite || panier;
  });
  if (!suite) return false;
  DeviceEventEmitter.emit('CART_UPDATED');
  noterEtape('article_panier');
  return true;
}
