// Bouton « Continuer avec Pearl Streets » (page de connexion, Profil
// déconnecté) : ouvre l'app Pearl Streets, qui renvoie un code de connexion
// (services/connexionPearlStreets.js). Erreurs affichées sous le bouton.
import React from 'react';
import { View, Text, TouchableOpacity, Image, ActivityIndicator, Linking, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MARCHE, TAILLES, RAYON, TYPO } from '../ui/marche';
import { THEME } from '../commun/theme';
import {
  demarrerConnexionPearlStreets, ecouterConnexionPearlStreets, boutonMonte, echangeEnCours, STORE_PEARL_STREETS,
  connexionPearlStreetsDisponible,
} from '../../services/connexionPearlStreets';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { BoutonChoix } from './BoutonsSociaux';
import { cleMessageServeur } from '../../screens/auth/validation';

export function messageErreurPearlStreets(t, erreur) {
  switch (erreur) {
    case 'installer': return t('auth.psInstaller', "Installez l'app Pearl Streets ou connectez-vous avec votre e-mail.");
    case 'refus': return t('auth.psRefus', "Connexion refusée dans l'app Pearl Streets.");
    case 'code_invalide': return t('auth.psCodeInvalide', 'Ce lien de connexion a expiré ou a déjà servi. Réessayez.');
    case 'expire': return t('auth.psExpire', 'La demande de connexion a expiré. Réessayez.');
    case 'stockage_plein': return t(...cleMessageServeur(erreur));
    case 'timeout': return t('auth.psTimeout', 'Pearl Streets ne répond pas. Vérifiez votre connexion et réessayez.');
    default: return t('auth.psEchec', 'La connexion avec Pearl Streets a échoué. Réessayez.');
  }
}

// `blanc` : même bouton que l'e-mail, Google et Apple (page de connexion).
export default function BoutonPearlStreets({ style, blanc, autoriser }) {
  const { t } = useTranslation();
  const [erreur, setErreur] = React.useState(null);
  const [attente, setAttente] = React.useState(echangeEnCours());
  const [disponible] = React.useState(() => connexionPearlStreetsDisponible());

  React.useEffect(() => {
    const fin = boutonMonte();
    const stop = ecouterConnexionPearlStreets((r) => {
      if (r.enCours === true) { setAttente(true); setErreur(null); return; }
      if (r.enCours === false) { setAttente(false); return; }
      setErreur(r.erreur || null);
    });
    return () => { stop(); fin(); };
  }, []);

  const appuyer = async () => {
    if (autoriser && !autoriser()) return;
    setErreur(null);
    const r = await demarrerConnexionPearlStreets();
    if (r && r.erreur) setErreur(r.erreur);
  };

  const store = Platform.OS === 'android' ? STORE_PEARL_STREETS.android : STORE_PEARL_STREETS.ios;

  // Sans générateur cryptographique ou sans lancement ciblé (binaire d'avant
  // expo-crypto / expo-intent-launcher) : bouton absent, jamais de repli.
  if (!disponible) return null;

  return (
    <View style={style}>
      {blanc ? (
        <BoutonChoix
          icone={<Image source={require('../../assets/pearl-streets-p.png')} style={styles.logoBlanc} resizeMode="cover" />}
          texte={t('auth.psContinuer', 'Continuer avec Pearl Streets')}
          onPress={appuyer}
          attente={attente}
        />
      ) : (
        <TouchableOpacity
          onPress={appuyer}
          disabled={attente}
          activeOpacity={0.85}
          accessibilityRole="button"
          style={[styles.bouton, attente && styles.boutonAttente]}
        >
          {attente ? (
            <ActivityIndicator color={MARCHE.blanc} />
          ) : (
            <>
              <Image source={require('../../assets/pearl-streets-p.png')} style={styles.logo} resizeMode="cover" />
              <Text style={styles.texte} numberOfLines={1}>{t('auth.psContinuer', 'Continuer avec Pearl Streets')}</Text>
            </>
          )}
        </TouchableOpacity>
      )}
      {erreur ? (
        <View style={[styles.erreur, blanc && styles.erreurBlanc]}>
          <TexteEquilibre style={styles.erreurTxt}>{messageErreurPearlStreets(t, erreur)}</TexteEquilibre>
          {erreur === 'installer' ? (
            <TouchableOpacity onPress={() => Linking.openURL(store).catch(() => {})} activeOpacity={0.7} hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}>
              <Text style={styles.lien}>{t('auth.psTelecharger', "Télécharger l'app Pearl Streets")}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = creerStyles(() => ({
  bouton: {
    height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.noir,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
  },
  boutonAttente: { opacity: 0.8 },
  logo: { width: 26, height: 26, borderRadius: 7, marginRight: 8 },
  texte: { ...TYPO.bouton, color: MARCHE.blanc, flexShrink: 1 },
  erreur: { marginTop: 12, alignItems: 'center' },
  logoBlanc: { width: 24, height: 24, borderRadius: 7 },
  erreurBlanc: { marginTop: 0, marginBottom: 12 },
  erreurTxt: { color: THEME.danger, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  lien: { color: THEME.terra, fontWeight: '600', fontSize: 14, marginTop: 8, textAlign: 'center' },
}));
