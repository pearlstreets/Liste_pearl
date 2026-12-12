// Réglages : connexion à Apple Santé (iOS) ou Health Connect (Android). Lecture seule, sur l'appareil.
// Sans le module natif (ancien binaire), la section n'apparaît pas.
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SectionTitle, PrimaryButton, GhostButton } from './ui';
import useT from './useT';
import { T } from './theme';
import {
  deconnecter,
  demanderAcces,
  estConnecte,
  moduleNatifPresent,
  sourceSante,
  synchroniser,
} from '../../services/sante';

export default function SanteSection() {
  const t = useT();
  const source = sourceSante();
  const [connecte, setConnecte] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let vivant = true;
    estConnecte()
      .then((v) => vivant && setConnecte(v))
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, []);

  const connecter = useCallback(async () => {
    setOccupe(true);
    setMessage('');
    const r = await demanderAcces();
    if (r.ok) {
      setConnecte(true);
      synchroniser({ force: true }).catch(() => {});
    } else {
      setMessage(
        r.raison === 'indisponible'
          ? t('sante.indisponible', { defaultValue: "Cette fonction n'est pas disponible sur cet appareil." })
          : t('sante.refus', {
              defaultValue:
                "L'accès n'a pas été accordé. Vous pourrez le donner à tout moment dans les réglages Santé de votre téléphone.",
            })
      );
    }
    setOccupe(false);
  }, [t]);

  const arreter = useCallback(async () => {
    await deconnecter();
    setConnecte(false);
    setMessage('');
  }, []);

  if (!moduleNatifPresent()) return null;
  const apple = source === 'apple';
  return (
    <>
      <SectionTitle title={t('sante.titre', { defaultValue: 'Santé connectée' })} />
      <Text style={s.hint}>
        {apple
          ? t('sante.hintApple', {
              defaultValue:
                'Reliez Apple Santé pour reprendre automatiquement vos pas, votre sommeil, votre poids (balance) et les calories de votre montre. Ces données restent sur votre téléphone.',
            })
          : t('sante.hintAndroid', {
              defaultValue:
                'Reliez Health Connect pour reprendre automatiquement vos pas, votre sommeil, votre poids (balance) et les calories de votre montre. Ces données restent sur votre téléphone.',
            })}
      </Text>
      {connecte ? (
        <View style={s.bloc}>
          <Text style={s.ok}>
            {t('sante.connecte', {
              defaultValue:
                "Connecté. Vos pas, votre sommeil, votre poids et les calories de votre montre se reprennent dans Aujourd'hui.",
            })}
          </Text>
          <Text style={s.hint}>
            {t('sante.retirerAcces', {
              defaultValue: "Pour retirer l'accès, ouvrez les réglages Santé de votre téléphone.",
            })}
          </Text>
          <GhostButton
            icon="close-circle-outline"
            label={t('sante.deconnecter', { defaultValue: 'Arrêter la lecture' })}
            onPress={arreter}
          />
        </View>
      ) : (
        <View style={s.bloc}>
          <PrimaryButton
            soft
            icon="heart-outline"
            loading={occupe}
            label={
              apple
                ? t('sante.connecterApple', { defaultValue: 'Connecter Apple Santé' })
                : t('sante.connecterAndroid', { defaultValue: 'Connecter Health Connect' })
            }
            onPress={connecter}
          />
          {message ? <Text style={[s.hint, { marginTop: 8 }]}>{message}</Text> : null}
        </View>
      )}
    </>
  );
}

const s = StyleSheet.create({
  bloc: { marginTop: 10 },
  hint: { fontSize: 13, color: T.muted, lineHeight: 18 },
  ok: { fontSize: 14, color: T.ink, lineHeight: 20, marginBottom: 6 },
});
