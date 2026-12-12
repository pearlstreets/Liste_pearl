// Champs d'accès au domicile : digicode, interphone, étage, commentaires.
// Joints aux instructions de la course (voir fusionnerInstructions).
import React from 'react';
import { View, Text, TextInput } from 'react-native';
import { THEME } from '../../../components/commun/theme';
import { ps } from './styles';

export default function InstructionsLivraison({ valeurs, onChange, t }) {
  const v = valeurs || {};
  const set = (k) => (txt) => onChange({ ...v, [k]: txt });
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={ps.label}>{t('commande.digicode')}</Text>
          <TextInput value={v.digicode || ''} onChangeText={set('digicode')} autoCapitalize="characters" autoCorrect={false} style={ps.champ} placeholderTextColor={THEME.faint} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={ps.label}>{t('commande.interphone')}</Text>
          <TextInput value={v.interphone || ''} onChangeText={set('interphone')} autoCorrect={false} style={ps.champ} placeholderTextColor={THEME.faint} />
        </View>
        <View style={{ width: 76 }}>
          <Text style={ps.label}>{t('commande.etage')}</Text>
          <TextInput value={v.etage || ''} onChangeText={set('etage')} keyboardType="number-pad" maxLength={3} style={ps.champ} placeholderTextColor={THEME.faint} />
        </View>
      </View>
      <Text style={ps.label}>{t('commande.commentaires')}</Text>
      <TextInput value={v.commentaire || ''} onChangeText={set('commentaire')} multiline maxLength={300}
        placeholder={t('commande.commentairesExemple')} placeholderTextColor={THEME.faint} style={[ps.champ, ps.champMulti]} />
    </View>
  );
}
