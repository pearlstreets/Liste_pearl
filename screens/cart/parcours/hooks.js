// Données du parcours de commande lues sur l'API Pearl Streets : infos des
// boutiques (minimum, adresse), suggestions « Et avec ceci ? », créneaux et
// estimation de livraison. Chaque lecture est gardée quelques minutes et
// n'interrompt jamais le parcours si elle échoue.
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getShopDetails } from '../../../services/shops';
import { getShopCatalogue } from '../../../services/products';
import { getDeliverySlots, getDeliveryEstimate } from '../../../services/delivery';
import { KEY_FAV_PRODUCTS } from '../../../lib/constants';
import {
  lireInfosBoutique,
  creneauxDepuisApi,
  intersecterCreneaux,
  choisirSuggestions,
  fraisEstimes,
} from './logique';

const DUREE_MS = 5 * 60 * 1000;
const _cache = new Map(); // cle -> { at, promise }

function memoriser(cle, lire) {
  const deja = _cache.get(cle);
  if (deja && Date.now() - deja.at < DUREE_MS) return deja.promise;
  const promise = lire();
  _cache.set(cle, { at: Date.now(), promise });
  promise.catch(() => _cache.delete(cle));
  return promise;
}

const infosBoutique = (id) => memoriser('infos:' + id, async () => lireInfosBoutique(await getShopDetails(id)));
const catalogueBoutique = (slug, id) => memoriser('cat:' + slug + ':' + id, () => getShopCatalogue(slug, id));

// { [companyId]: infos } des boutiques du panier (minimum, adresse, coords).
export function useInfosBoutiques(companyIds) {
  const cle = [...new Set((companyIds || []).filter((x) => x != null).map(String))].sort().join(',');
  const [infos, setInfos] = React.useState({});
  React.useEffect(() => {
    let vivant = true;
    const ids = cle ? cle.split(',') : [];
    ids.forEach((id) => {
      infosBoutique(id)
        .then((info) => {
          if (vivant && info) setInfos((prev) => (prev[id] === info ? prev : { ...prev, [id]: info }));
        })
        .catch(() => {});
    });
    return () => {
      vivant = false;
    };
  }, [cle]);
  return infos;
}

