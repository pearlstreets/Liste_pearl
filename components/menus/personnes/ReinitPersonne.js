// Réglages : « Réinitialiser le suivi de <prénom> » pour une seule personne suivie (suivi, fiche Muscu,
// programme, séances), avec confirmation. « Tout réinitialiser » reste à part et efface tout.
import React, { memo, useCallback } from 'react';
import { View, Text, Alert, DeviceEventEmitter } from 'react-native';
import useT from '../useT';
import { T } from '../theme';
import { SectionTitle, GhostButton } from '../ui';
import usePersonnes, { PERSONNE_REINIT } from './usePersonnes';
import { nomPersonne } from './SelecteurPersonne';
import { reinitialiserPersonne } from '../../../lib/menus/storage';
import { lireSuivi } from '../../../lib/menus/suivi';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

export default memo(function ReinitPersonnes() {
  const t = useT();
  const p = usePersonnes();

  const demander = useCallback(
    (x) => {
      const prenom = nomPersonne(t, x);
      Alert.alert(
        t('personnes.reinitConfirmTitre', { prenom }),
        t('personnes.reinitConfirmTexte', { prenom }),
        [
          { text: t('personnes.annuler'), style: 'cancel' },
          {
            text: t('personnes.reinitOk'),
            style: 'destructive',
            onPress: async () => {
              let ok = false;
              try {
                ok = await reinitialiserPersonne(x.id);
              } catch {
                ok = false;
              }
              if (!ok) {
                Alert.alert(t('personnes.reinitErreur'));
                return;
              }
              // Les écrans de suivi et de Muscu relisent.
              try {
                await lireSuivi(x.id);
              } catch {
                // relu au prochain affichage
              }
              DeviceEventEmitter.emit(PERSONNE_REINIT, { id: x.id });
              p.recharger();
            },
          },
        ]
      );
    },
    [t, p]
  );

  if (!p.pret) return null;
  return (
    <View>
      <SectionTitle title={t('personnes.reinitTitre')} hint={t('personnes.reinitAide')} />
      {p.suivis.map((x) => (
        <View key={x.id || 'moi'} style={s.ligne}>
          <GhostButton
            danger
            icon="refresh-outline"
            label={t('personnes.reinitBouton', { prenom: nomPersonne(t, x) })}
            onPress={() => demander(x)}
          />
        </View>
      ))}
      {p.suivis.length > 1 ? <TexteEquilibre style={s.note}>{t('personnes.reinitNote')}</TexteEquilibre> : null}
    </View>
  );
});

const s = creerStyles(() => ({
  ligne: { marginTop: 12, alignItems: 'flex-start' },
  note: { fontSize: 13, color: T.muted, marginTop: 8, lineHeight: 18 },
}));
