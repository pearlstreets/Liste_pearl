// Questionnaire « Personnaliser mes menus ».
// Première ouverture (prop onboarding, après les diapos d'Onboarding.js) : UN SEUL ÉCRAN, l'essentiel pour
// composer une bonne semaine : le foyer (adultes, enfants ; 2 adultes par défaut) et le régime (puces, aucun
// par défaut), puis « Composer ma semaine », qui lance la génération. Pas de barre de progression : un seul
// appui suffit. Tout le reste (exclusions, équipement, goûts, quotidien, objectifs) garde ses valeurs par
// défaut (budget selon le foyer, semaine équilibrée, légumes) et se règle dans Réglages (ProfileForms.js).
// Refait depuis les réglages : une étape par sujet (foyer, régime, ingrédients à exclure, équipement, goûts,
// quotidien, objectifs, commerçants), barre de progression. Tout est facultatif et chaque réglage est
// enregistré aussitôt (rien ne se perd si l'app est fermée au milieu). Mêmes blocs que l'écran Réglages.
import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, Platform } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, SERIF, TAILLES, RAYON, TYPO } from './theme';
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
import { MARCHE, rondNav, ICONE_NAV } from '../ui/marche';
import {
  DIET_CARDS,
  OBJECTIVES,
  frequentExclusions,
  toggleInList,
  toggleObjective,
  questionnaireSteps,
} from '../../lib/menus/parcours';
import { askMenuReminderPermissionOnce } from '../../services/menuReminders';
import { GOALS, ADULT_AGE, memberNeeds } from '../../lib/menus/needs';
import { defaultProfile, defaultPrefs } from '../../lib/menus/profile';
import { useMenus } from './MenusContext';
import Commercants from './Commercants';
import useT from './useT';
import useKeyboardLift from './useKeyboardLift';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { budgetParDefaut } from '../../lib/menus/pricing';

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
  'plus-proteines': 'barbell-outline',
  'sans-superflu': 'cart-outline',
  decouvrir: 'restaurant-outline',
};

