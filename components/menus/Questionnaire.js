// Questionnaire « Personnaliser mes menus » : une étape par sujet (foyer, régime, ingrédients à exclure,
// équipement, goûts, quotidien, objectifs), barre de progression, tout est facultatif et chaque réglage est
// enregistré aussitôt (rien ne se perd si l'app est fermée au milieu). Proposé à la première ouverture
// (Onboarding.js, suivi de « Restez informé ») et refaisable depuis les réglages. Mêmes blocs que l'écran
// Réglages (ProfileForms.js).
import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, SERIF, TAILLES } from './theme';
import { PrimaryButton, GhostButton, Chip } from './ui';
import {
  HouseholdModeChips,
  HouseholdCounts,
  MembersSection,
  BudgetCard,
  keptMembers,
  MealsSection,
  DietSection,
  PrefsSwitches,
  QuickPicker,
  TreatsPicker,
  CuisinesPicker,
  LikesPicker,
  FridgeSection,
  EquipmentSection,
  PetsCounts,
  DIETS,
} from './ProfileForms';
import { MARCHE } from '../ui/marche';
import {
  DIET_CARDS,
  OBJECTIVES,
  frequentExclusions,
  toggleInList,
  toggleObjective,
  questionnaireSteps,
} from '../../lib/menus/parcours';
import {
  getMenuReminderPermission,
  requestMenuReminderPermission,
} from '../../services/menuReminders';
import { GOALS, ADULT_AGE, memberNeeds } from '../../lib/menus/needs';
import { defaultProfile, defaultPrefs } from '../../lib/menus/profile';
import { useMenus } from './MenusContext';
import Commercants from './Commercants';
import useT from './useT';

// Titre, texte et icône de chaque étape (lib/menus/parcours.js, questionnaireSteps).
const PAGES = {
  foyer: { icon: 'home-outline', title: 'questionnaire.p1Title', text: 'questionnaire.p1Text' },
  regime: { icon: 'leaf-outline', title: 'parcours.q.regimeTitle', text: 'parcours.q.regimeText' },
  exclure: {
    icon: 'ban-outline',
    title: 'parcours.q.excludeTitle',
    text: 'parcours.q.excludeText',
  },
  equipement: {
    icon: 'flame-outline',
    title: 'parcours.q.equipmentTitle',
    text: 'parcours.q.equipmentText',
  },
  gouts: {
    icon: 'nutrition-outline',
    title: 'questionnaire.p3Title',
    text: 'parcours.q.goutsText',
  },
  quotidien: { icon: 'time-outline', title: 'questionnaire.p4Title', text: 'questionnaire.p4Text' },
  objectifs: {
    icon: 'flag-outline',
    title: 'questionnaire.p2Title',
    text: 'parcours.q.objectivesText',
  },
  commercants: {
    icon: 'storefront-outline',
    title: 'accueil.shopsTitle',
    text: 'accueil.shopsText',
  },
  notifs: {
    icon: 'notifications-outline',
    title: 'parcours.q.notifyTitle',
    text: 'parcours.q.notifyText',
  },
};

// Régimes en cases à icône ; « pesco » = profile.pesco, les autres = tags de profile.diets.
const DIET_ICONS = {
  'sans-lactose': 'water-outline',
  'sans-gluten': 'ban-outline',
  'sans-porc': 'close-circle-outline',
  vegan: 'flower-outline',
  vegetarien: 'leaf-outline',
  pesco: 'fish-outline',
};
const dietLabel = (t, d) =>
  d === 'pesco' ? t('parcours.diet.pesco') : d === 'vegan' ? t('parcours.q.vegan') : t(`tags.${d}`);

