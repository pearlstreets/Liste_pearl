import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import { A, MAX_FONT } from './kit';

/**
 * Jour de la semaine de Muscu (« capsule », demande du user du 23/12), onglets Aujourd'hui et Programme.
 * Aujourd'hui = capsule vert clair autour du nom et du rond ; autre jour touché = nom en gras, sans bande. Prévu = rond vert
 * fluo et haltère ; séance commencée mais pas finie = rond blanc et sablier ; fait = rond vert et coche ; séance
 * passée non faite = rond orange doux et croix (demande du user du 26/12) ; repos = petit point, et une lune sur rond blanc quand le repos est aujourd'hui.
 * cercle : anneau autour du jour affiché (Composer ma semaine) ; vide : séance encore sans exercice (« + »).
 * yoga : séance de yoga (silhouette au lieu de l'haltère).
 * Sans onPress (repos dans Programme) : simple affichage, pas un bouton.
 */
const JourSemaine = memo(function JourSemaine({ label, selected, today, state, onPress, a11y, enCours, coche, cercle, vide, yoga }) {
  const fait = state === 'done';
  const seance = enCours || state === 'train';
  const manque = state === 'missed' && !enCours;
  const Zone = onPress ? TouchableOpacity : View;
  return (
    <Zone
      {...(onPress ? { activeOpacity: 0.85, onPress } : null)}
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={a11y}
      accessibilityState={onPress ? { selected, checked: coche } : undefined}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      style={[s.jour, today && s.jourAuj]}
    >
      <Text
        style={[s.jourTxt, (selected || today) && s.jourTxtOn]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={MAX_FONT}
      >
        {label}
      </Text>
      <View
        style={[
          s.disque,
          fait ? s.dFait : state === 'train' && !enCours ? s.dPrevu : today && s.dAuj,
          manque && s.dManque,
        ]}
      >
        {fait ? (
          <Ionicons name="checkmark" size={20} color={SOMBRE ? MARCHE.surAccent : '#FFFFFF'} />
        ) : seance ? (
          <Ionicons
            name={enCours ? 'hourglass-outline' : vide ? 'add' : yoga ? 'body-outline' : 'barbell-outline'}
            size={enCours ? 17 : 16}
            color={enCours ? A.ink : MARCHE.surAccent}
          />
        ) : manque ? (
          <Ionicons name="close" size={20} color={SOMBRE ? '#FFC88A' : '#7A4300'} />
        ) : today ? (
          <Ionicons name="moon-outline" size={16} color={A.ink} />
        ) : (
          <View style={s.pointJour} />
        )}
        {cercle ? <View pointerEvents="none" style={s.cercle} /> : null}
      </View>
    </Zone>
  );
});

export default JourSemaine;

const s = creerStyles(() => ({
  jour: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 6,
    borderRadius: 14,
  },
  jourAuj: { backgroundColor: SOMBRE ? 'rgba(215,242,92,0.18)' : '#EEF8C4' },
  jourTxt: { fontSize: 12, fontWeight: '600', color: A.muted, marginBottom: 6 },
  jourTxtOn: { color: A.ink, fontWeight: '800' },
  // Rond verrouillé : largeur = hauteur, jamais rétréci ni étiré par la rangée.
  disque: {
    width: 34,
    height: 34,
    minWidth: 34,
    minHeight: 34,
    maxWidth: 34,
    maxHeight: 34,
    flexShrink: 0,
    flexGrow: 0,
    alignSelf: 'center',
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dFait: { backgroundColor: A.green },
  dPrevu: { backgroundColor: MARCHE.accent },
  dAuj: { backgroundColor: A.card },
  dManque: { backgroundColor: SOMBRE ? '#3A2A12' : '#FFEBD2' },
  cercle: {
    position: 'absolute',
    top: -4,
    left: -4,
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: A.ink,
  },
  pointJour: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: A.ring },
}));
