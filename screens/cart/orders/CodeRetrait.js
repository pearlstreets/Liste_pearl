import React from 'react';
import { Text, View } from 'react-native';
import { MARCHE } from '../../../components/ui/marche';
import { lireCodeRetrait } from '../../../services/actionsCommande';
import { useLectureReferences } from './useLectureReferences';

/**
 * Code demandé par la boutique au retrait, même présentation que « Code à donner au livreur ». Le serveur ne le rend
 * que pour une commande à retirer, payée et pas annulée ; une fois retirée, plus rien. Le mode local n'est pas lu :
 * une livraison reprogrammée en retrait a aussi son code.
 */
export default function CodeRetrait({ order, statuts, t }) {
  const lus = useLectureReferences(order, statuts, lireCodeRetrait);
  // Un même code pour plusieurs boutiques n'est montré qu'une fois.
  const codes = [...new Set(lus.map(({ donnees }) => donnees))];
  if (!codes.length) return null;
  return (
    <View style={{ marginTop: 12, marginBottom: 4, padding: 12, borderRadius: 12,
      backgroundColor: MARCHE.reussiFond, borderWidth: 1, borderColor: MARCHE.reussiContour, alignItems: 'center' }}>
      <Text style={{ fontSize: 12, color: MARCHE.terra, fontWeight: '600' }}>{t('commandeActions.codeRetrait')}</Text>
      {codes.map((code) => (
        <Text key={code} selectable style={{ fontSize: 26, letterSpacing: 6, fontWeight: '800', color: MARCHE.terra, marginTop: 4 }}>{code}</Text>
      ))}
    </View>
  );
}
