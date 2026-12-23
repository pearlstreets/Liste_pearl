// « Ce soir » (Ma semaine) : carte du plat du soir prévu aujourd'hui, et feuille « Envie d'autre chose ? » qui
// l'échange avec un autre plat de la même semaine selon le temps qu'on a (lib/menus/ceSoir.js). Un échange
// reste dans la semaine : liste de courses et budget identiques ; refaire l'échange remet tout comme avant.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T } from './theme';
import { MARCHE, RAYON, TYPO } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { Chip, GhostButton, Field } from './ui';
import { Sheet } from './Sheets';
import RecipeVisual from './RecipeVisual';
import { useMenus } from './MenusContext';
import useT from './useT';
import { formatEur } from '../../lib/menus';
import { isolerPrix } from './MealCard';
import { TEMPS_CE_SOIR, peutEchanger, propositionsCeSoir } from '../../lib/menus/ceSoir';
import {
  dateDuRepas,
  ecouterSuivi,
  lireSuivi,
  repasMange,
  suiviEnMemoire,
} from '../../lib/menus/suivi';
import { dureeTexte } from '../../lib/menus/duree';
import { isBalanced } from '../../lib/menus/healthy';
import RondMode from './RondMode';

// Plat de ce soir déjà coché « Mangé » : on ne propose plus de l'échanger (la coche resterait sur l'ancien plat).
function useDejaMange(plan, meal) {
  const [suivi, setSuivi] = useState(() => suiviEnMemoire());
  useEffect(() => {
    const off = ecouterSuivi(setSuivi);
    if (!suiviEnMemoire()) lireSuivi().catch(() => null);
    else setSuivi(suiviEnMemoire());
    return off;
  }, []);
  if (!suivi || !plan || !meal) return false;
  try {
    const date = dateDuRepas(plan.weekStart, meal.day);
    return !!date && repasMange(suivi, date, `menu:${meal.key}`, meal.recipeId);
  } catch {
    return false;
  }
}

