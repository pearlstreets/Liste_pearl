// Feuille « Rédiger un avis » : 5 étoiles et texte facultatif ; modifier ou supprimer mon avis.
import React, { memo, useEffect, useState } from 'react';
import { Text, View, Alert, ScrollView } from 'react-native';
import { T, SERIF } from '../theme';
import { PrimaryButton, GhostButton, Field } from '../ui';
import { Sheet } from '../Sheets';
import { EtoilesChoix } from './Etoiles';
import { TEXTE_AVIS_MAX, texteAEnvoyer } from '../../../lib/menus/avis';
import useT from '../useT';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const MESSAGES = {
  customer_account_required: 'avis.erreurCompte',
  text_too_long: 'avis.erreurLongueur',
};

export const AvisSheet = memo(function AvisSheet({ avis }) {
  const t = useT();
  const mien = avis.resume && avis.resume.monAvis;
  const [note, setNote] = useState(0);
  const [texte, setTexte] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [rempli, setRempli] = useState(false);

  useEffect(() => {
    if (!avis.feuille) {
      setRempli(false);
      setErreur('');
      return;
    }
    // Mon avis existant (arrivé avec la relecture) : repris une fois, jamais par-dessus la saisie.
    if (!rempli && mien) {
      setNote(mien.note);
      setTexte(mien.texte);
      setRempli(true);
    }
  }, [avis.feuille, mien, rempli]);

  if (!avis.feuille) return null;

  const publier = async () => {
    if (!note) {
      setErreur(t('avis.choisirNote'));
      return;
    }
    setEnvoi(true);
    setErreur('');
    const code = await avis.publier(note, texteAEnvoyer(texte));
    setEnvoi(false);
    if (code === 'auth') return;
    if (code) setErreur(t(MESSAGES[code] || 'avis.erreur'));
    else {
      setNote(0);
      setTexte('');
    }
  };

  const supprimer = () =>
    Alert.alert(t('avis.supprimerTitre'), t('avis.supprimerTexte'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('avis.supprimer'),
        style: 'destructive',
        onPress: async () => {
          setEnvoi(true);
          const code = await avis.retirer();
          setEnvoi(false);
          if (code) setErreur(t('avis.erreur'));
          else {
            setNote(0);
            setTexte('');
          }
        },
      },
    ]);

  return (
    <Sheet onClose={avis.fermerFeuille} label={t('common.close')}>
      <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
        <TexteEquilibre style={s.titre}>{t('avis.feuilleTitre')}</TexteEquilibre>
        <TexteEquilibre style={s.sous}>{t('avis.votreNote')}</TexteEquilibre>
        <EtoilesChoix
          note={note}
          onChange={(n) => {
            setNote(n);
            setErreur('');
          }}
          label={(n) => t('avis.etoiles', { count: n })}
        />
        <Field
          value={texte}
          onChangeText={setTexte}
          placeholder={t('avis.placeholder')}
          multiline
          maxLength={TEXTE_AVIS_MAX}
          style={s.champ}
        />
        <Text style={s.compteur}>{`${texte.length}/${TEXTE_AVIS_MAX}`}</Text>
        {erreur ? <TexteEquilibre style={s.erreur}>{erreur}</TexteEquilibre> : null}
        <PrimaryButton
          label={t('avis.publier')}
          onPress={publier}
          loading={envoi}
          style={{ marginTop: 12 }}
        />
        {mien ? (
          <View style={{ alignItems: 'center', marginTop: 8 }}>
            <GhostButton
              label={t('avis.supprimer')}
              onPress={supprimer}
              icon="trash-outline"
              danger
            />
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
});

const s = creerStyles(() => ({
  titre: { fontSize: 20, fontWeight: '700', color: T.ink, textAlign: 'center' },
  sous: { fontSize: 14, color: T.muted, textAlign: 'center', marginTop: 8, marginBottom: 12 },
  champ: { minHeight: 110, maxHeight: 200, textAlignVertical: 'top', marginTop: 16 },
  compteur: { fontSize: 12, color: T.faint, textAlign: 'right', marginTop: 4 },
  erreur: { fontSize: 14, color: T.danger, marginTop: 8, textAlign: 'center' },
}));
