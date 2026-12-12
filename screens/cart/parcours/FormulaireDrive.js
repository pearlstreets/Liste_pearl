// Drive : véhicule, plaque et place où le client attend. Mémorisés pour la
// commande suivante (PL_DERNIERE_RECEPTION).
import React from 'react';
import { View, Text, TextInput } from 'react-native';
import { THEME } from '../../../components/commun/theme';
import { MAX_PLAQUE, MAX_VEHICULE, MAX_PLACE } from '../../../lib/drive';
import { ps } from './styles';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';

export default function FormulaireDrive({ valeurs, onChange, t }) {
  const v = valeurs || {};
  const set = (k) => (txt) => onChange({ ...v, [k]: txt });
  return (
    <View style={ps.section}>
      <Text style={ps.sectionTitre}>{t('drive.vehiculeTitre')}</Text>
      <TexteEquilibre style={ps.sectionSub}>{t('drive.vehiculeAide')}</TexteEquilibre>
      <Text style={ps.label}>{t('drive.vehicule')}</Text>
      <TextInput value={v.vehicule || ''} onChangeText={set('vehicule')} maxLength={MAX_VEHICULE} autoCorrect={false}
        placeholder={t('drive.vehiculeExemple')} placeholderTextColor={THEME.faint} style={ps.champ} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={ps.label}>{t('drive.plaque')}</Text>
          <TextInput value={v.plaque || ''} onChangeText={set('plaque')} maxLength={MAX_PLAQUE} autoCapitalize="characters" autoCorrect={false}
            style={ps.champ} placeholderTextColor={THEME.faint} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={ps.label}>{t('drive.place')}</Text>
          <TextInput value={v.place || ''} onChangeText={set('place')} maxLength={MAX_PLACE} autoCorrect={false}
            placeholder={t('drive.placeFacultative')} placeholderTextColor={THEME.faint} style={ps.champ} />
        </View>
      </View>
    </View>
  );
}
