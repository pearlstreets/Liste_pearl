import React from "react";
import { useTranslation } from 'react-i18next';
import { View, Text, Linking, Alert } from "react-native";
import { LEGAL_URLS } from "../../services/config";
import { profStyles } from "./profStyles";
import RowReglage from "./RowReglage";

// Pages légales publiques (politique de confidentialité, conditions d'utilisation), visibles avec ou sans compte.
// `apres` : lignes ajoutées en bas du même groupe (Devenir livreur, compte connecté).
export default function LegalLinks({ apres = null }) {
  const { t } = useTranslation();
  const ouvrir = (url) => {
    Linking.openURL(url).catch(() => {
      Alert.alert(t('common.erreurTitre', 'Un problème est survenu'), t('profile.lienErreur', "Impossible d'ouvrir cette page. Réessayez."));
    });
  };
  return (
    <View style={profStyles.section}>
      <Text style={profStyles.guestPrefTitle}>{t('profile.legalTitle', 'Informations légales')}</Text>
      <View style={profStyles.settingsCard}>
        <RowReglage icone="shield-checkmark-outline" libelle={t('profile.privacyPolicy', 'Politique de confidentialité')}
          onPress={() => ouvrir(LEGAL_URLS.privacy)} separateur chevron="open-outline" accessibilityRole="link" />
        <RowReglage icone="document-text-outline" libelle={t('profile.termsOfUse', "Conditions d'utilisation")}
          onPress={() => ouvrir(LEGAL_URLS.terms)} separateur={!!apres} chevron="open-outline" accessibilityRole="link" />
        {apres}
      </View>
    </View>
  );
}
