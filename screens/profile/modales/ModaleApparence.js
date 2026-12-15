// Profil > Apparence : Automatique, Clair ou Sombre, appliqué en un toucher
// (la fenêtre se ferme et l'app se redessine au même endroit, sans recharger). Sous les choix : Vibrations.
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Animated, Switch } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur } from '../../../components/ui/zonesSures';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { PREFERENCE_APPARENCE, PREFERENCES_APPARENCE, changerApparence } from '../../../components/ui/apparence';
import { profStyles } from '../profStyles';
import EnTeteModale from './EnTeteModale';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';
import { vibrationsActives, definirVibrations, surVibrations, selection as vibrerSelection } from '../../../lib/natif/haptique';
import { sonsActifs, definirSons, surSons } from '../../../lib/natif/sons';

// Libellé et icône de chaque choix.
export const LIBELLE_APPARENCE = { auto: 'profile.apparenceAuto', clair: 'profile.apparenceClair', sombre: 'profile.apparenceSombre' };
export const ICONE_APPARENCE = { auto: 'phone-portrait-outline', clair: 'sunny-outline', sombre: 'moon-outline' };

export default function ModaleApparence({ visible, onClose, onDismiss }) {
  const { t } = useTranslation();
  // Haut de la page : toucher la poignée ou glisser vers le bas ferme (comme la flèche).
  const glisser = useGlisserPourFermer(onClose);
  // Bas de liste au-dessus de la barre d'accueil / barre Android (zones lues dans la Modal).
  const zones = useSafeAreaInsets();
  // Vibrations : activé par défaut, mémorisé (lib/natif/haptique.js).
  const [vibrations, setVibrations] = React.useState(vibrationsActives());
  React.useEffect(() => surVibrations(setVibrations), []);
  const changerVibrations = (v) => {
    definirVibrations(v);
    if (v) vibrerSelection();
  };
  // Sons : bruitages de l'app, activé par défaut, mémorisé (lib/natif/sons.js). L'alarme de fin de minuteur
  // sonne même coupé ; la voix et la musique de la séance gardent leurs propres boutons (Muscu).
  const [sons, setSons] = React.useState(sonsActifs());
  React.useEffect(() => { setSons(sonsActifs()); return surSons(setSons); }, []);
  const changerSons = (v) => definirSons(v);

  return (
    <Modal onRequestClose={onClose} onDismiss={onDismiss} visible={visible} animationType="slide">
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <EnTeteModale titre={t('profile.apparence')} onRetour={onClose} glisser={glisser} />
          <ScrollView contentContainerStyle={[profStyles.modalContenu, { paddingBottom: 24 + basSur(zones, 0) }]} showsVerticalScrollIndicator={false}>
            {PREFERENCES_APPARENCE.map((pref) => {
              const isSelected = PREFERENCE_APPARENCE === pref;
              return (
                <TouchableOpacity key={pref} activeOpacity={0.8}
                  accessibilityRole="radio" accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    onClose();
                    if (!isSelected) { try { Promise.resolve(changerApparence(pref)).catch(() => {}); } catch {} }
                  }} style={[profStyles.pickerRow, isSelected && profStyles.pickerRowOn]}>
                  <View style={[profStyles.settingIcon, profStyles.pickerIcone]}>
                    <Ionicons name={ICONE_APPARENCE[pref]} size={19} color={MARCHE.ink} />
                  </View>
                  <View style={profStyles.pickerCorps}>
                    <Text style={[profStyles.pickerName, isSelected && profStyles.pickerNameOn]} numberOfLines={1}>{t(LIBELLE_APPARENCE[pref])}</Text>
                    {pref === 'auto' ? <Text style={profStyles.pickerSub} numberOfLines={1}>{t('profile.apparenceAutoSub')}</Text> : null}
                  </View>
                  {isSelected && <Ionicons name="checkmark-circle" size={22} color={THEME.terra} />}
                </TouchableOpacity>
              );
            })}
            {/* Vibrations : retour haptique sur les gestes (coche, panier, commande, série, repas). */}
            <TouchableOpacity activeOpacity={0.8} onPress={() => changerVibrations(!vibrations)}
              accessibilityRole="switch" accessibilityState={{ checked: vibrations }} accessibilityLabel={t('profile.vibrations')}
              style={[profStyles.pickerRow, { marginTop: 16 }]}>
              <View style={[profStyles.settingIcon, profStyles.pickerIcone]}>
                <Ionicons name="pulse-outline" size={19} color={MARCHE.ink} />
              </View>
              <View style={profStyles.pickerCorps}>
                <Text style={profStyles.pickerName} numberOfLines={1}>{t('profile.vibrations')}</Text>
                <TexteEquilibre style={profStyles.pickerSub}>{t('profile.vibrationsSub')}</TexteEquilibre>
              </View>
              <Switch
                value={vibrations}
                onValueChange={changerVibrations}
                trackColor={{ true: THEME.terra, false: THEME.borderInput }}
                thumbColor="#fff"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            </TouchableOpacity>
            {/* Sons : bruitages (cuisine, séance, courses) ; l'alarme de fin de minuteur sonne toujours. */}
            <TouchableOpacity activeOpacity={0.8} onPress={() => changerSons(!sons)}
              accessibilityRole="switch" accessibilityState={{ checked: sons }} accessibilityLabel={t('profile.sons')}
              style={profStyles.pickerRow}>
              <View style={[profStyles.settingIcon, profStyles.pickerIcone]}>
                <Ionicons name="volume-high-outline" size={19} color={MARCHE.ink} />
              </View>
              <View style={profStyles.pickerCorps}>
                <Text style={profStyles.pickerName} numberOfLines={1}>{t('profile.sons')}</Text>
                <TexteEquilibre style={profStyles.pickerSub}>{t('profile.sonsSub')}</TexteEquilibre>
              </View>
              <Switch
                value={sons}
                onValueChange={changerSons}
                trackColor={{ true: THEME.terra, false: THEME.borderInput }}
                thumbColor="#fff"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