/** Carte compacte « Ce soir ». meal : repas du soir du jour (avec une recette). */
export const CeSoirCard = memo(function CeSoirCard({
  plan,
  meal,
  recipe,
  ingredients,
  title,
  priceText,
  onOpen,
  onOther,
}) {
  const t = useT();
  const mange = useDejaMange(plan, meal);
  if (!meal || !recipe) return null;
  const autre = !mange && peutEchanger(plan, meal);
  return (
    <View style={s.card}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onOpen}
        style={s.row}
        accessibilityRole="button"
        accessibilityLabel={`${t('ceSoir.title')} : ${title}`}
      >
        <RecipeVisual recipe={recipe} ingredients={ingredients} height={56} round />
        <View style={s.body}>
          <Text style={s.kicker} numberOfLines={1}>{t('ceSoir.title')}</Text>
          <Text style={s.name} numberOfLines={2}>{title}</Text>
          <Text style={s.meta} numberOfLines={1}>
            {dureeTexte(t, recipe.timeMin)}
            {priceText && !recipe.custom && !meal.leftoverOf ? ` · ${priceText}` : ''}
          </Text>
        </View>
      </TouchableOpacity>
      <View style={s.actions}>
        <TouchableOpacity
          onPress={onOpen}
          style={s.action}
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
        >
          <Ionicons name="book-outline" size={16} color={T.ink} />
          <Text style={s.actionTxt} numberOfLines={1}>{t('ceSoir.seeRecipe')}</Text>
        </TouchableOpacity>
        {autre ? (
          <TouchableOpacity
            onPress={onOther}
            style={[s.action, s.actionOn]}
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          >
            <Ionicons name="swap-horizontal" size={16} color={MARCHE.surAccent} />
            <Text style={[s.actionTxt, { color: MARCHE.surAccent }]} numberOfLines={1}>
              {t('ceSoir.other')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
});

/** Feuille « Envie d'autre chose ? » : temps, puis 2 ou 3 plats de la semaine à échanger avec ce soir. */
export const CeSoirSheet = memo(function CeSoirSheet({ mealKey, today, costs, exclude, onClose }) {
  const t = useT();
  const { plan, recipeById, texts, ingredients, lang, exchangeMeals, suggest, swap } = useMenus() || {};
  const [maxMin, setMaxMin] = useState(null);
  const [busy, setBusy] = useState(false);
  // Filtres en ronds, comme dans Recettes : Rapide (20 min), Équilibré, Facile.
  const [equilibre, setEquilibre] = useState(false);
  const [facile, setFacile] = useState(false);
  // Barre de recherche et « Voir plus » : plats de la semaine d'abord, puis nouvelles recettes.
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(3);
  useEffect(() => {
    setShown(3);
  }, [query, maxMin, equilibre, facile]);
  // Réservoir de nouvelles recettes pour ce repas (mêmes règles que « Changer »), calculé une fois.
  const reservoir = useMemo(() => {
    try {
      const vus = new Set();
      return (typeof suggest === 'function' ? suggest(150, mealKey) || [] : []).filter(
        (r) => r && r.id && !vus.has(r.id) && vus.add(r.id)
      );
    } catch {
      return [];
    }
  }, [suggest, mealKey]);
  // Liste filtrée ; si rien ne passe tous les filtres, les plats de la semaine les plus proches
  // (plus de filtres respectés d'abord, puis le plus rapide) au lieu d'une fenêtre vide.
  const { list, proches, nouvelles: sontNouvelles, plus, vide } = useMemo(() => {
    const sansAccent = (x) =>
      String(x || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    const q = sansAccent(query);
    const titre = (r) => {
      try {
        return sansAccent(texts ? texts.recipeTitle(r.id) : '');
      } catch {
        return '';
      }
    };
    const cherche = (x) => !q || titre(x.recipe).includes(q);
    const equil = (recipe) => {
      try {
        return isBalanced(recipe, ingredients);
      } catch {
        return false;
      }
    };
    const ok = (x) => ({
      temps: maxMin === null || (x.timeMin !== null && x.timeMin <= maxMin),
      facile: !facile || Number(x.recipe.difficulty) <= 1,
      equilibre: !equilibre || equil(x.recipe),
    });
    const passe = (x) => {
      const o = ok(x);
      return o.temps && o.facile && o.equilibre;
    };
    const tous = propositionsCeSoir(plan, today, null, recipeById, { exclure: exclude, max: 50 });
    const dejaSemaine = new Set(
      ((plan && plan.meals) || []).map((m) => m && m.recipeId).filter(Boolean)
    );
    const semaine = tous.filter((x) => cherche(x) && passe(x));
    const nouvelles = reservoir
      .filter((r) => !dejaSemaine.has(r.id))
      .map((r) => {
        const n = Number(r.timeMin);
        return { meal: null, recipe: r, timeMin: Number.isFinite(n) && n > 0 ? n : null, nouveau: true };
      })
      .filter((x) => cherche(x) && passe(x))
      .sort((x, y) => (x.timeMin ?? Infinity) - (y.timeMin ?? Infinity));
    const tout = [...semaine, ...nouvelles];
    if (tout.length > 0) {
      return {
        list: tout.slice(0, shown),
        proches: false,
        nouvelles: semaine.length === 0,
        plus: tout.length > shown,
      };
    }
    if (q) return { list: [], proches: false, vide: 'search' };
    if (tous.length === 0) return { list: [], proches: false };
    const score = (x) => {
      const o = ok(x);
      return (o.temps ? 1 : 0) + (o.facile ? 1 : 0) + (o.equilibre ? 1 : 0);
    };
    const tri = [...tous].sort(
      (x, y) => score(y) - score(x) || (x.timeMin ?? Infinity) - (y.timeMin ?? Infinity)
    );
    return { list: tri.slice(0, shown), proches: true, plus: tri.length > shown };
  }, [plan, today, maxMin, recipeById, exclude, equilibre, facile, ingredients, reservoir, query, shown, texts]);
  const choisirNouvelle = async (recipeId) => {
    if (busy || !swap) return;
    setBusy(true);
    try {
      await swap(mealKey, recipeId, { refus: false });
    } catch {}
    setBusy(false);
    onClose();
  };
  const pick = async (key) => {
    if (busy || !exchangeMeals) return;
    setBusy(true);
    try {
      await exchangeMeals(mealKey, key);
    } catch {}
    setBusy(false);
    onClose();
  };
  const chipLabel = (n) => (n === null ? t('ceSoir.noRush') : t('ceSoir.minutes', { n }));
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('ceSoir.sheetTitle')}</TexteEquilibre>
      <TexteEquilibre style={s.sub}>{t('ceSoir.sheetSub')}</TexteEquilibre>
      <View style={s.chips}>
        {TEMPS_CE_SOIR.map((n) => (
          <Chip key={String(n)} label={chipLabel(n)} on={maxMin === n} onPress={() => setMaxMin(n)} small />
        ))}
      </View>
      <View style={s.ronds}>
        <RondMode icon="flash" label={t('tags.rapide')} on={maxMin === 20} onPress={() => setMaxMin(maxMin === 20 ? null : 20)} />
        <RondMode icon="nutrition" label={t('discover.balanced')} on={equilibre} onPress={() => setEquilibre(!equilibre)} />
        <RondMode icon="thumbs-up" label={t('recettesPlus.discover.easy', 'Facile')} on={facile} onPress={() => setFacile(!facile)} />
      </View>
      <View style={s.recherche}>
        <Ionicons name="search" size={18} color={T.faint} />
        <Field
          value={query}
          onChangeText={setQuery}
          placeholder={t('discover.searchPlaceholder')}
          returnKeyType="search"
          autoCorrect={false}
          style={s.rechercheChamp}
          accessibilityLabel={t('discover.searchPlaceholder')}
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={T.faint} />
          </TouchableOpacity>
        ) : null}
      </View>
      {proches || sontNouvelles ? (
        <TexteEquilibre style={s.proches}>{sontNouvelles ? t('ceSoir.newFilters') : t('ceSoir.noneFilters')}</TexteEquilibre>
      ) : null}
      <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
        {list.length === 0 ? (
          <View style={s.empty}>
            <TexteEquilibre style={s.emptyTxt}>
              {vide === 'search' ? t('ceSoir.noneSearch') : t('ceSoir.noneAny')}
            </TexteEquilibre>
          </View>
        ) : (
          list.map(({ meal, recipe, timeMin, nouveau }) => {
            const price = meal && costs ? costs[meal.key] : 0;
            return (
              <TouchableOpacity
                key={meal ? meal.key : `n-${recipe.id}`}
                activeOpacity={0.85}
                disabled={busy}
                onPress={() => (nouveau ? choisirNouvelle(recipe.id) : pick(meal.key))}
                style={s.idea}
                accessibilityRole="button"
              >
                <RecipeVisual recipe={recipe} ingredients={ingredients} height={56} round />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={s.ideaTitle} numberOfLines={2}>
                    {texts ? texts.recipeTitle(recipe.id) : ''}
                  </Text>
                  <Text style={s.ideaMeta} numberOfLines={1}>
                    {timeMin ? dureeTexte(t, timeMin) : ''}
                    {price > 0 && !recipe.custom
                      ? `${timeMin ? ' · ' : ''}${isolerPrix(
                          t('week.perPerson', { price: formatEur(price, lang) }),
                          lang
                        )}`
                      : ''}
                  </Text>
                  <Text style={s.ideaWhen} numberOfLines={1}>
                    {nouveau
                      ? t('ceSoir.newIdea')
                      : t('ceSoir.planned', {
                        day: t(`days.long.${meal.day}`),
                        // Allemand : nom commun, la majuscule reste.
                        slot: String(lang).startsWith('de') ? t(`slot.${meal.slot}`) : t(`slot.${meal.slot}`).toLowerCase(),
                      })}
                  </Text>
                </View>
                <Ionicons name="swap-horizontal" size={20} color={T.faint} />
              </TouchableOpacity>
            );
          })
        )}
        {plus ? (
          <TouchableOpacity onPress={() => setShown((n) => n + 5)} style={s.voirPlus} accessibilityRole="button">
            <Text style={s.voirPlusTxt}>{t('ceSoir.seeMore')}</Text>
            <Ionicons name="chevron-down" size={16} color={T.ink} />
          </TouchableOpacity>
        ) : null}
      </ScrollView>
      {list.length > 0 ? (
        <TexteEquilibre style={s.hint}>{sontNouvelles ? t('ceSoir.hintNew') : t('ceSoir.hint')}</TexteEquilibre>
      ) : null}
      <View style={{ marginTop: 8 }}>
        <GhostButton label={t('common.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

const s = creerStyles(() => ({
  card: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 12,
    marginTop: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1, marginLeft: 12 },
  kicker: { ...TYPO.detail, color: T.brandDark, fontWeight: '700' },
  name: { ...TYPO.corpsGras, color: T.ink, marginTop: 2 },
  meta: { ...TYPO.detail, color: T.muted, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: MARCHE.card,
    gap: 6,
    flexShrink: 1,
  },
  actionOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  actionTxt: { ...TYPO.boutonPetit, color: T.ink, flexShrink: 1 },
  title: { fontSize: 20, fontWeight: '700', color: T.ink },
  sub: { fontSize: 14, color: T.muted, marginTop: 4, marginBottom: 12, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  ronds: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 12 },
  recherche: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.pilule,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  rechercheChamp: { flex: 1, borderWidth: 0, backgroundColor: 'transparent', marginLeft: 6, paddingVertical: 10, minHeight: 0 },
  voirPlus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, gap: 6 },
  voirPlusTxt: { ...TYPO.boutonPetit, color: T.ink },
  proches: { ...TYPO.detail, color: T.muted, textAlign: 'center', marginBottom: 8 },
  idea: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8 },
  ideaTitle: { fontSize: 16, fontWeight: '600', color: T.ink },
  ideaMeta: { fontSize: 13, color: T.muted, marginTop: 3 },
  ideaWhen: { fontSize: 12, color: T.muted, marginTop: 2 },
  empty: { minHeight: 120, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  emptyTxt: { ...TYPO.corps, color: T.muted, textAlign: 'center' },
  hint: { fontSize: 12, color: T.muted, textAlign: 'center', marginTop: 8 },
}));
