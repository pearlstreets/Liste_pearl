// Feuilles du bas : changer un plat (idées, recherche, favoris) et confirmation d'ajout à la liste.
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
  Switch,
} from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import {
  formatEur,
  cleanMembers,
  guestsOf,
  headsFor,
  searchRecipes,
  searchCatalog,
  buildSearchIndex,
  catalogActive,
  resultRecipes,
} from '../../lib/menus';
import { T, SERIF, TAILLES } from './theme';
import { MARCHE, RAYON } from '../ui/marche';
import { Chip, PrimaryButton, GhostButton, Empty, Stepper } from './ui';
import RecipeVisual, { IngredientThumb } from './RecipeVisual';
import { membersAt, portionTarget, recipePortionScale } from '../../lib/menus/needs';
import { BudgetCard } from './ProfileForms';
import { PRIX_REPAS_DEHORS_PAR_PERS, PLAFOND_SEMAINE } from '../../lib/menus/economie';
import { useMenus, conflictList } from './MenusContext';
import { listeRefusDefinitifs, lireGouts } from './gouts/api';
import { listesRemplacement, noteDepuisGouts } from './gouts/logique';
import { loadMenusSyncStatus } from '../../services/menusSync';
import useT from './useT';
import { FiltresRonds, FILTRES_VIDES, passeFiltres } from './RondMode';
import useKeyboardLift from './useKeyboardLift';
import { VueClavier } from '../../utils/suivreClavier';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from '../ui/GlisserPourFermer';
import { listeCarnets, CARNETS_MAX, NOM_CARNET_MAX } from '../../lib/menus/carnets';
import { dureeTexte } from '../../lib/menus/duree';
import { usePop } from '../ui/anim';
import { leger } from '../../lib/natif/haptique';
import { jouerSon } from '../../lib/natif/sons';

export function Sheet({ onClose, children, label, entete }) {
  // Champ touché dans la feuille (budget, foyer, quantités) : la feuille remonte au-dessus du clavier.
  const box = useRef(null);
  const lift = useKeyboardLift(box);
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme (même geste partout).
  const glisser = useGlisserPourFermer(onClose);
  return (
    <VueClavier ref={box} propriete="paddingBottom" valeur={lift} style={s.overlay} pointerEvents="box-none">
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel={label} />
      <VueClavier propriete="height" valeur={lift > 0 ? 48 : 0} pointerEvents="none" />
      <Animated.View style={[s.sheet, glisser.style]}>
        <ZoneFermer glisser={glisser} label={label} poigneeStyle={s.grab} style={s.zoneFermer} />
        {/* `entete` : glisser le titre vers le bas ferme aussi la feuille (un toucher ne fait rien). */}
        {entete ? <View {...glisser.handlersGlisse}>{entete}</View> : null}
        {children}
      </Animated.View>
    </VueClavier>
  );
}

/**
 * Feuille d'actions à libellés texte (menu « ⋯ ») : actions = [{ key, icon, label, onPress, danger, hint }].
 * Toucher une action ferme la feuille puis lance l'action (une seule feuille ouverte à la fois).
 */
