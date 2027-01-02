// Carte d'un repas de la semaine : photo ronde, titre, temps, calories, prix par personne, ingrédients
// principaux, badges. Toucher = fiche ; « Remplacer » visible ; « ⋯ » (onMore) ouvre la feuille des autres gestes
// (convives, garder, accompagnement, retirer). Sans onMore : anciens boutons ronds (garder, retirer).
// photoHaute : carte de « Mes repas » (design B, 24/12), grande photo en haut avec le créneau et « ⋯ » dessus ;
// deux cartes tiennent côte à côte, boutons alignés en bas.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../ui/IoniconsSens';
import { T, SERIF, TAILLES as TAILLES_THEME } from './theme';
import RecipeVisual from './RecipeVisual';
import useT from './useT';
import CaseMange from './suivi/CaseMange';
import { langueEstRTL } from '../../lib/sensEcriture';
import { ETATS, MARCHE, RAYON, TYPO } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { BoutonRessort } from '../ui/anim';
import { dureeTexte } from '../../lib/menus/duree';
import { apportsRepas } from '../../lib/menus/suivi';

// Repli quand le thème est simulé (tests) : les styles se créent au chargement du module.
const TAILLES = TAILLES_THEME || {};

const LRI = '⁦';
const PDI = '⁩';
// Montant en euros tel que formatEur l'ecrit (3,24 €, €3.24, 3.24 €), avec ~ facultatif devant.
const PRIX = /~?(?:€\s?\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s?€)/g;

/**
 * En arabe, isole chaque montant en gauche a droite (LRI ... PDI) : sans cela, l'algorithme bidi retourne
 * « 3.24 € » en « € 3.24 » au milieu du texte. Aucun changement pour les langues ecrites de gauche a droite.
 */
export function isolerPrix(texte, lang) {
  if (typeof texte !== 'string' || !texte || !langueEstRTL(lang)) return texte;
  // espaces insecables : le montant et sa devise ne sont jamais coupes en fin de ligne
  return texte.replace(PRIX, (x) => `${LRI}${x.replace(/\s/g, '\u00A0')}${PDI}`);
}

const Badge = ({ icon, label, tone }) => (
  <View
    style={[
      s.badge,
      tone === 'accent' && { backgroundColor: T.accentSoft },
      tone === 'info' && { backgroundColor: T.infoSoft },
    ]}
  >
    {icon ? (
      <Ionicons
        name={icon}
        size={12}
        color={tone === 'accent' ? T.brandDark : tone === 'info' ? ETATS.info.texte : T.ink}
        style={{ marginRight: 4 }}
      />
    ) : null}
    <Text
      style={[
        s.badgeTxt,
        tone === 'accent' && { color: T.brandDark },
        tone === 'info' && { color: ETATS.info.texte },
      ]}
      textBreakStrategy="simple"
    >
      {label}
    </Text>
  </View>
);

// Bouton pilule : s'enfonce légèrement à l'appui.
const Action = ({ icon, label, onPress, active, style }) => (
  <BoutonRessort
    onPress={onPress}
    accessibilityRole="button"
    style={[s.action, active && { backgroundColor: T.brandSoft }, style]}
  >
    <Ionicons name={icon} size={16} color={active ? T.brandDark : T.ink} />
    <Text
      style={[s.actionTxt, active && { color: T.brandDark }]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.75}
    >
      {label}
    </Text>
  </BoutonRessort>
);

