// Accueil Menus, section CETTE SEMAINE : les 7 jours en ronds (même dessin que l'accueil Muscu). Fait = plein vert
// fluo et coche ; aujourd'hui = anneau vert fluo de 3 px et point ; prévu = contour vert et couverts ; libre = point
// gris ; choisi = rond plein encre. Touché, un rond affiche ce jour et fait défiler jusqu'à ses repas.
import React, { memo } from 'react';
import { Animated, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { creerStyles } from '../../ui/apparence';
import { A, MARCHE, MAX_FONT, useRangeeSens } from '../muscu/kit';
import { usePulsation } from '../muscu/useMouvementReduit';

const Rond = memo(function Rond({ label, a11y, etat, selected, anime, onPress, taille }) {
  const today = etat === 'aujourdhui';
  const fait = etat === 'fait';
  const point = usePulsation(!!anime && today && !selected, { bas: 1, haut: 0.4, periode: 1400 });
  const clair = A.card;
  const rond = selected
    ? s.dSel
    : fait
      ? s.dFait
      : today
        ? s.dJour
        : etat === 'prevu'
          ? s.dPrevu
          : null;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: !!selected }}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      style={s.jour}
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
      <View style={[s.disque, { width: taille, height: taille, borderRadius: taille / 2 }, rond]}>
        {fait ? (
          <Ionicons name="checkmark" size={20} color={selected ? clair : MARCHE.surAccent} />
        ) : today ? (
          <Animated.View
            style={[s.pointJour, selected && { backgroundColor: clair }, { opacity: point }]}
          />
        ) : etat === 'prevu' ? (
          <Ionicons name="restaurant-outline" size={15} color={selected ? clair : A.greenText} />
        ) : (
          <View style={[s.repos, selected && { backgroundColor: clair }]} />
        )}
      </View>
    </TouchableOpacity>
  );
});

/** etats = etatsSemaine(...) ; libelles(day) = { court, long }, etatTexte(etat) = texte lu par VoiceOver. */
export default memo(function RondsSemaine({ etats, jour, anime, libelles, etatTexte, onChoisir }) {
  const rangee = useRangeeSens();
  // Taille fixe en points (largeur = hauteur) : un pourcentage avec aspectRatio sortait en ovale sur
  // téléphone (demande du user du 15/12/2026, « pas d'ovales »). 7 colonnes dans l'écran moins ses marges.
  const { width } = useWindowDimensions();
  const taille = Math.max(28, Math.min(40, Math.floor((width - 48) / 7) - 6));
  return (
    <View style={[s.semaine, rangee]}>
      {(etats || []).map((e) => {
        const l = libelles(e.day);
        return (
          <Rond
            key={e.day}
            label={l.court}
            a11y={`${l.long}, ${etatTexte(e.etat)}`}
            etat={e.etat}
            selected={e.day === jour}
            anime={anime}
            taille={taille}
            onPress={() => onChoisir(e.day)}
          />
        );
      })}
    </View>
  );
});

const s = creerStyles(() => ({
  semaine: { flexDirection: 'row', justifyContent: 'space-between' },
  jour: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 2 },
  jourTxt: { fontSize: 12, fontWeight: '600', color: A.muted, marginBottom: 6 },
  jourTxtOn: { color: A.ink, fontWeight: '800' },
  disque: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dSel: { backgroundColor: A.ink },
  dFait: { backgroundColor: MARCHE.accent },
  dJour: { borderWidth: 3, borderColor: MARCHE.accent },
  dPrevu: { borderWidth: 1.5, borderColor: A.green },
  pointJour: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: A.ink },
  repos: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: A.muted, opacity: 0.5 },
}));
