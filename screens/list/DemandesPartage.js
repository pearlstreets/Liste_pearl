import React from "react";
import { getIncomingRequests, respondRequest, getBlocks, blockUserById, unblockUser } from "../../services/sharedLists";
import { getTokens } from "../../services/api";
import Modal from '../../components/DeuxEcrans';
import { View, Text, TouchableOpacity, Alert, ScrollView, Animated } from "react-native";
import { useGlisserPourFermer, ZoneFermer } from "../../components/ui/GlisserPourFermer";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
// Styles du profil (gros module) chargés au premier affichage du contenu, pas au montage de Ma Liste.
let moduleProfStyles = null;
const profStylesChargees = () => {
  if (!moduleProfStyles) moduleProfStyles = require("../profile/profStyles");
  return moduleProfStyles.profStyles;
};
import { useTranslation } from 'react-i18next';
import { messageServeur } from '../../lib/messageServeur';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import CartePrevenirListe from './CartePrevenirListe';

// Partage de listes : demandes reçues + utilisateurs bloqués
// `chargerAuMontage: false` : l'écran appelant recharge déjà (focus, chargement global).
export function useDemandesPartage(t, { chargerAuMontage = true } = {}) {
  const { i18n } = useTranslation();
  const [shareRequests, setShareRequests] = React.useState([]);
  const [blockedUsers, setBlockedUsers] = React.useState([]);
  const [shareRequestsVisible, setShareRequestsVisible] = React.useState(false);
  const loadShareData = React.useCallback(async () => {
    try {
      const tok = await getTokens();
      if (!tok) { setShareRequests([]); setBlockedUsers([]); return; }
      const [inc, blk] = await Promise.all([getIncomingRequests(), getBlocks()]);
      if (inc && inc.status) setShareRequests(inc.data?.requests || []);
      if (blk && blk.status) setBlockedUsers(blk.data?.blocked || []);
    } catch {}
  }, []);
  React.useEffect(() => { if (chargerAuMontage) loadShareData(); }, [loadShareData, chargerAuMontage]);
  // Exécute une action de partage avec retour d'erreur (les appels API ne throwent
  // pas sur non-2xx : on vérifie res.status et on prévient l'utilisateur si échec). Rend true si faite.
  const runShareAction = async (fn) => {
    let fait = false;
    try {
      const res = await fn();
      if (res && res.status === false) {
        Alert.alert(t('listScreen.shareFailedTitle', 'Échec'), messageServeur(res.message, i18n.language, t, t('listScreen.shareActionFailed', "L'action n'a pas pu être effectuée.")));
      } else fait = !!res;
    } catch {
      Alert.alert(t('listScreen.shareFailedTitle', 'Échec'), t('auth.errorNetwork', 'Connexion au serveur impossible.'));
    }
    loadShareData();
    return fait;
  };
  return { shareRequests, setShareRequests, blockedUsers, setBlockedUsers, shareRequestsVisible, setShareRequestsVisible, loadShareData, runShareAction };
}