// Suggestions « Et avec ceci ? » de la première boutique cochée qui en a au
// moins deux : { groupe, produits }, ou null (la feuille ne s'ouvre pas).
export function useSuggestions(groupes, panier) {
  const cle = (groupes || [])
    .map((g) => `${g.companyId}:${g.category || ''}`)
    .join('|');
  const panierCle = (panier || []).map((it) => (it && (it.productId ?? it.name)) || '').join('|');
  const [res, setRes] = React.useState(null);
  React.useEffect(() => {
    let vivant = true;
    (async () => {
      let favoris = [];
      try {
        const raw = await AsyncStorage.getItem(KEY_FAV_PRODUCTS);
        favoris = raw ? JSON.parse(raw) || [] : [];
      } catch (_) {}
      for (const g of groupes || []) {
        if (g.companyId == null) continue;
        let catalogue = null;
        try {
          catalogue = await catalogueBoutique(g.category || 'product_purchase', g.companyId);
        } catch (_) {}
        const produits = choisirSuggestions({ catalogue, favoris, panier });
        if (produits.length) {
          if (vivant) setRes({ groupe: g, produits });
          return;
        }
      }
      if (vivant) setRes(null);
    })();
    return () => {
      vivant = false;
    };
    // groupes et panier sont lus par leurs clés.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, panierCle]);
  return res;
}

// Catalogue d'une boutique (bouton « Changer » d'une ligne du panier).
export function lireCatalogue(slug, companyId) {
  return catalogueBoutique(slug || 'product_purchase', companyId).catch(() => null);
}

// Créneaux de l'API pour un jour, communs aux boutiques du panier. null tant
// que rien n'est lu ou si tous les appels échouent (repli côté écran).
export function useCreneauxApi({ actif, date, companyIds }) {
  const ids = [...new Set((companyIds || []).filter((x) => x != null).map(String))].sort();
  const cle = actif && date ? date + '#' + ids.join(',') : '';
  const [etat, setEtat] = React.useState({ cle: '', creneaux: null, chargement: false });
  React.useEffect(() => {
    if (!cle) return;
    let vivant = true;
    setEtat({ cle, creneaux: null, chargement: true });
    const [jour, liste] = cle.split('#');
    const boutiques = liste ? liste.split(',') : [null];
    Promise.all(
      boutiques.map((id) =>
        memoriser('slots:' + jour + ':' + id, () => getDeliverySlots(jour, id))
          .then(creneauxDepuisApi)
          .catch(() => null)
      )
    ).then((listes) => {
      if (vivant) setEtat({ cle, creneaux: intersecterCreneaux(listes), chargement: false });
    });
    return () => {
      vivant = false;
    };
  }, [cle]);
  if (!cle || etat.cle !== cle) return { creneaux: null, chargement: !!cle };
  return etat;
}

// Premier jour (index dans `jours`, dates AAAA-MM-JJ) qui a des créneaux
// communs aux boutiques du panier ; -1 si aucun ou si l'information manque
// (appel échoué). Mêmes lectures gardées que useCreneauxApi.
export async function prochainJourAvecCreneaux(jours, companyIds) {
  const ids = [...new Set((companyIds || []).filter((x) => x != null).map(String))].sort();
  const boutiques = ids.length ? ids : [null];
  for (let i = 0; i < (jours || []).length; i++) {
    const jour = jours[i];
    const listes = await Promise.all(
      boutiques.map((id) =>
        memoriser('slots:' + jour + ':' + id, () => getDeliverySlots(jour, id))
          .then(creneauxDepuisApi)
          .catch(() => null)
      )
    );
    const communs = intersecterCreneaux(listes);
    if (communs === null) return -1;
    if (communs.length) return i;
  }
  return -1;
}

// Estimation de la course (frais et délai) pour l'adresse choisie, depuis la
// première boutique dont la position est connue. null si inactive ;
// { frais: null, minutes: null, chargement: true } tant que la réponse n'est
// pas revenue ; frais null si inconnus (appel échoué).
export function useEstimationLivraison({ actif, addressId, boutiques, relire }) {
  const b = (boutiques || []).find((x) => x && x.lat != null && x.lng != null) || null;
  const noms = (boutiques || []).map((x) => (x && x.nom) || '').filter(Boolean);
  const cle = actif && addressId != null ? [addressId, b ? `${b.lat},${b.lng}` : '', noms.join('|')].join('#') : '';
  const [estimation, setEstimation] = React.useState(null);
  // « Recalculer les frais » : oublie la réponse gardée et relance l'appel.
  const [essai, setEssai] = React.useState(0);
  const recalculer = React.useCallback(() => {
    if (cle) _cache.delete('estim:' + cle);
    setEssai((n) => n + 1);
  }, [cle]);
  React.useEffect(() => {
    if (!cle) {
      setEstimation(null);
      return;
    }
    let vivant = true;
    setEstimation({ cle, frais: null, minutes: null, chargement: true });
    const extra = { address_id: addressId };
    if (b) {
      extra.pickup_lat = b.lat;
      extra.pickup_lng = b.lng;
    }
    memoriser('estim:' + cle, () => getDeliveryEstimate('', noms, extra))
      .then((r) => {
        const d = r && (r.data || r);
        const frais = fraisEstimes(d && d.delivery_fee);
        const minutes = d && Number(d.estimated_minutes);
        if (!vivant) return;
        setEstimation({
          cle,
          frais,
          minutes: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : null,
          chargement: false,
        });
      })
      .catch(() => {
        if (vivant) setEstimation({ cle, frais: null, minutes: null, chargement: false });
      });
    return () => {
      vivant = false;
    };
    // b et noms sont lus par la clé ; `relire` change à l'ouverture de « Confirmer » : un échec ou des frais de plus
    // de 5 minutes sont redemandés.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, essai, relire]);
  // Réponse d'une autre adresse (rendu avant l'effet) : encore en calcul,
  // jamais les frais de l'adresse précédente.
  if (cle && (!estimation || estimation.cle !== cle)) return { frais: null, minutes: null, chargement: true, recalculer };
  return cle ? { ...estimation, recalculer } : null;
}
