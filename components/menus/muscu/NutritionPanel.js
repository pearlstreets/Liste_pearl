// Onglet Nutrition de la section Muscu : poids idéal, besoins du jour, journée type en grammes, recettes
// adaptées et suivi du poids. Calculs : lib/menus/muscu.js. Rendu dans le ScrollView de MuscuScreen.
import { keyboardDone } from './kit';
import React, { memo, useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, TAILLES, SERIF } from '../theme';
import { MARCHE } from '../../ui/marche';
import { Chip, Field, PrimaryButton, SectionTitle } from '../ui';
import RecipeVisual from '../RecipeVisual';
import { useMenus } from '../MenusContext';
import useT from '../useT';
import { useMuscu } from './MuscuContext';
import { parseNum } from './ProfileForm';
import {
  muscuComplete,
  bodyStats,
  muscuNeeds,
  dayPlan,
  recipesForMeal,
  proteinSwaps,
  weightTrend,
  addWeight,
  todayKey,
  hourLabel,
  currentWeight,
} from '../../../lib/menus/muscu';

const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;

const Tile = memo(function Tile({ label, value, hint, strong }) {
  return (
    <View style={s.tile}>
      <Text style={s.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[s.tileValue, strong && { color: T.brandDark }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      {hint ? (
        <Text style={s.tileHint} numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

/* ------------------------------------------ journée ------------------------------------------ */

const MealBlock = memo(function MealBlock({ meal, nameOf, diets, excluded, fmt }) {
  const t = useT();
  const main = meal.foods.find((f) => f.role === 'p');
  const swaps = main ? proteinSwaps(main.key, main.grams, diets, excluded) : [];
  // Badge seulement quand un repas habituel sert aussi d'avant ou d'après séance (sinon le nom le dit).
  const badge = meal.pre ? 'pre' : meal.post ? 'post' : null;
  return (
    <View style={s.meal}>
      <View style={s.mealTime}>
        <Text style={s.mealHour}>{hourLabel(meal.at)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={s.mealHead}>
          <Text style={s.mealName}>{t(`muscu.meal_${meal.kind}`)}</Text>
          {badge ? (
            <View style={s.badge}>
              <Text style={s.badgeTxt}>{t(`muscu.badge_${badge}`)}</Text>
            </View>
          ) : null}
        </View>
        <Text style={s.mealMacros}>
          {t('muscu.mealMacros', {
            kcal: meal.total.kcal,
            p: meal.total.protein,
            c: meal.total.carbs,
            f: meal.total.fat,
          })}
        </Text>
        {meal.foods.map((f) => (
          <Text key={f.key} style={s.food}>
            {'• '}
            {f.pieces
              ? t('muscu.pieces', { n: f.pieces, name: nameOf(f.key) })
              : t('muscu.grams', { g: fmt(f.grams), name: nameOf(f.key) })}
            {f.raw ? <Text style={s.foodRaw}>{` ${t('muscu.raw')}`}</Text> : null}
          </Text>
        ))}
        {swaps.length ? (
          <Text style={s.swaps}>
            {t('muscu.swaps', {
              list: swaps
                .map((x) => t('muscu.grams', { g: fmt(x.grams), name: nameOf(x.key) }))
                .join(', '),
            })}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

const RecipeChoice = memo(function RecipeChoice({ item, title, onPress, fmtDec }) {
  const t = useT();
  return (
    <TouchableOpacity
      style={s.rc}
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <RecipeVisual recipe={item.recipe} height={92} radius={TAILLES.rayonCarte - 6} />
      <Text style={s.rcTitle} numberOfLines={2}>
        {title}
      </Text>
      <Text style={s.rcMeta} numberOfLines={2}>
        {t('muscu.recipeMeta', {
          count: item.factor,
          n: fmtDec(item.factor),
          kcal: item.kcal,
          p: item.protein,
        })}
      </Text>
    </TouchableOpacity>
  );
});

/* ------------------------------------------- écran ------------------------------------------- */

export default function NutritionPanel() {
  const t = useT();
  const m = useMenus();
  const { profile: v, patchProfile, onOpenRecipe } = useMuscu();
  const [training, setTraining] = useState(true);
  const [weightTxt, setWeightTxt] = useState('');

  const fmt = useCallback((n) => Number(n).toLocaleString(m.lang || 'fr'), [m.lang]);
  const fmtDec = useCallback(
    (n) => Number(n).toLocaleString(m.lang || 'fr', { maximumFractionDigits: 2 }),
    [m.lang]
  );

  const diets = useMemo(() => (m.profile ? m.profile.diets : []), [m.profile]);
  const excluded = useMemo(() => (m.profile ? m.profile.excludedIngredients : []), [m.profile]);
  const nameOf = useCallback((k) => (m.texts ? m.texts.ingredientName(k) : k), [m.texts]);

  const ready = v && muscuComplete(v);
  const body = useMemo(() => (ready ? bodyStats(v) : null), [ready, v]);
  const needs = useMemo(() => (ready ? muscuNeeds(v) : null), [ready, v]);
  const hasBothDays = !!v && v.trainDays > 0 && v.trainDays < 7;
  const isTraining = v ? (v.trainDays >= 7 ? true : v.trainDays === 0 ? false : training) : false;
  const day = useMemo(
    () => (ready ? dayPlan(v, { training: isTraining, diets, excluded }) : []),
    [ready, v, isTraining, diets, excluded]
  );
  const dayNeeds = needs ? (isTraining ? needs.train : needs.rest) : null;
  const trend = useMemo(() => (v ? weightTrend(v) : null), [v]);

  const recipeRows = useMemo(() => {
    if (!day.length) return [];
    const rows = [];
    const seen = [];
    for (const kind of ['petitdej', 'dejeuner', 'diner']) {
      const meal = day.find((x) => x.kind === kind);
      if (!meal) continue;
      const list = recipesForMeal(m.recipes, meal.target, {
        course: kind === 'petitdej' ? 'petit-dejeuner' : 'plat',
        diets,
        excluded,
        skip: seen,
        limit: 6,
      });
      list.forEach((x) => seen.push(x.recipe.id));
      if (list.length) rows.push({ kind, meal, list });
    }
    return rows;
  }, [day, m.recipes, diets, excluded]);

  const addToday = useCallback(() => {
    const n = parseNum(weightTxt, 30, 300);
    if (n === undefined || n === null) return;
    patchProfile({ weights: addWeight(v, todayKey(), n).weights });
    setWeightTxt('');
  }, [weightTxt, v, patchProfile]);

  const removeWeight = useCallback(
    (date) => patchProfile({ weights: v.weights.filter((x) => x.date !== date) }),
    [v, patchProfile]
  );

  if (!ready) return null;

  const fmtDate = (d) => {
    const [y, mo, da] = d.split('-').map(Number);
    return new Date(y, mo - 1, da).toLocaleDateString(m.lang || 'fr', {
      day: 'numeric',
      month: 'short',
    });
  };
  const reachDate =
    needs && needs.weeks
      ? new Date(Date.now() + needs.weeks * 7 * 86400000).toLocaleDateString(m.lang || 'fr', {
          month: 'long',
          year: 'numeric',
        })
      : null;

  return (
    <View>
      <SectionTitle title={t('muscu.body')} />
      <Card>
        <View style={s.tiles}>
          <Tile
            label={t('muscu.bmi')}
            value={fmt(body.bmi)}
            hint={t(`muscu.bmi_${body.bmiCategory}`)}
          />
          <Tile
            label={t('muscu.ideal')}
            value={t('muscu.kg', { n: fmt(body.ideal) })}
            hint={t('muscu.healthy', { min: fmt(body.healthyMin), max: fmt(body.healthyMax) })}
            strong
          />
          <Tile
            label={t('muscu.fat')}
            value={`${fmt(body.bodyFat)} %`}
            hint={body.bodyFatEstimated ? t('muscu.estimated') : null}
          />
          <Tile label={t('muscu.lean')} value={t('muscu.kg', { n: fmt(body.leanKg) })} />
        </View>
        <Text style={s.note}>{t('muscu.idealNote')}</Text>
      </Card>

      <SectionTitle title={t('muscu.target')} />
      <Card>
        <View style={s.tiles}>
          <Tile
            label={t('muscu.targetWeight')}
            value={t('muscu.kg', { n: fmt(needs.target) })}
            strong
          />
          <Tile
            label={t('muscu.duration')}
            value={needs.weeks ? t('muscu.weeks', { count: needs.weeks }) : '-'}
            hint={reachDate ? t('muscu.reach', { date: reachDate }) : t('muscu.noChange')}
          />
          <Tile
            label={t('muscu.perWeek')}
            value={t('muscu.kg', { n: (needs.weeklyKg > 0 ? '+' : '') + fmt(needs.weeklyKg) })}
          />
          <Tile
            label={t('muscu.maintenance')}
            value={t('muscu.kcal', { n: fmt(needs.maintenance) })}
            hint={t('muscu.bmr', { n: fmt(needs.bmr) })}
          />
        </View>
        <Text style={s.note}>{t(`muscu.targetNote_${v.goal}`)}</Text>
      </Card>

      <SectionTitle title={t('muscu.daily')} hint={t('muscu.dailyHint')} />
      {hasBothDays ? (
        <View style={[s.wrap, { marginBottom: 4 }]}>
          <Chip
            icon="barbell-outline"
            label={t('muscu.trainDay')}
            on={training}
            onPress={() => setTraining(true)}
          />
          <Chip
            icon="bed-outline"
            label={t('muscu.restDay')}
            on={!training}
            onPress={() => setTraining(false)}
          />
        </View>
      ) : null}
      <Card>
        <Text style={s.bigKcal}>{t('muscu.kcal', { n: fmt(dayNeeds.kcal) })}</Text>
        <View style={s.macros}>
          {[
            ['protein', dayNeeds.protein, MARCHE.vert],
            ['carbs', dayNeeds.carbs, MARCHE.jaune],
            ['lipids', dayNeeds.fat, T.info],
          ].map(([k, g, color]) => (
            <View key={k} style={s.macro}>
              <View style={[s.macroDot, { backgroundColor: color }]} />
              <Text style={s.macroG}>{t('muscu.g', { n: g })}</Text>
              <Text style={s.macroLabel}>{t(`muscu.${k}`)}</Text>
            </View>
          ))}
        </View>
        <View style={s.bar}>
          {[
            [dayNeeds.protein * 4, MARCHE.vert],
            [dayNeeds.carbs * 4, MARCHE.jaune],
            [dayNeeds.fat * 9, T.info],
          ].map(([k, color], i) => (
            <View key={i} style={{ flex: k, backgroundColor: color }} />
          ))}
        </View>
        <Text style={s.note}>
          {t('muscu.extras', {
            fiber: needs.fiber,
            water: fmt(needs.waterL),
            pkg: fmt(Math.round((dayNeeds.protein / currentWeight(v)) * 10) / 10),
          })}
        </Text>
      </Card>

      <SectionTitle title={t('muscu.dayPlan')} hint={t('muscu.dayPlanHint')} />
      <Card style={{ paddingVertical: 6 }}>
        {day.map((meal, i) => (
          <View key={`${meal.kind}-${meal.at}`}>
            {i ? <View style={s.sep} /> : null}
            <MealBlock meal={meal} nameOf={nameOf} diets={diets} excluded={excluded} fmt={fmt} />
          </View>
        ))}
        <View style={s.sep} />
        <Text style={s.dayTotal}>
          {t('muscu.dayTotal', {
            kcal: fmt(day.reduce((n, x) => n + x.total.kcal, 0)),
            p: day.reduce((n, x) => n + x.total.protein, 0),
            c: day.reduce((n, x) => n + x.total.carbs, 0),
            f: day.reduce((n, x) => n + x.total.fat, 0),
          })}
        </Text>
      </Card>

      {recipeRows.length ? (
        <>
          <SectionTitle title={t('muscu.recipes')} hint={t('muscu.recipesHint')} />
          {recipeRows.map((row) => (
            <View key={row.kind} style={{ marginBottom: 14 }}>
              <Text style={s.rowLabel}>
                {t('muscu.recipesFor', {
                  meal: t(`muscu.meal_${row.kind}`),
                  kcal: row.meal.target.kcal,
                  p: row.meal.target.protein,
                })}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {row.list.map((x) => (
                  <RecipeChoice
                    key={x.recipe.id}
                    item={x}
                    title={m.texts.recipeTitle(x.recipe.id)}
                    fmtDec={fmtDec}
                    onPress={() => onOpenRecipe && onOpenRecipe(x.recipe.id)}
                  />
                ))}
              </ScrollView>
            </View>
          ))}
        </>
      ) : null}

      <SectionTitle title={t('muscu.tracking')} hint={t('muscu.trackingHint')} />
      <Card>
        <View style={s.row}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Field
              {...keyboardDone}
              value={weightTxt}
              onChangeText={setWeightTxt}
              keyboardType="decimal-pad"
              maxLength={5}
              placeholder={t('muscu.weightToday')}
              onSubmitEditing={addToday}
            />
          </View>
          <PrimaryButton
            label={t('muscu.add')}
            onPress={addToday}
            disabled={parseNum(weightTxt, 30, 300) == null}
          />
        </View>
        {trend ? (
          <View style={s.trend}>
            <Text style={s.trendTxt}>
              {t('muscu.trend', {
                change: (trend.change > 0 ? '+' : '') + fmt(trend.change),
                days: trend.days,
                perWeek: (trend.perWeek > 0 ? '+' : '') + fmt(trend.perWeek),
              })}
            </Text>
            <Text style={s.trendAdvice}>
              {t(`muscu.advice_${trend.advice}`, { n: Math.abs(trend.kcalAdjust) })}
            </Text>
          </View>
        ) : (
          <Text style={s.note}>{t('muscu.trendEmpty')}</Text>
        )}
        {v.weights
          .slice(-8)
          .reverse()
          .map((x) => (
            <View key={x.date} style={s.wRow}>
              <Text style={s.wDate}>{fmtDate(x.date)}</Text>
              <Text style={s.wKg}>{t('muscu.kg', { n: fmt(x.kg) })}</Text>
              <TouchableOpacity
                onPress={() => removeWeight(x.date)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('muscu.remove')}
              >
                <Ionicons name="close" size={18} color={T.faint} />
              </TouchableOpacity>
            </View>
          ))}
      </Card>

      <SectionTitle title={t('muscu.tips')} />
      <Card>
        {['protein', 'timing', 'sleep', 'water', 'adjust'].map((k) => (
          <View key={k} style={s.tip}>
            <Ionicons
              name="checkmark-circle"
              size={18}
              color={MARCHE.vert}
              style={{ marginTop: 1 }}
            />
            <Text style={s.tipTxt}>{t(`muscu.tip_${k}`)}</Text>
          </View>
        ))}
      </Card>
      <Text style={s.disclaimer}>{t('muscu.disclaimer')}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 48 },
  title: { fontFamily: SERIF, fontSize: 26, fontWeight: '700', color: T.ink },
  subtitle: { fontSize: 14, color: T.muted, marginTop: 4, marginBottom: 16, lineHeight: 20 },
  card: {
    backgroundColor: '#fff',
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    borderWidth: 1,
    borderColor: T.border,
  },
  cardTitle: { fontSize: 17, fontWeight: '700', color: T.ink },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowHint: { fontSize: 13, color: T.muted, marginTop: 4, lineHeight: 18 },
  rowLabel: { fontSize: 14, fontWeight: '600', color: T.ink, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  label: { fontSize: 15, fontWeight: '700', color: T.ink, marginTop: 22, marginBottom: 10 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: T.muted, marginTop: 12, marginBottom: 6 },
  numRow: { flexDirection: 'row', marginHorizontal: -4 },
  numCol: { flex: 1, paddingHorizontal: 4 },
  numField: { textAlign: 'center' },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  lineLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink, marginRight: 10 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  tile: { width: '50%', paddingHorizontal: 6, paddingVertical: 8 },
  tileLabel: { fontSize: 12, fontWeight: '600', color: T.muted },
  tileValue: { fontSize: 22, fontWeight: '700', color: T.ink, marginTop: 2 },
  tileHint: { fontSize: 12, color: T.muted, marginTop: 2, lineHeight: 16 },
  note: { fontSize: 12, color: T.muted, marginTop: 10, lineHeight: 17 },
  bigKcal: { fontSize: 30, fontWeight: '800', color: T.ink, textAlign: 'center' },
  macros: { flexDirection: 'row', marginTop: 12 },
  macro: { flex: 1, alignItems: 'center' },
  macroDot: { width: 10, height: 10, borderRadius: 5, marginBottom: 4 },
  macroG: { fontSize: 20, fontWeight: '700', color: T.ink },
  macroLabel: { fontSize: 12, color: T.muted, marginTop: 2 },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14 },
  meal: { flexDirection: 'row', paddingVertical: 12 },
  mealTime: { width: 56 },
  mealHour: { fontSize: 15, fontWeight: '700', color: T.brandDark },
  mealHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  mealName: { fontSize: 15, fontWeight: '700', color: T.ink, marginRight: 8 },
  badge: {
    backgroundColor: T.brandSoft,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeTxt: { fontSize: 11, fontWeight: '700', color: T.brandDark },
  mealMacros: { fontSize: 12, color: T.muted, marginTop: 3, marginBottom: 6 },
  food: { fontSize: 14, color: T.ink, lineHeight: 21 },
  foodRaw: { fontSize: 12, color: T.faint },
  swaps: { fontSize: 12, color: T.muted, marginTop: 4, lineHeight: 17, fontStyle: 'italic' },
  sep: { height: 1, backgroundColor: T.border },
  dayTotal: {
    fontSize: 13,
    fontWeight: '600',
    color: T.ink,
    paddingVertical: 12,
    textAlign: 'center',
  },
  rc: { width: 150, marginRight: 10 },
  rcTitle: { fontSize: 13, fontWeight: '600', color: T.ink, marginTop: 6, lineHeight: 17 },
  rcMeta: { fontSize: 12, color: T.muted, marginTop: 3, lineHeight: 16 },
  trend: { backgroundColor: T.subtle, borderRadius: 12, padding: 12, marginTop: 12 },
  trendTxt: { fontSize: 14, fontWeight: '600', color: T.ink },
  trendAdvice: { fontSize: 13, color: T.muted, marginTop: 4, lineHeight: 18 },
  wRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  wDate: { flex: 1, fontSize: 14, color: T.muted },
  wKg: { fontSize: 14, fontWeight: '700', color: T.ink, marginRight: 14 },
  tip: { flexDirection: 'row', marginVertical: 5 },
  tipTxt: { flex: 1, fontSize: 14, color: T.ink, marginLeft: 8, lineHeight: 20 },
  disclaimer: { fontSize: 11, color: T.faint, marginTop: 16, lineHeight: 16, textAlign: 'center' },
});
