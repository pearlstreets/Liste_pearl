// Réglages : connexion à Apple Santé (iOS) ou Health Connect (Android). Lecture seule, sur l'appareil.
// Sans le module natif (ancien binaire), la section n'apparaît pas.
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SectionTitle, PrimaryButton, GhostButton } from './ui';
import useT from './useT';
import { T } from './theme';
import {
  connecteSansDonnee,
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
  // Connecté mais rien de lu (accès refusé en silence côté iOS) : invite à vérifier les réglages.
  const [sansDonnee, setSansDonnee] = useState(false);

  useEffect(() => {
    let vivant = true;
    estConnecte()
      .then((v) => {
        if (!vivant) return;
        setConnecte(v);
        if (v) connecteSansDonnee().then((vide) => vivant && setSansDonnee(vide));
      })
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
      setSansDonnee(await connecteSansDonnee());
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
    setSansDonnee(false);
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
                "Reliez Apple Santé pour reprendre automatiquement vos pas, votre sommeil, votre poids et votre masse grasse (balance), les calories, la fréquence cardiaque au repos, les séances et la distance de votre montre, et l'eau bue. Ces données restent sur votre téléphone.",
            })
          : t('sante.hintAndroid', {
              defaultValue:
                "Reliez Health Connect pour reprendre automatiquement vos pas, votre sommeil, votre poids et votre masse grasse (balance), les calories, la fréquence cardiaque au repos, les séances et la distance de votre montre, et l'eau bue. Ces données restent sur votre téléphone.",
            })}
      </Text>
      {connecte ? (
        <View style={s.bloc}>
          <Text style={s.ok}>
            {t('sante.connecte', {
              defaultValue:
                "Connecté. Vos pas, votre sommeil, votre poids, votre masse grasse, les calories, la fréquence cardiaque au repos, les séances, la distance et l'eau se reprennent dans Aujourd'hui.",
            })}
          </Text>
          {sansDonnee ? (
            <View style={s.vide}>
              <Text style={s.hint}>
                {apple
                  ? t('sante.aucuneDonneeApple', {
                      defaultValue: 'Aucune donnée lue. Vérifiez Réglages > Santé > Pearl List.',
                    })
                  : t('sante.aucuneDonneeAndroid', {
                      defaultValue:
                        'Aucune donnée lue. Vérifiez les autorisations de Pearl List dans Health Connect.',
                    })}
              </Text>
              <GhostButton
                icon="settings-outline"
                label={t('sante.ouvrirReglages', { defaultValue: 'Ouvrir les réglages' })}
                onPress={() => Linking.openSettings().catch(() => {})}
              />
            </View>
          ) : null}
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
      {/* Marques qui écrivent gratuitement dans Apple Santé / Health Connect (texte simple, rien à toucher). */}
      <Text style={[s.hint, { marginTop: 10 }]}>
        {apple
          ? t('sante.compatibleApple', {
              defaultValue:
                'Compatible avec : Apple Watch, Withings, Garmin, Oura, Polar, Whoop, Renpho, Eufy, Xiaomi, Huawei, Strava.',
            })
          : t('sante.compatibleAndroid', {
              defaultValue:
                'Compatible avec : Samsung Galaxy Watch, Google Pixel Watch, Fitbit, Garmin, Withings, Oura, Polar, Xiaomi, Renpho, Eufy, Strava.',
            })}
      </Text>
      <Text style={s.hint}>
        {apple
          ? t('sante.partageApple', {
              defaultValue: "Activez le partage vers Apple Santé dans l'app de votre montre ou balance.",
            })
          : t('sante.partageAndroid', {
              defaultValue: "Activez le partage vers Health Connect dans l'app de votre montre ou balance.",
            })}
      </Text>
    </>
  );
}

const s = StyleSheet.create({
  bloc: { marginTop: 10 },
  vide: { marginBottom: 6 },
  hint: { fontSize: 13, color: T.muted, lineHeight: 18 },
  ok: { fontSize: 14, color: T.ink, lineHeight: 20, marginBottom: 6 },
});