export const FeuilleActions = memo(function FeuilleActions({ titre, actions, onClose, grille = false }) {
  const t = useT();
  const liste = (Array.isArray(actions) ? actions : []).filter((a) => a && a.onPress);
  const lancer = (a) => {
    onClose && onClose();
    try {
      a.onPress();
    } catch {
      Alert.alert(t('added.err.error'));
    }
  };
  if (grille) {
    // Grille de tuiles (3 par ligne), tout visible sans défiler ; les actions `aPart` (ex. « Tout recomposer »)
    // en lien texte sous la grille (demande du 16/12 : menu trop long).
    const tuiles = liste.filter((a) => !a.aPart);
    const aPart = liste.filter((a) => a.aPart);
    return (
      <Sheet onClose={onClose} label={t('common.close')}>
        {titre ? (
          <Text style={[s.title, { marginBottom: 12 }]} numberOfLines={1}>
            {titre}
          </Text>
        ) : null}
        <View style={s.grille}>
          {tuiles.map((a, i) => (
            <TouchableOpacity
              key={a.key || String(i)}
              activeOpacity={0.7}
              onPress={() => lancer(a)}
              style={s.tuile}
              accessibilityRole="button"
              accessibilityLabel={a.label}
            >
              <View style={s.tuileRond}>
                <Ionicons name={a.icon || 'ellipse-outline'} size={22} color={T.ink} />
              </View>
              <Text style={s.tuileTxt} numberOfLines={2}>
                {a.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {aPart.map((a, i) => (
          <TouchableOpacity
            key={a.key || String(i)}
            activeOpacity={0.7}
            onPress={() => lancer(a)}
            style={s.lienAPart}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            {a.icon ? <Ionicons name={a.icon} size={16} color={T.muted} style={{ marginRight: 6 }} /> : null}
            <Text style={s.lienAPartTxt}>{a.label}</Text>
          </TouchableOpacity>
        ))}
        <GhostButton label={t('common.cancel')} onPress={onClose} />
      </Sheet>
    );
  }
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
export const PlanPickSheet = memo(function PlanPickSheet({ recipe, onClose, onDone, onComposer }) {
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
          action={onComposer ? <PrimaryButton label={t('week.compose')} onPress={onComposer} /> : null}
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
              <Ionicons name="chevron-forward" size={18} color={T.muted} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      <GhostButton label={t('common.cancel')} onPress={onClose} />
    </Sheet>
  );
});

// Étiquettes d'un remplaçant (etiquettesRemplacant) : les régimes gardent leur libellé habituel
const LIBELLE_SUB = {
  vegetal: 'recettesPlus.sub.vegetal',
  'sans-alcool': 'recettesPlus.sub.sansAlcool',
  'moins-cher': 'recettesPlus.sub.moinsCher',
  'plus-leger': 'recettesPlus.sub.plusLeger',
};

/**
 * Choisir un ingrédient de la fiche recette, en deux groupes : sa qualité (lib/menus/qualites.js, une au plus ; la
 * retoucher la retire) et ses équivalences courantes (lib/menus/substitutions.js), quantité recalculée.
 * `options` : [{ par, qte, etiquettes }] ; `current` : remplaçant choisi (ou null) ; `qualites` : ids proposés pour
 * l'ingrédient affiché, `qualite` : celui choisi (ou null).
 */
export const SubstituteSheet = memo(function SubstituteSheet({
  ingKey,
  options,
  current,
  qualites = [],
  qualite = null,
  onQualite,
  onPick,
  onReset,
  onClose,
}) {
  const t = useT();
  const { texts, ingredients } = useMenus();
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{texts.ingredientName(current || ingKey)}</TexteEquilibre>
      <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
        {qualites.length ? (
          <View>
            <Text style={s.subGroupe} accessibilityRole="header">
              {t('recettesPlus.qualites.title')}
            </Text>
            <View style={s.subPuces}>
              {qualites.map((q) => (
                <Chip
                  key={q}
                  label={t(`recettesPlus.qualites.${q}`)}
                  on={qualite === q}
                  onPress={() => onQualite(qualite === q ? null : q)}
                />
              ))}
            </View>
          </View>
        ) : null}
        {options.length ? (
          <View>
            <Text style={s.subGroupe} accessibilityRole="header">
              {t('recettesPlus.sub.group')}
            </Text>
            <Text style={s.ideaMeta}>{t('recettesPlus.sub.text')}</Text>
          </View>
        ) : null}
        {options.map((o) => {
          const on = current === o.par;
          const fiche = ingredients ? ingredients[o.par] : null;
          const meta = [o.qte, ...(o.etiquettes || []).map((x) => t(LIBELLE_SUB[x] || `tags.${x}`))]
            .filter(Boolean)
            .join(' · ');
          return (
            <TouchableOpacity
              key={o.par}
              activeOpacity={0.85}
              onPress={() => onPick(o.par)}
              style={s.idea}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
            >
              <View style={s.subImage}>
                <Text style={{ fontSize: 22 }}>{(fiche && fiche.emoji) || ''}</Text>
                <IngredientThumb ingKey={o.par} size={40} style={s.subPhoto} />
              </View>
              <View style={{ flex: 1, marginHorizontal: 12 }}>
                <Text style={s.ideaTitle} numberOfLines={2}>
                  {texts.ingredientName(o.par)}
                </Text>
                {meta ? (
                  <Text style={s.ideaMeta} numberOfLines={2}>
                    {meta}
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
        <GhostButton label={t('common.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/**
 * Je le fais ou je l'achète (lib/menus/faitMaison.js) : l'acheter (par défaut) ou le faire avec une de ses recettes
 * maison, dont les ingrédients vont alors dans les courses à sa place. `options` : ids des recettes maison ;
 * `current` : recette maison choisie (ou null = acheté). `onOpen(id)` (facultatif) ouvre la recette maison.
 */
export const FaitMaisonSheet = memo(function FaitMaisonSheet({
  ingKey,
  options,
  current,
  onPick,
  onOpen,
  onClose,
}) {
  const t = useT();
  const { texts } = useMenus();
  const titre = (id) => (texts && texts.recipeTitle ? texts.recipeTitle(id) : id);
  const choix = [{ id: null }, ...options.map((id) => ({ id }))];
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>
        {t('faitMaison.titre', { name: texts.ingredientName(ingKey) })}
      </TexteEquilibre>
      <TexteEquilibre style={s.sub}>{t('faitMaison.texte')}</TexteEquilibre>
      <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
        {choix.map((o) => {
          const on = (current || null) === o.id;
          return (
            <TouchableOpacity
              key={o.id || 'acheter'}
              activeOpacity={0.85}
              onPress={() => onPick(o.id)}
              style={s.idea}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
            >
              {o.id ? (
                <View style={s.faitIcone}>
                  <Ionicons name="restaurant-outline" size={20} color={T.ink} />
                </View>
              ) : (
                <IngredientThumb ingKey={ingKey} size={40} />
              )}
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.ideaTitle} numberOfLines={2}>
                  {o.id ? t('faitMaison.faire') : t('faitMaison.acheter')}
                </Text>
                <Text style={s.ideaMeta} numberOfLines={2}>
                  {o.id ? titre(o.id) : t('faitMaison.acheterSous')}
                </Text>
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
        {onOpen ? (
          <GhostButton
            icon="book-outline"
            label={t('faitMaison.voir')}
            onPress={() => onOpen(current || options[0])}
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

/** Ligne d'une recette dans « Remplacer » : photo, titre, temps et prix par personne. */
const LigneRemplacer = memo(function LigneRemplacer({ r, titre, meta, ingredients, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress(r)}
      style={s.idea}
      accessibilityRole="button"
      accessibilityLabel={titre}
    >
      <RecipeVisual recipe={r} ingredients={ingredients} height={56} round />
      <View style={{ flex: 1, minWidth: 0, marginLeft: 12 }}>
        <Text style={s.ideaTitle} numberOfLines={2}>
          {titre}
        </Text>
        {meta ? (
          <Text style={s.ideaMeta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={T.muted} />
    </TouchableOpacity>
  );
});

// « Remplacer » : nombre d'idées proposées pour le repas (faites défiler) et de résultats de recherche.
const SWAP_IDEES = 10;
const SWAP_RECHERCHE = 25;

/**
 * « Remplacer » un repas : 10 idées pour ce créneau, recherche dans tout le catalogue, « Mes favoris »,
 * « Déjà cuisinés appréciés » et mes recettes ; toucher une recette la met à la place (Annuler 8 s dans
 * Ma semaine). Un choix hors des idées est un choix à la main : alerte d'abord s'il ne convient pas au profil.
 */
export const SwapSheet = memo(function SwapSheet({ mealKey, onClose, onSwapped }) {
  const t = useT();
  const m = useMenus();
  const {
    suggest,
    swap,
    texts,
    ingredients,
    lang,
    costOf,
    plan,
    myRecipes,
    warningOf,
    conflictOf,
    profile,
    recipeById,
    recipes,
    favorites,
    cooked,
  } = m;
  const diets = profile && profile.diets;
  const [ideas, setIdeas] = useState([]);
  // Filtres en ronds (Rapide, Équilibré, Facile) sur toutes les listes, et « Voir plus » pour les idées.
  const [filtres, setFiltres] = useState(FILTRES_VIDES);
  const [nIdees, setNIdees] = useState(SWAP_IDEES);
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [refus, setRefus] = useState([]);
  const [gouts, setGouts] = useState({});
  const choisi = useRef(false);
  const meal = plan && plan.meals.find((x) => x.key === mealKey);
  const actuel = meal && meal.recipeId ? meal.recipeId : null;
  useEffect(() => {
    try {
      setIdeas(suggest(SWAP_IDEES * 8, mealKey) || []);
    } catch {
      setIdeas([]);
    }
  }, [mealKey, suggest]);
  // Refus définitifs et notes privées : écartés ou classés (moteur de goûts, jamais bloquant).
  useEffect(() => {
    let vivant = true;
    listeRefusDefinitifs().then((v) => vivant && setRefus(v));
    lireGouts().then((v) => vivant && setGouts(v));
    return () => {
      vivant = false;
    };
  }, []);
  useEffect(() => {
    const id = setTimeout(() => setDq(q.trim()), 200);
    return () => clearTimeout(id);
  }, [q]);
  const useCat = catalogActive(recipeById);
  const tl = (texts && texts.lang) || lang;
  // Index de recherche préparé dès la première lettre, par petits blocs (l'écran reste fluide).
  const chercher = q.trim().length > 0;
  useEffect(() => {
    if (!useCat || !chercher) return undefined;
    let off = false;
    buildSearchIndex(tl, {
      yieldFn: () => new Promise((r) => setTimeout(r, 0)),
      cancelled: () => off,
    }).catch(() => {});
    return () => {
      off = true;
    };
  }, [useCat, tl, chercher]);
  const exclus = useMemo(() => {
    const e = new Set(refus.map((x) => (typeof x === 'string' ? x : x && x.id)).filter(Boolean));
    if (actuel) e.add(actuel);
    return e;
  }, [refus, actuel]);
  const resultats = useMemo(() => {
    if (!dq) return [];
    const opts = {
      query: dq,
      filters: {},
      diets,
      titleOf: (r) => texts.recipeTitle(r.id),
      ingredientNameOf: (k) => texts.ingredientName(k),
    };
    let out = null;
    if (useCat) {
      try {
        out = resultRecipes(
          searchCatalog({ ...opts, catalog: recipeById, lang: tl, limit: SWAP_RECHERCHE + 5 }),
          recipeById
        );
      } catch {
        out = null;
      }
    }
    if (!out) {
      try {
        out = searchRecipes(recipes, { ...opts, limit: SWAP_RECHERCHE + 5 });
      } catch {
        out = [];
      }
    }
    return out.filter((r) => r && !exclus.has(r.id)).slice(0, SWAP_RECHERCHE);
  }, [dq, texts, useCat, recipeById, tl, recipes, exclus, diets]);
  const sections = useMemo(() => {
    const dejaIdees = new Set(ideas.slice(0, nIdees).map((r) => r.id));
    const l = listesRemplacement({
      favoris: favorites,
      cuits: cooked,
      noteDe: (id) => noteDepuisGouts(gouts, id),
      exclus: [...exclus, ...dejaIdees],
      existe: (id) => !!recipeById.get(id),
    });
    const vers = (ids) => ids.map((id) => recipeById.get(id)).filter(Boolean);
    return { favoris: vers(l.favoris), apprecies: vers(l.apprecies) };
  }, [ideas, nIdees, favorites, cooked, gouts, exclus, recipeById]);
  const persons = (meal && meal.persons) || 2;
  const pt = portionTarget(profile);
  const metaDe = (r) => {
    let prix = '';
    if (!r.custom) {
      try {
        // Portions réellement cuisinées, comme le prix de la carte une fois le plat choisi.
        const sc = pt ? recipePortionScale(profile, r, pt) : 1;
        const c = costOf(r, persons * sc);
        const perPerson = sc === 1 ? c.perPerson : Math.round((c.total / persons) * 100) / 100;
        prix = ` · ${t('week.perPerson', { price: formatEur(perPerson, lang) })}`;
      } catch {
        prix = '';
      }
    }
    return `${dureeTexte(t, r.timeMin)}${prix}`;
  };
  const titreDe = (r) => (r.custom ? r.title : texts.recipeTitle(r.id));
  const fini = async (id, opts) => {
    if (choisi.current) return;
    choisi.current = true;
    onClose();
    try {
      // swap rend { misDeCote } : plat remplacé mis de côté (refus doux), annulable par l'écran
      const r = await swap(mealKey, id, opts);
      if (onSwapped) onSwapped(r || null);
    } catch {
      Alert.alert(t('added.err.error'));
    }
  };
  // Idée du créneau : déjà admise par le profil.
  const pick = (r) => fini(r ? r.id : undefined);
  // Favori, déjà cuisiné, recherche ou recette perso : choix à la main, alerte si elle ne convient pas.
  const pickManuel = (r) => {
    let w = null;
    try {
      w = r.custom ? warningOf(r) : conflictOf(r);
    } catch {
      w = null;
    }
    if (!w) {
      fini(r.id, { manual: true });
      return;
    }
    Alert.alert(
      t('myRecipes.confirmTitle'),
      w.found
        ? t('myRecipes.warnFound', { list: r.custom ? warningList(w, t) : conflictList(w, t) })
        : t('myRecipes.warnUnknown'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('myRecipes.confirmAdd'), onPress: () => fini(r.id, { manual: true }) },
      ]
    );
  };
  const mine = myRecipes.filter((r) => !ideas.slice(0, nIdees).some((x) => x.id === r.id) && !exclus.has(r.id));
  const passe = (r) => passeFiltres(r, filtres, ingredients);
  const ideesFiltrees = ideas.filter(passe);
  const liste = (rs, onPress) =>
    rs.filter(passe).map((r) => (
      <LigneRemplacer
        key={r.id}
        r={r}
        titre={titreDe(r)}
        meta={metaDe(r)}
        ingredients={ingredients}
        onPress={onPress}
      />
    ));
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.title}>{t('swap.title')}</TexteEquilibre>
      <View style={s.swapRecherche}>
        <Ionicons name="search" size={18} color={T.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t('gouts.remplacer.chercher', 'Chercher une recette')}
          placeholderTextColor={T.faint}
          returnKeyType="search"
          style={s.swapChamp}
          accessibilityLabel={t('gouts.remplacer.chercher', 'Chercher une recette')}
        />
        {q ? (
          <TouchableOpacity
            onPress={() => setQ('')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <Ionicons name="close-circle" size={18} color={T.muted} />
          </TouchableOpacity>
        ) : null}
      </View>
      <FiltresRonds value={filtres} onChange={setFiltres} />
      <ScrollView
        style={{ maxHeight: 420 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {chercher ? (
          resultats.filter(passe).length ? (
            liste(resultats, pickManuel)
          ) : dq ? (
            <Empty
              icon="search-outline"
              title={t('discover.noResultsTitle')}
              text={t('discover.noResultsText')}
            />
          ) : null
        ) : (
          <>
            {ideesFiltrees.length === 0 &&
            !sections.favoris.filter(passe).length &&
            !sections.apprecies.filter(passe).length ? (
              <Empty icon="help-circle-outline" title={t('swap.noneTitle')} text={t('swap.noneText')} />
            ) : null}
            {ideesFiltrees.length ? (
              <Text style={[s.mineLabel, { marginTop: 4 }]}>
                {t('gouts.remplacer.idees', 'Idées pour ce repas')}
              </Text>
            ) : null}
            {liste(ideesFiltrees.slice(0, nIdees), pick)}
            {ideesFiltrees.length > nIdees ? (
              <TouchableOpacity
                onPress={() => setNIdees((n) => n + SWAP_IDEES)}
                style={s.swapVoirPlus}
                accessibilityRole="button"
              >
                <Text style={s.swapVoirPlusTxt}>{t('ceSoir.seeMore')}</Text>
                <Ionicons name="chevron-down" size={16} color={T.ink} />
              </TouchableOpacity>
            ) : null}
            {sections.favoris.filter(passe).length ? (
              <Text style={s.mineLabel}>{t('gouts.remplacer.favoris', 'Mes favoris')}</Text>
            ) : null}
            {liste(sections.favoris, pickManuel)}
            {sections.apprecies.filter(passe).length ? (
              <Text style={s.mineLabel}>
                {t('gouts.remplacer.apprecies', 'Déjà cuisinés appréciés')}
              </Text>
            ) : null}
            {liste(sections.apprecies, pickManuel)}
            {mine.filter(passe).length ? <Text style={s.mineLabel}>{t('discover.modes.myRecipes')}</Text> : null}
            {liste(mine, pickManuel)}
          </>
        )}
      </ScrollView>
      <View style={{ marginTop: 12 }}>
        <PrimaryButton soft icon="shuffle" label={t('swap.surprise')} onPress={() => pick(null)} />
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
  const { plan, profile, setGuests, recurrents } = useMenus();
  const meal = plan && plan.meals.find((m) => m.key === mealKey);
  // Semaine type : ces convives gardés pour ce moment (« mardi soir ») les semaines suivantes.
  const dejaChaque = !!(recurrents && recurrents.convives && recurrents.convives[mealKey]);
  const [chaque, setChaque] = useState(dejaChaque);
  const members = useMemo(() => cleanMembers(profile && profile.members), [profile]);
  const have = meal ? guestsOf(profile, meal) : null;
  // Sans choix : les présents habituels (repas pris, cantine), sinon tout le foyer.
  const [sel, setSel] = useState(() => {
    if (have && have.eaters) return have.eaters;
    const presents = meal ? membersAt(profile, meal.day, meal.slot) : [];
    return (presents.length ? presents : members).map((m) => m.id);
  });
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
    // recurrent : true = gardé chaque semaine, false = plus chaque semaine (effacé)
    await setGuests(mealKey, detailed ? { eaters: sel } : { heads }, { recurrent: chaque });
  };
  const reset = async () => {
    onClose();
    // tout le foyer : rien à garder chaque semaine non plus
    await setGuests(mealKey, {}, dejaChaque ? { recurrent: false } : {});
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
      <View style={s.chaqueRow}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={s.ideaTitle}>{t('guests.chaqueSemaine', 'Chaque semaine')}</Text>
          <Text style={s.chaqueAide}>
            {t('guests.chaqueSemaineAide', 'Les mêmes convives pour ce repas les semaines suivantes')}
          </Text>
        </View>
        <Switch
          value={chaque}
          onValueChange={setChaque}
          trackColor={{ true: MARCHE.accent, false: T.borderInput }}
          thumbColor="#fff"
          accessibilityLabel={t('guests.chaqueSemaine', 'Chaque semaine')}
        />
      </View>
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
  // Ingrédients ajoutés : la coche rebondit une fois la feuille ouverte, un son et une vibration légère.
  const [ajoute, setAjoute] = useState(false);
  const pop = usePop(ajoute);
  useEffect(() => {
    if (!ok) return;
    setAjoute(true);
    leger();
    jouerSon('ok');
  }, [ok]);
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <View style={{ alignItems: 'center', paddingTop: 8 }}>
        <Animated.View
          style={[
            s.badge,
            bad && { backgroundColor: T.dangerSoft },
            { transform: [{ scale: pop }] },
          ]}
        >
          <Ionicons
            name={icon}
            size={34}
            color={bad ? T.danger : MARCHE.surAccent}
            style={bad ? null : undefined}
          />
        </Animated.View>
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
  swapVoirPlus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, gap: 6 },
  swapVoirPlusTxt: { fontSize: 15, fontWeight: '600', color: T.ink },
  swapRecherche: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderRadius: RAYON.champ,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    backgroundColor: MARCHE.card,
    paddingHorizontal: 12,
    marginTop: 12,
    marginBottom: 8,
  },
  swapChamp: { flex: 1, minHeight: 44, fontSize: 16, color: T.ink, marginHorizontal: 8, paddingVertical: 0 },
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
  subGroupe: { fontSize: 15, fontWeight: '700', color: T.ink, marginTop: 16 },
  subPuces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  subImage: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  subPhoto: { position: 'absolute', top: 0, left: 0 },
  action: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8 },
  actionSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.border },
  actionTxt: { fontSize: 16, fontWeight: '600', color: T.ink },
  grille: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  tuile: { width: '33.333%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 8, minHeight: 92 },
  tuileRond: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1F3EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  tuileTxt: { fontSize: 12.5, fontWeight: '600', color: T.ink, textAlign: 'center', lineHeight: 16 },
  lienAPart: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: 4 },
  lienAPartTxt: { fontSize: 14, fontWeight: '600', color: T.muted },
  ideaMeta: { fontSize: 13, color: T.muted, marginTop: 3 },
  faitIcone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: MARCHE.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    flexShrink: 0,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontSize: 12, color: T.muted, textAlign: 'center', marginTop: 8 },
  chaqueRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, minHeight: 48 },
  chaqueAide: { fontSize: 13, color: T.muted, marginTop: 2, lineHeight: 18 },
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
