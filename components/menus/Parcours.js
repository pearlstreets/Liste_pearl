// Parcours « Mon menu » : barre des 4 réglages (Foyer, Régime, Goûts, Équipement) avec leur nombre de
// réglages, fenêtre du réglage choisi (mêmes blocs que les Réglages, ProfileForms.js, en brouillon jusqu'à
// « Appliquer », effet annoncé d'avance) et écran d'attente
// pendant la composition de la semaine.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Animated, useWindowDimensions } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, SERIF, TAILLES as TAILLES_THEME } from './theme';
import { PrimaryButton, GhostButton } from './ui';
import { Sheet } from './Sheets';
import { settingsCounts } from '../../lib/menus/parcours';
import { useMenus } from './MenusContext';
import useT from './useT';
import { MARCHE } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import ToastAnnuler from './courses/ToastAnnuler';
import { normalizeProfile } from '../../lib/menus/profile';
import { repasAChanger, clesModifiees, planAnnule } from '../../lib/menus/reglagesEffet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PreferencesIngredients, { exclusDuProfil } from './gouts/PreferencesIngredients';
import { Repli, useClavierOuvert, VueClavier } from '../../utils/suivreClavier';

// Repli quand le thème est simulé (tests) : les styles se créent au chargement du module.
const TAILLES = TAILLES_THEME || {};

export const SETTINGS_KINDS = [
  { key: 'foyer', icon: 'people-outline' },
  { key: 'regime', icon: 'leaf-outline' },
  { key: 'gouts', icon: 'heart-outline' },
  { key: 'equipement', icon: 'flame-outline' },
];

