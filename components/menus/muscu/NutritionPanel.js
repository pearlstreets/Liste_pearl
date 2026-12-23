// Onglet Nutrition de la section Muscu (design Atelier Vert, écran 12) : besoins du jour, journée idéale,
// une recette conseillée après la séance, puis « Le détail » (poids idéal, journée type en grammes,
// recettes, conseils). Calculs : lib/menus/muscu.js. Rendu dans le ScrollView de MuscuScreen.
import React, { memo, useCallback, useContext, useMemo, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, TAILLES } from '../theme';
import { RAYON, ESPACE } from '../../ui/marche';
import { SectionTitle } from '../ui';
import RecipeVisual from '../RecipeVisual';
import { useMenus } from '../MenusContext';
import useT from '../useT';
import { useMuscu } from './MuscuContext';
import { nextDay, estimateMinutes } from '../../../lib/menus/muscuTraining';
import { OUVRIR_SEGMENT } from '../../../lib/menus/suivi';
import { allerA } from '../../../app/onglets';
import { A, TYPE, Card, Bar, ChipToggle, TextLink, BlackButton, MARCHE, Sheet } from './kit';
import { Fields, useFmt } from './ProfileForm';
import {
  muscuComplete,
  bodyStats,
  muscuNeeds,
  dayPlan,
  idealDay,
  recipesForMeal,
  proteinSwaps,
  weightTrend,
  kcalApplicable,
  kcalUndoable,
  hourLabel,
  clockLabel,
  currentWeight,
} from '../../../lib/menus/muscu';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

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
        <TexteEquilibre style={s.tileHint} numberOfLines={2}>
          {hint}
        </TexteEquilibre>
      ) : null}
    </View>
  );
});

/* ------------------------------------------ journée ------------------------------------------ */

