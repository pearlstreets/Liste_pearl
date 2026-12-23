// Jour de la barre « Mes repas » (design B, 24/12) : nom, date et nombre de repas prévus (couverts). Jour choisi =
// case vert fluo ; aujourd'hui non choisi = case vert pâle ; coche verte quand tous les repas du jour sont faits.
import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import { A, MAX_FONT } from '../muscu/kit';

export default memo(function JourRepas({ d, label, numero, nombre, a11y, fait, selected, today, alert, onPress }) {
  const encre = selected ? MARCHE.surAccent : A.ink;
  const doux = selected ? MARCHE.surAccent : A.muted;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress(d)}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected, checked: !!fait }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[s.jour, today && s.auj, selected && s.choisi]}
    >
      <Text style={[s.nom, { color: doux }]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {label}
      </Text>
      <Text style={[s.numero, { color: encre }]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {numero}
      </Text>
      <View style={[s.repas, !nombre && s.vide]}>
        <Ionicons
          name={fait ? 'checkmark-circle' : 'restaurant'}
          size={fait ? 14 : 11}
          color={selected ? MARCHE.surAccent : fait ? A.greenText : A.muted}
        />
        <Text style={[s.nombre, { color: encre }]} maxFontSizeMultiplier={MAX_FONT}>
          {nombre}
        </Text>
      </View>
      {alert ? <View style={s.alerte} /> : null}
    </TouchableOpacity>
  );
});

const s = creerStyles(() => ({
  jour: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 8, borderRadius: 14 },
  auj: { backgroundColor: SOMBRE ? 'rgba(215,242,92,0.18)' : '#E3F2A6' },
  choisi: { backgroundColor: MARCHE.accent },
  nom: { fontSize: 12, fontWeight: '600' },
  numero: { fontSize: 17, fontWeight: '800', marginTop: 1, fontVariant: ['tabular-nums'] },
  repas: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 16, marginTop: 4 },
  vide: { opacity: 0.45 },
  nombre: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  alerte: {
    position: 'absolute',
    top: 4,
    end: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: MARCHE.danger,
  },
}));