function MealCard({
  meal,
  recipe,
  title,
  ingredients,
  priceText,
  onOpen,
  onChange,
  onLock,
  onFree,
  nearby,
  onOpenShop,
  people,
  profile,
  side,
  sideTitle,
  sideBad,
  onOpenSide,
  sideIdea,
  sideIdeaTitle,
  onAddSide,
  onGuests,
  guestsText,
  priceLevel,
  mainText,
  chezVousText,
  reasonText,
  onMore,
  photoHaute,
  style,
}) {
  const t = useT();
  const { i18n } = useTranslation();
  const slotLabel = t(`slot.${meal.slot}`);

  if (meal.free) {
    return (
      <View style={[s.card, s.free, style]}>
        <View style={s.freeRow}>
          <View style={s.freeIcon}>
            <Ionicons name="restaurant" size={24} color={T.brandDark} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={s.slot}>{slotLabel}</Text>
            <TexteEquilibre style={s.freeTitle}>{t('week.freeTitle')}</TexteEquilibre>
            <TexteEquilibre style={s.freeText}>{t('week.freeText')}</TexteEquilibre>
          </View>
        </View>
        {Array.isArray(nearby) && nearby.length > 0 ? (
          <View style={s.nearby}>
            <TexteEquilibre style={s.nearbyTitle}>{t('pearl.freeCta')}</TexteEquilibre>
            {nearby.map((sh) => (
              <TouchableOpacity
                key={String(sh.id)}
                activeOpacity={0.8}
                onPress={() => onOpenShop && onOpenShop(sh)}
                style={s.nearbyRow}
                accessibilityRole="button"
                accessibilityLabel={sh.name}
              >
                <Text style={s.nearbyName} numberOfLines={1}>
                  {sh.name}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={T.muted} />
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        <View style={[s.actions, s.actionsFree]}>
          <Action icon="book-outline" label={t('week.takeRecipe')} onPress={() => onFree(false)} />
        </View>
      </View>
    );
  }

  if (!recipe) {
    return (
      <View style={[s.card, s.free, style]}>
        <Text style={s.slot}>{slotLabel}</Text>
        <TexteEquilibre style={s.freeText}>{t(meal.recipeId ? 'week.unavailable' : 'week.noMeal')}</TexteEquilibre>
        <View style={[s.actions, s.actionsFree]}>
          <Action icon="shuffle" label={t('week.change')} onPress={onChange} />
          <Action icon="restaurant-outline" label={t('week.free')} onPress={() => onFree(true)} />
        </View>
      </View>
    );
  }

  const left = !!meal.leftoverOf;
  // Accompagnement compris, à la portion de la personne principale : la même valeur que « Mangé ».
  const kcalShown = Math.round(apportsRepas(meal, recipe, side, { profile }).kcal);
  const nPeople = people > 0 ? people : Math.max(1, Math.round(Number(meal.persons) || 1));
  const badges =
    left || meal.batchOf || meal.locked || (meal.cookPersons > meal.persons + 0.01 && !meal.free) ? (
      <View style={[s.badges, photoHaute && s.tuileBadges]}>
        {left ? <Badge icon="repeat" label={t('week.leftover')} tone="info" /> : null}
        {meal.batchOf ? (
          <Badge icon="checkmark-circle" label={t('week.prepared')} tone="info" />
        ) : null}
        {meal.cookPersons > meal.persons + 0.01 && !meal.leftoverOf && !meal.free ? (
          <Badge icon="people" label={t('week.cookDouble')} tone="accent" />
        ) : null}
        {meal.locked ? <Badge icon="lock-closed" label={t('week.locked')} /> : null}
      </View>
    ) : null;
  // Case « Mangé » (jour même et jours passés) : écrite dans le suivi du jour.
  const mange = <CaseMange meal={meal} recipe={recipe} title={title} side={side} />;
  return (
    <View style={[s.card, photoHaute && s.tuile, style]}>
      {photoHaute ? (
        <>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel={`${slotLabel}. ${title}`}
          >
            <RecipeVisual recipe={recipe} ingredients={ingredients} height={photoHaute} />
            <View style={s.tuileCorps}>
              <Text style={s.tuileTitre} numberOfLines={3}>
                {title}
              </Text>
              <View style={s.metaRow}>
                <View style={s.meta}>
                  <Ionicons name="time-outline" size={14} color={T.muted} />
                  <Text style={s.metaTxt} numberOfLines={1}>{dureeTexte(t, recipe.timeMin)}</Text>
                </View>
                <View style={s.meta} accessible accessibilityLabel={t('week.persons', { count: nPeople })}>
                  <Ionicons name="people-outline" size={14} color={T.muted} />
                  <Text style={s.metaTxt} numberOfLines={1}>{nPeople}</Text>
                </View>
                {!recipe.custom ? (
                  <View style={s.meta}>
                    <Ionicons name="flame-outline" size={14} color={T.muted} />
                    <Text style={s.metaTxt} numberOfLines={1}>
                      {kcalShown} {t('kcal')}
                    </Text>
                  </View>
                ) : null}
              </View>
              {!recipe.custom || left ? (
                <Text style={s.priceLine} numberOfLines={2}>
                  {left ? t('week.alreadyCooked') : isolerPrix(priceText, i18n && i18n.language)}
                </Text>
              ) : null}
              {chezVousText ? (
                <View style={s.chezVous}>
                  <Ionicons name="checkmark-circle" size={13} color={T.brandDark} />
                  <Text style={s.chezVousTxt} numberOfLines={2}>
                    {chezVousText}
                  </Text>
                </View>
              ) : null}
              {reasonText ? (
                <Text style={s.raison} numberOfLines={2}>
                  {reasonText}
                </Text>
              ) : null}
            </View>
          </TouchableOpacity>
          <View style={s.tuileCreneau} pointerEvents="none">
            <Text style={s.tuileCreneauTxt} numberOfLines={1}>{slotLabel}</Text>
          </View>
          {onMore ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={onMore}
              style={s.tuilePlus}
              accessibilityRole="button"
              accessibilityLabel={t('week.mealMore', 'Autres actions du repas')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="ellipsis-horizontal" size={17} color={T.ink} />
            </TouchableOpacity>
          ) : null}
        </>
      ) : (
      <BoutonRessort
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={s.row}
      >
        <RecipeVisual recipe={recipe} ingredients={ingredients} height={88} round />
        <View style={s.rowBody}>
          <Text style={s.slot} numberOfLines={1}>
            {slotLabel} · {t('week.persons', { count: nPeople })}
          </Text>
          <Text style={s.title} numberOfLines={2}>
            {title}
          </Text>
          <View style={s.metaRow}>
            <View style={s.meta}>
              <Ionicons name="time-outline" size={14} color={T.muted} />
              <Text style={s.metaTxt} numberOfLines={1}>{dureeTexte(t, recipe.timeMin)}</Text>
            </View>
            {/* Niveau €€€ : seulement sans feuille « ⋯ » (la carte simplifiée garde le prix par personne seul). */}
            {!onMore && priceLevel && !left && !recipe.custom ? (
              <View style={s.meta} accessibilityLabel={t('parcours.priceLevel', { count: priceLevel })}>
                <Text style={s.euros}>
                  <Text style={{ color: T.ink }}>{'€'.repeat(priceLevel)}</Text>
                  {'€'.repeat(3 - priceLevel)}
                </Text>
              </View>
            ) : null}
            {!recipe.custom ? (
              <View style={s.meta}>
                <Ionicons name="flame-outline" size={14} color={T.muted} />
                <Text style={s.metaTxt} numberOfLines={1}>
                  {kcalShown} {t('kcal')}
                </Text>
              </View>
            ) : null}
          </View>
          {!recipe.custom || left ? (
            <Text style={s.priceLine} numberOfLines={1}>
              {left ? t('week.alreadyCooked') : isolerPrix(priceText, i18n && i18n.language)}
            </Text>
          ) : null}
          {/* Aliments déjà chez vous utilisés par le plat : remplace la ligne des ingrédients principaux
              (même hauteur, la carte ne grandit pas). */}
          {chezVousText ? (
            <View style={s.chezVous}>
              <Ionicons name="checkmark-circle" size={13} color={T.brandDark} />
              <Text style={s.chezVousTxt} numberOfLines={1}>
                {chezVousText}
              </Text>
            </View>
          ) : mainText ? (
            <Text style={s.mainIng} numberOfLines={1}>
              {mainText}
            </Text>
          ) : null}
          {/* Pourquoi ce plat (moteur de goûts) : la raison principale, discrète, jamais coupée (2 lignes au plus). */}
          {reasonText ? (
            <Text style={s.raison} numberOfLines={2}>
              {reasonText}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={T.muted} style={s.chevron} />
      </BoutonRessort>
      )}
      {photoHaute ? null : mange}
      {badges}
      {side ? (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onOpenSide}
          style={[s.sideLine, photoHaute && s.tuileLigne]}
          accessibilityRole="button"
        >
          <Ionicons
            name={sideBad ? 'warning-outline' : 'leaf-outline'}
            size={15}
            color={sideBad ? T.danger : T.brandDark}
          />
          <Text style={s.sideLineTxt} numberOfLines={2}>
            {t('sides.withLine', { title: sideTitle })}
          </Text>
        </TouchableOpacity>
      ) : sideIdea ? (
        <View style={[s.sideLine, photoHaute && s.tuileLigne]}>
          <Ionicons name="leaf-outline" size={15} color={T.muted} />
          <Text style={[s.sideLineTxt, photoHaute && s.tuileIdee, { color: T.muted }]} numberOfLines={2}>
            {t('sides.idea', { title: sideIdeaTitle })}
          </Text>
          <TouchableOpacity
            onPress={onAddSide}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={s.sideAdd}
            accessibilityRole="button"
            accessibilityLabel={`${t('sides.add')} ${sideIdeaTitle}`}
          >
            <Text style={s.sideAddTxt} numberOfLines={1}>{t('sides.add')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {/* Convives choisis pour ce repas : toujours affichés ; l'invitation vide passe dans la feuille « ⋯ ». */}
      {onGuests && (guestsText || !onMore) ? (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onGuests}
          style={[s.sideLine, photoHaute && s.tuileLigne]}
          accessibilityRole="button"
        >
          <Ionicons name="people-outline" size={15} color={guestsText ? T.brandDark : T.muted} />
          <Text
            style={[s.sideLineTxt, !guestsText && { color: T.muted }]}
            numberOfLines={2}
          >
            {guestsText ? `${t('guests.title')} ${guestsText}` : t('guests.title')}
          </Text>
        </TouchableOpacity>
      ) : null}
      {/* Deux cartes côte à côte : l'espace libre va ici, la case et le bouton restent alignés en bas. */}
      {photoHaute ? <View style={s.tuileMange}>{mange}</View> : null}
      {/* Remplacer visible ; les autres gestes dans la feuille « ⋯ » (onMore). Sans onMore : boutons ronds. */}
      <View style={[s.actions, s.actionsCarte, photoHaute && s.tuileActions]}>
        <Action
          icon="shuffle"
          label={t('parcours.replace')}
          onPress={onChange}
          style={s.actionReplace}
        />
        {photoHaute && onMore ? null : onMore ? (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onMore}
            style={s.roundAct}
            accessibilityRole="button"
            accessibilityLabel={t('week.mealMore', 'Autres actions du repas')}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          >
            <Ionicons name="ellipsis-horizontal" size={17} color={T.ink} />
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={onLock}
              style={[s.roundAct, meal.locked && { backgroundColor: T.brandSoft }]}
              accessibilityRole="button"
              accessibilityLabel={meal.locked ? t('week.unlock') : t('week.lock')}
              accessibilityState={{ selected: !!meal.locked }}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Ionicons
                name={meal.locked ? 'lock-closed' : 'lock-open-outline'}
                size={17}
                color={meal.locked ? T.brandDark : T.ink}
              />
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => onFree(true)}
              style={s.roundAct}
              accessibilityRole="button"
              accessibilityLabel={t('parcours.removeMeal')}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Ionicons name="trash-outline" size={20} color={T.ink} />
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

export default memo(MealCard);

const s = creerStyles(() => ({
  card: {
    backgroundColor: MARCHE.card,
    borderRadius: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.border,
    ...T.shadow,
  },
  // Carte à grande photo (« Mes repas ») : coins de la photo coupés par la carte.
  tuile: { overflow: 'hidden', backgroundColor: MARCHE.card },
  tuileCorps: { paddingHorizontal: 12, paddingTop: 10 },
  tuileTitre: { fontSize: 15, lineHeight: 19, fontWeight: '700', color: T.ink },
  tuileCreneau: {
    position: 'absolute',
    top: 8,
    start: 8,
    height: 28,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: MARCHE.card,
  },
  tuileCreneauTxt: { fontSize: 12, fontWeight: '800', color: T.ink },
  tuilePlus: {
    position: 'absolute',
    top: 8,
    end: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.card,
  },
  tuileMange: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 10, marginBottom: 6 },
  tuileBadges: { marginTop: 8, marginBottom: 4 },
  tuileLigne: { marginHorizontal: 12, marginTop: 8, marginBottom: 0, flexWrap: 'wrap', rowGap: 6 },
  tuileIdee: { flexBasis: '75%' },
  tuileActions: { paddingHorizontal: 6, paddingBottom: 10, paddingTop: 4 },
  free: { padding: 16, backgroundColor: T.card, borderStyle: 'dashed', borderColor: T.brand },
  freeRow: { flexDirection: 'row', alignItems: 'center' },
  freeIcon: {
    width: 52,
    height: 52,
    borderRadius: RAYON.petit,
    backgroundColor: MARCHE.card,
    borderWidth: 1, borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  freeTitle: { fontSize: 18, fontWeight: '700', color: T.ink, marginTop: 2 },
  freeText: { fontSize: 13, color: T.muted, marginTop: 2, lineHeight: 18 },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    marginTop: -4,
    marginBottom: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  rowBody: { flex: 1, minWidth: 0, marginLeft: 16 },
  euros: { flexShrink: 0, fontVariant: ['tabular-nums'], fontSize: 13, fontWeight: '700', color: T.faint, letterSpacing: 0.5 },
  priceLine: { fontSize: 13, color: T.muted, fontWeight: '600', marginTop: 2 },
  mainIng: { fontSize: 13, color: T.muted, marginTop: 4 },
  raison: { fontSize: 12, color: T.muted, marginTop: 2 },
  chezVous: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  chezVousTxt: { flex: 1, fontSize: 13, fontWeight: '600', color: T.brandDark, marginLeft: 4 },
  roundAct: {
    width: TAILLES.boutonPetit,
    height: TAILLES.boutonPetit,
    borderRadius: TAILLES.boutonPetit / 2,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.second,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.subtle,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: 8,
    marginBottom: 4,
  },
  badgeTxt: { fontSize: 12, fontWeight: '600', color: T.ink, flexShrink: 1 },
  body: { padding: 16, paddingBottom: 12 },
  // Surtitre MIDI / SOIR en vert olive (style Muscu).
  slot: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCHE.terra,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  chevron: { flexShrink: 0, marginLeft: 8 },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: T.ink,
    marginTop: 4,
    lineHeight: 22,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', marginRight: 12, marginBottom: 2 },
  metaTxt: { flexShrink: 0, fontSize: 13, color: T.muted, fontWeight: '600', marginLeft: 4 },
  // prix : une seule ligne, qui se resserre au lieu de se couper en deux (arabe : montant + للشخص)
  metaPrix: { flexShrink: 1, maxWidth: '100%' },
  metaPrixTxt: { flexShrink: 1 },
  nearby: { paddingTop: 12 },
  nearbyTitle: { fontSize: 13, fontWeight: '600', color: T.ink, marginBottom: 4 },
  nearbyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 16,
    minHeight: TAILLES.boutonPetit,
    marginTop: 8,
  },
  nearbyName: { flex: 1, ...TYPO.boutonPetit, color: T.ink },
  actions: { flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 12, paddingTop: 2 },
  // carte libre : déjà 16 de marge intérieure, boutons alignés sur le texte
  actionsFree: {
    paddingHorizontal: 0,
    paddingBottom: 0,
    paddingTop: 0,
    marginHorizontal: -4,
    marginTop: 12,
  },
  sideLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 8,
  },
  sideLineTxt: { flex: 1, fontSize: 13, fontWeight: '600', color: T.ink, marginLeft: 6 },
  sideAdd: {
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.puce,
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginLeft: 8,
  },
  sideAddTxt: { ...TYPO.boutonPetit, color: T.brandDark },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.second,
    borderWidth: 1, borderColor: MARCHE.border,
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 8,
    marginHorizontal: 4,
  },
  // Rangée de la carte repas : tout centré en hauteur (stepper 32, boutons 44) ; si Remplacer n'a
  // plus sa largeur minimale (petit écran, langue longue), il prend une rangée entière au-dessus.
  actionsCarte: { flexWrap: 'wrap', alignItems: 'center', rowGap: 8 },
  // Remplacer prend toute la place laissée par le stepper et les boutons ronds (flex: 1 de
  // s.action : base 0, un flexBasis 'auto' y serait ignoré), jamais moins que son icône + libellé.
  actionReplace: { minWidth: 104, paddingHorizontal: 8 },
  actionTxt: { ...TYPO.boutonPetit, color: T.ink, marginLeft: 8, flexShrink: 1 },
}));