const MealBlock = memo(function MealBlock({ meal, nameOf, diets, excluded, fmt }) {
  const t = useT();
  const main = meal.foods.find((f) => f.role === 'p');
  // Remplaçants de l'aliment protéiné principal (nommé dans la phrase) ; repas léger : pas de viande.
  const light = ['petitdej', 'collation', 'coucher', 'pre'].includes(meal.kind);
  const swaps = main
    ? proteinSwaps(main.key, main.grams, diets, excluded, {
        light,
        skip: meal.foods.map((f) => f.key),
      })
    : [];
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
          <TexteEquilibre style={s.swaps}>
            {t('muscu.swaps', {
              name: nameOf(main.key),
              list: swaps
                .map((x) => t('muscu.grams', { g: fmt(x.grams), name: nameOf(x.key) }))
                .join(', '),
            })}
          </TexteEquilibre>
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

// Journée type d'un jour d'entraînement, en cartes lisibles : pour chaque moment, quoi faire et quoi manger.
const DAY_ICON = {
  reveil: 'sunny-outline',
  petitdej: 'cafe-outline',
  collation: 'nutrition-outline',
  dejeuner: 'restaurant-outline',
  pre: 'flash-outline',
  echauffement: 'walk-outline',
  seance: 'barbell-outline',
  douche: 'water-outline',
  post: 'restaurant-outline',
  diner: 'restaurant-outline',
  coucher: 'moon-outline',
  etirements: 'body-outline',
  dodo: 'bed-outline',
};
const MEALS = ['petitdej', 'collation', 'dejeuner', 'pre', 'post', 'diner', 'coucher'];

const DayList = memo(function DayList({ items, t, fmt, nameOf }) {
  return (
    <View style={s.dayList}>
      {items.map((x) => {
        const on = x.kind === 'seance';
        return (
          <View key={x.key} style={[s.dayRow, on && s.dayRowOn]}>
            <Text style={[s.dayTime, on && { color: MARCHE.surAccent }]}>{x.time}</Text>
            <View style={[s.dayIcon, on && s.dayIconOn]}>
              <Ionicons
                name={DAY_ICON[x.icon] || 'ellipse-outline'}
                size={17}
                color={MARCHE.terra}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.dayTitle, on && { color: MARCHE.surAccent }]}>{x.title}</Text>
              {x.foods && x.foods.length ? (
                <Text style={[s.daySub, on && s.daySubOn]}>
                  {x.foods
                    .map((f) =>
                      f.pieces
                        ? t('muscu.pieces', { n: f.pieces, name: nameOf(f.key) })
                        : t('muscu.grams', { g: fmt(f.grams), name: nameOf(f.key) })
                    )
                    .join(', ')}
                </Text>
              ) : null}
              {x.sub ? <Text style={[s.daySub, on && s.daySubOn]}>{x.sub}</Text> : null}
              {x.kcal ? (
                <Text style={[s.dayKcal, on && s.daySubOn]}>
                  {t('muscu.av_day_kcal', { kcal: fmt(x.kcal), p: x.protein })}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
});

/**
 * Sexe, âge, taille ou poids manquants (plus demandés au démarrage) : invitation à les renseigner, qui ouvre
 * les champs Profil des réglages dans une feuille. Aucun chiffre n'est calculé sans eux.
 */
function ProfilInvite() {
  const { t, profile, patchProfile } = useMuscu();
  const { kg: fmt, days } = useFmt();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${t('muscu.av_hub_youTitle')}, ${t('muscu.av_hub_youSub')}`}
      >
        <Card style={s.invite}>
          <View style={{ flex: 1 }}>
            <Text style={TYPE.title}>{t('muscu.av_hub_youTitle')}</Text>
            <TexteEquilibre style={s.inviteSub}>{t('muscu.av_hub_youSub')}</TexteEquilibre>
          </View>
          <Ionicons name="chevron-forward" size={18} color={A.muted} />
        </Card>
      </TouchableOpacity>
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('muscu.av_hub_row_profile')}
        footer={
          <BlackButton
            label={t('muscu.av_hub_done')}
            onPress={() => setOpen(false)}
            height={54}
            style={{ marginTop: 12 }}
          />
        }
      >
        {open ? (
          <View style={{ paddingBottom: 32 }}>
            <Fields step="you" v={profile} onPatch={patchProfile} t={t} fmt={fmt} days={days} />
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

/**
 * Props (vue « Ma semaine ») : dayTraining (le jour choisi est un jour d'entraînement : bascule masquée),
 * isToday (libellé « Aujourd'hui »), dayLabel (« Mardi »), sessionDay (séance
 * prévue ce jour-là, pour son nom dans la journée heure par heure).
 */
export default function NutritionPanel({ dayTraining, isToday = true, dayLabel, sessionDay } = {}) {
  const t = useT();
  const m = useMenus();
  const { profile: v, onOpenRecipe } = useMuscu();
  // Navigation des onglets (absente hors navigateur : alors seul l'événement OUVRIR_SEGMENT part).
  const navigation = useContext(NavigationContext);
  const controlled = dayTraining !== undefined;
  const [trainingState, setTraining] = useState(true);
  const training = controlled ? !!dayTraining : trainingState;
  const [detailOpen, setDetailOpen] = useState(false);

  // Milliers séparés par une espace insécable (« 2 750 »), même quand le moteur n'en met pas.
  const fmt = useCallback(
    (n) =>
      Number(n)
        .toLocaleString(m.lang || 'fr')
        .replace(/[\u202f\u00a0]/g, '')
        .replace(/^(-?\d+)/, (d) => d.replace(/\B(?=(\d{3})+$)/g, '\u00a0')),
    [m.lang]
  );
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
  const hasBothDays = !controlled && !!v && v.trainDays > 0 && v.trainDays < 7;
  const isTraining = v ? (v.trainDays >= 7 ? true : v.trainDays === 0 ? false : training) : false;
  const { dayName, program, log, today, applyKcal, undoKcal } = useMuscu();
  const nextSession = useMemo(
    () => sessionDay || nextDay(program, log),
    [sessionDay, program, log]
  );
  // Durée de la séance prévue (la même que Programme et Ma semaine) ; séance déjà faite : durée choisie.
  const sessionMin = useMemo(() => {
    const ex = nextSession && Array.isArray(nextSession.exercises) ? nextSession.exercises : [];
    return ex.length && ex.every((x) => typeof x.sets === 'number')
      ? estimateMinutes(nextSession)
      : undefined;
  }, [nextSession]);
  const day = useMemo(
    () => (ready ? dayPlan(v, { training: isTraining, diets, excluded, sessionMin }) : []),
    [ready, v, isTraining, diets, excluded, sessionMin]
  );
  const dayNeeds = needs ? (isTraining ? needs.train : needs.rest) : null;
  const trend = useMemo(() => (v ? weightTrend(v, today) : null), [v, today]);
  // Conseil des pesées applicable (assez de pesées, une fois par 14 jours) et « Annuler » possible.
  const applicable = useMemo(() => (v ? kcalApplicable(v, today) : null), [v, today]);
  const undoable = useMemo(() => (v ? kcalUndoable(v, today) : false), [v, today]);
  // Texte du conseil : en sèche, « moins » veut dire perte trop lente et « plus » perte trop rapide.
  const adviceText =
    trend && trend.advice
      ? t(
          v && v.goal === 'seche' && trend.advice !== 'ok'
            ? `muscu.advice_seche_${trend.advice}`
            : `muscu.advice_${trend.advice}`,
          { n: Math.abs(trend.kcalAdjust) }
        )
      : '';
  // Total des repas prévus du jour, le même sens quel que soit le jour choisi (rien n'est saisi ici).
  const eatenAll = useMemo(() => {
    const sum = (k) => day.reduce((n, x) => n + x.total[k], 0);
    return { kcal: sum('kcal'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat') };
  }, [day]);
  const eaten = eatenAll.kcal;
  const ideal = useMemo(
    () => (ready ? idealDay(v, { training: isTraining, sessionMin }) : []),
    [ready, v, isTraining, sessionMin]
  );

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

  // Recette conseillée : le repas d'après la séance (sinon le dîner).
  const suggestion = useMemo(() => {
    const meal =
      day.find((x) => x.kind === 'post' || x.post) || day.find((x) => x.kind === 'diner');
    if (!meal) return null;
    const list = recipesForMeal(m.recipes, meal.target, {
      course: 'plat',
      diets,
      excluded,
      limit: 1,
    });
    return list.length ? { meal, item: list[0] } : null;
  }, [day, m.recipes, diets, excluded]);

  // Repas d'un jour d'entraînement (mêmes heures que idealDay), avec leurs aliments en grammes.
  const trainPlan = day;
  const sleepH = useMemo(() => {
    if (!v) return 8;
    let d = v.wakeHour - v.sleepHour;
    if (d <= 0) d += 24;
    return d;
  }, [v]);
  const dayItems = useMemo(
    () =>
      ideal.map((x, i) => {
        const key = `${x.kind}-${i}`;
        const time = clockLabel(x.at);
        if (MEALS.includes(x.kind)) {
          const meal = trainPlan.find((mm) => mm.kind === x.kind && Math.abs(mm.at - x.at) <= 30);
          const kind = x.kind === 'diner' && x.post ? 'post' : x.kind;
          return {
            key,
            time,
            icon: x.kind,
            title: t(`muscu.av_day_${kind}`),
            // Jour de repos : le dîner n'est pas plus léger en matières grasses, il a moins de féculents.
            sub: t(
              kind === 'diner' && !isTraining
                ? 'muscu.av_day_diner_rest_why'
                : `muscu.av_day_${kind}_why`
            ),
            // Tous les aliments du repas (mêmes que le détail et le total en kcal).
            foods: meal ? meal.foods : null,
            kcal: meal ? meal.total.kcal : null,
            protein: meal ? meal.total.protein : null,
          };
        }
        if (x.kind === 'seance')
          return {
            key,
            time,
            icon: 'seance',
            kind: 'seance',
            title: nextSession
              ? t('muscu.av_day_seance', { name: dayName(nextSession) })
              : t('muscu.av_st_k_seance'),
            sub: t('muscu.av_day_seance_why', { n: x.end - x.at, end: clockLabel(x.end) }),
          };
        return {
          key,
          time,
          icon: x.kind,
          title: t(`muscu.av_day_${x.kind}`),
          sub: t(`muscu.av_day_${x.kind}_why`, { n: sleepH }),
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ideal, trainPlan, t, nextSession, sleepH, isTraining]
  );

  if (!ready) return <ProfilInvite />;

  // « Composer ma semaine sportive » : même composition que le bouton Composer de Menus, puis Ma semaine.
  const composerSemaine = async () => {
    // Semaine déjà composée : on recompose en gardant les repas verrouillés, rien n'est perdu.
    const dejaComposee = !!(m.plan && Array.isArray(m.plan.meals) && m.plan.meals.length);
    const plan = await m.generate(dejaComposee ? undefined : { fresh: true });
    if (!plan) return;
    // Menus n'est plus le parent (onglet Muscu) et peut ne jamais avoir été ouvert : la demande passe par les
    // paramètres de sa route. L'événement reste émis pour les écrans qui l'écoutent encore.
    if (navigation) allerA(navigation, 'menus', { segment: 'week', n: Date.now() });
    DeviceEventEmitter.emit(OUVRIR_SEGMENT, { tab: 'week' });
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
      {hasBothDays ? (
        <View style={s.toggles}>
          <ChipToggle label={t('muscu.trainDay')} on={training} onPress={() => setTraining(true)} />
          <ChipToggle
            label={t('muscu.restDay')}
            on={!training}
            onPress={() => setTraining(false)}
          />
        </View>
      ) : null}

      <Card style={s.todayCard}>
        <View style={s.todayTop}>
          {/* Total du plan du jour, rien n'est saisi ici : toujours annoncé « prévu ». */}
          <Text style={TYPE.label}>
            {[isToday ? t('muscu.av_st_today') : dayLabel, t('accueilSemaine.etat_prevu')]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text style={s.todayGoal}>{t('muscu.av_st_goal', { n: fmt(dayNeeds.kcal) })}</Text>
        </View>
        <Text style={s.kcalNum}>
          {fmt(eaten)}
          <Text style={s.kcalUnit}>{` ${t('muscu.kcal', { n: '' }).trim()}`}</Text>
        </Text>
        <View style={s.progWrap}>
          <Bar value={eaten} max={dayNeeds.kcal} color={A.green} height={4} />
        </View>
        <View style={s.macros}>
          {[
            ['protein', eatenAll.protein, A.greenDark],
            ['carbs', eatenAll.carbs, A.green],
            ['lipids', eatenAll.fat, A.greenDot],
          ].map(([key, g, color]) => (
            <View key={key} style={s.macro}>
              <Text style={s.macroG}>
                {fmt(Math.round(g))}
                <Text style={s.macroUnit}>{` ${t('muscu.g', { n: '' }).trim()}`}</Text>
              </Text>
              <View style={s.macroLabelRow}>
                <View style={[s.macroDot, { backgroundColor: color }]} />
                <Text style={s.macroLabel}>{t(`muscu.${key}`)}</Text>
              </View>
            </View>
          ))}
        </View>
        {/* Ajustement conseillé par les pesées : visible ici, sans ouvrir le détail. */}
        {isToday && applicable && !undoable && trend && trend.confidence ? (
          <View style={{ marginTop: 12 }}>
            <TexteEquilibre style={s.trendAdvice}>{adviceText}</TexteEquilibre>
            <TextLink
              label={t('muscu.planning_kcalApply', {
                n: (applicable.kcal > 0 ? '+' : '') + fmt(applicable.kcal),
              })}
              onPress={applyKcal}
              style={{ marginTop: 6, alignSelf: 'flex-start' }}
            />
          </View>
        ) : null}
        {/* Ajustement appliqué aujourd'hui : confirmation et « Annuler » sur place (comme dans le détail). */}
        {isToday && undoable && v.kcalOffsetDate === today ? (
          <View style={{ marginTop: 12 }}>
            <TexteEquilibre style={s.trendAdvice}>
              {t('muscu.planning_kcalApplied', {
                n: (v.kcalOffset > 0 ? '+' : '') + fmt(v.kcalOffset),
              })}
            </TexteEquilibre>
            <TextLink
              label={t('muscu.wk_cancel')}
              onPress={undoKcal}
              style={{ marginTop: 6, alignSelf: 'flex-start' }}
            />
          </View>
        ) : null}
      </Card>

      <BlackButton
        white
        icon="restaurant-outline"
        label={m.busy ? t('suivi.composition') : t('suivi.composerSemaineSportive')}
        onPress={composerSemaine}
        disabled={m.busy}
        height={TAILLES.bouton || 50}
        style={s.composer}
      />

      <Text style={s.dayHead}>
        {controlled ? t('muscu.wk_hours', { day: dayLabel || '' }) : t('muscu.av_day_title')}
      </Text>
      {controlled ? null : (
        <TexteEquilibre style={s.dayHeadSub}>
          {t('muscu.av_day_subtitle', {
            wake: clockLabel(v.wakeHour * 60),
            train: clockLabel(v.trainHour * 60),
            sleep: clockLabel(v.sleepHour * 60),
          })}
        </TexteEquilibre>
      )}
      {controlled ? <View style={{ height: ESPACE.m }} /> : null}
      <DayList items={dayItems} t={t} fmt={fmt} nameOf={nameOf} />

      {suggestion ? (
        <TouchableOpacity
          activeOpacity={0.85}
          style={s.sugg}
          onPress={() => onOpenRecipe && onOpenRecipe(suggestion.item.recipe.id)}
          accessibilityRole="button"
        >
          <View style={s.suggPic}>
            <RecipeVisual recipe={suggestion.item.recipe} height={64} radius={RAYON.petit} />
          </View>
          <View style={{ flex: 1, marginLeft: ESPACE.m }}>
            <Text style={s.suggLabel} numberOfLines={1}>
              {`${t('muscu.av_st_suggest_alt')} · ${t(`muscu.meal_${suggestion.meal.kind}`)}`}
            </Text>
            <Text style={s.suggTitle} numberOfLines={2}>
              {m.texts.recipeTitle(suggestion.item.recipe.id)}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={A.muted} />
        </TouchableOpacity>
      ) : null}

      <TextLink
        label={detailOpen ? t('muscu.av_st_detailHide') : t('muscu.av_st_detailShow')}
        onPress={() => setDetailOpen((o) => !o)}
        style={s.detailLink}
      />

      {detailOpen ? (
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
                hint={t('muscu.healthy', {
                  min: fmt(body.healthyMin),
                  max: fmt(body.healthyMax),
                })}
                strong
              />
              <Tile
                label={t('muscu.fat')}
                value={`${fmt(body.bodyFat)} %`}
                hint={body.bodyFatEstimated ? t('muscu.estimated') : null}
              />
              <Tile label={t('muscu.lean')} value={t('muscu.kg', { n: fmt(body.leanKg) })} />
            </View>
            <TexteEquilibre style={s.note}>{t('muscu.idealNote')}</TexteEquilibre>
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
                value={t('muscu.kg', {
                  n: (needs.weeklyKg > 0 ? '+' : '') + fmt(needs.weeklyKg),
                })}
              />
              <Tile
                label={t('muscu.maintenance')}
                value={t('muscu.kcal', { n: fmt(needs.maintenance) })}
                hint={t('muscu.bmr', { n: fmt(needs.bmr) })}
              />
            </View>
            <TexteEquilibre style={s.note}>{t(`muscu.targetNote_${v.goal}`)}</TexteEquilibre>
          </Card>

          <SectionTitle title={t('muscu.daily')} hint={t('muscu.dailyHint')} />
          <Card>
            <TexteEquilibre style={s.note}>
              {t('muscu.extras', {
                fiber: needs.fiber,
                water: fmt(needs.waterL),
                pkg: fmt(Math.round((dayNeeds.protein / currentWeight(v)) * 10) / 10),
              })}
            </TexteEquilibre>
          </Card>

          <SectionTitle title={t('muscu.dayPlan')} hint={t('muscu.dayPlanHint')} />
          <Card style={{ paddingVertical: 6 }}>
            {day.map((meal, i) => (
              <View key={`${meal.kind}-${meal.at}`}>
                {i ? <View style={s.sep} /> : null}
                <MealBlock
                  meal={meal}
                  nameOf={nameOf}
                  diets={diets}
                  excluded={excluded}
                  fmt={fmt}
                />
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
                <View key={row.kind} style={{ marginBottom: ESPACE.m }}>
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

          {trend ? (
            <>
              <SectionTitle title={t('muscu.tracking')} />
              <Card>
                <TexteEquilibre style={s.trendTxt}>
                  {t('muscu.trend', {
                    change: (trend.change > 0 ? '+' : '') + fmt(trend.change),
                    days: trend.days,
                    perWeek: (trend.perWeek > 0 ? '+' : '') + fmt(trend.perWeek),
                  })}
                </TexteEquilibre>
                {undoable ? (
                  <TexteEquilibre style={s.trendAdvice}>
                    {t('muscu.planning_kcalApplied', {
                      n: (v.kcalOffset > 0 ? '+' : '') + fmt(v.kcalOffset),
                    })}
                  </TexteEquilibre>
                ) : trend.confidence ? (
                  <TexteEquilibre style={s.trendAdvice}>{adviceText}</TexteEquilibre>
                ) : (
                  <TexteEquilibre style={s.trendAdvice}>{t('muscu.planning_trendMore')}</TexteEquilibre>
                )}
                {applicable && !undoable ? (
                  <BlackButton
                    label={t('muscu.planning_kcalApply', {
                      n: (applicable.kcal > 0 ? '+' : '') + fmt(applicable.kcal),
                    })}
                    onPress={applyKcal}
                    style={{ marginTop: 12 }}
                  />
                ) : null}
                {undoable ? (
                  <TextLink
                    label={t('muscu.planning_kcalUndo')}
                    onPress={undoKcal}
                    style={{ marginTop: 8 }}
                  />
                ) : null}
              </Card>
            </>
          ) : null}

          <SectionTitle title={t('muscu.tips')} />
          <Card>
            {(isTraining
              ? ['protein', 'timing', 'sleep', 'water', 'adjust']
              : ['protein', 'sleep', 'water', 'adjust']
            ).map((key) => (
              <View key={key} style={s.tip}>
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={MARCHE.vert}
                  style={{ marginTop: 1 }}
                />
                <TexteEquilibre style={s.tipTxt}>{t(`muscu.tip_${key}`)}</TexteEquilibre>
              </View>
            ))}
          </Card>
          <TexteEquilibre style={s.disclaimer}>{t('muscu.disclaimer')}</TexteEquilibre>
        </View>
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  composer: { marginTop: ESPACE.m },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: ESPACE.l,
    paddingHorizontal: ESPACE.l,
  },
  inviteSub: { ...TYPE.small, marginTop: 3 },
  toggles: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  todayCard: { paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.l },
  todayTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  todayGoal: { fontSize: 13, fontWeight: '600', color: A.muted },
  kcalNum: { ...TYPE.number, marginTop: 6 },
  kcalUnit: { fontSize: 16, fontWeight: '600', color: A.muted, letterSpacing: 0 },
  progWrap: { marginTop: 12 },
  macros: { flexDirection: 'row', marginTop: 16 },
  macro: { flex: 1, paddingRight: 6 },
  macroG: { fontSize: 22, fontWeight: '700', letterSpacing: -0.6, color: A.ink },
  macroUnit: { fontSize: 13, fontWeight: '500', color: A.muted, letterSpacing: 0 },
  macroLabelRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  macroDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  // Libellé long (« Kohlenhydrate ») : passe à la ligne au lieu de déborder sur la colonne voisine.
  macroLabel: { fontSize: 13, color: A.muted, flexShrink: 1 },
  dayHead: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: A.ink,
    marginTop: ESPACE.xl,
  },
  dayHeadSub: { fontSize: 14, lineHeight: 20, color: A.muted, marginTop: ESPACE.xs, marginBottom: ESPACE.m },
  dayList: { gap: 8 },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    paddingVertical: ESPACE.m,
    paddingHorizontal: ESPACE.l,
  },
  dayRowOn: { backgroundColor: MARCHE.accent },
  dayTime: { width: 50, fontSize: 14, fontWeight: '700', color: A.ink, marginTop: 8 },
  dayIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: A.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  dayIconOn: { backgroundColor: MARCHE.card },
  dayTitle: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: A.ink, marginTop: 6 },
  daySub: { fontSize: 13, lineHeight: 19, color: A.muted, marginTop: 2 },
  daySubOn: { color: MARCHE.surAccent, opacity: 0.75 },
  dayKcal: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
    color: A.greenText || A.greenDark,
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: A.muted,
    marginTop: ESPACE.xl,
    marginBottom: ESPACE.s,
  },
  sugg: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    padding: ESPACE.m,
    marginTop: ESPACE.l,
  },
  suggPic: { width: 64, height: 64, borderRadius: RAYON.petit, overflow: 'hidden' },
  suggLabel: { fontSize: 12, fontWeight: '600', color: A.muted },
  suggTitle: { fontSize: 16, fontWeight: '700', color: A.ink, marginTop: 3, lineHeight: 21 },
  detailLink: { alignSelf: 'center', marginTop: ESPACE.xl, marginBottom: 6 },
  rowLabel: { fontSize: 14, fontWeight: '600', color: T.ink, marginBottom: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  tile: { width: '50%', paddingHorizontal: 6, paddingVertical: 8 },
  tileLabel: { fontSize: 12, fontWeight: '600', color: T.muted },
  tileValue: { fontSize: 22, fontWeight: '700', color: T.ink, marginTop: 2 },
  tileHint: { fontSize: 12, color: T.muted, marginTop: 2, lineHeight: 16 },
  note: { fontSize: 12, color: T.muted, marginTop: ESPACE.s, lineHeight: 17 },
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
  badgeTxt: { fontSize: 12, fontWeight: '700', color: T.brandDark },
  mealMacros: { fontSize: 12, color: T.muted, marginTop: 3, marginBottom: 6 },
  food: { fontSize: 14, color: T.ink, lineHeight: 21 },
  foodRaw: { fontSize: 12, color: T.muted },
  swaps: { fontSize: 12, color: T.muted, marginTop: 4, lineHeight: 17, fontStyle: 'italic' },
  sep: { height: 1, backgroundColor: T.border },
  dayTotal: {
    fontSize: 13,
    fontWeight: '600',
    color: T.ink,
    paddingVertical: 12,
    textAlign: 'center',
  },
  rc: { width: 150, marginRight: ESPACE.m },
  rcTitle: { fontSize: 13, fontWeight: '600', color: T.ink, marginTop: 6, lineHeight: 17 },
  rcMeta: { fontSize: 12, color: T.muted, marginTop: 3, lineHeight: 16 },
  trendTxt: { fontSize: 14, fontWeight: '600', color: T.ink },
  trendAdvice: { fontSize: 13, color: T.muted, marginTop: 4, lineHeight: 18 },
  tip: { flexDirection: 'row', marginVertical: ESPACE.xs },
  tipTxt: { flex: 1, fontSize: 14, color: T.ink, marginLeft: 8, lineHeight: 20 },
  disclaimer: { fontSize: 12, color: T.muted, marginTop: 16, lineHeight: 16, textAlign: 'center' },
}));
