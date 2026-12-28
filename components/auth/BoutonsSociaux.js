// Boutons de la page de connexion, tous pareils (comme l'app client) : fond blanc,
// icône à gauche, texte au milieu. Google et Apple : un geste, compte créé s'il n'existe pas.
// Absents quand le binaire n'a pas les modules (services/connexionSociale.js).
import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { TAILLES, RAYON, TYPO } from '../ui/marche';
import { THEME } from '../commun/theme';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { appleDisponible, googleDisponible, connecterAvec } from '../../services/connexionSociale';
import { cleMessageServeur } from '../../screens/auth/validation';

export const sociauxDisponibles = () => ({ apple: appleDisponible(), google: googleDisponible() });

export function BoutonChoix({ icone, texte, onPress, attente, disabled }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!!(attente || disabled)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={texte}
      style={[styles.bouton, disabled && !attente && styles.attente]}
    >
      <View style={styles.icone}>{icone}</View>
      {attente ? <ActivityIndicator color={THEME.ink} /> : <Text style={styles.texte} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{texte}</Text>}
    </TouchableOpacity>
  );
}

// `autoriser` : rend faux tant que les conditions ne sont pas acceptées.
export default function BoutonsSociaux({ disponibles, autoriser, onConnecte }) {
  const { t, i18n } = useTranslation();
  const [enCours, setEnCours] = React.useState(null);
  const [erreur, setErreur] = React.useState('');

  const appuyer = async (fournisseur) => {
    if (enCours || (autoriser && !autoriser())) return;
    setErreur('');
    setEnCours(fournisseur);
    try {
      const r = await connecterAvec(fournisseur, { langue: i18n.language });
      if (r.success) { onConnecte(r); return; }
      if (!r.annule) {
        setErreur(r.accountStatus === 'suspended' ? t('auth.errorAccountSuspended', 'Ce compte est suspendu.')
          : r.accountStatus === 'banned' ? t('auth.errorAccountBanned', 'Ce compte est banni.')
          : r.message === 'stockage_plein' ? t(...cleMessageServeur(r.message))
          : t('auth.socialEchec', 'La connexion a échoué. Réessayez ou utilisez votre e-mail.'));
      }
    } catch {
      setErreur(t('auth.socialEchec', 'La connexion a échoué. Réessayez ou utilisez votre e-mail.'));
    } finally {
      setEnCours(null);
    }
  };

  if (!disponibles.apple && !disponibles.google) return null;

  const bouton = (fournisseur, icone, texte) => (
    <BoutonChoix icone={icone} texte={texte} onPress={() => appuyer(fournisseur)} attente={enCours === fournisseur} disabled={!!enCours} />
  );

  return (
    <>
      {disponibles.google ? bouton('google', <Image source={require('../../assets/google-g.png')} style={styles.google} />, t('auth.googleContinuer', 'Continuer avec Google')) : null}
      {disponibles.apple ? bouton('apple', <Ionicons name="logo-apple" size={22} color={THEME.ink} />, t('auth.appleContinuer', 'Continuer avec Apple')) : null}
      {erreur ? <TexteEquilibre style={styles.erreur}>{erreur}</TexteEquilibre> : null}
    </>
  );
}

const styles = creerStyles(() => ({
  bouton: {
    height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border,
    marginBottom: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 50,
  },
  attente: { opacity: 0.6 },
  icone: { position: 'absolute', start: 16, top: 0, bottom: 0, width: 24, alignItems: 'center', justifyContent: 'center' },
  google: { width: 20, height: 20 },
  texte: { ...TYPO.bouton, fontSize: 15, color: THEME.ink, textAlign: 'center' },
  erreur: { color: THEME.danger, fontSize: 13, fontWeight: '600', textAlign: 'center', marginBottom: 12 },
}));
