// Anti-gaspi de Ma semaine : dates « à consommer avant » des produits déjà chez vous, bandeau d'une ligne
// « 2 produits à utiliser vite : yaourt, courgette » (fermé pour la journée par ×), feuille avec les
// recettes qui les utilisent et le choix des dates, rappel la veille à 18 h (notification locale).
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Switch } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { GhostButton } from '../ui';
import { Sheet } from '../Sheets';
import RecipeVisual from '../RecipeVisual';
import { useMenus } from '../MenusContext';
import useT from '../useT';
import { isFreeKey, freeLabel } from '../../../lib/menus/util';
import { pantryCatalog, recipesByPantry, catalogActive } from '../../../lib/menus';
import { aUtiliserVite, jourISO, ajouterJours, joursEntre, peremptionsReunies } from './logique';
import { lirePeremptions, definirPeremption, lireAntiGaspi, changerAntiGaspi } from './stockage';
import { programmerRappelsAntiGaspi } from './rappelAntiGaspi';
import { dureeTexte } from '../../../lib/menus/duree';

const RECETTES_MAX = 8;
// Choix rapides de la date : aujourd'hui, demain, dans 3 jours, dans une semaine.
const DELAIS = [
  { j: 0, cle: 'gouts.antigaspi.auj', repli: 'Aujourd’hui' },
  { j: 1, cle: 'gouts.antigaspi.demain', repli: 'Demain' },
  { j: 3, cle: 'gouts.antigaspi.troisJours', repli: '3 jours' },
  { j: 7, cle: 'gouts.antigaspi.semaine', repli: '1 semaine' },
];

/** Nom affiché d'un produit du frigo (clé du catalogue ou nom libre). */
export function nomProduit(texts, k) {
  try {
    if (isFreeKey(k)) return freeLabel(k);
    return (texts && texts.ingredientName(String(k).split('|')[0])) || String(k);
  } catch {
    return String(k);
  }
}

/**
 * État anti-gaspi partagé par le bandeau et la feuille : dates, produits à utiliser vite, réglages.
 * Reprogramme le rappel de la veille à chaque changement (permission déjà accordée seulement).
 * opts.details / opts.poserDetail (MenusContext : fridgeDetails, setFridgeDetail) : dates lues et écrites dans
 * les détails du frigo, la même source que le générateur et « Mon frigo » ; les anciennes dates de
 * l'anti-gaspi restent lues et y sont recopiées une fois.
 */
