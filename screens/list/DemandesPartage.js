import React from "react";
import { getIncomingRequests, respondRequest, getBlocks, blockUserById, unblockUser } from "../../services/sharedLists";
import { getTokens } from "../../services/api";
import Modal from '../../components/DeuxEcrans';
import { View, Text, TouchableOpacity, Alert, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { SERIF, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { profStyles } from "../profile/profStyles";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

// Partage de listes : demandes reçues + utilisateurs bloqués
export function useDemandesPartage(t) {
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
  React.useEffect(() => { loadShareData(); }, [loadShareData]);
  // Exécute une action de partage avec retour d'erreur (les appels API ne throwent
  // pas sur non-2xx : on vérifie res.status et on prévient l'utilisateur si échec).
  const runShareAction = async (fn) => {
    try {
      const res = await fn();
      if (res && res.status === false) {
        Alert.alert(t('listScreen.shareFailedTitle', 'Échec'), (res && res.message) || t('listScreen.shareActionFailed', "L'action n'a pas pu être effectuée."));
      }
    } catch {
      Alert.alert(t('listScreen.shareFailedTitle', 'Échec'), t('auth.errorNetwork', 'Connexion au serveur impossible.'));
    }
    loadShareData();
  };
  return { shareRequests, setShareRequests, blockedUsers, setBlockedUsers, shareRequestsVisible, setShareRequestsVisible, loadShareData, runShareAction };
}

// Fenêtre « Partage de listes » (version invité et version connectée, inchangées).
export function DemandesPartageModale({ t, partage, invite }) {
  const { shareRequests, blockedUsers, shareRequestsVisible, setShareRequestsVisible, runShareAction } = partage;
  // Bloquer est rare et lourd : une confirmation évite un blocage par erreur.
  const confirmerBlocage = (r) => {
    if (!r.from?.id) return;
    Alert.alert(t('listScreen.blockUser', 'Bloquer cette personne'), r.from?.name || '', [
      { text: t('listScreen.cancel'), style: 'cancel' },
      { text: t('listScreen.blockUser', 'Bloquer cette personne'), style: 'destructive', onPress: () => runShareAction(() => blockUserById(r.from.id)) },
    ]);
  };
  if (invite) return (
        <Modal visible={shareRequestsVisible} animationType="slide" onRequestClose={() => setShareRequestsVisible(false)}>
          <SafeAreaView style={{ flex:1, backgroundColor:THEME.bg }}>
            <View style={{ flexDirection:'row', alignItems:'center', paddingHorizontal:TAILLES.marge, paddingVertical:16, borderBottomWidth:1, borderBottomColor:THEME.border }}>
              <TouchableOpacity onPress={() => setShareRequestsVisible(false)} hitSlop={{top:10,bottom:10,left:10,right:10}}>
                <Ionicons name="arrow-back" size={24} color={THEME.ink} />
              </TouchableOpacity>
              <Text style={{ flex:1, marginLeft:12, fontSize:18, fontWeight: '700', color:THEME.ink }} numberOfLines={1}>{t('profile.listShares', 'Partage de listes')}</Text>
            </View>
            <ScrollView contentContainerStyle={{ padding:TAILLES.marge }}>
              <Text style={profStyles.sectionTitle}>{t('profile.pendingRequestsTitle', 'Demandes reçues')}</Text>
              {shareRequests.length === 0 && <TexteEquilibre style={{ color:THEME.faint, marginBottom:16 }}>{t('profile.noRequests', 'Aucune demande pour le moment.')}</TexteEquilibre>}
              {shareRequests.map((r) => (
                <View key={String(r.request_id)} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth:1, borderBottomColor:THEME.border }}>
                  <Ionicons name="person-circle-outline" size={34} color={THEME.brandDark} style={{ flexShrink:0 }} />
                  <Text style={{ flex:1, marginHorizontal:12, fontWeight:'700', color:THEME.ink }} numberOfLines={1}>{r.from?.name || '-'}</Text>
                  <TouchableOpacity onPress={() => runShareAction(() => respondRequest(r.request_id, 'accept'))} style={{ borderWidth: 1, borderColor: THEME.borderInput, backgroundColor:THEME.card, borderRadius:RAYON.bouton, paddingHorizontal:16, height:TAILLES.boutonPetit, alignItems:'center', justifyContent:'center', marginRight:8 }}>
                    <Text style={{ color:THEME.ink, ...TYPO.boutonPetit }} numberOfLines={1}>{t('profile.accept', 'Accepter')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => runShareAction(() => respondRequest(r.request_id, 'reject'))} hitSlop={{top:6,bottom:6,left:6,right:6}} style={{ padding:6, marginRight:2 }}
                  accessibilityRole="button" accessibilityLabel={t('listScreen.rejectRequest', 'Refuser la demande')}>
                    <Ionicons name="close" size={20} color={THEME.faint} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => confirmerBlocage(r)} hitSlop={{top:6,bottom:6,left:6,right:6}} style={{ padding:6 }}
                  accessibilityRole="button" accessibilityLabel={t('listScreen.blockUser', 'Bloquer cette personne')}>
                    <Ionicons name="ban-outline" size={20} color={THEME.danger} />
                  </TouchableOpacity>
                </View>
              ))}
              <Text style={[profStyles.sectionTitle, { marginTop:24 }]}>{t('profile.blockedUsers', 'Utilisateurs bloqués')}</Text>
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
            </ScrollView>
          </SafeAreaView>
        </Modal>
  );
  return (
      <Modal visible={shareRequestsVisible} animationType="slide" onRequestClose={() => setShareRequestsVisible(false)}>
        <SafeAreaView style={{ flex:1, backgroundColor:THEME.bg }}>
          <View style={{ flexDirection:'row', alignItems:'center', paddingHorizontal:TAILLES.marge, paddingVertical:16, borderBottomWidth:1, borderBottomColor:THEME.border }}>
            <TouchableOpacity onPress={() => setShareRequestsVisible(false)} hitSlop={{top:10,bottom:10,left:10,right:10}}>
              <Ionicons name="arrow-back" size={24} color={THEME.ink} />
            </TouchableOpacity>
            <Text style={{ flex:1, marginLeft:12, fontSize:18, fontWeight: '700', color:THEME.ink }} numberOfLines={1}>{t('profile.listShares', 'Partage de listes')}</Text>
          </View>
          <ScrollView contentContainerStyle={{ padding:TAILLES.marge }}>
            <Text style={profStyles.sectionTitle}>{t('profile.pendingRequestsTitle', 'Demandes reçues')}</Text>
            {shareRequests.length === 0 && <TexteEquilibre style={{ color:THEME.faint, marginBottom:16 }}>{t('profile.noRequests', 'Aucune demande pour le moment.')}</TexteEquilibre>}
            {shareRequests.map((r) => (
              <View key={String(r.request_id)} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth:1, borderBottomColor:THEME.border }}>
                <Ionicons name="person-circle-outline" size={34} color={THEME.brandDark} style={{ flexShrink:0 }} />
                <Text style={{ flex:1, marginHorizontal:12, fontWeight:'700', color:THEME.ink }} numberOfLines={1}>{r.from?.name || '-'}</Text>
                <TouchableOpacity onPress={() => runShareAction(() => respondRequest(r.request_id, 'accept'))} style={{ borderWidth: 1, borderColor: THEME.borderInput, backgroundColor:THEME.card, borderRadius:RAYON.bouton, paddingHorizontal:16, height:TAILLES.boutonPetit, alignItems:'center', justifyContent:'center', marginRight:8 }}>
                  <Text style={{ color: THEME.ink, ...TYPO.boutonPetit }} numberOfLines={1}>{t('profile.accept', 'Accepter')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => runShareAction(() => respondRequest(r.request_id, 'reject'))} hitSlop={{top:6,bottom:6,left:6,right:6}} style={{ padding:6, marginRight:2 }}
                  accessibilityRole="button" accessibilityLabel={t('listScreen.rejectRequest', 'Refuser la demande')}>
                  <Ionicons name="close" size={20} color={THEME.faint} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => confirmerBlocage(r)} hitSlop={{top:6,bottom:6,left:6,right:6}} style={{ padding:6 }}
                  accessibilityRole="button" accessibilityLabel={t('listScreen.blockUser', 'Bloquer cette personne')}>
                  <Ionicons name="ban-outline" size={20} color={THEME.danger} />
                </TouchableOpacity>
              </View>
            ))}
            <Text style={[profStyles.sectionTitle, { marginTop:24 }]}>{t('profile.blockedUsers', 'Utilisateurs bloqués')}</Text>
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
          </ScrollView>
        </SafeAreaView>
      </Modal>
  );
}
