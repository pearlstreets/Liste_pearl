// Profil > Devenir livreur : présentation de Pearl Delivery (deux statuts,
// plafonds par pays) et ouverture de l'app ou de sa fiche dans le store.
import React from 'react';
import { View, Text, TouchableOpacity, Alert, ScrollView, Linking, Platform, Animated } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur } from '../../../components/ui/zonesSures';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';
import { profStyles } from '../profStyles';
import EnTeteModale from './EnTeteModale';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';

const URL_APP = 'pearl-delivery://';
const URL_APP_STORE = 'https://apps.apple.com/app/pearl-delivery/id6749835609';
const URL_GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.pearlstreets.delivery';

export default function ModaleLivreur({ visible, onClose, onDismiss }) {
  const { t } = useTranslation();

  const pays = [
    { flag: '🇫🇷', name: t('countries.FR', 'France'), limit: t('profile.perYear', { amount: '3 000 €', defaultValue: '3 000 €/an' }), status: 'ok', info: t('profile.limitMicroBic', 'Micro-BIC, abattement 50%') },
    { flag: '🇧🇪', name: t('countries.BE', 'Belgique'), limit: t('profile.perYear', { amount: '7 700 €', defaultValue: '7 700 €/an' }), status: 'ok', info: t('profile.limitFixedRate', 'Taux fixe 10,7%') },
    { flag: '🇬🇧', name: t('countries.GB', 'Royaume-Uni'), limit: t('profile.perYear', { amount: '1 000 £', defaultValue: '1 000 £/an' }), status: 'ok', info: t('profile.limitTradingAllowance', 'Trading Allowance') },
    { flag: '🇩🇪', name: t('countries.DE', 'Allemagne'), limit: '-', status: 'gray', info: t('profile.limitNoFramework', 'Pas de cadre spécifique') },
    { flag: '🇮🇹', name: t('countries.IT', 'Italie'), limit: '-', status: 'gray', info: t('profile.limitNoFramework', 'Pas de cadre spécifique') },
    { flag: '🇪🇸', name: t('countries.ES', 'Espagne'), limit: '-', status: 'blocked', info: t('profile.limitEmployeeRequired', 'Statut salarié obligatoire') },
    { flag: '🇨🇭', name: t('countries.CH', 'Suisse'), limit: '-', status: 'blocked', info: t('profile.limitEmployeeSince2023', 'Statut salarié depuis 2023') },
    { flag: '🇳🇱', name: t('countries.NL', 'Pays-Bas'), limit: '-', status: 'strict', info: t('profile.limitRequalification', 'Risque de requalification') },
    { flag: '🇵🇹', name: t('countries.PT', 'Portugal'), limit: '-', status: 'gray', info: t('profile.limitNoFramework', 'Pas de cadre spécifique') },
  ];

  const ouvrirApp = async () => {
    try {
      const canOpen = await Linking.canOpenURL(URL_APP);
      if (canOpen) {
        onClose();
        Linking.openURL(URL_APP).catch(() => {});
      } else {
        throw new Error('not installed');
      }
    } catch (e) {
      // App absente : fiche du store.
      Alert.alert(
        'Pearl Delivery',
        t('profile.downloadDeliveryApp') || "L'app Pearl Delivery n'est pas installée. Téléchargez-la pour devenir livreur.",
        [
          { text: t('profile.cancel', 'Annuler'), style: 'cancel' },
          { text: 'App Store', onPress: () => { Linking.openURL(URL_APP_STORE).catch(() => {}); } },
          Platform.OS === 'android' ? { text: 'Google Play', onPress: () => { Linking.openURL(URL_GOOGLE_PLAY).catch(() => {}); } } : null,
        ].filter(Boolean)
      );
    }
  };

  // Haut de la page : toucher la poignée ou glisser vers le bas ferme (comme la flèche).
  const glisser = useGlisserPourFermer(onClose);
  // Bouton du bas au-dessus de la barre d'accueil / barre Android (zones lues dans la Modal).
  const zones = useSafeAreaInsets();

  return (
    <Modal onRequestClose={onClose} onDismiss={onDismiss} visible={visible} animationType="slide">
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <EnTeteModale titre={t('profile.becomeDriver', 'Devenir livreur')} onRetour={onClose} glisser={glisser} />
          <ScrollView contentContainerStyle={[profStyles.modalContenuLong, { paddingBottom: 40 + basSur(zones, 0) }]} showsVerticalScrollIndicator={false}>
            <View style={profStyles.driverHero}>
              <View style={profStyles.driverHeroIcon}>
                <Ionicons name="bicycle" size={36} color={MARCHE.ink} />
              </View>
              <Text style={profStyles.driverHeroTitle}>Pearl Delivery</Text>
              <TexteEquilibre style={profStyles.driverHeroSub}>
                {t('profile.driverInfoDesc', 'Gagnez un complément de revenu en livrant des commandes dans votre ville.')}
              </TexteEquilibre>
            </View>

            <View style={profStyles.sectionHeadRow}>
              <Text numberOfLines={1} style={profStyles.sectionTitle}>{t('profile.driverTypes', 'Deux façons de livrer')}</Text>
            </View>

            <View style={profStyles.driverTypeCard}>
              <View style={profStyles.driverTypeHead}>
                <View style={profStyles.driverTypeIcon}>
                  <Ionicons name="bicycle" size={19} color={THEME.brand} />
                </View>
                <Text style={profStyles.driverTypeTitle}>{t('profile.driverParticulier', 'Livreur Particulier')}</Text>
              </View>
              <TexteEquilibre style={profStyles.driverTypeTxt}>
                {t('profile.driverParticulierInfo', 'Aucun statut professionnel requis. Livrez quand vous voulez en complément de revenu, dans la limite du plafond annuel de votre pays.')}
              </TexteEquilibre>
            </View>

            <View style={[profStyles.driverTypeCard, { marginBottom: 16 }]}>
              <View style={profStyles.driverTypeHead}>
                <View style={profStyles.driverTypeIcon}>
                  <Ionicons name="storefront" size={19} color={THEME.brand} />
                </View>
                <Text style={profStyles.driverTypeTitle}>{t('profile.driverPro', 'Livreur Pro')}</Text>
              </View>
              <TexteEquilibre style={profStyles.driverTypeTxt}>
                {t('profile.driverProInfo', 'Vous avez un statut professionnel (auto-entrepreneur, société). Pas de limite de revenus. Documents requis : carte d\'identité, IBAN, Kbis.')}
              </TexteEquilibre>
            </View>

            <View style={profStyles.sectionHeadRow}>
              <Text numberOfLines={1} style={profStyles.sectionTitle}>{t('profile.driverLimits', 'Plafonds par pays (particuliers)')}</Text>
            </View>

            {pays.map((c) => {
              const limitColor = c.status === 'ok' ? THEME.brand : c.status === 'blocked' ? THEME.danger : THEME.warn;
              return (
                <View key={c.flag} style={profStyles.limitRow}>
                  <Text style={profStyles.limitFlag}>{c.flag}</Text>
                  <View style={profStyles.limitCorps}>
                    <Text style={profStyles.limitName}>{c.name}</Text>
                    <Text style={profStyles.limitInfo}>{c.info}</Text>
                  </View>
                  <View style={profStyles.limitDroite}>
                    <Text style={[profStyles.limitValue, { color: limitColor }]}>{c.limit}</Text>
                    <Ionicons name={c.status === 'ok' ? 'checkmark-circle' : c.status === 'blocked' ? 'close-circle' : 'alert-circle'} size={14} color={limitColor} style={profStyles.limitIcone} />
                  </View>
                </View>
              );
            })}

            <View style={profStyles.livreurCta}>
              <TouchableOpacity activeOpacity={0.85} onPress={ouvrirApp} style={[profStyles.primaryBtn, profStyles.boutonPlein]} accessibilityRole="button">
                <Ionicons name="bicycle" size={18} color={MARCHE.blanc} />
                <Text numberOfLines={1} style={[profStyles.primaryBtnTxt, profStyles.boutonPleinTxt]}>{t('profile.openDeliveryApp') || "Ouvrir l'app Pearl Delivery"}</Text>
              </TouchableOpacity>
              <TexteEquilibre style={profStyles.legalNote}>
                {t('profile.driverLegalNote') || "L'inscription se fait directement dans l'app Pearl Delivery. Vous pouvez choisir entre livreur particulier ou professionnel."}
              </TexteEquilibre>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
