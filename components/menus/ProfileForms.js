// Blocs de réglages partagés entre la présentation (3 écrans) et l'écran Réglages.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Switch } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { norm, ALLERGEN_CHOICES } from '../../lib/menus';
import {
  cleanMembers,
  isChildMember,
  memberNeeds,
  needsOf,
  lowBmi,
  ACTIVITIES,
  GOALS,
  REPAS_PRIS,
  repasDe,
  ADULT_AGE,
  MEMBERS_MAX,
} from '../../lib/menus/needs';
import {
  cleanPrefs,
  QUICK_CHOICES,
  TREAT_CHOICES,
  LIKE_PROTEINS,
  LIKE_BASES,
  LIKE_VEG,
} from '../../lib/menus/profile';
import { CUISINES } from '../../lib/menus/healthy';
import { EQUIPMENT, PETS_MAX } from '../../lib/menus/parcours';
import { budgetParDefaut, budgetsRapides, BUDGET_MIN, BUDGET_MAX } from '../../lib/menus/pricing';
import { T, TAILLES } from './theme';
import { MARCHE } from '../ui/marche';
import { Chip, Stepper, Field, GhostButton } from './ui';
import useT from './useT';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';

export const DIETS = [
  'vegetarien',
  'vegan',
  'sans-gluten',
  'sans-lactose',
  'sans-porc',
  'halal-possible',
  'casher-possible',
  'sans-fruits-a-coque',
];
// Allergies proposées : les 14 allergènes de l'Union européenne et le miel (lib/menus/allergens.js).
export const ALLERGENS = ALLERGEN_CHOICES;
export const TIMES = [null, 20, 30, 45, 60];

const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;
const RowLabel = ({ title, hint }) => (
  <View style={{ flex: 1, paddingRight: 12 }}>
    <Text style={s.rowTitle}>{title}</Text>
    {hint ? <TexteEquilibre style={s.rowHint}>{hint}</TexteEquilibre> : null}
  </View>
);

// Champ numérique : le texte tapé reste affiché, seule une valeur dans les bornes (ou vide) est enregistrée.
const parseNum = (txt, min, max) => {
  const brut = String(txt).replace(',', '.').trim();
  if (brut === '') return null;
  const v = Number(brut);
  return Number.isFinite(v) && v >= min && v <= max ? v : undefined;
};
export const NumField = ({ value, onCommit, min, max, decimals, label }) => {
  const [txt, setTxt] = useState(value == null ? '' : String(value));
  useEffect(() => {
    setTxt((cur) => (parseNum(cur, min, max) === value ? cur : value == null ? '' : String(value)));
  }, [value, min, max]);
  return (
    <Field
      value={txt}
      keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
      accessibilityLabel={label}
      maxLength={5}
      style={s.numField}
      onChangeText={(v) => {
        setTxt(v);
        const n = parseNum(v, min, max);
        if (n !== undefined && n !== value) onCommit(n);
      }}
      onEndEditing={() => {
        if (parseNum(txt, min, max) === undefined) setTxt(value == null ? '' : String(value));
      }}
    />
  );
};

