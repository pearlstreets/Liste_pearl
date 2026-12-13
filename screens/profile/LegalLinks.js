import React from "react";
import { useTranslation } from 'react-i18next';
import { View, Text, Linking, Alert } from "react-native";
import { LEGAL_URLS } from "../../services/config";
import { profStyles } from "./profStyles";
import RowReglage from "./RowReglage";

// Pages légales publiques (politique de confidentialité, conditions d'utilisation), visibles avec ou sans compte.
// `avant` : lignes posées en haut du même groupe (Devenir livreur, compte connecté),
// `titre` : titre du groupe (« Plus » quand il contient autre chose que le légal).
export default function LegalLinks({ avant = null, titre }) {
  const { t } = useTranslation();
  const ouvrir = (url) => {
    Linking.openURL(url).catch(() => {
      Alert.alert(t('common.erreurTitre', 'Un problème est survenu'), t('profile.lienErreur', "Impossible d'ouvrir cette page. Réessayez."));
    });
  };
  return (
    <View style={profStyles.section}>
      <Text style={profStyles.guestPrefTitle}>{titre || t('profile.legalTitle', 'Informations légales')}</Text>
      <View style={profStyles.settingsCard}>
        {avant}
        <RowReglage icone="shield-checkmark-outline" libelle={t('profile.privacyPolicy', 'Politique de confidentialité')}
          onPress={() => ouvrir(LEGAL_URLS.privacy)} separateur chevron="open-outline" accessibilityRole="link" />
        <RowReglage icone="document-text-outline" libelle={t('profile.termsOfUse', "Conditions d'utilisation")}
          onPress={() => ouvrir(LEGAL_URLS.terms)} chevron="open-outline" accessibilityRole="link" />
      </View>
    </View>
  );
}
