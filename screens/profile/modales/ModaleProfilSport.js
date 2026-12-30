// Profil > Mon profil sport : muscu, yoga ou les deux, femme ou homme, âge, taille et poids sur une seule page,
// sans clavier. Une seule fiche pour toute l'app : Sport, les Menus et les recettes suivent (profilSport.js).
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Animated,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { basSur } from '../../../components/ui/zonesSures';
import Modal from '../../../components/DeuxEcrans';
import { THEME } from '../../../components/commun/theme';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import { profStyles } from '../profStyles';
import { lireProfilSport, ecrireProfilSport, besoinsAffiches } from '../profilSport';
import EnTeteModale from './EnTeteModale';

const champsVous = () => require('../../../components/menus/muscu/ChampsVous');

function Contenu({ onClose, onEnregistre }) {
  const { t } = useTranslation();
  const tm = require('../../../components/menus/useT').default();
  const { ChoixActivite, ChoixSexe, Mesures, mesureSuivante, vousAffiche } = champsVous();
  const zones = useSafeAreaInsets();
  const [avant, setAvant] = React.useState(null);
  const [vous, setVous] = React.useState(null);
  const [envoi, setEnvoi] = React.useState(false);
  const vivant = React.useRef(true);
  React.useEffect(() => {
    vivant.current = true;
    lireProfilSport().then((p) => {
      if (!vivant.current) return;
      setAvant(p || {});
      setVous({
        sex: (p && p.sex) || null,
        age: p ? p.age : null,
        heightCm: p ? p.heightCm : null,
        weightKg: p ? p.weightKg : null,
        activite: (p && p.activite) || 'muscu',
      });
    });
    return () => {
      vivant.current = false;
    };
  }, []);
  if (!vous) {
    return (
      <View style={profStyles.modalCentre}>
        <ActivityIndicator color={THEME.muted} />
      </View>
    );
  }
  const poser = (x) => setVous((v) => ({ ...v, ...x }));
  const affiche = vousAffiche(vous);
  const besoins = vous.sex ? besoinsAffiches(avant.fiche, affiche) : null;
  const enregistrer = async () => {
    if (envoi) return;
    setEnvoi(true);
    const ok = await ecrireProfilSport(avant, affiche);
    if (!vivant.current) return;
    setEnvoi(false);
    if (!ok) {
      Alert.alert(t('common.erreurTitre', 'Un problème est survenu'), t('profile.sportErreur'));
      return;
    }
    if (onEnregistre) onEnregistre();
    onClose();
  };
  return (
    <>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={profStyles.modalContenu}
        showsVerticalScrollIndicator={false}
      >
        <ChoixActivite value={vous.activite} onChange={(activite) => poser({ activite })} t={tm} />
        <ChoixSexe value={vous.sex} onChange={(sex) => poser({ sex })} t={tm} />
        <Mesures
          vous={vous}
          t={tm}
          onRegler={(cle, sens) => setVous((v) => ({ ...v, [cle]: mesureSuivante(v, cle, sens) }))}
        />
        <TexteEquilibre style={profStyles.sportAide}>
          {besoins
            ? t('profile.sportBesoins', { kcal: besoins.kcal, prot: besoins.protein })
            : t('profile.sportAide')}
        </TexteEquilibre>
      </ScrollView>
      <View style={[profStyles.sportBas, { paddingBottom: 12 + basSur(zones, 0) }]}>
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={envoi}
          onPress={enregistrer}
          accessibilityRole="button"
          accessibilityState={{ disabled: envoi, busy: envoi }}
          style={[profStyles.primaryBtn, profStyles.boutonPlein]}
        >
          {envoi ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text
              numberOfLines={1}
              style={[profStyles.primaryBtnTxt, profStyles.boutonPleinTxt, { marginLeft: 0 }]}
            >
              {t('profile.save', 'Enregistrer')}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </>
  );
}

function ModaleProfilSport({ visible, onClose, onDismiss, onEnregistre }) {
  const { t } = useTranslation();
  const glisser = useGlisserPourFermer(onClose);
  return (
    <Modal onRequestClose={onClose} onDismiss={onDismiss} visible={visible} animationType="slide">
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <EnTeteModale titre={t('profile.sportProfil')} onRetour={onClose} glisser={glisser} />
          {visible ? <Contenu onClose={onClose} onEnregistre={onEnregistre} /> : null}
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}

export default React.memo(ModaleProfilSport);