const nouvelId = () => `p${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const vide = (child) => ({ id: nouvelId(), name: '', child: !!child });

// Une personne : un encadré, une phrase, les champs dessous, ses besoins estimés en une ligne.
// `needs` (facultatif) : besoins déjà calculés (fiche Muscu de la personne principale, needsOf).
const MemberCard = ({ m, index, needs, onPatch, onRemove }) => {
  const t = useT();
  const n = needs || memberNeeds(m);
  const mineur = m.age !== null ? m.age < ADULT_AGE : m.child;
  const repas = repasDe(m) || REPAS_PRIS;
  return (
    <Card style={{ marginTop: 12 }}>
      <Text style={s.rowTitle}>{m.name.trim() || t('nutri.person', { n: index + 1 })}</Text>
      <TexteEquilibre style={s.rowHint}>{t('nutri.personHint')}</TexteEquilibre>
      <Text style={s.fieldLabel}>{t('nutri.name')}</Text>
      <Field
        value={m.name}
        onChangeText={(v) => onPatch({ name: v })}
        placeholder={t('nutri.name')}
        maxLength={40}
      />
      <View style={s.numRow}>
        <View style={s.numCol}>
          <Text style={s.fieldLabel}>{t('nutri.age')}</Text>
          <NumField value={m.age} min={0} max={110} onCommit={(v) => onPatch({ age: v })} />
        </View>
        <View style={s.numCol}>
          <Text style={s.fieldLabel}>{t('nutri.height')}</Text>
          <NumField
            value={m.heightCm}
            min={45}
            max={230}
            onCommit={(v) => onPatch({ heightCm: v })}
          />
        </View>
        <View style={s.numCol}>
          <Text style={s.fieldLabel}>{t('nutri.weight')}</Text>
          <NumField
            value={m.weightKg}
            min={2}
            max={300}
            decimals
            onCommit={(v) => onPatch({ weightKg: v })}
          />
        </View>
      </View>
      <Text style={s.fieldLabel}>{t('nutri.sex')}</Text>
      <View style={s.wrap}>
        {['f', 'm'].map((x) => (
          <Chip
            key={x}
            label={t(x === 'f' ? 'nutri.female' : 'nutri.male')}
            on={m.sex === x}
            onPress={() => onPatch({ sex: m.sex === x ? null : x })}
          />
        ))}
      </View>
      <Text style={s.fieldLabel}>{t('nutri.activity')}</Text>
      <View style={s.wrap}>
        {ACTIVITIES.map((a) => (
          <Chip
            key={a}
            label={t(`nutri.act_${a}`)}
            on={m.activity === a}
            onPress={() => onPatch({ activity: m.activity === a ? null : a })}
          />
        ))}
      </View>
      {m.activity ? <TexteEquilibre style={s.rowHint}>{t(`nutri.actHint_${m.activity}`)}</TexteEquilibre> : null}
      <Text style={s.fieldLabel}>{t('nutri.goal')}</Text>
      {mineur ? (
        <TexteEquilibre style={s.rowHint}>{t('nutri.goalMinor')}</TexteEquilibre>
      ) : (
        <View style={s.wrap}>
          {GOALS.map((g) => (
            <Chip
              key={g}
              label={t(`nutri.goal_${g}`)}
              on={m.goal === g}
              onPress={() => onPatch({ goal: m.goal === g ? null : g })}
            />
          ))}
        </View>
      )}
      {/* Repas pris d'habitude : sans réponse, les trois comptent ; toujours au moins un. */}
      {mineur ? null : (
        <>
          <Text style={s.fieldLabel}>{t('composer.repasPris')}</Text>
          <View style={s.wrap}>
            {REPAS_PRIS.map((x) => (
              <Chip
                key={x}
                label={t(x === 'matin' ? 'meals.breakfast' : `slot.${x}`)}
                on={repas.includes(x)}
                onPress={() => {
                  const suite = REPAS_PRIS.filter((y) => (y === x ? !repas.includes(y) : repas.includes(y)));
                  if (suite.length) onPatch({ repas: suite });
                }}
              />
            ))}
          </View>
        </>
      )}
      <View style={s.sep} />
      <TexteEquilibre style={s.needs}>{t('nutri.needs', { kcal: n.kcal, protein: n.protein })}</TexteEquilibre>
      <TexteEquilibre style={s.rowHint}>{t('nutri.needsMacros', { carbs: n.carbs, fat: n.fat })}</TexteEquilibre>
      {!mineur && m.goal === 'perdre' && lowBmi(m) ? (
        <TexteEquilibre style={s.rowHint}>{t('nutri.goalLowBmi')}</TexteEquilibre>
      ) : !mineur && m.goal ? (
        <TexteEquilibre style={s.rowHint}>{t(`nutri.advice_${m.goal}`)}</TexteEquilibre>
      ) : null}
      <View style={{ alignItems: 'flex-start', marginTop: 8 }}>
        <GhostButton label={t('nutri.remove')} icon="trash-outline" danger onPress={onRemove} />
      </View>
    </Card>
  );
};

/** Personnes renseignées : celles du calcul, ou celles gardées de côté en mode simple (profile.dormant). */
export const keptMembers = (profile) => {
  const p = profile || {};
  const l = cleanMembers(p.members);
  return l.length ? l : cleanMembers(p.dormant);
};

/** Une personne par adulte et par enfant déjà déclarés, sans aucune information (départ du mode personnalisé). */
export const starterMembers = (profile) => {
  const adults = Math.max(0, Math.round(Number(profile && profile.adults) || 0));
  const children = Math.max(0, Math.round(Number(profile && profile.children) || 0));
  const list = [];
  for (let i = 0; i < Math.max(1, adults); i++) list.push(vide(false));
  for (let i = 0; i < children; i++) list.push(vide(true));
  return list.slice(0, MEMBERS_MAX);
};

/** Passe du mode simple au mode personnalisé (et inversement) : rien n'est perdu, les personnes sont gardées. */
export const changeMode = (profile, onChange, mode) => {
  if (mode === 'perso' && !keptMembers(profile).length) {
    const list = starterMembers(profile);
    const children = list.filter(isChildMember).length;
    return onChange({ mode, members: list, adults: list.length - children, children });
  }
  return onChange({ mode });
};

// Personnes détaillées (facultatif). Sans elles, adultes et enfants restent comme avant.
export const MembersSection = ({ profile, members, onChange }) => {
  const t = useT();
  // Adultes et enfants suivent les personnes (comme normalizeProfile) ; tout effacer les garde tels quels.
  const set = (list) => {
    if (!list.length) return onChange({ members: [] });
    const children = cleanMembers(list).filter(isChildMember).length;
    return onChange({ members: list, adults: list.length - children, children });
  };
  if (!members.length) {
    const depart = () => set(starterMembers(profile));
    return (
      <Card style={{ marginTop: 12 }}>
        <View style={s.row}>
          <RowLabel title={t('nutri.title')} hint={t('nutri.intro')} />
        </View>
        <View style={[s.wrap, { marginTop: 12 }]}>
          <Chip label={t('nutri.start')} icon="person-add-outline" on={false} onPress={depart} />
        </View>
      </Card>
    );
  }
  return (
    <View>
      <Text style={[s.label, { marginTop: 0 }]}>{t('nutri.title')}</Text>
      <TexteEquilibre style={s.rowHint}>{t('nutri.intro')}</TexteEquilibre>
      {members.map((m, i) => (
        <MemberCard
          key={m.id}
          m={m}
          index={i}
          needs={profile && profile.sport ? needsOf(profile, m, null) : null}
          onPatch={(patch) => set(members.map((x) => (x.id === m.id ? { ...x, ...patch } : x)))}
          onRemove={() => set(members.filter((x) => x.id !== m.id))}
        />
      ))}
      {members.length < MEMBERS_MAX ? (
        <View style={[s.wrap, { marginTop: 14 }]}>
          <Chip
            label={t('nutri.addAdult')}
            icon="add"
            on={false}
            onPress={() => set([...members, vide(false)])}
          />
          <Chip
            label={t('nutri.addChild')}
            icon="add"
            on={false}
            onPress={() => set([...members, vide(true)])}
          />
        </View>
      ) : null}
      <TexteEquilibre style={[s.rowHint, { marginTop: 10 }]}>{t('nutri.disclaimer')}</TexteEquilibre>
      <View style={{ alignItems: 'flex-start', marginTop: 8 }}>
        <GhostButton
          label={t('nutri.clear')}
          icon="close-circle-outline"
          danger
          onPress={() => set([])}
        />
      </View>
    </View>
  );
};

// Choix du mode du foyer : « Simple » (adultes et enfants) ou « Personnalisé » (une fiche par personne).
export const HouseholdModeChips = memo(function HouseholdModeChips({ profile, onChange }) {
  const t = useT();
  const mode = profile.mode === 'simple' ? 'simple' : 'perso';
  return (
    <View>
      <View style={s.wrap}>
        <Chip
          label={t('questionnaire.modeSimple')}
          on={mode === 'simple'}
          onPress={() => mode !== 'simple' && changeMode(profile, onChange, 'simple')}
        />
        <Chip
          label={t('questionnaire.modePerso')}
          on={mode === 'perso'}
          onPress={() => mode !== 'perso' && changeMode(profile, onChange, 'perso')}
        />
      </View>
      <TexteEquilibre style={s.rowHint}>
        {t(mode === 'simple' ? 'questionnaire.modeSimpleHint' : 'questionnaire.modePersoHint')}
      </TexteEquilibre>
    </View>
  );
});

// Budget : un encadré, un interrupteur, le montant tapé directement (clavier chiffré) et des montants rapides
// calculés pour le foyer (environ 35 € par adulte et 20 € par enfant). Allumé : le montant déjà choisi, sinon
// celui proposé pour le foyer.
// `immediat` : chaque montant passe tout de suite à onChange (brouillon d'une fenêtre de réglage, sans écriture).
export const BudgetCard = memo(function BudgetCard({ profile, onChange, style, immediat }) {
  const t = useT();
  const hasBudget = profile.budget != null;
  // Chiffre affiché tout de suite à chaque frappe ; enregistrement (profil, plan, synchro) une seule fois
  // quand la frappe s'arrête, et à la fermeture.
  const [local, setLocal] = useState(profile.budget);
  const attente = useRef(null);
  const aEnvoyer = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    if (aEnvoyer.current == null) setLocal(profile.budget);
  }, [profile.budget]);
  const envoyer = useCallback(() => {
    clearTimeout(attente.current);
    attente.current = null;
    const v = aEnvoyer.current;
    aEnvoyer.current = null;
    if (v != null) onChangeRef.current({ budget: v });
  }, []);
  useEffect(() => envoyer, [envoyer]);
  const changer = useCallback(
    (v) => {
      setLocal(v);
      if (immediat) {
        onChangeRef.current({ budget: v });
        return;
      }
      aEnvoyer.current = v;
      clearTimeout(attente.current);
      attente.current = setTimeout(envoyer, 400);
    },
    [envoyer, immediat]
  );
  const propose = budgetParDefaut(profile);
  const rapides = budgetsRapides(profile);
  const valeur = local != null ? local : profile.budget;
  return (
    <Card style={style}>
      <View style={s.row}>
        <RowLabel
          title={t('profile.budget')}
          hint={hasBudget ? t('profile.budgetHint') : t('profile.noBudget')}
        />
        <Switch
          value={hasBudget}
          onValueChange={(on) => {
            clearTimeout(attente.current);
            aEnvoyer.current = null;
            const v = on ? propose : null;
            setLocal(v);
            onChange({ budget: v });
          }}
          trackColor={{ true: MARCHE.terra, false: T.borderInput }}
          thumbColor="#fff"
          accessibilityLabel={t('profile.budget')}
        />
      </View>
      {hasBudget ? (
        <View style={{ marginTop: 12 }}>
          <View style={s.budgetLigne}>
            <View style={s.budgetChamp}>
              <NumField value={valeur} min={BUDGET_MIN} max={BUDGET_MAX} onCommit={(v) => v != null && changer(v)} />
            </View>
            <Text style={s.budgetUnite} numberOfLines={1}>
              {t('nReglages.budget.parSemaine', '€ par semaine')}
            </Text>
          </View>
          <View style={[s.wrap, { marginTop: 10 }]}>
            {rapides.map((v) => (
              <Chip
                key={v}
                small
                label={`${v} €`}
                icon={v === propose ? 'people-outline' : undefined}
                on={valeur === v}
                onPress={() => changer(v)}
              />
            ))}
          </View>
          <TexteEquilibre style={s.rowHint}>
            {t('nReglages.budget.propose', {
              montant: `${propose} €`,
              defaultValue: 'Proposé pour votre foyer : {{montant}} (environ 35 € par adulte et 20 € par enfant).',
            })}
          </TexteEquilibre>
        </View>
      ) : null}
    </Card>
  );
});

// Nombre d'adultes et d'enfants (mode simple, ou foyer sans personnes détaillées).
export const HouseholdCounts = memo(function HouseholdCounts({ profile, onChange }) {
  const t = useT();
  return (
    <Card>
          <View style={s.row}>
            <RowLabel title={t('profile.adults')} hint={t('profile.adultsHint')} />
            <Stepper
              value={profile.adults}
              min={1}
              max={12}
              onChange={(v) => onChange({ adults: v })}
              label={t('profile.adults')}
            />
          </View>
          <View style={s.sep} />
          <View style={s.row}>
            <RowLabel title={t('profile.children')} hint={t('profile.childrenHint')} />
            <Stepper
              value={profile.children}
              min={0}
              max={12}
              onChange={(v) => onChange({ children: v })}
              label={t('profile.children')}
            />
          </View>
    </Card>
  );
});

export const HouseholdSection = memo(function HouseholdSection({ profile, onChange, immediat }) {
  const t = useT();
  const members = useMemo(() => keptMembers(profile), [profile.members, profile.dormant]);
  const simple = profile.mode === 'simple';
  return (
    <View>
      {members.length ? (
        <View style={{ marginBottom: 12 }}>
          <HouseholdModeChips profile={profile} onChange={onChange} />
        </View>
      ) : null}
      {simple || !members.length ? <HouseholdCounts profile={profile} onChange={onChange} /> : null}
      {simple && members.length ? (
        <TexteEquilibre style={[s.rowHint, { marginTop: 10 }]}>{t('questionnaire.keptHint')}</TexteEquilibre>
      ) : null}
      {simple ? null : <MembersSection profile={profile} members={members} onChange={onChange} />}
      <BudgetCard profile={profile} onChange={onChange} immediat={immediat} style={{ marginTop: 12 }} />
    </View>
  );
});

export const MealsSection = memo(function MealsSection({ profile, onChange }) {
  const t = useT();
  // petit-déjeuner (créneau matin) : gardé tel quel par les choix rapides, qui ne règlent que midi et soir
  const matinOn = [0, 1, 2, 3, 4, 5, 6].some((d) => !!profile.slots[`${d}-matin`]);
  const setSlots = (fn) => {
    const slots = {};
    for (let d = 0; d < 7; d++) {
      if (profile.slots[`${d}-matin`]) slots[`${d}-matin`] = true;
      for (const sl of ['midi', 'soir']) slots[`${d}-${sl}`] = !!fn(d, sl);
    }
    onChange({ slots });
  };
  const setMatin = (v) => {
    const slots = { ...profile.slots };
    for (let d = 0; d < 7; d++) {
      if (v) slots[`${d}-matin`] = true;
      else delete slots[`${d}-matin`];
    }
    onChange({ slots });
  };
  const toggle = (k) => onChange({ slots: { ...profile.slots, [k]: !profile.slots[k] } });
  const mainSlots = Object.entries(profile.slots).filter(([k]) => !k.endsWith('matin'));
  const all = mainSlots.every(([, v]) => v);
  const soirOnly = mainSlots.every(([k, v]) => (k.endsWith('soir') ? v : !v));
  const weekdays = mainSlots.every(([k, v]) => (Number(k[0]) <= 4 ? v : !v));
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Chip label={t('meals.all')} on={all} onPress={() => setSlots(() => true)} />
        <Chip
          label={t('meals.soirOnly')}
          on={soirOnly}
          onPress={() => setSlots((d, sl) => sl === 'soir')}
        />
        <Chip label={t('meals.weekdays')} on={weekdays} onPress={() => setSlots((d) => d <= 4)} />
      </View>
      <Card>
        <View style={s.gridRow}>
          <View style={s.gridHead} />
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (
            <Text
              key={d}
              style={s.gridDay}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {t(`days.short.${d}`)}
            </Text>
          ))}
        </View>
        {(matinOn ? ['matin', 'midi', 'soir'] : ['midi', 'soir']).map((sl) => (
          <View key={sl} style={s.gridRow}>
            <View style={s.gridHead}>
              <Text
                style={s.gridHeadTxt}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {t(`slot.${sl}`)}
              </Text>
            </View>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => {
              const on = !!profile.slots[`${d}-${sl}`];
              return (
                <TouchableOpacity
                  key={d}
                  activeOpacity={0.8}
                  onPress={() => toggle(`${d}-${sl}`)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${t(`days.long.${d}`)} ${t(`slot.${sl}`)}`}
                  style={s.gridCellWrap}
                >
                  <View style={[s.gridCell, on ? s.gridOn : s.gridOff]}>
                    {on ? <Ionicons name="checkmark" size={16} color={MARCHE.surAccent} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </Card>
      <Card style={{ marginTop: 12 }}>
        {profile.children > 0 ? (
          <>
            <View style={s.row}>
              <RowLabel title={t('meals.cantine')} hint={t('meals.cantineHint')} />
              <Switch
                value={profile.kidsCantine}
                onValueChange={(v) => onChange({ kidsCantine: v })}
                trackColor={{ true: MARCHE.terra, false: T.borderInput }}
                thumbColor="#fff"
              />
            </View>
            <View style={s.sep} />
          </>
        ) : null}
        <View style={s.row}>
          <RowLabel title={t('meals.breakfast')} hint={t('meals.breakfastHint')} />
          <Switch
            value={matinOn}
            onValueChange={setMatin}
            trackColor={{ true: MARCHE.terra, false: T.borderInput }}
            thumbColor="#fff"
          />
        </View>
        <View style={s.sep} />
        <View style={s.row}>
          <RowLabel title={t('meals.leftovers')} hint={t('meals.leftoversHint')} />
          <Switch
            value={profile.useLeftovers}
            onValueChange={(v) => onChange({ useLeftovers: v })}
            trackColor={{ true: MARCHE.terra, false: T.borderInput }}
            thumbColor="#fff"
          />
        </View>
      </Card>
    </View>
  );
});