// Contenu « Demandes reçues » (Accepter, Refuser, Bloquer) puis « Utilisateurs
// bloqués » (Débloquer). Partagé par la fenêtre ci-dessous et la feuille de
// partage de Ma Liste. `styleTitre` : style des titres de section.
export function DemandesPartageContenu({ t, partage, styleTitre }) {
  const { shareRequests, blockedUsers, runShareAction } = partage;
  const titre = styleTitre || profStylesChargees().sectionTitle;
  const [acceptes, setAcceptes] = React.useState(0);
  const accepter = async (r) => {
    if (await runShareAction(() => respondRequest(r.request_id, 'accept'))) setAcceptes((n) => n + 1);
  };
  // Bloquer est rare et lourd : une confirmation évite un blocage par erreur.
  const confirmerBlocage = (r) => {
    if (!r.from?.id) return;
    Alert.alert(t('listScreen.blockUser', 'Bloquer cette personne'), r.from?.name || '', [
      { text: t('listScreen.cancel'), style: 'cancel' },
      { text: t('listScreen.blockUser', 'Bloquer cette personne'), style: 'destructive', onPress: () => runShareAction(() => blockUserById(r.from.id)) },
    ]);
  };
  return (
    <>
      <Text style={titre}>{t('profile.pendingRequestsTitle', 'Demandes reçues')}</Text>
      {shareRequests.length === 0 && <TexteEquilibre style={{ color:THEME.faint, marginBottom:16 }}>{t('profile.noRequests', 'Aucune demande pour le moment.')}</TexteEquilibre>}
      {shareRequests.map((r) => (
        <View key={String(r.request_id)} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth:1, borderBottomColor:THEME.border }}>
          <Ionicons name="person-circle-outline" size={34} color={THEME.brandDark} style={{ flexShrink:0 }} />
          <Text style={{ flex:1, marginHorizontal:12, fontWeight:'700', color:THEME.ink }} numberOfLines={1}>{r.from?.name || '-'}</Text>
          <TouchableOpacity onPress={() => accepter(r)} style={{ borderWidth: 1, borderColor: THEME.borderInput, backgroundColor:THEME.card, borderRadius:RAYON.bouton, paddingHorizontal:16, height:TAILLES.boutonPetit, alignItems:'center', justifyContent:'center', marginRight:8 }}>
            <Text style={{ color:THEME.ink, ...TYPO.boutonPetit }} numberOfLines={1}>{t('profile.accept', 'Accepter')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => runShareAction(() => respondRequest(r.request_id, 'reject'))} hitSlop={{top:6,bottom:6,left:6,right:6}} style={{ padding:6, marginRight:12 }}
            accessibilityRole="button" accessibilityLabel={t('listScreen.rejectRequest', 'Refuser la demande')}>
            <Ionicons name="close" size={20} color={THEME.faint} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => confirmerBlocage(r)} hitSlop={{top:6,bottom:6,left:6,right:6}} style={{ padding:6 }}
            accessibilityRole="button" accessibilityLabel={t('listScreen.blockUser', 'Bloquer cette personne')}>
            <Ionicons name="ban-outline" size={20} color={THEME.danger} />
          </TouchableOpacity>
        </View>
      ))}
      <CartePrevenirListe t={t} moment={acceptes} style={{ marginHorizontal: 0 }} />
      <Text style={[titre, { marginTop:24 }]}>{t('profile.blockedUsers', 'Utilisateurs bloqués')}</Text>
      {blockedUsers.length === 0 && <TexteEquilibre style={{ color:THEME.faint }}>{t('profile.noBlocked', 'Aucun utilisateur bloqué.')}</TexteEquilibre>}
      {blockedUsers.map((u) => (
        <View key={String(u.id)} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth:1, borderBottomColor:THEME.border }}>
          <Ionicons name="ban" size={22} color={THEME.danger} />
          <Text style={{ flex:1, marginHorizontal:12, color:THEME.ink }} numberOfLines={1}>{u.name || u.username}</Text>
          <TouchableOpacity onPress={() => runShareAction(() => unblockUser(u.username))} style={{ borderWidth:1, borderColor:THEME.borderInput, backgroundColor:THEME.card, borderRadius:RAYON.bouton, paddingHorizontal:16, height:TAILLES.boutonPetit, alignItems:'center', justifyContent:'center' }}>
            <Text style={{ color:THEME.ink, ...TYPO.boutonPetit }} numberOfLines={1}>{t('profile.unblock', 'Débloquer')}</Text>
          </TouchableOpacity>
        </View>
      ))}
    </>
  );
}

// Fenêtre « Partage de listes » (version invité et version connectée, même contenu).
export function DemandesPartageModale({ t, partage }) {
  const { shareRequestsVisible, setShareRequestsVisible } = partage;
  // Poignée en haut de la page : la toucher ou la glisser vers le bas ferme (comme la flèche).
  const glisser = useGlisserPourFermer(() => setShareRequestsVisible(false));
  // Zone sûre du fournisseur racine (une SafeAreaView dans la Modal peut lire 0 sur Android bord à bord).
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={shareRequestsVisible} animationType="slide" onRequestClose={() => setShareRequestsVisible(false)}>
      <Animated.View style={[{ flex:1, backgroundColor:THEME.bg }, glisser.style]}>
      <View style={{ flex:1, backgroundColor:THEME.bg, paddingTop:insets.top, paddingBottom:insets.bottom }}>
        <ZoneFermer glisser={glisser} label={t('common.close', 'Fermer')} style={{ minHeight:20, paddingTop:6, paddingBottom:0 }} />
        <View style={{ flexDirection:'row', alignItems:'center', paddingHorizontal:TAILLES.marge, paddingTop:8, paddingBottom:16, borderBottomWidth:1, borderBottomColor:THEME.border }}>
          <TouchableOpacity onPress={() => setShareRequestsVisible(false)} hitSlop={{top:10,bottom:10,left:10,right:10}}
            accessibilityRole="button" accessibilityLabel={t('common.back', 'Retour')}>
            <Ionicons name="arrow-back" size={24} color={THEME.ink} />
          </TouchableOpacity>
          <Text style={{ flex:1, marginLeft:12, fontSize:18, fontWeight: '700', color:THEME.ink }} numberOfLines={1}>{t('profile.listShares', 'Partage de listes')}</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding:TAILLES.marge }}>
          <DemandesPartageContenu t={t} partage={partage} />
        </ScrollView>
      </View>
      </Animated.View>
    </Modal>
  );
}
