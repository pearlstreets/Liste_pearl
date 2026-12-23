// Exercice en image (« Composer ma semaine ») : grande vignette du mouvement, bouton dans un coin, nom et détail
// dessous. Même tuile pour la séance du jour (croix pour retirer) et pour la galerie (« + » ou coche verte).
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { A, MAX_FONT, MUSCLE_TINT, muscleColor, a11yLabel } from './kit';
import { AnimPoster, FOND_ANIM } from './AnimLoop';
import { animFor } from '../../../lib/menus/muscuAnim';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { MARCHE, ESPACE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';

/** Image du mouvement ; sans image (exercice personnel), une haltère sur la couleur du muscle. */
const Affiche = memo(function Affiche({ exId }) {
  const anim = animFor(exId);
  if (anim && anim.poster) return <AnimPoster anim={anim} width="100%" height="100%" radius={0} />;
  const ex = exerciseById(exId);
  const fond = ex && MUSCLE_TINT[ex.muscle] ? MUSCLE_TINT[ex.muscle][0] : A.rest;
  return (
    <View style={[s.sansImage, { backgroundColor: fond }]}>
      <Ionicons name="barbell-outline" size={34} color={ex ? muscleColor(ex.muscle) : A.muted} />
    </View>
  );
});

/**
 * Props : exId, nom, detail, onVoir (appui sur l'image : le mouvement en grand), action { icon, label, onPress,
 * ton : 'retirer' | 'ajouter' | 'fait', disabled }.
 */
const ExerciseTile = memo(function ExerciseTile({ exId, nom, detail, onVoir, action }) {
  const { ton } = action;
  return (
    <View>
      <View style={s.cadre}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onVoir}
          accessibilityRole="button"
          accessibilityLabel={a11yLabel(nom, detail)}
          style={s.image}
        >
          <Affiche exId={exId} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={action.onPress}
          disabled={action.disabled}
          accessibilityRole="button"
          accessibilityLabel={`${action.label}, ${nom}`}
          accessibilityState={{ disabled: !!action.disabled, selected: ton === 'fait' }}
          style={[s.zone, ton === 'retirer' ? s.zoneHaut : s.zoneBas]}
        >
          <View
            style={[
              s.coin,
              ton === 'retirer' ? s.coinRetirer : ton === 'fait' ? s.coinFait : s.coinAjouter,
              action.disabled && s.inactif,
            ]}
          >
            <Ionicons
              name={action.icon}
              size={ton === 'retirer' ? 16 : 20}
              color={ton === 'ajouter' || (ton === 'fait' && SOMBRE) ? MARCHE.surAccent : ton === 'fait' ? '#FFFFFF' : A.ink}
            />
          </View>
        </TouchableOpacity>
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT} style={s.nom} numberOfLines={2}>
        {nom}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT} style={s.detail} numberOfLines={1}>
        {detail}
      </Text>
    </View>
  );
});

export default ExerciseTile;

/** Tuile en pointillé, dernière de la grille : « + Ajouter ». */
export const TuileAjouter = ({ label, onPress }) => (
  <TouchableOpacity
    activeOpacity={0.75}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    style={[s.cadre, s.ajouter]}
  >
    <Ionicons name="add" size={26} color={A.ink} />
    <Text maxFontSizeMultiplier={MAX_FONT} style={s.ajouterTxt} numberOfLines={2}>
      {label}
    </Text>
  </TouchableOpacity>
);

/** Grille à deux colonnes : largeur d'une tuile, même calcul partout. */
export const GRILLE = { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' };
export const COLONNE = { width: '48.3%', marginBottom: ESPACE.l };

const s = creerStyles(() => ({
  // Même format que les images (16/9) : le mouvement n'est jamais rogné.
  cadre: { width: '100%', aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden' },
  image: { flex: 1, backgroundColor: FOND_ANIM },
  sansImage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Zone d'appui de 44, pastille plus petite dans le coin.
  zone: { position: 'absolute', right: 0, width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  zoneHaut: { top: 0 },
  zoneBas: { bottom: 0 },
  coin: { alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  coinRetirer: { width: 28, height: 28, backgroundColor: A.card },
  coinAjouter: { width: 34, height: 34, backgroundColor: MARCHE.accent },
  coinFait: { width: 34, height: 34, backgroundColor: A.green },
  inactif: { opacity: 0.4 },
  nom: { fontSize: 15, lineHeight: 19, fontWeight: '700', color: A.ink, marginTop: ESPACE.s },
  detail: { fontSize: 13, fontWeight: '500', color: A.muted, marginTop: 1 },
  ajouter: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: A.ring,
    paddingHorizontal: ESPACE.s,
  },
  ajouterTxt: { fontSize: 15, fontWeight: '700', color: A.ink, marginTop: 2, textAlign: 'center' },
}));
