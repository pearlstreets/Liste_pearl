import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { useTranslation } from 'react-i18next';
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAILLES } from "../../components/ui/marche";
import { basSur } from "../../components/ui/zonesSures";
import { THEME } from "../../components/commun/theme";
import SelecteurLangue, { TitreLangue } from "../../components/commun/SelecteurLangue";
import { profStyles } from "../profile/profStyles";

// Écran de choix de langue au tout premier lancement (aucune langue enregistrée),
// comme AppUser / AppPro. Affiché avant l'app ; le choix est persisté (APP_LANGUAGE)
// et l'écran ne réapparaît plus. Rien n'est enregistré avant « Continuer ».
export default function FirstLaunchLanguage({ onDone }) {
  const { i18n: i18nFL } = useTranslation();
  const [initiale] = React.useState(i18nFL.language || 'fr');
  const [selected, setSelected] = React.useState(initiale);
  const insetsFL = useSafeAreaInsets();
  // Titre, noms et bouton passent dans la langue touchée, sans encore changer celle de l'app.
  const tFL = i18nFL.getFixedT(selected);
  const toucher = React.useCallback(async (code) => {
    try { await i18nFL.loadLanguages(code); } catch (_) {}
    setSelected(code);
  }, [i18nFL]);
  const estChoisie = React.useCallback((code) => code === selected, [selected]);
  const continuer = async () => {
    try { await i18nFL.changeLanguage(selected); await AsyncStorage.setItem('APP_LANGUAGE', selected); } catch (_) {}
    onDone();
  };
  return (
    <View style={{ flex: 1, backgroundColor: THEME.bg }}>
      <View style={{ paddingTop: insetsFL.top + 20 }}>
        <TitreLangue titre={tFL('choixLangue.titre', 'Choose your language')} />
      </View>
      <SelecteurLangue style={{ flex: 1 }} courante={initiale} estChoisie={estChoisie} onChoisir={toucher} t={tFL} />
      {/* Bord à bord : le bouton reste au-dessus de la barre de navigation (3 boutons ou geste). */}
      <View style={{ width: '100%', maxWidth: 440 + 2 * TAILLES.marge, alignSelf: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 10, paddingBottom: basSur(insetsFL, 16) }}>
        <TouchableOpacity activeOpacity={0.85} onPress={continuer} style={[profStyles.primaryBtn, profStyles.boutonPlein]} accessibilityRole="button">
          <Text numberOfLines={1} style={[profStyles.primaryBtnTxt, profStyles.boutonPleinTxt, { marginLeft: 0 }]}>{tFL('auth.continue', 'Continue')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
