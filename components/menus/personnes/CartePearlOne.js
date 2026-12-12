// Carte sobre qui propose Pearl One : suivre une 2e personne, ou retrouver la modification d'un suivi en
// lecture seule. Le bouton ouvre la page d'abonnement.
import React, { memo } from 'react';
import { Text } from 'react-native';
import useT from '../useT';
import { Carte, Titre, Bouton, C } from '../suivi/kit';
import { ouvrirAbonnement } from './usePersonnes';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

export default memo(function CartePearlOne({ titre, texte, style }) {
  const t = useT();
  return (
    <Carte style={style}>
      <Titre>{titre || t('personnes.pearlOneTitre')}</Titre>
      <TexteEquilibre style={s.texte}>{texte || t('personnes.pearlOneTexte')}</TexteEquilibre>
      <Bouton label={t('personnes.pearlOneBouton')} onPress={ouvrirAbonnement} style={s.bouton} />
    </Carte>
  );
});

const s = creerStyles(() => ({
  texte: { fontSize: 14, color: C.muted, lineHeight: 20, marginTop: 6 },
  bouton: { marginTop: 16 },
}));