export function useAntiGaspi(fridge, texts, opts = {}) {
  const t = useT();
  const details = opts && opts.details;
  const poserDetail = opts && typeof opts.poserDetail === 'function' ? opts.poserDetail : null;
  const [anciennes, setPeremptions] = useState({});
  const peremptions = useMemo(() => peremptionsReunies(details, anciennes), [details, anciennes]);
  const detailsRef = useRef(details);
  detailsRef.current = details;
  const migre = useRef(false);
  const [reglages, setReglages] = useState({ rappel: true, fermeJour: null });
  const [charge, setCharge] = useState(false);
  const [auj, setAuj] = useState(jourISO());
  useEffect(() => {
    let vivant = true;
    Promise.all([lirePeremptions(), lireAntiGaspi()])
      .then(([p, r]) => {
        if (!vivant) return;
        setPeremptions(p);
        setReglages(r);
      })
      .catch(() => {})
      .finally(() => vivant && setCharge(true));
    return () => {
      vivant = false;
    };
  }, []);
  // Aliment retiré du frigo : sa date gardée en mémoire est oubliée aussi, sinon elle reviendrait s'il est rajouté.
  // Comparé au frigo d'avant : un frigo pas encore chargé n'efface rien.
  const frigoAvant = useRef(fridge);
  useEffect(() => {
    const chez = new Set(Array.isArray(fridge) ? fridge : []);
    const partis = (Array.isArray(frigoAvant.current) ? frigoAvant.current : []).filter((k) => !chez.has(k));
    frigoAvant.current = fridge;
    if (!partis.length) return;
    setPeremptions((cur) =>
      partis.some((k) => k in cur) ? Object.fromEntries(Object.entries(cur).filter(([k]) => !partis.includes(k))) : cur
    );
  }, [fridge]);
  // nouveau jour (écran resté ouvert) : la liste et le bandeau fermé suivent
  useEffect(() => {
    const id = setInterval(() => {
      const j = jourISO();
      setAuj((cur) => (cur === j ? cur : j));
    }, 60000);
    return () => clearInterval(id);
  }, []);
  const items = useMemo(
    // eslint-disable-next-line react-hooks/exhaustive-deps
    () => aUtiliserVite(peremptions, fridge, Date.now()),
    [peremptions, fridge, auj]
  );
  useEffect(() => {
    if (!charge) return;
    programmerRappelsAntiGaspi({
      peremptions,
      frigo: fridge,
      actif: reglages.rappel,
      nomDe: (k) => nomProduit(texts, k),
      titre: t('gouts.antigaspi.notifTitre', 'À utiliser demain'),
      texte: (noms, n) =>
        t('gouts.antigaspi.notifTexte', { noms, count: n, defaultValue: '{{noms}} : pensez-y demain.' }),
      canal: t('reminders.channelName'),
    });
  }, [charge, peremptions, fridge, reglages.rappel, texts, t]);
  // Anciennes dates absentes des détails du frigo : recopiées une fois (produits encore au frigo seulement).
  useEffect(() => {
    if (!charge || migre.current || !poserDetail) return;
    migre.current = true;
    const d = detailsRef.current && typeof detailsRef.current === 'object' ? detailsRef.current : {};
    const chez = new Set(Array.isArray(fridge) ? fridge : []);
    for (const [k, date] of Object.entries(anciennes)) {
      if (!chez.has(k) || (d[k] && d[k].expires)) continue;
      Promise.resolve(poserDetail(k, { ...(d[k] || {}), expires: date })).catch(() => {});
    }
  }, [charge, anciennes, fridge, poserDetail]);
  const definir = useCallback(
    (key, date) => {
      setPeremptions((cur) => {
        const next = { ...cur };
        if (date) next[key] = date;
        else delete next[key];
        return next;
      });
      // ancienne clé gardée à jour (version précédente de l'app), détails du frigo = source commune
      definirPeremption(key, date).catch(() => {});
      if (poserDetail) {
        const d = detailsRef.current && detailsRef.current[key] ? { ...detailsRef.current[key] } : {};
        if (date) d.expires = date;
        else delete d.expires;
        Promise.resolve(poserDetail(key, Object.keys(d).length ? d : null)).catch(() => {});
      }
    },
    [poserDetail]
  );
  const changerRappel = useCallback((on) => {
    setReglages((r) => ({ ...r, rappel: !!on }));
    changerAntiGaspi({ rappel: !!on }).catch(() => {});
  }, []);
  const fermerAujourdhui = useCallback(() => {
    const j = jourISO();
    setReglages((r) => ({ ...r, fermeJour: j }));
    changerAntiGaspi({ fermeJour: j }).catch(() => {});
  }, []);
  return {
    items,
    peremptions,
    reglages,
    definir,
    changerRappel,
    fermerAujourdhui,
    bandeauVisible: charge && items.length > 0 && reglages.fermeJour !== auj,
  };
}

/** Bandeau d'une ligne : « 2 produits à utiliser vite : yaourt, courgette » →, × le ferme pour la journée. */
export const AntiGaspiBandeau = memo(function AntiGaspiBandeau({ antiGaspi, texts, onOpen, style }) {
  const t = useT();
  if (!antiGaspi || !antiGaspi.bandeauVisible) return null;
  const items = antiGaspi.items;
  const noms = items
    .slice(0, 3)
    .map((x) => nomProduit(texts, x.key))
    .join(', ');
  const texte = t('gouts.antigaspi.bandeau', {
    count: items.length,
    noms,
    defaultValue:
      items.length === 1 ? '{{count}} produit à utiliser vite : {{noms}}' : '{{count}} produits à utiliser vite : {{noms}}',
  });
  return (
    <View style={[s.bandeau, style]}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onOpen}
        style={s.bandeauTouche}
        accessibilityRole="button"
        accessibilityLabel={`${texte}. ${t('gouts.antigaspi.voir', 'Voir les recettes')}`}
      >
        <Ionicons name="hourglass-outline" size={17} color={T.brandDark} />
        <Text style={s.bandeauTxt} numberOfLines={1}>
          {texte}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={T.brandDark} />
      </TouchableOpacity>
      <TouchableOpacity
        onPress={antiGaspi.fermerAujourdhui}
        style={s.bandeauFermer}
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
      >
        <Ionicons name="close" size={16} color={T.muted} />
      </TouchableOpacity>
    </View>
  );
});

