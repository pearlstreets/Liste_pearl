// Version web : liste des boutiques de retrait, sans carte.
import React from 'react';
import { View, Text } from 'react-native';
import ListeRetrait from './ListeRetrait';
import { ps } from './styles';

export default function CarteRetrait({ boutiques, t }) {
  const [choisie, setChoisie] = React.useState(null);
  return (
    <View style={ps.section}>
      <Text style={ps.sectionTitre}>{t('commande.lieuxRetrait')}</Text>
      <ListeRetrait boutiques={boutiques} choisie={choisie} onChoisir={(b) => setChoisie(b.cle)} t={t} />
    </View>
  );
}
