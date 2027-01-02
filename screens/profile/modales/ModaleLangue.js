// Profil > Langue : choix puis Confirmer (l'app se recharge et rouvre le Profil).
// Liste des langues : components/commun/SelecteurLangue.
import React from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur } from '../../../components/ui/zonesSures';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { TAILLES } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import SelecteurLangue, { TitreLangue, estLangueCourante } from '../../../components/commun/SelecteurLangue';
import { definirOngletApresRechargement } from '../../../i18n';
import { envoyerLangueCompte, renvoyerLangueCompte } from '../../../services/langueCompte';
import { profStyles } from '../profStyles';
import EnTeteModale from './EnTeteModale';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';

// Bouton à la largeur de la liste (iPad, Mac), comme au premier lancement.
const LARGEUR_LISTE = { width: '100%', maxWidth: 440 + 2 * TAILLES.marge, alignSelf: 'center', paddingHorizontal: TAILLES.marge };

export default function ModaleLangue({ visible, onClose, onDismiss }) {
  const { t, i18n } = useTranslation();
  const [enAttente, setEnAttente] = React.useState(null);
  const courante = (i18n && i18n.language) || 'fr';

  // Choix pas encore reçu par le compte (app rechargée pendant l'envoi, hors connexion) : renvoyé sans rien montrer.
  React.useEffect(() => { renvoyerLangueCompte(); }, []);

  const fermer = React.useCallback(() => { setEnAttente(null); onClose(); }, [onClose]);
  const estChoisie = React.useCallback(
    (code) => enAttente === code || (!enAttente && estLangueCourante(courante, code, true)),
    [enAttente, courante]
  );

  // Titre, noms et bouton passent dans la langue touchée, sans encore changer celle de l'app.
  const toucher = React.useCallback(async (code) => {
    try { await i18n.loadLanguages(code); } catch {}
    setEnAttente(code);
  }, [i18n]);
  const tChoix = enAttente ? i18n.getFixedT(enAttente) : t;

  const confirmer = async () => {
    const lang = enAttente || courante;
    try {
      // Connecté : la langue du compte suit, sans attendre la réponse.
      envoyerLangueCompte(lang);
      definirOngletApresRechargement('profile');
      i18n.changeLanguage(lang);
      await AsyncStorage.setItem('APP_LANGUAGE', lang);
    } catch {}
    setEnAttente(null);
    onClose();
  };

  // Haut de la page : toucher la poignée ou glisser vers le bas ferme (comme la flèche).
  const glisser = useGlisserPourFermer(fermer);
  // Bouton Confirmer au-dessus de la barre d'accueil / barre Android, une seule fois.
  const zones = useSafeAreaInsets();

  return (
    <Modal onRequestClose={fermer} onDismiss={onDismiss} visible={visible} animationType="slide" onShow={() => setEnAttente(null)}>
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <EnTeteModale titre="" onRetour={fermer} glisser={glisser} sansFilet />
          {/* Logo à la hauteur de la flèche ; laisse passer les touchers vers elle. */}
          <View pointerEvents="none" style={{ marginTop: -TAILLES.icone }}>
            <TitreLangue titre={tChoix('choixLangue.titre')} />
          </View>
          <SelecteurLangue
            style={{ flex: 1 }}
            courante={courante}
            estChoisie={estChoisie}
            onChoisir={toucher}
            t={tChoix}
          />
          <SafeAreaView style={{ backgroundColor: THEME.bg }} edges={[]}>
            <View style={[profStyles.sheetFooter, LARGEUR_LISTE, { paddingBottom: basSur(zones, 16) }]}>
              <TouchableOpacity activeOpacity={0.85} onPress={confirmer} style={[profStyles.primaryBtn, profStyles.boutonPlein, !enAttente && profStyles.primaryBtnDisabled]}
                accessibilityRole="button" accessibilityState={{ disabled: !enAttente }}>
                <Text numberOfLines={1} style={[profStyles.primaryBtnTxt, profStyles.boutonPleinTxt, { marginLeft: 0 }]}>{tChoix('auth.continue')}</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
