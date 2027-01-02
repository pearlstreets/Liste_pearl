// Semaine d'un proche, en lecture seule : on peut en reprendre un repas, jamais la modifier.
import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, SERIF, TAILLES } from './theme';
import { Empty, GhostButton, SectionTitle } from './ui';
import RecipeVisual from './RecipeVisual';
import { PlanPickSheet, warningList } from './Sheets';
import { useMenus } from './MenusContext';
import useT from './useT';
import { weekLabel } from './WeekScreen';
import { creerStyles } from '../ui/apparence';
import { MARCHE, rondNav, ICONE_NAV } from '../ui/marche';
import TexteEquilibre from '../ui/TexteEquilibre';

function titleOf(meal, known, texts, t) {
  if (meal.free) return t('week.free');
  if (known) return texts.recipeTitle(known.id);
  if (meal.recipeId) return t('shared.unknown');
  return meal.title || t('shared.personal');
}

// Ce qui ne convient pas au foyer, en clair : allergènes et ingrédients écartés, puis régimes non respectés.
export function conflictText(c, t) {
  const parts = [];
  const liste = warningList(c, t);
  if (liste) parts.push(liste);
  for (const d of c.diets || []) parts.push(t(`tags.${d}`, { defaultValue: d }));
  return parts.join(', ');
}

/** Accord explicite avant de reprendre un repas qui ne convient pas aux allergies ou régimes du foyer. */
export function confirmConflict(c, t, onOk) {
  if (!c) {
    onOk();
    return;
  }
  Alert.alert(
    t('recettesPlus.shared.confirmTitle'),
    t('recettesPlus.shared.confirmText', { list: conflictText(c, t) }),
    [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('myRecipes.confirmAdd'), onPress: onOk },
    ]
  );
}

function Meal({ meal, onAddWeek }) {
  const t = useT();
  const { recipeById, texts, ingredients, sendRecipeToList, persons, conflictOf } = useMenus();
  const known = meal.recipeId ? recipeById.get(meal.recipeId) : null;
  // Allergies et régimes du foyer : même verdict que les repas de ma semaine (conflictOf, unsuitableMeals).
  const conflict = known && !meal.free ? conflictOf(known) : null;
  const [note, setNote] = useState('');
  const visual =
    known || (meal.photo ? { id: meal.key, custom: true, photoUrl: meal.photo } : null);

  const addShop = useCallback(async () => {
    const n = meal.persons || persons(meal.day, meal.slot);
    const r = await sendRecipeToList(known.id, n, undefined, { sansFrigo: true });
    const st = r && r.status;
    setNote(
      st === 'ok'
        ? t('added.ok', { count: r.count })
        : st === 'already'
          ? t('added.already')
          : st === 'chezVous'
            ? t('shop.noneTitle')
            : t('added.err.error')
    );
  }, [known, meal, persons, sendRecipeToList, t]);

  return (
    <View style={s.meal}>
      <View style={s.row}>
        {visual ? (
          <View style={s.thumb}>
            <RecipeVisual recipe={visual} ingredients={ingredients} height={52} radius={12} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={s.when}>
            {t(`days.long.${meal.day}`)} · {t(`slot.${meal.slot}`)}
          </Text>
          <Text style={s.name} numberOfLines={2}>
            {titleOf(meal, known, texts, t)}
          </Text>
          {meal.persons ? (
            <Text style={s.when}>{t('week.persons', { count: meal.persons })}</Text>
          ) : null}
        </View>
      </View>
      {conflict ? (
        <View style={s.warn} accessibilityRole="alert">
          <Ionicons name="warning" size={16} color={T.danger} />
          <TexteEquilibre style={s.warnTxt}>
            {t('recettesPlus.shared.unsuitable', { list: conflictText(conflict, t) })}
          </TexteEquilibre>
        </View>
      ) : null}
      {known ? (
        <View style={s.actions}>
          <GhostButton
            icon="cart-outline"
            label={t('recipe.addToList')}
            onPress={() => confirmConflict(conflict, t, addShop)}
          />
          <GhostButton
            icon="calendar-outline"
            label={t('shared.addWeek')}
            onPress={() => confirmConflict(conflict, t, () => onAddWeek(known, setNote))}
          />
        </View>
      ) : null}
      {note ? <TexteEquilibre style={s.note}>{note}</TexteEquilibre> : null}
    </View>
  );
}

export default function SharedWeekScreen({ weeks, onClose }) {
  const t = useT();
  const { lang } = useMenus();
  const [pick, setPick] = useState(null);
  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <View style={s.head}>
        <TouchableOpacity
          onPress={onClose}
          style={[s.close, rondNav()]}
          accessibilityLabel={t('common.back')}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
        </TouchableOpacity>
        <Text style={s.title} numberOfLines={1}>
          {t('shared.title')}
        </Text>
        <View style={s.close} />
      </View>
      {weeks.length === 0 ? (
        <Empty
          icon="calendar-outline"
          title={t('shared.emptyTitle')}
          text={t('shared.emptyText')}
        />
      ) : (
        <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
          {weeks.map((w) => (
            <View key={w.id}>
              <SectionTitle
                title={t('shared.weekOf', { name: w.name })}
                hint={weekLabel(w.weekStart, lang, t)}
              />
              {w.meals.map((x) => (
                <Meal
                  key={x.key}
                  meal={x}
                  onAddWeek={(recipe, done) => setPick({ recipe, done })}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}
      {pick ? (
        <PlanPickSheet
          recipe={pick.recipe}
          onClose={() => setPick(null)}
          onDone={() => pick.done(t('shared.addedWeek'))}
        />
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  close: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    
    fontSize: 20,
    fontWeight: '700',
    color: T.ink,
  },
  body: { paddingHorizontal: TAILLES.marge, paddingBottom: 64 },
  meal: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: T.border },
  row: { flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 52, height: 52, marginRight: 12, borderRadius: 12, overflow: 'hidden' },
  when: { fontSize: 13, color: T.muted },
  name: { fontSize: 16, fontWeight: '700', color: T.ink, marginVertical: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, marginTop: 8 },
  note: { fontSize: 13, color: T.brandDark, fontWeight: '700', marginTop: 2 },
  warn: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 8, columnGap: 6 },
  warnTxt: { flex: 1, fontSize: 13, color: T.danger, fontWeight: '600', lineHeight: 18 },
}));
