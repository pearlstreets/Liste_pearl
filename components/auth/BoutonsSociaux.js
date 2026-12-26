// Boutons « Continuer avec Google » et « Continuer avec Apple » (connexion et
// inscription, comme l'app client) : un seul geste, compte créé s'il n'existe pas.
// Absents quand le binaire n'a pas les modules (services/connexionSociale.js).
import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { MARCHE, TAILLES, RAYON, TYPO } from '../ui/marche';
import { THEME } from '../commun/theme';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { LEGAL_URLS } from '../../services/config';
import { appleDisponible, googleDisponible, connecterAvec } from '../../services/connexionSociale';

export const sociauxDisponibles = () => ({ apple: appleDisponible(), google: googleDisponible() });

const ouvrir = (url) => { Linking.openURL(url).catch(() => {}); };

export default function BoutonsSociaux({ disponibles, onConnecte, style }) {
  const { t, i18n } = useTranslation();
  const [enCours, setEnCours] = React.useState(null);
  const [erreur, setErreur] = React.useState('');

  const appuyer = async (fournisseur) => {
    if (enCours) return;
    setErreur('');
    setEnCours(fournisseur);
    try {
      const r = await connecterAvec(fournisseur, { langue: i18n.language });
      if (r.success) { onConnecte(r); return; }
      if (!r.annule) {
        setErreur(r.accountStatus === 'suspended' ? t('auth.errorAccountSuspended', 'Ce compte est suspendu.')
          : r.accountStatus === 'banned' ? t('auth.errorAccountBanned', 'Ce compte est banni.')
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
    <TouchableOpacity
      onPress={() => appuyer(fournisseur)}
      disabled={!!enCours}
      activeOpacity={0.85}
      accessibilityRole="button"
      style={[styles.bouton, enCours && styles.attente]}
    >
      {enCours === fournisseur ? <ActivityIndicator color={MARCHE.surAccent} /> : (
        <>
          <Ionicons name={icone} size={20} color={MARCHE.surAccent} style={styles.icone} />
          <Text style={styles.texte} numberOfLines={1}>{texte}</Text>
        </>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={style}>
      {disponibles.google ? bouton('google', 'logo-google', t('auth.googleContinuer', 'Continuer avec Google')) : null}
      {disponibles.apple ? bouton('apple', 'logo-apple', t('auth.appleContinuer', 'Continuer avec Apple')) : null}
      {erreur ? <TexteEquilibre style={styles.erreur}>{erreur}</TexteEquilibre> : null}
      <Text style={styles.accord}>
        {t('auth.socialAccordDebut', 'En continuant, vous acceptez les ')}
        <Text accessibilityRole="link" style={styles.lien} onPress={() => ouvrir(LEGAL_URLS.terms)}>{t('auth.cguLienConditions', "Conditions d'utilisation")}</Text>
        {t('auth.cguEt', ' et la ')}
        <Text accessibilityRole="link" style={styles.lien} onPress={() => ouvrir(LEGAL_URLS.privacy)}>{t('auth.cguLienConfidentialite', 'Politique de confidentialité')}</Text>
      </Text>
    </View>
  );
}

const styles = creerStyles(() => ({
  bouton: {
    height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.accent, marginBottom: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
  },
  attente: { opacity: 0.6 },
  icone: { marginRight: 8 },
  texte: { ...TYPO.bouton, color: MARCHE.surAccent, flexShrink: 1 },
  erreur: { color: THEME.danger, fontSize: 13, fontWeight: '600', textAlign: 'center', marginBottom: 12 },
  accord: { color: THEME.muted, fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: 24 },
  lien: { color: THEME.terraDark, fontWeight: '600' },
}));