// Objectifs du foyer : cases à cocher (profile.objectives).
export function ObjectivesChecks({ profile, onChange }) {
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
              {on ? <Ionicons name="checkmark" size={15} color={MARCHE.surAccent} /> : null}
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
      <View style={{ marginTop: 12 }}>
        {simple ? (
          <>
            <HouseholdCounts profile={profile} onChange={onChange} />
            {members.length ? <TexteEquilibre style={s.hint}>{t('questionnaire.keptHint')}</TexteEquilibre> : null}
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
      <TexteEquilibre style={s.needs}>{t('nutri.needs', { kcal: n.kcal, protein: n.protein })}</TexteEquilibre>
      <TexteEquilibre style={s.hint}>{t('nutri.needsMacros', { carbs: n.carbs, fat: n.fat })}</TexteEquilibre>
      {m.goal ? <TexteEquilibre style={s.hint}>{t(`nutri.advice_${m.goal}`)}</TexteEquilibre> : null}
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
          <TexteEquilibre style={s.persoText}>{t('questionnaire.goalNeedsPerso')}</TexteEquilibre>
          <TouchableOpacity activeOpacity={0.85} onPress={onPersonalize} style={s.persoBtn}>
            <Ionicons name="people-outline" size={16} color={MARCHE.surAccent} style={{ marginRight: 8 }} />
            <Text style={s.persoBtnTxt} numberOfLines={1}>{t('questionnaire.modePerso')}</Text>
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
      {perso && !members.some(adult) ? <TexteEquilibre style={s.hint}>{t('nutri.goalMinor')}</TexteEquilibre> : null}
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
  // Android (bord à bord, la fenêtre ne rétrécit pas) : la page et son bouton du bas remontent au-dessus du clavier.
  const racine = useRef(null);
  const leveeClavier = useKeyboardLift(racine, Platform.OS === 'android');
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
        ...(profile.budget == null ? { budget: budgetParDefaut(profile) } : null),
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
            budget: budgetParDefaut(defaultProfile()),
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
  // Étapes du mode « refaire depuis les réglages » (la première ouverture tient sur un seul écran).
  const steps = useMemo(() => questionnaireSteps({}), []);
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
  const goBack = () => {
    if (idx > 0) setStep(idx - 1);
    else if (onClose) onClose();
  };
  const next = () => setStep(Math.min(steps.length - 1, idx + 1));

  // « Composer ma semaine » (première ouverture) : la génération part d'abord, sans attendre ; la demande
  // système des notifications (ancien écran « Restez informé ») suit, une seule fois, sans rien bloquer.
  const notifDemandee = useRef(false);
  const composer = () => {
    if (busy) return;
    startOnboarding();
    finish(true);
    if (notifDemandee.current) return;
    notifDemandee.current = true;
    askMenuReminderPermissionOnce().catch(() => {});
  };

  // Première ouverture : un seul écran, foyer et régime pré-remplis, un appui compose la semaine.
  if (onboarding) {
    const simple =
      profile.mode === 'simple' || (!profile.mode && keptMembers(profile).length === 0);
    return (
      <View ref={racine} style={{ flex: 1, backgroundColor: T.bg, paddingBottom: leveeClavier }}>
        <View style={s.top}>
          {onClose ? (
            <TouchableOpacity
              onPress={onClose}
              style={[s.back, rondNav()]}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
            </TouchableOpacity>
          ) : (
            <View style={s.back} />
          )}
        </View>
        <ScrollView
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          // iOS : la zone remonte au-dessus du clavier, le champ touché reste visible ; glisser ferme le clavier.
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.titleRow}>
            <Ionicons name="home-outline" size={28} color={T.brandDark} style={{ marginRight: 12 }} />
            <TexteEquilibre style={[s.title, { flex: 1, alignSelf: 'center' }]}>
              {t('questionnaire.p1Title')}
            </TexteEquilibre>
          </View>
          <TexteEquilibre style={s.text}>{t('questionnaire.quickText')}</TexteEquilibre>
          <View style={{ marginTop: 24 }}>
            {simple ? (
              <HouseholdCounts profile={profile} onChange={change} />
            ) : (
              <PageHousehold profile={profile} onChange={change} />
            )}
            <DietSection
              profile={profile}
              onChange={change}
              texts={texts}
              ingredients={ingredients}
              only={['diets']}
            />
          </View>
        </ScrollView>
        <View style={s.footer}>
          <PrimaryButton
            label={t('onboarding.finish')}
            icon="sparkles"
            loading={busy}
            onPress={composer}
            style={s.noir}
          />
        </View>
      </View>
    );
  }

  return (
    <View ref={racine} style={{ flex: 1, backgroundColor: T.bg, paddingBottom: leveeClavier }}>
      <View style={s.top}>
        {idx > 0 || onClose ? (
          <TouchableOpacity
            onPress={goBack}
            style={[s.back, rondNav()]}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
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
          <Ionicons name={pg.icon} size={28} color={T.brandDark} style={{ marginRight: 12 }} />
          <TexteEquilibre style={[s.title, { flex: 1, alignSelf: 'center' }]}>{t(pg.title)}</TexteEquilibre>
        </View>
        <TexteEquilibre style={s.text}>{t(pg.text)}</TexteEquilibre>
        <View style={{ marginTop: 24 }}>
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
              <BudgetCard profile={profile} onChange={change} style={{ marginTop: 16 }} />
              <View style={{ marginTop: 16 }}>
                <PrefsSwitches profile={profile} onChange={change} />
              </View>
              {onboarding ? (
                <View style={{ marginTop: 16 }}>
                  <Text style={s.cardTitle}>{t('settings.meals')}</Text>
                  <TexteEquilibre style={[s.cardHint, { marginBottom: 12 }]}>{t('settings.mealsHint')}</TexteEquilibre>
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
          <TouchableOpacity
            style={s.resetBtn}
            onPress={confirmResetAnswers}
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="refresh" size={16} color={T.ink} />
            <Text style={s.resetBtnTxt} numberOfLines={1}>{t('questionnaire.reset')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      <View style={s.footer}>
        {last ? (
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
// Budget allumé par défaut : montant proposé pour le foyer (budgetParDefaut, environ 35 € par adulte, 20 € par enfant).
const ON_PAR_DEFAUT = { prefs: { balanced: true, sides: true } };

const s = creerStyles(() => ({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  skip: { minWidth: TAILLES.icone, alignItems: 'flex-end' },
  progress: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: T.border,
    marginHorizontal: 12,
    overflow: 'hidden',
  },
  progressOn: { height: 6, borderRadius: 3, backgroundColor: T.brand },
  noir: { backgroundColor: MARCHE.noir },
  label: { fontSize: 14, fontWeight: '600', color: T.ink, marginTop: 16, marginBottom: 8 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  iconCard: {
    width: '31.5%',
    minHeight: 104,
    backgroundColor: MARCHE.card,
    borderRadius: TAILLES.rayonCarte,
    borderWidth: 1,
    borderColor: T.border,
    padding: 16,
    marginBottom: 12,
    alignItems: 'center',
  },
  iconCardOn: { backgroundColor: T.noir, borderColor: T.noir },
  iconRound: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  iconRoundOn: { backgroundColor: MARCHE.card },
  iconLabel: { fontSize: 13, fontWeight: '600', color: T.ink, textAlign: 'center', lineHeight: 17 },
  iconLabelOn: { color: MARCHE.surAccent },
  checkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  checkRowSep: { borderTopWidth: 1, borderTopColor: T.border },
  checkTxt: {
    flex: 1,
    fontSize: 15,
    color: T.ink,
    marginLeft: 12,
    marginRight: 12,
    lineHeight: 20,
  },
  box: {
    width: 26,
    height: 26,
    flexShrink: 0,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: MARCHE.caseVide,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  back: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    justifyContent: 'center',
    alignItems: 'center',
  },
  body: { paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 24 },
  kicker: {
    fontSize: 13,
    fontWeight: '600',
    color: T.brandDark,
    marginTop: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  title: { fontSize: 26, fontWeight: '700', color: T.ink, lineHeight: 32 },
  text: { fontSize: 16, color: T.muted, marginTop: 8, lineHeight: 23 },
  hint: { fontSize: 13, color: T.muted, marginTop: 8, lineHeight: 18 },
  needs: { fontSize: 14, fontWeight: '600', color: T.ink, marginTop: 4 },
  later: { fontSize: 13, color: T.faint, textAlign: 'center', marginTop: 24 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  card: {
    backgroundColor: MARCHE.card,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    borderWidth: 1,
    borderColor: T.border,
    marginBottom: 12,
    ...T.shadowSm,
  },
  cardTitle: { fontSize: 16, fontWeight: '600', color: T.ink },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  goalCard: {
    width: '48.5%',
    minHeight: 96,
    backgroundColor: MARCHE.card,
    borderRadius: TAILLES.rayonCarte,
    borderWidth: 1,
    borderColor: T.border,
    padding: 16,
    marginBottom: 12,
  },
  goalCardOn: { backgroundColor: T.noir, borderColor: T.noir },
  goalIcon: {
    width: 40,
    height: 40,
    flexShrink: 0,
    borderRadius: 20,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  goalIconOn: { backgroundColor: MARCHE.card },
  goalLabel: { fontSize: 15, fontWeight: '600', color: T.ink, lineHeight: 20 },
  goalLabelOn: { color: MARCHE.surAccent },
  persoCard: { alignItems: 'center', paddingVertical: 24 },
  persoIcons: { flexDirection: 'row', marginBottom: 16 },
  persoIcon: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  persoText: { fontSize: 15, color: T.ink, textAlign: 'center', lineHeight: 21 },
  persoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.noir,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    height: TAILLES.boutonPetit,
    marginTop: 16,
  },
  persoBtnTxt: { color: MARCHE.surAccent, ...TYPO.boutonPetit },
  treatIcon: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  cardHint: { fontSize: 13, color: T.muted, marginTop: 2, marginBottom: 12, lineHeight: 18 },
  footer: {
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    paddingBottom: 16,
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
    minHeight: TAILLES.boutonPetit,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.card,
  },
  resetBtnTxt: { marginLeft: 8, color: T.ink, ...TYPO.boutonPetit },
}));