/** Feuille anti-gaspi : recettes qui utilisent les produits à finir, puis les dates de chaque produit. */
export const AntiGaspiFeuille = memo(function AntiGaspiFeuille({ antiGaspi, onClose, onOpenRecipe }) {
  const t = useT();
  const { fridge, texts, ingredients, recipeById, recipes, profile, conflictOf } = useMenus();
  const [datesOuvertes, setDatesOuvertes] = useState(false);
  const frigo = useMemo(() => (Array.isArray(fridge) ? fridge.filter((k) => typeof k === 'string' && k) : []), [fridge]);
  const items = (antiGaspi && antiGaspi.items) || [];
  const cles = useMemo(() => items.map((x) => x.key), [items]);
  const recettes = useMemo(() => {
    if (!cles.length || !frigo.length) return [];
    const common = {
      ingredients,
      diets: profile && profile.diets,
      toUseUp: cles,
      basics: profile && Array.isArray(profile.pantry) ? profile.pantry : [],
      byMissing: true,
      maxMissing: 4,
      limit: RECETTES_MAX * 3,
    };
    let res = null;
    if (catalogActive(recipeById)) {
      try {
        res = pantryCatalog({ ...common, catalog: recipeById, have: frigo }).items;
      } catch {
        res = null;
      }
    }
    if (!res) {
      try {
        res = recipesByPantry(recipes, frigo, common);
      } catch {
        res = [];
      }
    }
    const out = [];
    for (const it of res || []) {
      const r = it && it.recipe;
      if (!r || !Array.isArray(it.uses) || !it.uses.length) continue;
      let gene = false;
      try {
        gene = !!conflictOf(r);
      } catch {
        gene = false;
      }
      if (gene) continue;
      out.push(it);
      if (out.length >= RECETTES_MAX) break;
    }
    return out;
  }, [cles, frigo, ingredients, profile, recipeById, recipes, conflictOf]);
  if (!antiGaspi) return null;
  const auj = jourISO();
  const etiquette = (date) => {
    const d = joursEntre(auj, date);
    if (d === 0) return t('gouts.antigaspi.auj', 'Aujourd’hui');
    if (d === 1) return t('gouts.antigaspi.demain', 'Demain');
    return t('gouts.antigaspi.dansJours', {
      count: d,
      defaultValue: d === 1 ? 'Dans {{count}} jour' : 'Dans {{count}} jours',
    });
  };
  // Sans produit à finir, les dates s'ouvrent d'emblée (c'est la seule chose à faire ici).
  const montrerDates = datesOuvertes || !items.length;
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.titre}>{t('gouts.antigaspi.titre', 'Produits à utiliser vite')}</TexteEquilibre>
      <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
        {items.length ? (
          <>
            <Text style={s.sous} numberOfLines={3}>
              {items.map((x) => `${nomProduit(texts, x.key)} (${etiquette(x.date).toLowerCase()})`).join(', ')}
            </Text>
            <Text style={s.section}>{t('gouts.antigaspi.recettes', 'Recettes qui les utilisent')}</Text>
            {recettes.length ? (
              recettes.map((it) => (
                <TouchableOpacity
                  key={it.recipe.id}
                  activeOpacity={0.85}
                  onPress={() => {
                    onClose();
                    if (onOpenRecipe) onOpenRecipe(it.recipe.id);
                  }}
                  style={s.recette}
                  accessibilityRole="button"
                >
                  <RecipeVisual recipe={it.recipe} ingredients={ingredients} height={52} round />
                  <View style={{ flex: 1, minWidth: 0, marginLeft: 12 }}>
                    <Text style={s.recetteTitre} numberOfLines={2}>
                      {it.recipe.custom ? it.recipe.title : texts.recipeTitle(it.recipe.id)}
                    </Text>
                    <Text style={s.recetteMeta} numberOfLines={1}>
                      {`${dureeTexte(t, it.recipe.timeMin)} · ${t('gouts.antigaspi.utilise', {
                        noms: it.uses.map((k) => nomProduit(texts, k)).join(', '),
                        defaultValue: 'utilise {{noms}}',
                      })}`}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={T.muted} />
                </TouchableOpacity>
              ))
            ) : (
              <TexteEquilibre style={s.vide}>
                {t('gouts.antigaspi.aucuneRecette', 'Aucune recette trouvée avec ces produits pour l’instant.')}
              </TexteEquilibre>
            )}
            <TouchableOpacity
              onPress={() => setDatesOuvertes((o) => !o)}
              style={s.repli}
              accessibilityRole="button"
              accessibilityState={{ expanded: montrerDates }}
            >
              <Text style={[s.section, { flex: 1, marginTop: 0 }]}>
                {t('gouts.antigaspi.dates', 'Dates de vos produits')}
              </Text>
              <Ionicons name={montrerDates ? 'chevron-up' : 'chevron-down'} size={18} color={T.muted} />
            </TouchableOpacity>
          </>
        ) : null}
        {montrerDates ? (
          frigo.length ? (
            <>
              {!items.length ? (
                <TexteEquilibre style={s.sous}>
                  {t(
                    'gouts.antigaspi.aide',
                    'Indiquez quand vos produits frais doivent être consommés : on vous propose des recettes avant qu’ils se perdent.'
                  )}
                </TexteEquilibre>
              ) : null}
              {frigo.map((k) => {
                const date = antiGaspi.peremptions[k] || null;
                const ecart = date ? joursEntre(auj, date) : null;
                return (
                  <View key={k} style={s.produit}>
                    <View style={s.produitTete}>
                      <Text style={s.produitNom} numberOfLines={1}>
                        {nomProduit(texts, k)}
                      </Text>
                      {date && ecart < 0 ? (
                        <Text style={s.produitDepasse} numberOfLines={1}>
                          {t('gouts.antigaspi.depasse', 'Date passée')}
                        </Text>
                      ) : null}
                    </View>
                    <View style={s.puces}>
                      {DELAIS.map((dl) => {
                        const on = date !== null && ecart === dl.j;
                        return (
                          <TouchableOpacity
                            key={dl.j}
                            onPress={() => antiGaspi.definir(k, on ? null : ajouterJours(auj, dl.j))}
                            style={[s.puce, on && s.puceOn]}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on }}
                            accessibilityLabel={`${nomProduit(texts, k)} : ${t(dl.cle, dl.repli)}`}
                          >
                            <Text style={[s.puceTxt, on && { color: MARCHE.surAccent }]} numberOfLines={1}>
                              {t(dl.cle, dl.repli)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </>
          ) : (
            <View style={s.videBoite}>
              <Ionicons name="basket-outline" size={28} color={T.muted} />
              <TexteEquilibre style={[s.vide, { textAlign: 'center' }]}>
                {t(
                  'gouts.antigaspi.frigoVide',
                  'Ajoutez d’abord vos produits dans « Déjà chez vous » : vous pourrez ensuite noter leur date ici.'
                )}
              </TexteEquilibre>
            </View>
          )
        ) : null}
        {frigo.length ? (
          <View style={s.rappel}>
            <Text style={s.rappelTxt} numberOfLines={2}>
              {t('gouts.antigaspi.rappel', 'Me le rappeler la veille à 18 h')}
            </Text>
            <Switch
              value={!!antiGaspi.reglages.rappel}
              onValueChange={antiGaspi.changerRappel}
              trackColor={{ true: MARCHE.terra, false: T.borderInput }}
              thumbColor="#fff"
              accessibilityLabel={t('gouts.antigaspi.rappel', 'Me le rappeler la veille à 18 h')}
            />
          </View>
        ) : null}
      </ScrollView>
      <GhostButton label={t('common.close')} onPress={onClose} />
    </Sheet>
  );
});

const s = creerStyles(() => ({
  bandeau: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.reussiFond,
    borderWidth: 1,
    borderColor: MARCHE.reussiContour,
    marginTop: 8,
  },
  bandeauTouche: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingLeft: 12 },
  bandeauTxt: { flex: 1, ...TYPO.boutonPetit, color: T.ink, marginHorizontal: 8 },
  bandeauFermer: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  titre: { fontSize: 20, fontWeight: '700', color: T.ink },
  sous: { ...TYPO.detail, color: T.muted, marginTop: 6, marginBottom: 4 },
  section: { ...TYPO.corpsGras, color: T.ink, marginTop: 16, marginBottom: 4 },
  repli: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginTop: 8 },
  recette: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 6 },
  recetteTitre: { fontSize: 15, fontWeight: '600', color: T.ink },
  recetteMeta: { ...TYPO.detail, color: T.muted, marginTop: 2 },
  vide: { ...TYPO.detail, color: T.muted, marginTop: 8 },
  videBoite: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32, paddingHorizontal: 16 },
  produit: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: T.border },
  produitTete: { flexDirection: 'row', alignItems: 'center' },
  produitNom: { flex: 1, ...TYPO.corpsGras, color: T.ink },
  produitDepasse: { ...TYPO.detail, color: T.danger, marginLeft: 8 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  puce: {
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.second,
    paddingHorizontal: 12,
    marginRight: 8,
    marginTop: 4,
  },
  puceOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  puceTxt: { ...TYPO.detail, color: T.ink },
  rappel: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.border,
    paddingTop: 8,
  },
  rappelTxt: { flex: 1, ...TYPO.corps, color: T.ink, marginRight: 12 },
}));
