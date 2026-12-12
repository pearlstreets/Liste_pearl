// Carte sobre qui propose Pearl One : suivre une 2e personne, ou retrouver la modification d'un suivi en
// lecture seule. Le bouton ouvre la page d'abonnement.
import React, { memo } from 'react';
import { Text, StyleSheet } from 'react-native';
import useT from '../useT';
import { Carte, Titre, Bouton, C } from '../suivi/kit';
import { ouvrirAbonnement } from './usePersonnes';

export default memo(function CartePearlOne({ titre, texte, style }) {
  const t = useT();
  return (
    <Carte style={style}>
      <Titre>{titre || t('personnes.pearlOneTitre')}</Titre>
      <Text style={s.texte}>{texte || t('personnes.pearlOneTexte')}</Text>
      <Bouton label={t('personnes.pearlOneBouton')} onPress={ouvrirAbonnement} style={s.bouton} />
    </Carte>
  );
});

const s = StyleSheet.create({
  texte: { fontSize: 14, color: C.muted, lineHeight: 20, marginTop: 6 },
  bouton: { marginTop: 14 },
});
