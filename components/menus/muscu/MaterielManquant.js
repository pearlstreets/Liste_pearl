// Matériel manquant de la section Muscu : pour le matériel souhaité ou utile au programme et non possédé,
// une carte « Il vous manque » avec le produit le moins cher trouvé dans le catalogue Pearl et « Ajouter au
// panier ». Rien trouvé : « Pas encore disponible près de chez vous », sans bouton.
// Aussi : préférences sport (lieu extérieur, matériel souhaité) sous la clé MENUS_MUSCU_SPORT, partagées par
// les écrans ouverts (useSportPrefs).
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MARCHE, SERIF, TAILLES, RAYON as RAYONS, TYPO, ESPACE } from '../../ui/marche';
import { useCurrency } from '../../commun/devise';
import {
  SPORT_KEY,
  cleanSport,
  defaultSport,
  materielManquant,
  motsCles,
  aplatirCatalogue,
  meilleurProduit,
} from '../../../lib/menus/sport';
import { optionDOffice } from '../../../lib/variantes';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/* ------------------------------------- préférences partagées ------------------------------------- */

let prefs = null;
let lecture = null;
const abonnes = new Set();

function lirePrefs() {
  if (prefs) return Promise.resolve(prefs);
  if (!lecture) {
    lecture = AsyncStorage.getItem(SPORT_KEY)
      .then((raw) => {
        let v = null;
        try {
          v = raw ? JSON.parse(raw) : null;
        } catch {
          v = null;
        }
        if (!prefs) prefs = cleanSport(v);
        return prefs;
      })
      .catch(() => {
        if (!prefs) prefs = defaultSport();
        return prefs;
      })
      .finally(() => {
        lecture = null;
      });
  }
  return lecture;
}

/**
 * Modifie les préférences sport (fusion), les enregistre et prévient les écrans ouverts. Lecture pas encore
 * finie : la fusion attend la valeur enregistrée (sinon le matériel souhaité serait écrasé par le défaut).
 */
export function patchSportPrefs(patch) {
  if (!prefs) {
    lirePrefs()
      .then(() => appliquerPatch(patch))
      .catch(() => {});
    return null;
  }
  return appliquerPatch(patch);
}

function appliquerPatch(patch) {
  prefs = cleanSport({ ...(prefs || defaultSport()), ...(patch || {}) });
  AsyncStorage.setItem(SPORT_KEY, JSON.stringify(prefs)).catch(() => {});
  abonnes.forEach((fn) => {
    try {
      fn(prefs);
    } catch {}
  });
  return prefs;
}

/** [préférences, patch] ; valeurs par défaut tant que la lecture n'est pas finie. */
export function useSportPrefs() {
  const [v, setV] = useState(prefs || defaultSport());
  useEffect(() => {
    let vivant = true;
    abonnes.add(setV);
    lirePrefs().then((p) => {
      if (vivant) setV(p);
    });
    return () => {
      vivant = false;
      abonnes.delete(setV);
    };
  }, []);
  return [v, patchSportPrefs];
}

/* --------------------------------------------- carte --------------------------------------------- */

const SLUG = 'product_purchase';

/** Catalogue Pearl mis à plat (boutiques de l'onglet Boutiques, puis recherche de produits). */
// Modules du catalogue et du panier chargés à la demande : la fiche (ProfileForm, Onboarding) importe
// useSportPrefs d'ici sans tirer le réseau ni les modules natifs.
async function lireCatalogue() {
  const { peekShops, loadShops } = require('../../../lib/shopsCache');
  const { searchProducts } = require('../../../services/products');
  const [shops, bruts] = await Promise.all([
    Promise.resolve(peekShops(SLUG) || loadShops(SLUG, { timeoutMs: 12000 })).catch(() => []),
    searchProducts('').catch(() => []),
  ]);
  return aplatirCatalogue(shops, bruts);
}

