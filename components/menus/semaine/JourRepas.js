// Jour de « Mes repas », même style que les jours de Sport (muscu/JourSemaine, demande du user du 24/12) :
// capsule vert clair sur aujourd'hui seulement, rond vert fluo et couverts quand des repas sont prévus, coche quand
// ils sont tous faits, croix sur rond orange doux quand le jour est passé sans qu'ils le soient (demande du user du
// 26/12), petit point sans repas ; le nombre de repas est écrit dessous. Autre jour choisi = anneau.
import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import { A, MAX_FONT } from '../muscu/kit';

export default memo(function JourRepas({ d, label, nombre, a11y, fait, manque, selected, today, alert, onPress }) {
  const actif = selected || today;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress(d)}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected, checked: !!fait }}
      hitSlop={{ top: 6, bottom: 6 }}
      style={[s.jour, today && s.auj]}
    >
      <Text style={[s.nom, actif && s.nomActif]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {label}
      </Text>
      <View style={[s.disque, fait ? s.fait : manque ? s.manque : nombre > 0 ? s.prevu : null]}>
        {fait ? (
          <Ionicons name="checkmark" size={20} color={SOMBRE ? MARCHE.surAccent : '#FFFFFF'} />
        ) : manque ? (
          <Ionicons name="close" size={20} color={SOMBRE ? '#FFC88A' : '#7A4300'} />
        ) : nombre > 0 ? (
          <Ionicons name="restaurant" size={16} color={MARCHE.surAccent} />
        ) : (
          <View style={s.point} />
        )}
        {selected && !today ? <View pointerEvents="none" style={s.anneau} /> : null}
        {alert ? <View style={s.alerte} /> : null}
      </View>
      <Text style={[s.nombre, actif && s.nombreActif]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {nombre}
      </Text>
    </TouchableOpacity>
  );
});

const s = creerStyles(() => ({
  jour: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 2, paddingVertical: 6, borderRadius: 14 },
  auj: { backgroundColor: SOMBRE ? 'rgba(215,242,92,0.18)' : '#EEF8C4' },
  nom: { fontSize: 12, fontWeight: '600', color: A.muted, marginBottom: 6 },
  nomActif: { color: A.ink, fontWeight: '800' },
  disque: {
    width: 34,
    height: 34,
    flexShrink: 0,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prevu: { backgroundColor: MARCHE.accent },
  fait: { backgroundColor: A.green },
  manque: { backgroundColor: SOMBRE ? '#3A2A12' : '#FFEBD2' },
  point: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: A.ring },
  anneau: {
    position: 'absolute',
    top: -4,
    left: -4,
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: A.ink,
  },
  nombre: { fontSize: 13, fontWeight: '700', color: A.muted, marginTop: 6, fontVariant: ['tabular-nums'] },
  nombreActif: { color: A.ink, fontWeight: '800' },
  alerte: {
    position: 'absolute',
    top: -2,
    end: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: A.card,
    backgroundColor: MARCHE.danger,
  },
}));
