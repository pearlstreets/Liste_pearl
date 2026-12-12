// Accueil de l'onglet Menus : « Bonjour ! », nombre de repas à préparer et composition en un geste,
// accès aux rayons de l'onglet Acheter, réglage du budget et sélections de vraies recettes du catalogue.
import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { T, SERIF, TAILLES as TAILLES_THEME } from './theme';
import { PrimaryButton, Stepper } from './ui';
import RecipeVisual from './RecipeVisual';
import { BudgetSheet } from './Sheets';
import { useMenus } from './MenusContext';
import useT from './useT';
import { useAccountFirstName } from './usePearl';
import { allerA } from '../../app/onglets';
import { formatEur } from '../../lib/menus';
import { weekTarget } from '../../lib/menus/weeks';
import { groupOfRecipe, visibleGroups } from '../../lib/menus/groups';
import RECIPE_IMAGES from '../../lib/menus/recipeImages';
import { nombreDeRepas, nombreRecettes, selectionsAccueil } from '../../lib/menus/accueil';
import { MARCHE, RAYON, TYPO } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';

const TAILLES = TAILLES_THEME || {};

export default function Accueil({ navigation, onOpenMenu, onOpenGroup }) {
  const t = useT();
  const m = useMenus();
  const { plan, profile, busy, recipeById, lang } = m;
  const focused = useIsFocused();
  const prenom = useAccountFirstName(focused);
  const max = nombreDeRepas(profile, plan);
  const dejaCompose = nombreRecettes(plan) > 0;
  const defaut = dejaCompose ? nombreRecettes(plan) : max;
  const [choisi, setChoisi] = useState(null);
  const n = Math.min(max, choisi == null ? defaut : choisi);
  const [budgetOpen, setBudgetOpen] = useState(false);

  // Bannières : groupes du catalogue qui ont au moins une recette avec photo (photo du jour).
  const selections = useMemo(() => {
    if (!recipeById) return [];
    const jour = Math.floor(Date.now() / 86400000);
    return selectionsAccueil({
      visibles: visibleGroups(),
      photoIds: Object.keys(RECIPE_IMAGES || {}).filter((id) => recipeById.has(id)),
      groupeDe: (id) => groupOfRecipe(recipeById.get(id)),
      jour,
    });
  }, [recipeById]);

  const compose = () => {
    if (busy || n <= 0) return;
    const fresh = !plan || plan.weekStart !== weekTarget().start;
    m.generate({ fresh, count: n });
    onOpenMenu();
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <TexteEquilibre style={s.hello}>
          {prenom ? t('accueil.helloName', { name: prenom }) : t('accueil.hello')}
        </TexteEquilibre>
        <TexteEquilibre style={s.question}>{t('accueil.howMany')}</TexteEquilibre>

        <View style={s.card}>
          <View style={s.countRow}>
            <Stepper
              value={n}
              min={1}
              max={Math.max(1, max)}
              onChange={setChoisi}
              label={t('parcours.recipes', { count: n })}
            />
            <Text style={s.countTxt} numberOfLines={1}>
              {t('parcours.recipes', { count: n })}
            </Text>
          </View>
          <PrimaryButton
            icon="sparkles"
            label={t('accueil.go')}
            loading={busy}
            disabled={max <= 0}
            onPress={compose}
            style={[s.btn, s.noir]}
          />
          {dejaCompose ? (
            <PrimaryButton
              soft
              icon="restaurant-outline"
              label={t('accueil.myMenu')}
              onPress={onOpenMenu}
              style={[s.btn, { marginTop: 12 }]}
            />
          ) : null}
        </View>

        <TouchableOpacity
          onPress={() => allerA(navigation, 'products')}
          style={s.aisles}
          accessibilityRole="link"
        >
          <TexteEquilibre style={s.aislesTxt}>
            {t('accueil.aislesText')} <Text style={s.aislesLink}>{t('accueil.aislesLink')}</Text>
          </TexteEquilibre>
        </TouchableOpacity>

        <View style={[s.card, s.budget]}>
          <View style={s.budgetIcon}>
            <Ionicons name="wallet-outline" size={22} color={T.brandDark} />
          </View>
          <View style={{ flex: 1, marginHorizontal: 12 }}>
            <Text style={s.budgetTitle} numberOfLines={1}>{t('accueil.budgetTitle')}</Text>
            {profile && profile.budget != null ? (
              <TexteEquilibre style={s.budgetSub}>
                {t('accueil.budgetNow', { price: formatEur(profile.budget, lang) })}
              </TexteEquilibre>
            ) : null}
          </View>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setBudgetOpen(true)}
            style={s.smallBtn}
            accessibilityRole="button"
          >
            <Text style={s.smallBtnTxt} numberOfLines={1}>{t('accueil.budgetStart')}</Text>
          </TouchableOpacity>
        </View>

        {selections.map((x) => (
          <View key={x.group} style={s.selection}>
            <RecipeVisual recipe={recipeById.get(x.recipeId)} height={150} radius={0} />
            <View style={s.selectionBody}>
              <Text style={s.kicker} numberOfLines={1}>{t('accueil.selection')}</Text>
              <TexteEquilibre style={s.selectionTitle} numberOfLines={2}>
                {t(`group.${x.group}`)}
              </TexteEquilibre>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => onOpenGroup(x.group)}
                style={s.smallBtn}
                accessibilityRole="button"
              >
                <Text style={s.smallBtnTxt} numberOfLines={1}>{t('accueil.seeSelection')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>
      {budgetOpen ? <BudgetSheet onClose={() => setBudgetOpen(false)} /> : null}
    </View>
  );
}

const s = creerStyles(() => ({
  scroll: { paddingHorizontal: TAILLES.marge, paddingTop: 16, paddingBottom: 24 },
  hello: { fontSize: 34, fontWeight: '800', letterSpacing: -0.68, lineHeight: 40, color: T.ink },
  question: { fontSize: 16, color: T.muted, marginTop: 6, lineHeight: 22 },
  card: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginTop: 12,
  },
  countRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  countTxt: { flex: 1, fontSize: 16, fontWeight: '600', color: T.ink, marginLeft: 12 },
  btn: {
    alignSelf: 'stretch',
    height: TAILLES.bouton,
    minHeight: TAILLES.bouton,
    borderRadius: RAYON.bouton,
  },
  noir: { backgroundColor: MARCHE.accent },
  aisles: { paddingVertical: 16, paddingHorizontal: 4 },
  aislesTxt: { fontSize: 14, color: T.muted, lineHeight: 20, textAlign: 'center' },
  aislesLink: { color: T.brandDark, fontWeight: '700', textDecorationLine: 'underline' },
  budget: { flexDirection: 'row', alignItems: 'center', marginTop: 0 },
  budgetIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    flexShrink: 0,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  budgetTitle: { fontSize: 15, fontWeight: '700', color: T.ink, lineHeight: 20 },
  budgetSub: { fontSize: 13, color: T.muted, marginTop: 2 },
  smallBtn: {
    alignSelf: 'flex-start',
    backgroundColor: MARCHE.accent,
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnTxt: { color: MARCHE.surAccent, ...TYPO.boutonPetit },
  selection: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: TAILLES.rayonCarte,
    overflow: 'hidden',
    marginTop: 12,
  },
  selectionBody: { padding: 16 },
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    color: T.brandDark,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  selectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: T.ink,
    marginTop: 4,
    marginBottom: 12,
  },
}));
