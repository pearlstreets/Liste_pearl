// Feuilles du bas : changer un plat (3 idées) et confirmation d'ajout à la liste.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Animated,
  TextInput,
} from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { formatEur, cleanMembers, guestsOf, headsFor } from '../../lib/menus';
import { T, SERIF, TAILLES } from './theme';
import { MARCHE } from '../ui/marche';
import { PrimaryButton, GhostButton, Empty, Stepper } from './ui';
import RecipeVisual, { IngredientThumb } from './RecipeVisual';
import { portionTarget, recipePortionScale } from '../../lib/menus/needs';
import { BudgetCard } from './ProfileForms';
import { PRIX_REPAS_DEHORS_PAR_PERS, PLAFOND_SEMAINE } from '../../lib/menus/economie';
import { useMenus } from './MenusContext';
import { loadMenusSyncStatus } from '../../services/menusSync';
import useT from './useT';
import useKeyboardLift from './useKeyboardLift';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from '../ui/GlisserPourFermer';
import { listeCarnets, CARNETS_MAX, NOM_CARNET_MAX } from '../../lib/menus/carnets';

export function Sheet({ onClose, children, label }) {
  // Champ touché dans la feuille (budget, foyer, quantités) : la feuille remonte au-dessus du clavier.
  const box = useRef(null);
  const lift = useKeyboardLift(box);
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme (même geste partout).
  const glisser = useGlisserPourFermer(onClose);
  return (
    <View
      ref={box}
      style={[s.overlay, lift > 0 && { paddingBottom: lift, paddingTop: 48 }]}
      pointerEvents="box-none"
    >
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel={label} />
      <Animated.View style={[s.sheet, glisser.style]}>
        <ZoneFermer glisser={glisser} label={label} poigneeStyle={s.grab} style={s.zoneFermer} />
        {children}
      </Animated.View>
    </View>
  );
}

/**
 * Feuille d'actions à libellés texte (menu « ⋯ ») : actions = [{ key, icon, label, onPress, danger, hint }].
 * Toucher une action ferme la feuille puis lance l'action (une seule feuille ouverte à la fois).
 */