// Étape Régime : six cases à icône, les autres régimes en puces, puis les allergies.
function PageDiet({ profile, onChange, texts, ingredients }) {
  const t = useT();
  const diets = Array.isArray(profile.diets) ? profile.diets : [];
  const isOn = (d) => (d === 'pesco' ? profile.pesco === true : diets.includes(d));
  const toggle = (d) =>
    d === 'pesco'
      ? onChange({ pesco: profile.pesco !== true })
      : onChange({ diets: toggleInList(diets, d) });
  const autres = DIETS.filter((d) => !DIET_CARDS.includes(d));
  return (
    <View>
      <View style={s.iconGrid}>
        {DIET_CARDS.map((d) => {
          const on = isOn(d);
          return (
            <TouchableOpacity
              key={d}
              activeOpacity={0.85}
              onPress={() => toggle(d)}
              style={[s.iconCard, on && s.iconCardOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[s.iconRound, on && s.iconRoundOn]}>
                <Ionicons name={DIET_ICONS[d]} size={22} color={on ? T.ink : T.brandDark} />
              </View>
              <Text style={[s.iconLabel, on && s.iconLabelOn]} numberOfLines={2}>
                {dietLabel(t, d)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {autres.length ? (
        <>
          <Text style={s.label}>{t('parcours.q.otherDiets')}</Text>
          <View style={s.wrap}>
            {autres.map((d) => (
              <Chip
                key={d}
                label={t(`tags.${d}`)}
                on={diets.includes(d)}
                onPress={() => toggle(d)}
              />
            ))}
          </View>
        </>
      ) : null}
      <View style={{ marginTop: 8 }}>
        <DietSection
          profile={profile}
          onChange={onChange}
          texts={texts}
          ingredients={ingredients}
          only={['allergies']}
        />
      </View>
    </View>
  );
}

// Étape Ingrédients à exclure : puces des ingrédients souvent écartés, puis la recherche.
function PageExclude({ profile, onChange, texts, ingredients }) {
  const t = useT();
  const excluded = Array.isArray(profile.excludedIngredients) ? profile.excludedIngredients : [];
  const frequents = useMemo(() => frequentExclusions(ingredients), [ingredients]);
  return (
    <View>
      {frequents.length ? (
        <>
          <Text style={[s.label, { marginTop: 0 }]}>{t('parcours.q.frequent')}</Text>
          <View style={s.wrap}>
            {frequents.map((k) => (
              <Chip
                key={k}
                label={texts.ingredientName(k)}
                on={excluded.includes(k)}
                onPress={() => onChange({ excludedIngredients: toggleInList(excluded, k) })}
              />
            ))}
          </View>
        </>
      ) : null}
      <DietSection
        profile={profile}
        onChange={onChange}
        texts={texts}
        ingredients={ingredients}
        only={['dislikes']}
      />
    </View>
  );
}

const OBJECTIVE_ICONS = {
  'equilibre-saison': 'leaf-outline',
  'moins-cher': 'pricetag-outline',
  'charge-mentale': 'happy-outline',
  'moins-viande': 'nutrition-outline',
  'sans-superflu': 'cart-outline',
  decouvrir: 'restaurant-outline',
};

// Objectifs du foyer : cases à cocher (profile.objectives).
function ObjectivesChecks({ profile, onChange }) {
  const t = useT();
  const cur = Array.isArray(profile.objectives) ? profile.objectives : [];
  return (
    <View style={[s.card, { paddingVertical: 4 }]}>
      {OBJECTIVES.map((k, i) => {
        const on = cur.includes(k);
        return (
          <TouchableOpacity
            key={k}
            activeOpacity={0.8}
            onPress={() => onChange({ objectives: toggleObjective(cur, k) })}
            style={[s.checkRow, i > 0 && s.checkRowSep]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
          >
            <Ionicons name={OBJECTIVE_ICONS[k]} size={20} color={T.brandDark} />
            <Text style={s.checkTxt}>{t(`parcours.objective.${k}`)}</Text>
            <View style={[s.box, on && s.boxOn]}>
              {on ? <Ionicons name="checkmark" size={15} color="#fff" /> : null}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// Page 1 : « Simple » (adultes et enfants) ou « Personnalisé » (une fiche par personne).
function PageHousehold({ profile, onChange }) {
  const simple = profile.mode === 'simple' || (!profile.mode && keptMembers(profile).length === 0);
  const members = useMemo(() => keptMembers(profile), [profile.members, profile.dormant]);
  const t = useT();
  // Sans choix encore fait, « Simple » est affiché ; le mode n'est écrit qu'au premier choix.
  const view = { ...profile, mode: simple ? 'simple' : 'perso' };
  return (
    <View>
      <HouseholdModeChips profile={view} onChange={onChange} />
      <View style={{ marginTop: 14 }}>
        {simple ? (
          <>
            <HouseholdCounts profile={profile} onChange={onChange} />
            {members.length ? <Text style={s.hint}>{t('questionnaire.keptHint')}</Text> : null}
          </>
        ) : (
          <MembersSection profile={profile} members={members} onChange={onChange} />
        )}
      </View>
    </View>
  );
}

// Besoins du jour estimés et conseil de l'objectif choisi, sous les choix d'objectif.
function NeedsLine({ m }) {
  const t = useT();
  const n = memberNeeds(m);
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={s.needs}>{t('nutri.needs', { kcal: n.kcal, protein: n.protein })}</Text>
      <Text style={s.hint}>{t('nutri.needsMacros', { carbs: n.carbs, fat: n.fat })}</Text>
      {m.goal ? <Text style={s.hint}>{t(`nutri.advice_${m.goal}`)}</Text> : null}
    </View>
  );
}

// Page 2 : objectif de chaque adulte (masqué sous 18 ans) et repas plaisir par semaine.
const GOAL_ICONS = {
  perdre: 'trending-down-outline',
  maintenir: 'scale-outline',
  muscler: 'barbell-outline',
  prendre: 'trending-up-outline',
};

// Objectifs en grandes cartes illustrées, deux par ligne : un appui choisit, un second retire.
function GoalGrid({ value, onPick }) {
  const t = useT();
  return (
    <View style={s.goalGrid}>
      {GOALS.map((g) => {
        const on = value === g;
        return (
          <TouchableOpacity
            key={g}
            activeOpacity={0.85}
            onPress={() => onPick(on ? null : g)}
            style={[s.goalCard, on && s.goalCardOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <View style={[s.goalIcon, on && s.goalIconOn]}>
              <Ionicons name={GOAL_ICONS[g]} size={22} color={on ? T.ink : T.brandDark} />
            </View>
            <Text style={[s.goalLabel, on && s.goalLabelOn]} numberOfLines={2}>
              {t(`nutri.goal_${g}`)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function PageGoals({ profile, onChange, onPersonalize }) {
  const t = useT();
  const perso =
    profile.mode !== 'simple' && Array.isArray(profile.members) && profile.members.length > 0;
  const members = perso ? profile.members : [];
  const adult = (m) => (m.age !== null && m.age !== undefined ? m.age >= ADULT_AGE : !m.child);
  const setGoal = (id, goal) =>
    onChange({ members: members.map((m) => (m.id === id ? { ...m, goal } : m)) });
  return (
    <View>
      {!perso ? (
        <View style={[s.card, s.persoCard]}>
          <View style={s.persoIcons}>
            {GOALS.map((g) => (
              <View key={g} style={s.persoIcon}>
                <Ionicons name={GOAL_ICONS[g]} size={20} color={T.brandDark} />
              </View>
            ))}
          </View>
          <Text style={s.persoText}>{t('questionnaire.goalNeedsPerso')}</Text>
          <TouchableOpacity activeOpacity={0.85} onPress={onPersonalize} style={s.persoBtn}>
            <Ionicons name="people-outline" size={18} color="#fff" style={{ marginRight: 8 }} />
            <Text style={s.persoBtnTxt}>{t('questionnaire.modePerso')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {members.map((m, i) =>
        adult(m) ? (
          <View key={m.id} style={s.card}>
            <Text style={s.cardTitle}>{m.name.trim() || t('nutri.person', { n: i + 1 })}</Text>
            <Text style={s.cardHint}>{t('nutri.goal')}</Text>
            <GoalGrid value={m.goal} onPick={(g) => setGoal(m.id, g)} />
            <NeedsLine m={m} />
          </View>
        ) : null
      )}
      {perso && !members.some(adult) ? <Text style={s.hint}>{t('nutri.goalMinor')}</Text> : null}
      <View style={s.card}>
        <View style={s.treatIcon}>
          <Ionicons name="pizza-outline" size={22} color={T.brandDark} />
        </View>
        <TreatsPicker profile={profile} onChange={onChange} />
      </View>
    </View>
  );
}

export default function Questionnaire({ onboarding, onFinish, onClose }) {
  const t = useT();
  const { profile, updateProfile, startOnboarding, texts, ingredients, fridge, setFridge, ready } =
    useMenus();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const scroll = useRef(null);
  useEffect(() => {
    if (scroll.current && scroll.current.scrollTo)
      scroll.current.scrollTo({ y: 0, animated: false });
  }, [step]);
  const change = useCallback(
    (patch) => {
      if (onboarding) startOnboarding();
      return updateProfile(patch);
    },
    [onboarding, startOnboarding, updateProfile]
  );

  // Jamais réglé (aucune préférence enregistrée) : budget, semaine équilibrée et légumes allumés par défaut.
  const defautsPoses = useRef(false);
  useEffect(() => {
    if (!ready || defautsPoses.current) return;
    defautsPoses.current = true;
    if (profile && profile.prefs === undefined) {
      change({
        ...(profile.budget == null ? { budget: ON_PAR_DEFAUT.budget } : null),
        prefs: { ...defaultPrefs(), ...ON_PAR_DEFAUT.prefs },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Réinitialiser les réponses du questionnaire (foyer, objectifs, goûts, frigo, quotidien), sans toucher
  // à la semaine, aux favoris ni à l'historique.
  const confirmResetAnswers = () =>
    Alert.alert(t('questionnaire.resetTitle'), t('questionnaire.resetText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.resetAction'),
        style: 'destructive',
        onPress: async () => {
          await change({
            ...defaultProfile(),
            ...ON_PAR_DEFAUT,
            mode: 'simple',
            members: [],
            dormant: [],
            prefs: { ...defaultPrefs(), ...ON_PAR_DEFAUT.prefs },
          });
          if (setFridge) await setFridge([]);
          setStep(0);
        },
      },
    ]);
  // Étapes : l'écran « Restez informé » n'est proposé qu'à la première ouverture, si les notifications
  // ne sont pas déjà accordées.
  const [notifGranted, setNotifGranted] = useState(null);
  useEffect(() => {
    if (!onboarding) return undefined;
    let vivant = true;
    getMenuReminderPermission().then((p) => vivant && setNotifGranted(!!(p && p.granted)));
    return () => {
      vivant = false;
    };
  }, [onboarding]);
  const steps = useMemo(
    () => questionnaireSteps({ onboarding, notifGranted }),
    [onboarding, notifGranted]
  );
  const idx = Math.min(step, steps.length - 1);
  const key = steps[idx];
  const last = idx === steps.length - 1;
  const pg = PAGES[key];

  const finish = async (generate) => {
    if (busy) return;
    setBusy(true);
    try {
      await onFinish(generate);
    } finally {
      setBusy(false);
    }
  };
  const askNotifs = async () => {
    if (busy) return;
    try {
      await requestMenuReminderPermission();
    } catch {}
    finish(true);
  };
  const goBack = () => {
    if (idx > 0) setStep(idx - 1);
    else if (onClose) onClose();
  };
  const next = () => {
    if (onboarding) startOnboarding();
    setStep(Math.min(steps.length - 1, idx + 1));
  };

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <View style={s.top}>
        {idx > 0 || onClose ? (
          <TouchableOpacity
            onPress={goBack}
            style={s.back}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-back" size={24} color={T.ink} />
          </TouchableOpacity>
        ) : (
          <View style={s.back} />
        )}
        <View
          style={s.progress}
          accessibilityRole="progressbar"
          accessibilityLabel={t('onboarding.step', { n: idx + 1, total: steps.length })}
        >
          <View style={[s.progressOn, { width: `${((idx + 1) / steps.length) * 100}%` }]} />
        </View>
        <View style={s.skip}>
          <GhostButton
            label={t('onboarding.skip')}
            onPress={() => (last ? finish(false) : next())}
          />
        </View>
      </View>
      <ScrollView
        ref={scroll}
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
        // iOS : la zone remonte au-dessus du clavier, le champ touché reste visible ; glisser ferme le clavier.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <Text style={s.kicker}>{t('onboarding.step', { n: idx + 1, total: steps.length })}</Text>
        <View style={s.titleRow}>
          <Ionicons name={pg.icon} size={28} color={T.brandDark} style={{ marginRight: 10 }} />
          <Text style={[s.title, { flex: 1 }]}>{t(pg.title)}</Text>
        </View>
        <Text style={s.text}>{t(pg.text)}</Text>
        <View style={{ marginTop: 22 }}>
          {key === 'foyer' ? (
            <View>
              <PageHousehold profile={profile} onChange={change} />
              <PetsCounts profile={profile} onChange={change} />
            </View>
          ) : null}
          {key === 'regime' ? (
            <PageDiet profile={profile} onChange={change} texts={texts} ingredients={ingredients} />
          ) : null}
          {key === 'exclure' ? (
            <PageExclude
              profile={profile}
              onChange={change}
              texts={texts}
              ingredients={ingredients}
            />
          ) : null}
          {key === 'equipement' ? <EquipmentSection profile={profile} onChange={change} /> : null}
          {key === 'gouts' ? (
            <View>
              <CuisinesPicker profile={profile} onChange={change} />
              <LikesPicker profile={profile} onChange={change} texts={texts} />
              <FridgeSection
                fridge={fridge}
                setFridge={setFridge}
                texts={texts}
                ingredients={ingredients}
              />
            </View>
          ) : null}
          {key === 'quotidien' ? (
            <View>
              <QuickPicker profile={profile} onChange={change} />
              <DietSection
                profile={profile}
                onChange={change}
                texts={texts}
                ingredients={ingredients}
                only={['time']}
              />
              <BudgetCard profile={profile} onChange={change} style={{ marginTop: 18 }} />
              <View style={{ marginTop: 18 }}>
                <PrefsSwitches profile={profile} onChange={change} />
              </View>
              {onboarding ? (
                <View style={{ marginTop: 18 }}>
                  <Text style={s.cardTitle}>{t('settings.meals')}</Text>
                  <Text style={[s.cardHint, { marginBottom: 12 }]}>{t('settings.mealsHint')}</Text>
                  <MealsSection profile={profile} onChange={change} />
                </View>
              ) : null}
            </View>
          ) : null}
          {key === 'objectifs' ? (
            <View>
              <ObjectivesChecks profile={profile} onChange={change} />
              <PageGoals
                profile={profile}
                onChange={change}
                onPersonalize={() => {
                  change({ mode: 'perso' });
                  setStep(0);
                }}
              />
            </View>
          ) : null}
          {key === 'commercants' ? <Commercants /> : null}
          {key === 'notifs' ? (
            <View style={s.notif}>
              <View style={s.notifIcon}>
                <Ionicons name="notifications-outline" size={40} color={T.brand} />
              </View>
            </View>
          ) : null}
          {key !== 'notifs' ? (
            <TouchableOpacity
              style={s.resetBtn}
              onPress={confirmResetAnswers}
              accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="refresh" size={16} color={T.ink} />
              <Text style={s.resetBtnTxt}>{t('questionnaire.reset')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>
      <View style={s.footer}>
        {key === 'notifs' ? (
          <>
            <PrimaryButton
              label={t('parcours.q.notifyYes')}
              loading={busy}
              onPress={askNotifs}
              style={s.noir}
            />
            <PrimaryButton
              soft
              label={t('parcours.q.notifyLater')}
              onPress={() => finish(true)}
              style={{ marginTop: 10 }}
            />
          </>
        ) : last ? (
          <>
            <PrimaryButton
              label={t('onboarding.finish')}
              icon="sparkles"
              loading={busy}
              onPress={() => finish(true)}
              style={s.noir}
            />
            <View style={{ alignItems: 'center', marginTop: 4 }}>
              <GhostButton label={t('questionnaire.later')} onPress={() => finish(false)} />
            </View>
          </>
        ) : (
          <PrimaryButton label={t('onboarding.next')} onPress={next} style={s.noir} />
        )}
      </View>
    </View>
  );
}

// Réglages allumés par défaut dans le questionnaire.
const ON_PAR_DEFAUT = { budget: 80, prefs: { balanced: true, sides: true } };

const s = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 6,
  },
  skip: { minWidth: TAILLES.icone, alignItems: 'flex-end' },
  progress: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: T.border,
    marginHorizontal: 10,
    overflow: 'hidden',
  },
  progressOn: { height: 6, borderRadius: 3, backgroundColor: T.brand },
  noir: { backgroundColor: MARCHE.noir },
  label: { fontSize: 14, fontWeight: '600', color: T.ink, marginTop: 18, marginBottom: 10 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  iconCard: {
    width: '31.5%',
    minHeight: 104,
    backgroundColor: '#fff',
    borderRadius: TAILLES.rayonCarte,
    borderWidth: 1,
    borderColor: T.border,
    padding: 10,
    marginBottom: 10,
    alignItems: 'center',
  },
  iconCardOn: { backgroundColor: T.ink, borderColor: T.ink },
  iconRound: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  iconRoundOn: { backgroundColor: '#fff' },
  iconLabel: { fontSize: 13, fontWeight: '600', color: T.ink, textAlign: 'center', lineHeight: 17 },
  iconLabelOn: { color: '#fff' },
  checkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
  checkRowSep: { borderTopWidth: 1, borderTopColor: T.border },
  checkTxt: {
    flex: 1,
    fontSize: 15,
    color: T.ink,
    marginLeft: 12,
    marginRight: 10,
    lineHeight: 20,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: T.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  notif: { alignItems: 'center', paddingVertical: 24 },
  notifIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    justifyContent: 'center',
    alignItems: 'center',
  },
  body: { paddingHorizontal: TAILLES.marge, paddingTop: 10, paddingBottom: 24 },
  kicker: {
    fontSize: 13,
    fontWeight: '600',
    color: T.brandDark,
    marginTop: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  title: { fontFamily: SERIF, fontSize: 26, fontWeight: '600', color: T.ink, lineHeight: 32 },
  text: { fontSize: 16, color: T.muted, marginTop: 8, lineHeight: 23 },
  hint: { fontSize: 13, color: T.muted, marginTop: 10, lineHeight: 18 },
  needs: { fontSize: 14, fontWeight: '600', color: T.ink, marginTop: 4 },
  later: { fontSize: 13, color: T.faint, textAlign: 'center', marginTop: 24 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  card: {
    backgroundColor: '#fff',
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    borderWidth: 1,
    borderColor: T.border,
    marginBottom: 14,
    ...T.shadowSm,
  },
  cardTitle: { fontSize: 16, fontWeight: '600', color: T.ink },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  goalCard: {
    width: '48.5%',
    minHeight: 96,
    backgroundColor: '#fff',
    borderRadius: TAILLES.rayonCarte,
    borderWidth: 1,
    borderColor: T.border,
    padding: 12,
    marginBottom: 10,
  },
  goalCardOn: { backgroundColor: T.ink, borderColor: T.ink },
  goalIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  goalIconOn: { backgroundColor: '#fff' },
  goalLabel: { fontSize: 15, fontWeight: '600', color: T.ink, lineHeight: 20 },
  goalLabelOn: { color: '#fff' },
  persoCard: { alignItems: 'center', paddingVertical: 22 },
  persoIcons: { flexDirection: 'row', marginBottom: 14 },
  persoIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 5,
  },
  persoText: { fontSize: 15, color: T.ink, textAlign: 'center', lineHeight: 21 },
  persoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.ink,
    borderRadius: 999,
    paddingHorizontal: 22,
    height: 46,
    marginTop: 16,
  },
  persoBtnTxt: { color: '#fff', fontSize: 16, fontWeight: '600' },
  treatIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  cardHint: { fontSize: 13, color: T.muted, marginTop: 2, marginBottom: 10, lineHeight: 18 },
  footer: {
    paddingHorizontal: TAILLES.marge,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: T.border,
    backgroundColor: T.bg,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 24,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: T.line || '#E5E5E5',
    backgroundColor: '#FFFFFF',
  },
  resetBtnTxt: { marginLeft: 6, color: T.ink, fontSize: 14, fontWeight: '600' },
});