/** Barre des 4 réglages. Sans onOpen : affichage seul (écran d'attente). `compact` : cases de 44 pt (Ma semaine). */
export const SettingsBar = memo(function SettingsBar({ profile, onOpen, style, compact }) {
  const t = useT();
  const counts = settingsCounts(profile);
  return (
    <View style={[s.bar, compact && s.barCompact, style]}>
      {SETTINGS_KINDS.map((k, i) => {
        const n = counts[k.key] || 0;
        return (
          <TouchableOpacity
            key={k.key}
            activeOpacity={0.8}
            disabled={!onOpen}
            onPress={onOpen ? () => onOpen(k.key) : undefined}
            style={[s.cell, compact && s.cellCompact, i > 0 && s.cellSep]}
            accessibilityRole="button"
            accessibilityLabel={`${t(`parcours.bar.${k.key}`)} ${n}`}
          >
            <View>
              <Ionicons name={k.icon} size={compact ? 20 : 22} color={T.ink} />
              {n > 0 ? (
                <View style={s.badge}>
                  <Text style={s.badgeTxt}>{n > 99 ? '99' : n}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[s.cellTxt, compact && s.cellTxtCompact]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {t(`parcours.bar.${k.key}`)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

// Clés du foyer : leur changement recalcule portions, courses et budget (aucun repas ne change pour autant).
const CLES_FOYER = ['adults', 'children', 'members', 'mode', 'dormant', 'budget'];

/**
 * Fenêtre d'un réglage : kind = 'foyer' | 'regime' | 'gouts' | 'equipement' | 'repas'.
 * Les changements restent un brouillon tant qu'on n'a pas touché « Appliquer » : la fenêtre dit d'avance
 * combien de repas vont changer (même règles que la composition, reglagesEffet.js), puis applique (réglages
 * enregistrés, seuls les repas qui ne conviennent plus remplacés) avec « Annuler » pendant 8 s.
 * « Fermer » avec des changements : réglages enregistrés, repas laissés tels quels (rien n'est perdu).
 * `onRegenerate` (facultatif) : lien « Recomposer toute la semaine ».
 */
export const SettingsSheet = memo(function SettingsSheet({ kind, onClose, onRegenerate, ouvert = true }) {
  const t = useT();
  // Feuille moins haute (demande du user du 15/12/2026) : réglages sur un tiers de l'écran au plus,
  // le haut de l'écran reste visible ; le reste défile.
  const { height: hauteurEcran } = useWindowDimensions();
  const hauteurReglages = Math.max(220, Math.min(440, Math.round(hauteurEcran * 0.34)));
  const m = useMenus();
  const { profile, updateProfile, texts, ingredients, plan } = m;
  // Chargé à l'ouverture seulement : les blocs de réglages ne pèsent pas sur l'écran de la semaine.
  const {
    HouseholdSection,
    PetsCounts,
    DietSection,
    PrefsSwitches,
    QuickPicker,
    TreatsPicker,
    CuisinesPicker,
    LikesPicker,
    EquipmentSection,
    MealsSection,
  } = require('./ProfileForms');
  const { ObjectivesChecks } = require('./Questionnaire');
  // Brouillon : changements accumulés (patch), profil affiché = profil enregistré + patch.
  const [patch, setPatch] = useState({});
  const [applying, setApplying] = useState(false);
  // Après « Appliquer » : bandeau « Annuler » (8 s). `masque` : la fenêtre a disparu, fermeture à la fin du
  // bandeau. Autre réglage ouvert pendant le bandeau : sa fenêtre s'affiche, le bandeau reste (en haut).
  const [fait, setFait] = useState(null);
  const [masque, setMasque] = useState(false);
  // Goûts : ingrédients aimés ou évités (moteur de goûts, enregistrés à chaque touche), dépliés à la demande.
  // section dépliée d'office quand d'anciens « Ingrédients à éviter » y sont rangés
  const [ingOuvert, setIngOuvert] = useState(() => exclusDuProfil(profile).length > 0);
  // Goûts : repas plaisir, cuisines et goûts préférés repliés (feuille courte : l'essentiel d'abord).
  const [plusOuvert, setPlusOuvert] = useState(false);
  const insets = useSafeAreaInsets();
  // Clavier ouvert : les boutons du bas s'effacent, la zone qui défile garde la place (suggestions visibles)
  const clavier = useClavierOuvert();
  const defile = useRef(null);
  const contenuDefile = useRef(null);
  const champVisible = useCallback((vue) => {
    // après l'ouverture du clavier et la remontée de la feuille : champ en haut, suggestions dessous
    setTimeout(() => {
      try {
        if (vue && contenuDefile.current && defile.current)
          vue.measureLayout(contenuDefile.current, (x, y) =>
            defile.current.scrollTo({ y: Math.max(0, y - 8), animated: true })
          );
      } catch {
        /* mesure impossible : la feuille reste où elle est */
      }
    }, 400);
  }, []);
  const vivant = useRef(true);
  useEffect(
    () => () => {
      vivant.current = false;
    },
    []
  );
  // Plan affiché à chaque rendu ; `apres` = plan juste après « Appliquer » (repas touchés depuis : gardés).
  const planActuel = useRef(plan);
  planActuel.current = plan;
  const apresRef = useRef(null);
  const echecRef = useRef(false);
  useEffect(() => {
    if (fait && !fait.echec) apresRef.current = planActuel.current;
  }, [fait]);
  const kindRef = useRef(kind);
  useEffect(() => {
    // autre réglage ouvert pendant le bandeau : brouillon vide, fenêtre visible, bandeau gardé
    if (kindRef.current !== kind) {
      kindRef.current = kind;
      setPatch({});
      setMasque(false);
    }
  }, [kind]);
  const brouillon = useMemo(() => {
    try {
      return normalizeProfile({ ...(profile || {}), ...patch });
    } catch {
      return profile;
    }
  }, [profile, patch]);
  const change = useCallback((p) => {
    if (p && typeof p === 'object') setPatch((cur) => ({ ...cur, ...p }));
    return Promise.resolve();
  }, []);
  const modifs = useMemo(() => clesModifiees(profile, patch), [profile, patch]);
  const sale = modifs.length > 0;
  const effet = useMemo(
    () =>
      sale && plan
        ? repasAChanger(plan, {
            recipes: m.recipeById,
            ingredients,
            profile: brouillon,
            avant: profile,
            texts,
          })
        : { total: 0, regime: [], autres: [] },
    [sale, plan, m.recipeById, ingredients, brouillon, profile, texts]
  );
  const foyerTouche = modifs.some((k) => CLES_FOYER.includes(k));

  const patchApplique = useCallback(() => {
    const out = {};
    for (const k of modifs) out[k] = patch[k];
    return out;
  }, [modifs, patch]);

  const fermer = useCallback(() => {
    if (applying) return;
    if (sale) {
      // jamais perdre un réglage : enregistré sans toucher aux repas
      try {
        const r = updateProfile(patchApplique());
        if (r && r.catch) r.catch(() => {});
      } catch {
        /* écriture refusée : rien de plus à faire ici */
      }
    }
    if (fait) {
      // bandeau « Annuler » encore là : il reste jusqu'à sa fin, puis fermeture
      setPatch({});
      setMasque(true);
    } else onClose();
  }, [applying, sale, updateProfile, patchApplique, onClose, fait]);

  // Écran quitté (autre onglet du bas) : fermée comme par « Fermer », le brouillon est enregistré.
  const fermerRef = useRef(fermer);
  fermerRef.current = fermer;
  useEffect(() => {
    if (ouvert === false) fermerRef.current();
  }, [ouvert]);

  const appliquer = useCallback(async () => {
    if (applying || !sale) return;
    setApplying(true);
    const avantPlan = m.plan;
    const avantProfil = profile || {};
    const p = patchApplique();
    const retour = {};
    for (const k of Object.keys(p))
      retour[k] = avantProfil[k] === undefined ? null : avantProfil[k];
    let n = 0;
    const cles = [];
    try {
      await updateProfile(p);
      if (avantPlan && effet.regime.length && m.replaceUnsuitable) {
        n += (await m.replaceUnsuitable()) || 0;
        cles.push(...effet.regime);
      }
      // un repas à la fois (API du moteur) ; poursuivi même si la fenêtre se ferme entre-temps
      for (const key of effet.autres) {
        // réglage changé : pas un refus du plat d'avant (le moteur de goûts n'apprend rien ici)
        await m.swap(key, undefined, { refus: false });
        cles.push(key);
        n++;
      }
    } catch {
      /* repas laissés tels quels : les réglages sont enregistrés, le bandeau le dit */
    }
    if (!vivant.current) return;
    setApplying(false);
    setPatch({});
    setMasque(true);
    apresRef.current = null;
    echecRef.current = false;
    setFait({ n, retour, avantPlan, cles, at: Date.now() });
  }, [applying, sale, m, profile, patchApplique, updateProfile, effet]);

  // « Annuler » : réglages d'avant, et seuls les repas changés par « Appliquer » (pas touchés depuis) repris.
  const annuler = useCallback(async () => {
    const f = fait;
    if (!f || f.echec) return;
    try {
      await updateProfile(f.retour);
    } catch {
      /* réglages non remis : les repas ne sont pas touchés non plus */
      return;
    }
    if (!f.avantPlan || !f.cles || !f.cles.length || !m.restorePlan) return;
    let ok = true;
    try {
      const r = planAnnule(planActuel.current, f.avantPlan, apresRef.current, f.cles);
      if (r) ok = (await m.restorePlan(r.plan)) !== false;
    } catch {
      ok = false;
    }
    if (!ok && vivant.current) {
      // composition en cours ou autre semaine : on le dit au lieu de se taire
      echecRef.current = true;
      setFait({ ...f, echec: true, at: Date.now() });
    }
  }, [fait, updateProfile, m]);

  const finBandeau = useCallback(() => {
    if (echecRef.current) {
      // fin du bandeau d'origine juste après l'échec : le message d'échec reste affiché
      echecRef.current = false;
      return;
    }
    setFait(null);
    if (masque) onClose();
  }, [masque, onClose]);

  const bandeau = fait ? (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <ToastAnnuler
        key={fait.at}
        message={
          fait.echec
            ? t(
                'nReglages.fait.echec',
                'Réglages remis. Les repas n’ont pas pu être remis : une composition est en cours.'
              )
            : fait.n > 0
              ? t('nReglages.fait.repas', {
                  count: fait.n,
                  defaultValue: 'Réglages appliqués : {{count}} repas changés',
                })
              : t('nReglages.fait.aucun', 'Réglages appliqués')
        }
        actionLabel={t('recettesPlus.undo.action', 'Annuler')}
        onAnnuler={fait.echec ? undefined : annuler}
        onFin={finBandeau}
        style={masque ? undefined : { top: (insets ? insets.top : 0) + 8, bottom: undefined }}
      />
    </View>
  ) : null;

  if (masque) return bandeau;

  let effetTxt = null;
  if (sale) {
    effetTxt =
      effet.total > 0
        ? t('nReglages.effet.repas', {
            count: effet.total,
            defaultValue: '{{count}} repas vont changer',
          })
        : t('nReglages.effet.aucun', 'Aucun repas ne change');
    if (foyerTouche)
      effetTxt = `${effetTxt} · ${t('nReglages.effet.portions', 'portions et courses recalculées')}`;
  }

  return (
    <>
      <Sheet
        onClose={fermer}
        label={t('common.close')}
        entete={
          <TexteEquilibre style={[s.sheetTitle, { textAlign: 'center' }]}>{t(`parcours.sheet.${kind}`)}</TexteEquilibre>
        }
      >
        <ScrollView
          ref={defile}
          style={{ maxHeight: hauteurReglages }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View ref={contenuDefile} collapsable={false}>
          {kind === 'foyer' ? (
            <>
              <HouseholdSection profile={brouillon} onChange={change} immediat />
              <PetsCounts profile={brouillon} onChange={change} />
            </>
          ) : null}
          {kind === 'regime' ? (
            <>
              <DietSection
                profile={brouillon}
                onChange={change}
                texts={texts}
                ingredients={ingredients}
                only={['diets', 'allergies']}
              />
              {/* objectifs du foyer (dont « Manger plus de protéines »), modifiables après le questionnaire */}
              <Text style={s.label}>{t('fix4menus.objectifs', 'Vos objectifs')}</Text>
              <ObjectivesChecks profile={brouillon} onChange={change} />
            </>
          ) : null}
          {kind === 'gouts' ? (
            <>
              <PrefsSwitches profile={brouillon} onChange={change} />
              {/* deux réglages de temps distincts, côte à côte : préférence du lundi au vendredi, limite stricte */}
              <QuickPicker profile={brouillon} onChange={change} />
              <DietSection
                profile={brouillon}
                onChange={change}
                texts={texts}
                ingredients={ingredients}
                only={['time']}
              />
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setIngOuvert((v) => !v)}
                style={s.deplier}
                accessibilityRole="button"
                accessibilityState={{ expanded: ingOuvert }}
              >
                <Text style={s.deplierTxt} numberOfLines={2}>
                  {t('gouts.ingredients.titre', 'Ingrédients aimés ou évités')}
                </Text>
                <Ionicons name={ingOuvert ? 'chevron-up' : 'chevron-down'} size={18} color={T.muted} />
              </TouchableOpacity>
              {ingOuvert ? (
                <PreferencesIngredients profil={brouillon} onChange={change} onChampFocus={champVisible} />
              ) : null}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setPlusOuvert((v) => !v)}
                style={s.deplier}
                accessibilityRole="button"
                accessibilityState={{ expanded: plusOuvert }}
              >
                <Text style={s.deplierTxt} numberOfLines={2}>
                  {t('fix4menus.goutsPlus', 'Repas plaisir, cuisines et goûts préférés')}
                </Text>
                <Ionicons name={plusOuvert ? 'chevron-up' : 'chevron-down'} size={18} color={T.muted} />
              </TouchableOpacity>
              {plusOuvert ? (
                <>
                  <TreatsPicker profile={brouillon} onChange={change} />
                  <CuisinesPicker profile={brouillon} onChange={change} />
                  <LikesPicker profile={brouillon} onChange={change} texts={texts} />
                </>
              ) : null}
            </>
          ) : null}
          {kind === 'equipement' ? (
            <EquipmentSection profile={brouillon} onChange={change} />
          ) : null}
          {kind === 'repas' ? (
            <>
              <TexteEquilibre style={s.hint}>{t('settings.mealsHint')}</TexteEquilibre>
              <MealsSection profile={brouillon} onChange={change} />
            </>
          ) : null}
          {/* clavier ouvert : marge de fin pour que le champ remonte en haut, suggestions entières dessous */}
          <VueClavier propriete="height" valeur={clavier ? 360 : 8} />
          </View>
        </ScrollView>
        <Repli replie={clavier}>
        <View style={{ marginTop: 10 }}>
          {effetTxt ? (
            <View style={s.effet} accessibilityLiveRegion="polite">
              <Ionicons
                name={effet.total > 0 ? 'swap-horizontal' : 'checkmark-circle-outline'}
                size={16}
                color={T.ink}
              />
              <Text style={s.effetTxt} numberOfLines={2}>
                {effetTxt}
              </Text>
            </View>
          ) : null}
          <PrimaryButton
            icon="checkmark"
            label={t('nReglages.appliquer', 'Appliquer')}
            accessibilityLabel={
              effetTxt ? `${t('nReglages.appliquer', 'Appliquer')}. ${effetTxt}` : undefined
            }
            disabled={!sale}
            loading={applying}
            onPress={appliquer}
          />
          <View style={{ height: 10 }} />
          <PrimaryButton variant="secondaire" label={t('common.close')} onPress={fermer} />
          {onRegenerate && !sale ? (
            <GhostButton
              icon="sparkles-outline"
              label={t('nReglages.toutRecomposer', 'Recomposer toute la semaine')}
              onPress={() => {
                onClose();
                onRegenerate();
              }}
            />
          ) : null}
        </View>
        </Repli>
      </Sheet>
      {bandeau}
    </>
  );
});

// Trois points qui s'allument l'un après l'autre.
function Dots() {
  const v = useRef([0, 1, 2].map(() => new Animated.Value(0.25))).current;
  useEffect(() => {
    const anims = v.map((x, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 180),
          Animated.timing(x, { toValue: 1, duration: 320, useNativeDriver: true, isInteraction: false }),
          Animated.timing(x, { toValue: 0.25, duration: 320, useNativeDriver: true, isInteraction: false }),
          Animated.delay((2 - i) * 180),
        ])
      )
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [v]);
  return (
    <View style={s.dots}>
      {v.map((x, i) => (
        <Animated.View key={i} style={[s.dot, { opacity: x }]} />
      ))}
    </View>
  );
}

/** Écran d'attente pendant la composition : titre, trois points animés, barre des réglages au centre. */
export const ComposingScreen = memo(function ComposingScreen({ profile }) {
  const t = useT();
  return (
    <View style={s.wait} accessibilityLiveRegion="polite">
      <TexteEquilibre style={s.waitTitle}>{t('parcours.composingTitle')}</TexteEquilibre>
      <Dots />
      <SettingsBar profile={profile} style={{ marginTop: 24, alignSelf: 'stretch' }} />
      <TexteEquilibre style={s.waitHint}>{t('parcours.composingHint')}</TexteEquilibre>
    </View>
  );
});

const s = creerStyles(() => ({
  deplier: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.border,
  },
  deplierTxt: { flex: 1, fontSize: 16, fontWeight: '600', color: T.ink },
  label: { fontSize: 15, fontWeight: '600', color: T.ink, marginTop: 16, marginBottom: 8 },
  bar: {
    flexDirection: 'row',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: TAILLES.rayonCarte,
    paddingVertical: 8,
  },
  barCompact: { paddingVertical: 4 },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  cellCompact: { minHeight: 44 },
  cellSep: { borderLeftWidth: 1, borderLeftColor: T.border },
  cellTxt: { fontSize: 13, fontWeight: '600', color: T.ink, marginTop: 5, paddingHorizontal: 4 },
  cellTxtCompact: { marginTop: 3 },
  badge: {
    position: 'absolute',
    top: -6,
    right: -12,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    flexShrink: 0,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeTxt: { color: MARCHE.surAccent, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sheetTitle: {
    
    fontSize: 22,
    fontWeight: '700',
    color: T.ink,
    marginTop: 4,
    marginBottom: 8,
  },
  hint: { fontSize: 13, color: T.muted, lineHeight: 18, marginBottom: 12 },
  effet: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 6 },
  effetTxt: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink },
  wait: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: T.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: TAILLES.marge,
  },
  waitTitle: {
    
    fontSize: 26,
    fontWeight: '700',
    color: T.ink,
    textAlign: 'center',
    lineHeight: 32,
  },
  waitHint: { fontSize: 14, color: T.muted, textAlign: 'center', marginTop: 16, lineHeight: 20 },
  dots: { flexDirection: 'row', marginTop: 16 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: T.brand, marginHorizontal: 5 },
}));