export const FeuilleActions = memo(function FeuilleActions({ titre, actions, onClose }) {
  const t = useT();
  const liste = (Array.isArray(actions) ? actions : []).filter((a) => a && a.onPress);
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      {titre ? (
        <Text style={[s.title, { marginBottom: 4 }]} numberOfLines={2}>
          {titre}
        </Text>
      ) : null}
      <ScrollView style={{ maxHeight: 480 }} showsVerticalScrollIndicator={false}>
        {liste.map((a, i) => (
          <TouchableOpacity
            key={a.key || String(i)}
            activeOpacity={0.7}
            onPress={() => {
              onClose && onClose();
              try {
                a.onPress();
              } catch {
                Alert.alert(t('added.err.error'));
              }
            }}
            style={[s.action, i > 0 && s.actionSep]}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            {a.icon ? (
              <Ionicons
                name={a.icon}
                size={20}
                color={a.danger ? T.danger : T.ink}
                style={{ marginRight: 16 }}
              />
            ) : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[s.actionTxt, a.danger && { color: T.danger }]} numberOfLines={2}>
                {a.label}
              </Text>
              {a.hint ? (
                <Text style={s.ideaMeta} numberOfLines={1}>
                  {a.hint}
                </Text>
              ) : null}
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <GhostButton label={t('common.cancel')} onPress={onClose} />
    </Sheet>
  );
});

/** Accompagnement de légumes d'un repas : 2 ou 3 idées (mêmes que la fiche recette), une touche l'ajoute. */
export const SidePickSheet = memo(function SidePickSheet({ mealKey, onClose }) {
  const t = useT();
  const { plan, recipeById, sidesFor, setMealSide, texts } = useMenus();
  const meal = plan && Array.isArray(plan.meals) ? plan.meals.find((x) => x && x.key === mealKey) : null;
  const recipe = meal && meal.recipeId && recipeById ? recipeById.get(meal.recipeId) : null;
  const options = useMemo(() => {
    if (!recipe || typeof sidesFor !== 'function') return [];
    try {
      return (sidesFor(recipe) || []).filter(Boolean);
    } catch {
      return [];
    }
  }, [recipe, sidesFor]);
  const pick = async (id) => {
    onClose();
    try {
      await setMealSide(mealKey, id);
    } catch {
      Alert.alert(t('added.err.error'));
    }
  };
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('sides.title')}</TexteEquilibre>
      <TexteEquilibre style={s.sub}>{t('sides.hintWeek')}</TexteEquilibre>
      {options.length === 0 ? (
        <TexteEquilibre style={s.hint}>{t('week.noSideIdea', 'Aucune idée d\'accompagnement pour ce plat.')}</TexteEquilibre>
      ) : (
        <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
          {options.map((r) => (
            <TouchableOpacity
              key={r.id}
              activeOpacity={0.85}
              onPress={() => pick(r.id)}
              style={s.idea}
              accessibilityRole="button"
            >
              <View style={{ flex: 1 }}>
                <Text style={s.ideaTitle} numberOfLines={2}>
                  {texts && texts.recipeTitle ? texts.recipeTitle(r.id) : r.id}
                </Text>
              </View>
              <Ionicons name="add-circle-outline" size={22} color={T.brandDark} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      <GhostButton label={t('common.cancel')} onPress={onClose} />
    </Sheet>
  );
});

/** "gluten, lait" : ce que l'avertissement a repéré, en clair. */
export function warningList(w, t) {
  const propres = ['porc', 'viande', 'alcool'];
  return [
    ...w.allergens.map((a) => t(propres.includes(a) ? `myRecipes.allergen.${a}` : `allergens.${a}`)),
    ...w.ingredients,
  ].join(', ');
}

/** Recette personnelle posée à la main : profil restreint = accord explicite d'abord. */
export function confirmManual(warning, t, onOk) {
  if (!warning) {
    onOk();
    return;
  }
  Alert.alert(
    t('myRecipes.confirmTitle'),
    warning.found
      ? t('myRecipes.warnFound', { list: warningList(warning, t) })
      : t('myRecipes.warnUnknown'),
    [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('myRecipes.confirmAdd'), onPress: onOk },
    ]
  );
}

/**
 * « Tout réinitialiser » (Réglages > Zone dangereuse). Sur un compte, le texte dit que
 * l'effacement part aussi sur le compte (`connected` absent : état de synchronisation lu ici).
 */
export async function askResetAll({ t, resetAll, connected, onDone }) {
  let surCompte = connected;
  if (surCompte === undefined) {
    const st = await loadMenusSyncStatus().catch(() => null);
    surCompte = !!(st && st.connected);
  }
  Alert.alert(
    t('settings.resetTitle'),
    t(surCompte ? 'settings.resetTextAccount' : 'settings.resetText'),
    [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.resetAction'),
        style: 'destructive',
        onPress: async () => {
          await resetAll();
          onDone && onDone();
        },
      },
    ]
  );
}

/** Budget de la semaine changé depuis Ma semaine : même réglage et même enregistrement que dans les réglages. */
export const BudgetSheet = memo(function BudgetSheet({ onClose }) {
  const t = useT();
  const { profile, updateProfile } = useMenus();
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('week.budget')}</TexteEquilibre>
      <BudgetCard profile={profile} onChange={updateProfile} style={{ marginTop: 12 }} />
      <View style={{ marginTop: 16 }}>
        <PrimaryButton label={t('common.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Économie estimée de Ma semaine : le détail de la semaine (titre + coût maison / dehors, si donnés), la méthode
 * en 3 lignes, et le rappel que c'est une estimation indicative. */
export const EconomieSheet = memo(function EconomieSheet({ onClose, resume, detail }) {
  const t = useT();
  const { lang } = useMenus();
  const dehors = formatEur(PRIX_REPAS_DEHORS_PAR_PERS, lang);
  const plafond = formatEur(PLAFOND_SEMAINE, lang);
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('economie.infoTitre')}</TexteEquilibre>
      {resume ? <TexteEquilibre style={[s.ecoLigne, s.ecoResume]}>{resume}</TexteEquilibre> : null}
      {detail ? <TexteEquilibre style={s.ecoLigne}>{detail}</TexteEquilibre> : null}
      <View style={{ marginTop: 12, gap: 8 }}>
        <TexteEquilibre style={s.ecoLigne}>{t('economie.info1', { dehors })}</TexteEquilibre>
        <TexteEquilibre style={s.ecoLigne}>{t('economie.info2')}</TexteEquilibre>
        <TexteEquilibre style={s.ecoLigne}>{t('economie.info3', { plafond })}</TexteEquilibre>
      </View>
      <TexteEquilibre style={[s.sub, { marginTop: 12 }]}>{t('economie.infoNote')}</TexteEquilibre>
      <View style={{ marginTop: 4 }}>
        <PrimaryButton label={t('common.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Budget changé : proposer de recomposer la semaine pour qu'elle colle au nouveau budget. */
export const BudgetUpdateSheet = memo(function BudgetUpdateSheet({ onClose, onUpdate }) {
  const t = useT();
  return (
    <Sheet onClose={onClose} label={t('week.budgetUpdateLater')}>
      <View style={{ alignItems: 'center', paddingTop: 8 }}>
        <View style={s.badge}>
          <Ionicons name="refresh" size={34} color={MARCHE.surAccent} />
        </View>
        <TexteEquilibre style={[s.title, { textAlign: 'center', marginTop: 16 }]}>
          {t('week.budgetUpdateTitle')}
        </TexteEquilibre>
        <TexteEquilibre style={[s.sub, { textAlign: 'center' }]}>{t('week.budgetUpdateText')}</TexteEquilibre>
      </View>
      <View style={{ marginTop: 8 }}>
        <PrimaryButton label={t('week.budgetUpdateGo')} onPress={onUpdate} />
        <GhostButton label={t('week.budgetUpdateLater')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Choisir le repas du plan où poser une recette personnelle. */
export const PlanPickSheet = memo(function PlanPickSheet({ recipe, onClose, onDone }) {
  const t = useT();
  const { plan, swap, texts, warningOf } = useMenus();
  const meals = ((plan && plan.meals) || []).filter((x) => x && !x.leftoverOf);
  const pick = (key) =>
    confirmManual(warningOf(recipe), t, async () => {
      await swap(key, recipe.id, { manual: true });
      onClose();
      onDone();
    });
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('myRecipes.planTitle')}</TexteEquilibre>
      {meals.length === 0 ? (
        <Empty
          icon="calendar-outline"
          title={t('myRecipes.noPlanTitle')}
          text={t('myRecipes.noPlanText')}
        />
      ) : (
        <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
          {meals.map((x) => (
            <TouchableOpacity
              key={x.key}
              activeOpacity={0.85}
              onPress={() => pick(x.key)}
              style={s.idea}
              accessibilityRole="button"
            >
              <View style={{ flex: 1 }}>
                <Text style={s.ideaTitle}>
                  {t(`days.long.${x.day}`)} · {t(`slot.${x.slot}`)}
                </Text>
                <Text style={s.ideaMeta} numberOfLines={1}>
                  {x.recipeId ? texts.recipeTitle(x.recipeId) : t('week.free')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={T.faint} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      <GhostButton label={t('common.cancel')} onPress={onClose} />
    </Sheet>
  );
});

/**
 * Remplacer un ingrédient de la fiche recette : équivalences courantes (lib/menus/substitutions.js), quantité
 * recalculée. `options` : [{ par, ratio }] ; `current` : remplaçant choisi (ou null).
 */
export const SubstituteSheet = memo(function SubstituteSheet({
  ingKey,
  options,
  current,
  onPick,
  onReset,
  onClose,
}) {
  const t = useT();
  const { texts } = useMenus();
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>
        {t('recettesPlus.sub.title', { name: texts.ingredientName(ingKey) })}
      </TexteEquilibre>
      <TexteEquilibre style={s.sub}>{t('recettesPlus.sub.text')}</TexteEquilibre>
      <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
        {options.map((o) => {
          const on = current === o.par;
          return (
            <TouchableOpacity
              key={o.par}
              activeOpacity={0.85}
              onPress={() => onPick(o.par)}
              style={s.idea}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
            >
              <IngredientThumb ingKey={o.par} size={40} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.ideaTitle} numberOfLines={2}>
                  {texts.ingredientName(o.par)}
                </Text>
                {o.ratio !== 1 ? (
                  <Text style={s.ideaMeta}>
                    {t('recettesPlus.sub.ratio', { pct: Math.round(o.ratio * 100) })}
                  </Text>
                ) : null}
              </View>
              <Ionicons
                name={on ? 'checkmark-circle' : 'ellipse-outline'}
                size={22}
                color={on ? T.ink : T.faint}
              />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <View style={{ marginTop: 12 }}>
        {current ? (
          <GhostButton
            icon="arrow-undo-outline"
            label={t('recettesPlus.sub.reset', { name: texts.ingredientName(ingKey) })}
            onPress={onReset}
          />
        ) : null}
        <GhostButton label={t('common.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Carnets d'une recette favorite : cocher les carnets, en créer un, en supprimer un. */
export const CarnetsSheet = memo(function CarnetsSheet({ recipeId, onClose }) {
  const t = useT();
  const { carnets, addCarnet, toggleInCarnet, removeCarnet, lang } = useMenus();
  const [name, setName] = useState('');
  const liste = useMemo(() => listeCarnets(carnets, lang), [carnets, lang]);
  const plein = liste.length >= CARNETS_MAX;
  const creer = async () => {
    const n = name.trim();
    if (!n) return;
    const id = await addCarnet(n);
    if (id) {
      await toggleInCarnet(id, recipeId, true);
      setName('');
    } else Alert.alert(t('recettesPlus.carnets.title'), t('recettesPlus.carnets.exists'));
  };
  const supprimer = (c) =>
    Alert.alert(
      t('recettesPlus.carnets.deleteTitle'),
      t('recettesPlus.carnets.deleteText', { name: c.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('recettesPlus.carnets.delete'),
          style: 'destructive',
          onPress: () => removeCarnet(c.id),
        },
      ]
    );
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('recettesPlus.carnets.sheetTitle')}</TexteEquilibre>
      <TexteEquilibre style={s.sub}>{t('recettesPlus.carnets.sheetText')}</TexteEquilibre>
      <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
        {liste.map((c) => {
          const on = c.ids.includes(recipeId);
          return (
            <View key={c.id} style={s.pickRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => toggleInCarnet(c.id, recipeId, !on)}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44 }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={c.name}
              >
                <View style={[s.pickBox, on && s.pickBoxOn]}>
                  {on ? <Ionicons name="checkmark" size={16} color={MARCHE.surAccent} /> : null}
                </View>
                <Text style={[s.pickName, { marginLeft: 12 }]} numberOfLines={1}>
                  {c.name}
                </Text>
                <Text style={s.ideaMeta}>{c.ids.length}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => supprimer(c)}
                style={s.iconBtn}
                accessibilityRole="button"
                accessibilityLabel={t('recettesPlus.carnets.deleteNamed', { name: c.name })}
              >
                <Ionicons name="trash-outline" size={20} color={T.muted} />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
      {plein ? (
        <TexteEquilibre style={s.hint}>{t('recettesPlus.carnets.full')}</TexteEquilibre>
      ) : (
        <View style={s.newRow}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('recettesPlus.carnets.placeholder')}
            placeholderTextColor={T.faint}
            style={s.newInput}
            maxLength={NOM_CARNET_MAX}
            returnKeyType="done"
            onSubmitEditing={creer}
            accessibilityLabel={t('recettesPlus.carnets.placeholder')}
          />
          <TouchableOpacity
            onPress={creer}
            disabled={!name.trim()}
            style={[s.newBtn, !name.trim() && { opacity: 0.4 }]}
            accessibilityRole="button"
            accessibilityLabel={t('recettesPlus.carnets.create')}
          >
            <Ionicons name="add" size={22} color={MARCHE.surAccent} />
          </TouchableOpacity>
        </View>
      )}
      <View style={{ marginTop: 8 }}>
        <GhostButton label={t('common.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Changer un plat : 3 idées au choix, ou une surprise. */
export const SwapSheet = memo(function SwapSheet({ mealKey, onClose, onSwapped }) {
  const t = useT();
  const { suggest, swap, texts, ingredients, lang, costOf, plan, myRecipes, warningOf, profile } =
    useMenus();
  const [ideas, setIdeas] = useState([]);
  const meal = plan && plan.meals.find((m) => m.key === mealKey);
  useEffect(() => {
    setIdeas(suggest(3, mealKey));
  }, [mealKey, suggest]);
  const persons = (meal && meal.persons) || 2;
  const pt = portionTarget(profile);
  const pick = async (id) => {
    onClose();
    await swap(mealKey, id);
    if (onSwapped) onSwapped();
  };
  const pickMine = (r) =>
    confirmManual(warningOf(r), t, async () => {
      onClose();
      await swap(mealKey, r.id, { manual: true });
      if (onSwapped) onSwapped();
    });
  const mine = myRecipes.filter((r) => !ideas.some((x) => x.id === r.id));
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('swap.title')}</TexteEquilibre>
      <TexteEquilibre style={s.sub}>{t('swap.sub')}</TexteEquilibre>
      <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
        {ideas.length === 0 ? (
          <Empty icon="help-circle-outline" title={t('swap.noneTitle')} text={t('swap.noneText')} />
        ) : (
          ideas.map((r) => {
            // Portions réellement cuisinées, comme le prix de la carte une fois le plat choisi.
            const sc = pt ? recipePortionScale(profile, r, pt) : 1;
            const c = costOf(r, persons * sc);
            const perPerson =
              sc === 1 ? c.perPerson : Math.round((c.total / persons) * 100) / 100;
            return (
              <TouchableOpacity
                key={r.id}
                activeOpacity={0.85}
                onPress={() => pick(r.id)}
                style={s.idea}
                accessibilityRole="button"
              >
                <RecipeVisual recipe={r} ingredients={ingredients} height={64} round />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={s.ideaTitle} numberOfLines={2}>
                    {texts.recipeTitle(r.id)}
                  </Text>
                  <Text style={s.ideaMeta}>
                    {t('recipe.minutes', { n: r.timeMin })}
                    {r.custom
                      ? ''
                      : ` · ${t('week.perPerson', { price: formatEur(perPerson, lang) })}`}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={T.faint} />
              </TouchableOpacity>
            );
          })
        )}
        {mine.length ? <Text style={s.mineLabel}>{t('discover.modes.myRecipes')}</Text> : null}
        {mine.map((r) => (
          <TouchableOpacity
            key={r.id}
            activeOpacity={0.85}
            onPress={() => pickMine(r)}
            style={s.idea}
            accessibilityRole="button"
          >
            <RecipeVisual recipe={r} ingredients={ingredients} height={64} round />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={s.ideaTitle} numberOfLines={2}>
                {r.title}
              </Text>
              <Text style={s.ideaMeta}>{t('recipe.minutes', { n: r.timeMin })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={T.faint} />
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={{ marginTop: 16 }}>
        <PrimaryButton
          soft
          icon="shuffle"
          label={t('swap.surprise')}
          onPress={() => pick(undefined)}
        />
        <GhostButton label={t('common.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Texte de la ligne « Pour qui ? » d'un repas : noms des convives ou nombre de personnes, '' = tout le foyer. */
export function guestsText(profile, meal, t) {
  try {
    const g = guestsOf(profile, meal);
    if (!g) return '';
    if (g.eaters) {
      const all = cleanMembers(profile && profile.members);
      return g.eaters
        .map((id) => {
          const i = all.findIndex((m) => m.id === id);
          return all[i].name.trim() || t('nutri.person', { n: i + 1 });
        })
        .join(', ');
    }
    return t('week.persons', { count: g.heads });
  } catch {
    return '';
  }
}

/** Pour qui ? Les personnes qui mangent ce repas (cases), ou leur nombre sans personnes renseignées. */
export const GuestsSheet = memo(function GuestsSheet({ mealKey, onClose }) {
  const t = useT();
  const { plan, profile, setGuests } = useMenus();
  const meal = plan && plan.meals.find((m) => m.key === mealKey);
  const members = useMemo(() => cleanMembers(profile && profile.members), [profile]);
  const have = meal ? guestsOf(profile, meal) : null;
  const [sel, setSel] = useState(() =>
    have && have.eaters ? have.eaters : members.map((m) => m.id)
  );
  const [heads, setHeads] = useState(() =>
    have && have.heads ? have.heads : meal ? headsFor(profile, meal.day, meal.slot).heads : 2
  );
  if (!meal) return null;
  const detailed = members.length > 0;
  const toggle = (id) => setSel((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const ok = detailed ? sel.length > 0 : true;
  const save = async () => {
    if (!ok) return;
    onClose();
    await setGuests(mealKey, detailed ? { eaters: sel } : { heads });
  };
  const reset = async () => {
    onClose();
    await setGuests(mealKey, {});
  };
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('guests.title')}</TexteEquilibre>
      <TexteEquilibre style={s.sub}>{t(detailed ? 'guests.sub' : 'guests.subHeads')}</TexteEquilibre>
      {detailed ? (
        <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
          {members.map((m, i) => {
            const on = sel.includes(m.id);
            return (
              <TouchableOpacity
                key={m.id}
                activeOpacity={0.85}
                onPress={() => toggle(m.id)}
                style={s.idea}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                <Ionicons
                  name={on ? 'checkbox' : 'square-outline'}
                  size={24}
                  color={on ? T.brandDark : T.faint}
                  style={{ marginRight: 12 }}
                />
                <Text style={s.ideaTitle} numberOfLines={1}>
                  {m.name.trim() || t('nutri.person', { n: i + 1 })}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : (
        <View style={{ alignItems: 'center', paddingVertical: 8 }}>
          <Stepper value={heads} onChange={setHeads} min={1} max={24} label={t('guests.title')} />
        </View>
      )}
      {!ok ? <TexteEquilibre style={s.hint}>{t('guests.atLeast')}</TexteEquilibre> : null}
      <View style={{ marginTop: 12 }}>
        <PrimaryButton label={t('guests.done')} onPress={save} disabled={!ok} />
        {have ? <GhostButton label={t('guests.all')} onPress={reset} /> : null}
        <GhostButton label={t('common.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Confirmation après l'envoi des courses vers une liste Pearl. */
export const AddedSheet = memo(function AddedSheet({
  result,
  listName,
  onClose,
  onSeeList,
  onBuy,
}) {
  const t = useT();
  const st = result && result.status;
  const ok = st === 'ok';
  const already = st === 'already';
  const bad = !ok && !already;
  const icon = ok ? 'checkmark' : already ? 'checkmark-done' : 'alert';
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <View style={{ alignItems: 'center', paddingTop: 8 }}>
        <View style={[s.badge, bad && { backgroundColor: T.dangerSoft }]}>
          <Ionicons
            name={icon}
            size={34}
            color={bad ? T.danger : MARCHE.surAccent}
            style={bad ? null : undefined}
          />
        </View>
        <TexteEquilibre style={[s.title, { textAlign: 'center', marginTop: 16 }]}>
          {ok
            ? t('added.ok', { count: result.count })
            : already
              ? t('added.already')
              : t(`added.err.${st}`, { defaultValue: t('added.err.error') })}
        </TexteEquilibre>
        {!bad ? (
          <TexteEquilibre style={[s.sub, { textAlign: 'center' }]}>
            {ok
              ? result.delta
                ? t('added.deltaText', { name: listName })
                : t('added.okText', { name: listName })
              : t('added.alreadyText', { name: listName })}
          </TexteEquilibre>
        ) : null}
      </View>
      <View style={{ marginTop: 16 }}>
        {!bad ? (
          <>
            <PrimaryButton icon="list" label={t('added.seeList')} onPress={onSeeList} />
            {/* Un seul bouton d'achat : Acheter > Panier > À acheter, avec la source de ce qui vient d'être ajouté. */}
            {onBuy ? (
              <>
                <View style={{ height: 12 }} />
                <PrimaryButton
                  soft
                  icon="storefront-outline"
                  label={t('courses.acheterIngredients')}
                  onPress={onBuy}
                />
              </>
            ) : null}
          </>
        ) : null}
        <GhostButton label={t('common.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Choisir les produits d'une recette avant de les ajouter à la liste. */
export const PickProductsSheet = memo(function PickProductsSheet({
  lines,
  initialOff,
  onClose,
  onConfirm,
}) {
  const t = useT();
  const { texts } = useMenus();
  const [sel, setSel] = useState(() => {
    const o = {};
    for (const l of lines || []) o[l.key] = !(initialOff && initialOff[l.key]);
    return o;
  });
  const keys = (lines || []).map((l) => l.key);
  const chosen = keys.filter((k) => sel[k]);
  const allOn = keys.length > 0 && chosen.length === keys.length;
  const setAll = (on) => {
    const o = {};
    for (const k of keys) o[k] = on;
    setSel(o);
  };
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <View style={s.pickHead}>
        <Text style={[s.title, { flex: 1 }]}>{t('recipe.pickTitle')}</Text>
        {keys.length > 0 ? (
          <TouchableOpacity onPress={() => setAll(!allOn)} accessibilityRole="button" hitSlop={8}>
            <Text style={s.pickAll}>{allOn ? t('recipe.selectNone') : t('recipe.selectAll')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
        {(lines || []).map((l) => {
          const on = !!sel[l.key];
          return (
            <TouchableOpacity
              key={l.key}
              activeOpacity={0.8}
              onPress={() => setSel((x) => ({ ...x, [l.key]: !x[l.key] }))}
              style={s.pickRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[s.pickBox, on && s.pickBoxOn]}>
                {on ? <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} /> : null}
              </View>
              <IngredientThumb ingKey={l.key} style={{ marginLeft: 12 }} />
              <View style={{ width: 12 }} />
              <Text style={s.pickName} numberOfLines={2}>
                {texts.ingredientName(l.key)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <View style={{ marginTop: 16 }}>
        <PrimaryButton
          icon="cart"
          label={t('recipe.addCount', { count: chosen.length })}
          disabled={chosen.length === 0}
          onPress={() => onConfirm(chosen)}
        />
        <GhostButton label={t('common.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

const s = creerStyles(() => ({
  mineLabel: { fontSize: 14, fontWeight: '600', color: T.ink, marginTop: 16, marginBottom: 8 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    zIndex: 50,
    elevation: 0,
  },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: MARCHE.voile },
  sheet: {
    flexShrink: 1,
    backgroundColor: MARCHE.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: TAILLES.marge,
    paddingBottom: 24,
    paddingTop: 8,
    ...T.shadow, borderWidth: 1, borderColor: T.border },
  grab: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: T.border,
  },
  // Haut de la feuille : la poignée garde sa place (16 px dessous comme avant), zone plus haute pour le doigt.
  zoneFermer: { marginTop: -8, marginBottom: 8, marginHorizontal: -TAILLES.marge },
  title: { fontSize: 20, fontWeight: '700', color: T.ink },
  sub: { fontSize: 14, color: T.muted, marginTop: 4, marginBottom: 12, lineHeight: 20 },
  ecoLigne: { fontSize: 15, color: T.ink, lineHeight: 21 },
  ecoResume: { fontWeight: '700', color: T.brandDark, marginTop: 12 },
  idea: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8 },
  ideaTitle: { fontSize: 16, fontWeight: '600', color: T.ink },
  action: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8 },
  actionSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.border },
  actionTxt: { fontSize: 16, fontWeight: '600', color: T.ink },
  ideaMeta: { fontSize: 13, color: T.muted, marginTop: 3 },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    flexShrink: 0,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontSize: 12, color: T.faint, textAlign: 'center', marginTop: 8 },
  pickHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  pickAll: { fontSize: 14, fontWeight: '600', color: T.brandDark, marginLeft: 12 },
  pickRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8 },
  pickBox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    flexShrink: 0,
    borderWidth: 2,
    borderColor: MARCHE.caseVide,
    backgroundColor: T.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickBoxOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  pickName: { flex: 1, fontSize: 16, fontWeight: '600', color: T.ink },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  newRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, columnGap: 8 },
  newInput: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 16,
    color: T.ink,
    backgroundColor: MARCHE.card,
  },
  newBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