export const DietSection = memo(function DietSection({
  profile,
  onChange,
  texts,
  ingredients,
  compact,
  only,
}) {
  const t = useT();
  // only : parties affichées ('diets', 'allergies', 'dislikes', 'time') ; toutes par défaut.
  const part = (k) => !Array.isArray(only) || only.includes(k);
  const [q, setQ] = useState('');
  const toggleIn = (field, v) => {
    const cur = profile[field];
    onChange({ [field]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
  };
  const found = useMemo(() => {
    const n = norm(q);
    if (n.length < 2) return [];
    const out = [];
    for (const key of Object.keys(ingredients || {})) {
      if (profile.excludedIngredients.includes(key)) continue;
      const name = texts.ingredientName(key);
      if (norm(name).includes(n)) out.push({ key, name, emoji: ingredients[key].emoji });
      if (out.length >= 8) break;
    }
    return out;
  }, [q, ingredients, texts, profile.excludedIngredients]);
  const ingExcluded = profile.excludedIngredients.filter((k) => !ALLERGENS.includes(k));
  // Bouton + et touche Terminé : ajoute le premier ingrédient trouvé.
  const addFirst = () => {
    if (!found.length) return;
    toggleIn('excludedIngredients', found[0].key);
    setQ('');
  };
  return (
    <View>
      {part('diets') ? (
        <>
          <Text style={s.label}>{t('diet.diets')}</Text>
          <View style={s.wrap}>
            {DIETS.map((d) => (
              <Chip
                key={d}
                label={t(`tags.${d}`)}
                on={profile.diets.includes(d)}
                onPress={() => toggleIn('diets', d)}
              />
            ))}
            {/* pesco-végétarien : réglage à part (profile.pesco), recettes végétariennes proposées */}
            <Chip
              label={t('parcours.diet.pesco')}
              on={profile.pesco === true}
              onPress={() => onChange({ pesco: profile.pesco !== true })}
            />
          </View>
        </>
      ) : null}
      {part('allergies') ? (
        <>
          <Text style={s.label}>{t('diet.allergies')}</Text>
          <View style={s.wrap}>
            {ALLERGENS.map((a) => (
              <Chip
                key={a}
                label={t(`allergens.${a}`)}
                on={profile.excludedIngredients.includes(a)}
                onPress={() => toggleIn('excludedIngredients', a)}
              />
            ))}
          </View>
        </>
      ) : null}
      {!compact && part('dislikes') ? (
        <>
          <Text style={s.label}>{t('diet.dislikes')}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Field
                value={q}
                onChangeText={setQ}
                placeholder={t('diet.dislikesPlaceholder')}
                returnKeyType="done"
                onSubmitEditing={addFirst}
              />
            </View>
            <TouchableOpacity
              onPress={addFirst}
              disabled={!found.length}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={t('diet.dislikes')}
              style={[s.addRound, !found.length && { opacity: 0.35 }]}
            >
              <Ionicons name="add" size={24} color={MARCHE.surAccent} />
            </TouchableOpacity>
          </View>
          {found.length ? (
            <View style={[s.wrap, { marginTop: 10 }]}>
              {found.map((f) => (
                <Chip
                  key={f.key}
                  icon="add"
                  label={f.name}
                  on={false}
                  onPress={() => {
                    toggleIn('excludedIngredients', f.key);
                    setQ('');
                  }}
                />
              ))}
            </View>
          ) : null}
          {ingExcluded.length ? (
            <View style={[s.wrap, { marginTop: 10 }]}>
              {ingExcluded.map((k) => (
                <Chip
                  key={k}
                  icon="close"
                  label={texts.ingredientName(k)}
                  on
                  onPress={() => toggleIn('excludedIngredients', k)}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      {part('time') ? (
        <>
          {/* limite stricte, tous les jours ; à ne pas confondre avec la préférence du lundi au vendredi (QuickPicker) */}
          <Text style={s.label}>{t('fix4menus.tempsMaxTitre', 'Toutes les recettes : temps maximal')}</Text>
          <TexteEquilibre style={[s.rowHint, { marginTop: -6, marginBottom: 10 }]}>
            {t('fix4menus.tempsMaxAide', 'Limite stricte, week-end compris : aucune recette plus longue n’est proposée.')}
          </TexteEquilibre>
          <View style={s.wrap}>
            {TIMES.map((m) => (
              <Chip
                key={String(m)}
                label={m ? t('diet.upTo', { n: m }) : t('diet.noLimit')}
                on={profile.maxTimeMin === m}
                onPress={() => onChange({ maxTimeMin: m })}
              />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
});

// Icônes des appareils (MaterialCommunityIcons de @expo/vector-icons, qui dessine chaque appareil), même ordre
// que EQUIPMENT.
export const EQUIPMENT_ICONS = {
  'micro-ondes': 'microwave',
  four: 'stove', // cuisinière avec porte de four (toaster-oven ressemblait au micro-ondes)
  plaques: 'induction', // table de cuisson
  friteuse: 'french-fries',
  mixeur: 'blender',
  'robot-cuiseur': 'pot-mix',
  'air-fryer': 'fan', // air chaud brassé
};

// Équipement de la cuisine : grille d'appareils cochables (profile.equipment). Tant que rien n'est réglé
// (null), tout est affiché comme disponible ; le premier appui enregistre la liste.
export const EquipmentSection = memo(function EquipmentSection({ profile, onChange }) {
  const t = useT();
  const cur = Array.isArray(profile.equipment) ? profile.equipment : EQUIPMENT;
  const toggle = (k) =>
    onChange({ equipment: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
  return (
    <View>
      <View style={s.equipGrid}>
        {EQUIPMENT.map((k) => {
          const on = cur.includes(k);
          return (
            <TouchableOpacity
              key={k}
              activeOpacity={0.85}
              onPress={() => toggle(k)}
              style={[s.equipCard, on && s.equipCardOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[s.equipIcon, on && s.equipIconOn]}>
                <MaterialCommunityIcons name={EQUIPMENT_ICONS[k]} size={22} color={on ? T.ink : T.muted} />
              </View>
              <Text style={[s.equipLabel, on && s.equipLabelOn]} numberOfLines={2}>
                {t(`parcours.equipment.${k}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TexteEquilibre style={s.rowHint}>{t('parcours.equipmentHint')}</TexteEquilibre>
    </View>
  );
});

// Animaux du foyer (chiens, chats) : gardés dans le profil (profile.pets).
export const PetsCounts = memo(function PetsCounts({ profile, onChange }) {
  const t = useT();
  const pets = profile.pets || { dogs: 0, cats: 0 };
  return (
    <Card style={{ marginTop: 12 }}>
      <View style={s.row}>
        <RowLabel title={t('parcours.pets.dogs')} />
        <Stepper
          value={pets.dogs}
          min={0}
          max={PETS_MAX}
          onChange={(v) => onChange({ pets: { ...pets, dogs: v } })}
          label={t('parcours.pets.dogs')}
        />
      </View>
      <View style={s.sep} />
      <View style={s.row}>
        <RowLabel title={t('parcours.pets.cats')} />
        <Stepper
          value={pets.cats}
          min={0}
          max={PETS_MAX}
          onChange={(v) => onChange({ pets: { ...pets, cats: v } })}
          label={t('parcours.pets.cats')}
        />
      </View>
    </Card>
  );
});

// Préférences des menus (toutes facultatives, éteintes par défaut) : profile.prefs, rangé avec les personnes.
// Elles servent à la prochaine semaine composée ; la semaine en cours ne change pas.
const usePrefs = (profile, onChange) => {
  const pf = cleanPrefs(profile && profile.prefs);
  const set = (patch) => onChange({ prefs: { ...pf, ...patch } });
  return [pf, set];
};

// Semaine équilibrée et accompagnement de légumes : deux interrupteurs dans un encadré.
export const PrefsSwitches = memo(function PrefsSwitches({ profile, onChange }) {
  const t = useT();
  const [pf, set] = usePrefs(profile, onChange);
  return (
    <Card>
        <View style={s.row}>
          <RowLabel title={t('prefs.balanced')} hint={t('prefs.balancedHint')} />
          <Switch
            value={pf.balanced}
            onValueChange={(v) => set({ balanced: v })}
            trackColor={{ true: MARCHE.terra, false: T.borderInput }}
            thumbColor="#fff"
          />
        </View>
        <View style={s.sep} />
        <View style={s.row}>
          <RowLabel title={t('prefs.sides')} hint={t('prefs.sidesHint')} />
          <Switch
            value={pf.sides}
            onValueChange={(v) => set({ sides: v })}
            trackColor={{ true: MARCHE.terra, false: T.borderInput }}
            thumbColor="#fff"
          />
        </View>
    </Card>
  );
});

// Repas rapides en semaine : Non, 20 ou 30 minutes. Préférence (les plus rapides passent en premier), à ne pas
// confondre avec le temps maximal de DietSection (limite stricte, tous les jours).
export const QuickPicker = memo(function QuickPicker({ profile, onChange }) {
  const t = useT();
  const [pf, set] = usePrefs(profile, onChange);
  return (
    <View>
      <Text style={s.label}>{t('fix4menus.rapideTitre', 'En semaine : plutôt rapide')}</Text>
      <TexteEquilibre style={[s.rowHint, { marginTop: -6, marginBottom: 10 }]}>
        {t('fix4menus.rapideAide', 'Du lundi au vendredi, les recettes de ce temps passent en premier. Le week-end reste libre.')}
      </TexteEquilibre>
      <View style={s.wrap}>
        {QUICK_CHOICES.map((m) => (
          <Chip
            key={String(m)}
            label={m ? t('diet.upTo', { n: m }) : t('prefs.no')}
            on={pf.quick === m}
            onPress={() => set({ quick: m })}
          />
        ))}
      </View>
    </View>
  );
});

// Repas plaisir par semaine : Libre, 0, 1, 2, 3.
export const TreatsPicker = memo(function TreatsPicker({ profile, onChange }) {
  const t = useT();
  const [pf, set] = usePrefs(profile, onChange);
  return (
    <View>
      <Text style={s.label}>{t('prefs.treats')}</Text>
      <TexteEquilibre style={[s.rowHint, { marginTop: -6, marginBottom: 10 }]}>{t('prefs.treatsHint')}</TexteEquilibre>
      <View style={s.wrap}>
        {[null, ...TREAT_CHOICES].map((n) => (
          <Chip
            key={String(n)}
            label={n === null ? t('prefs.treatsFree') : n === 0 ? t('prefs.treatsNone') : String(n)}
            on={pf.treats === n}
            onPress={() => set({ treats: n })}
          />
        ))}
      </View>
    </View>
  );
});

// Cuisines préférées.
export const CuisinesPicker = memo(function CuisinesPicker({ profile, onChange }) {
  const t = useT();
  const [pf, set] = usePrefs(profile, onChange);
  const toggleCuisine = (c) =>
    set({
      cuisines: pf.cuisines.includes(c) ? pf.cuisines.filter((x) => x !== c) : [...pf.cuisines, c],
    });
  return (
    <View>
      <Text style={s.label}>{t('prefs.cuisines')}</Text>
      <TexteEquilibre style={[s.rowHint, { marginTop: -6, marginBottom: 10 }]}>{t('prefs.cuisinesHint')}</TexteEquilibre>
      <View style={s.wrap}>
        {CUISINES.map((c) => (
          <Chip
            key={c}
            label={t(`discover.cuisines.${c}`)}
            on={pf.cuisines.includes(c)}
            onPress={() => toggleCuisine(c)}
          />
        ))}
      </View>
    </View>
  );
});

// Ce que l'on aime (prefs.likes) : protéines, féculents et légumes proposés plus souvent dans la semaine.
export const LikesPicker = memo(function LikesPicker({ profile, onChange, texts }) {
  const t = useT();
  const [pf, set] = usePrefs(profile, onChange);
  const toggle = (k) =>
    set({ likes: pf.likes.includes(k) ? pf.likes.filter((x) => x !== k) : [...pf.likes, k] });
  const vegName = (k) => (texts && texts.ingredientName ? texts.ingredientName(k) : k);
  const group = (title, list, label) => (
    <>
      <Text style={s.fieldLabel}>{title}</Text>
      <View style={s.wrap}>
        {list.map((k) => (
          <Chip key={k} label={label(k)} on={pf.likes.includes(k)} onPress={() => toggle(k)} />
        ))}
      </View>
    </>
  );
  return (
    <View>
      <Text style={s.label}>{t('likes.title')}</Text>
      <TexteEquilibre style={[s.rowHint, { marginTop: -6 }]}>{t('prefs.cuisinesHint')}</TexteEquilibre>
      {group(t('likes.proteins'), LIKE_PROTEINS, (k) => t(`likes.p_${k}`))}
      {group(t('likes.bases'), LIKE_BASES, (k) => t(`likes.b_${k}`))}
      {group(t('likes.veg'), LIKE_VEG, vegName)}
    </View>
  );
});

// Ce qu'il y a dans le frigo (même liste que Découvrir > Frigo) : les plats qui l'utilisent passent devant.
export const FridgeSection = memo(function FridgeSection({ fridge, setFridge, texts, ingredients }) {
  const t = useT();
  const [q, setQ] = useState('');
  const list = Array.isArray(fridge) ? fridge : [];
  const found = useMemo(() => {
    const n = norm(q);
    if (n.length < 2 || !texts) return [];
    const out = [];
    for (const key of Object.keys(ingredients || {})) {
      if (list.includes(key)) continue;
      if (norm(texts.ingredientName(key)).includes(n)) out.push(key);
      if (out.length >= 8) break;
    }
    return out;
  }, [q, ingredients, texts, list]);
  const name = (k) => (texts && texts.ingredientName ? texts.ingredientName(k) : k);
  return (
    <View>
      <Text style={s.label}>{t('fridge.mine')}</Text>
      <TexteEquilibre style={[s.rowHint, { marginTop: -6, marginBottom: 10 }]}>{t('likes.fridgeHint')}</TexteEquilibre>
      <Field
        value={q}
        onChangeText={setQ}
        placeholder={t('fridge.search')}
        returnKeyType="search"
      />
      {found.length ? (
        <View style={[s.wrap, { marginTop: 10 }]}>
          {found.map((k) => (
            <Chip
              key={k}
              label={name(k)}
              on={false}
              onPress={() => {
                setFridge([...list, k]);
                setQ('');
              }}
            />
          ))}
        </View>
      ) : null}
      {list.length ? (
        <View style={[s.wrap, { marginTop: 10 }]}>
          {list.map((k) => (
            <Chip
              key={k}
              icon="close"
              label={name(k)}
              on
              onPress={() => setFridge(list.filter((x) => x !== k))}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
});

export const PrefsSection = memo(function PrefsSection({ profile, onChange, texts }) {
  return (
    <View>
      <PrefsSwitches profile={profile} onChange={onChange} />
      <QuickPicker profile={profile} onChange={onChange} />
      <TreatsPicker profile={profile} onChange={onChange} />
      <CuisinesPicker profile={profile} onChange={onChange} />
      <LikesPicker profile={profile} onChange={onChange} texts={texts} />
    </View>
  );
});

const s = creerStyles(() => ({
  addRound: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: T.noir,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  card: {
    backgroundColor: MARCHE.card,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    borderWidth: 1,
    borderColor: T.border,
    ...T.shadowSm,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowTitle: { fontSize: 16, fontWeight: '600', color: T.ink },
  rowHint: { fontSize: 13, color: T.muted, marginTop: 2, lineHeight: 18 },
  sep: { height: 1, backgroundColor: T.border, marginVertical: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  label: { fontSize: 15, fontWeight: '600', color: T.ink, marginTop: 16, marginBottom: 8 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: T.muted, marginTop: 12, marginBottom: 8 },
  numRow: { flexDirection: 'row', marginHorizontal: -4 },
  numCol: { flex: 1, paddingHorizontal: 4 },
  numField: { textAlign: 'center' },
  budgetLigne: { flexDirection: 'row', alignItems: 'center' },
  budgetChamp: { width: 110 },
  budgetUnite: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: T.ink, marginLeft: 10 },
  needs: { fontSize: 15, fontWeight: '600', color: T.ink },
  gridRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 4 },
  gridHead: { width: 54, paddingRight: 4 },
  gridHeadTxt: { fontSize: 12, fontWeight: '600', color: T.muted },
  gridDay: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: T.muted },
  gridCellWrap: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  gridCell: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  gridOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  gridOff: { backgroundColor: MARCHE.card, borderColor: T.borderInput },
  equipGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  equipCard: {
    width: '31.5%',
    minHeight: 96,
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderRadius: TAILLES.rayonCarte,
    borderWidth: 1,
    borderColor: T.border,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  equipCardOn: { backgroundColor: T.noir, borderColor: T.noir },
  equipIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  equipIconOn: { backgroundColor: MARCHE.card },
  equipLabel: { fontSize: 13, fontWeight: '600', color: T.ink, textAlign: 'center' },
  equipLabelOn: { color: MARCHE.surAccent },
}));