function MaterielManquant({ profile, t }) {
  const [sport] = useSportPrefs();
  const { fmtPrice } = useCurrency() || {};
  const manquants = useMemo(
    () =>
      materielManquant({
        place: profile && profile.place,
        home: profile && profile.home,
        souhaite: sport.souhaite,
      }),
    [profile, sport.souhaite]
  );
  const [produits, setProduits] = useState(null); // null = recherche en cours
  const [ajoutes, setAjoutes] = useState({});
  const [enCours, setEnCours] = useState(null);

  useEffect(() => {
    if (!manquants.length) return undefined;
    let vivant = true;
    lireCatalogue()
      .then((liste) => vivant && setProduits(liste))
      .catch(() => vivant && setProduits([]));
    return () => {
      vivant = false;
    };
  }, [manquants.length]);

  const trouves = useMemo(() => {
    const out = {};
    if (!produits) return out;
    manquants.forEach((item) => {
      out[item] = meilleurProduit(
        produits,
        motsCles(item, t(`muscu.sp_kw_${item}`)),
        optionDOffice
      );
    });
    return out;
  }, [produits, manquants, t]);

  const ajouter = useCallback(
    async (item, p) => {
      if (enCours) return;
      setEnCours(item);
      try {
        const { ajouterProduit } = require('../../../screens/shop/rayons/useRayons');
        const r = await ajouterProduit(p);
        setAjoutes((a) => ({ ...a, [item]: r && r.ajoute ? 'ok' : 'options' }));
      } catch {
        setAjoutes((a) => ({ ...a, [item]: 'erreur' }));
      } finally {
        setEnCours(null);
      }
    },
    [enCours]
  );

  if (!manquants.length) return null;
  const prix = (n) =>
    typeof fmtPrice === 'function' ? fmtPrice(Number(n)) : `${Number(n).toFixed(2)} €`;

  return (
    <View style={s.card}>
      <TexteEquilibre style={s.title}>{t('muscu.sp_manque_titre')}</TexteEquilibre>
      <TexteEquilibre style={s.sub}>{t('muscu.sp_manque_sous')}</TexteEquilibre>
      {manquants.map((item, i) => {
        const p = trouves[item];
        const etat = ajoutes[item];
        return (
          <View key={item} style={[s.row, i > 0 && s.sep]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={s.item}>{t(`muscu.sp_item_${item}`)}</Text>
              {produits === null ? (
                <Text style={s.meta}>{t('muscu.sp_manque_recherche')}</Text>
              ) : p ? (
                <Text style={s.meta} numberOfLines={2}>
                  {p.shopName
                    ? t('muscu.sp_manque_prix', { prix: prix(p.price), boutique: p.shopName })
                    : t('muscu.sp_manque_prixSeul', { prix: prix(p.price) })}
                </Text>
              ) : (
                <TexteEquilibre style={s.meta}>{t('muscu.sp_manque_aucun')}</TexteEquilibre>
              )}
              {etat === 'options' ? (
                <TexteEquilibre style={s.warn}>{t('muscu.sp_manque_options')}</TexteEquilibre>
              ) : null}
              {etat === 'erreur' ? <TexteEquilibre style={s.warn}>{t('muscu.sp_manque_erreur')}</TexteEquilibre> : null}
            </View>
            {produits === null ? (
              <ActivityIndicator color={MARCHE.muted} />
            ) : p ? (
              <TouchableOpacity
                onPress={() => ajouter(item, p)}
                disabled={etat === 'ok' || !!enCours}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`${t('muscu.sp_manque_ajouter')}, ${t(`muscu.sp_item_${item}`)}`}
                accessibilityState={{ disabled: etat === 'ok' || !!enCours }}
                style={[s.btn, etat === 'ok' && s.btnDone]}
              >
                {enCours === item ? (
                  <ActivityIndicator color={MARCHE.blanc} />
                ) : (
                  <Text style={[s.btnTxt, etat === 'ok' && s.btnTxtDone]} numberOfLines={1}>
                    {etat === 'ok' ? t('muscu.sp_manque_ajoute') : t('muscu.sp_manque_ajouter')}
                  </Text>
                )}
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export default memo(MaterielManquant);

// Mesures lues sans planter si les jetons manquent (tests qui simulent marche.js).
const RAYON = (TAILLES && TAILLES.rayonCarte) || 16;
const BTN = (TAILLES && TAILLES.boutonPetit) || 40;

const s = creerStyles(() => ({
  card: {
    backgroundColor: MARCHE.card,
    borderRadius: RAYON,
    borderWidth: 1,
    borderColor: MARCHE.border,
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.l,
    marginTop: ESPACE.xl,
  },
  title: { fontWeight: '700', fontSize: 22, lineHeight: 28, color: MARCHE.ink },
  sub: { fontSize: 14, lineHeight: 20, color: MARCHE.muted, marginTop: ESPACE.xs, marginBottom: ESPACE.s },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.m },
  sep: { borderTopWidth: 1, borderTopColor: MARCHE.border },
  item: { fontSize: 16, fontWeight: '600', color: MARCHE.ink },
  meta: { fontSize: 13, lineHeight: 18, color: MARCHE.muted, marginTop: 3 },
  warn: { fontSize: 13, lineHeight: 18, color: MARCHE.terraDark, marginTop: 3 },
  btn: {
    height: BTN,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYONS.bouton,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 120,
  },
  btnDone: { backgroundColor: MARCHE.second, borderWidth: 1, borderColor: MARCHE.noir },
  btnTxt: { ...TYPO.boutonPetit, color: MARCHE.blanc },
  btnTxtDone: { color: MARCHE.ink },
}));
