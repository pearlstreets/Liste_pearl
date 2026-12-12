import React from "react";
import Modal from '../../components/DeuxEcrans';
import { View, Text, TextInput, TouchableOpacity, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView, Image, ActivityIndicator, Linking, DeviceEventEmitter } from "react-native";
import { revokeShare, getGrantedShares } from "../../services/sharedLists";
import { MARCHE, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

// Qui a accès à ma liste (et profil d'une personne), puis « Partager ma liste ».
export default function FeuillePartage({ t, grantedOpen, setGrantedOpen, profilPartage, setProfilPartage, granted, setGranted, ouvrirProfilPartage, ouvrirPartage,
  shareModalOpen, setShareModalOpen, shareInputRef, isLoggedIn, shareInputKey, shareInput, onShareInputChange, submitShareRequest, shareSuggestions, pickShareUser, shareBusy }) {
  return (
    <>
      {/* Qui a accès à MA liste */}
      <Modal visible={grantedOpen} transparent animationType="fade" onRequestClose={() => { if (profilPartage) setProfilPartage(null); else setGrantedOpen(false); }} onDismiss={() => setProfilPartage(null)}>
        <View style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => { setProfilPartage(null); setGrantedOpen(false); }} />
          {profilPartage ? (() => {
            const pu = profilPartage.user || {};
            const nom = pu.display_name || pu.name || pu.username;
            return (
              <View style={[lstyles.modalBox, { alignItems:'center' }]}>
                <View style={{ alignSelf:'stretch', flexDirection:'row', alignItems:'center', marginBottom:6 }}>
                  <TouchableOpacity onPress={() => setProfilPartage(null)} activeOpacity={0.7}
                    hitSlop={{ top:10, bottom:10, left:10, right:10 }}
                    style={{ width:TAILLES.icone, height:TAILLES.icone, borderRadius:TAILLES.icone / 2, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, alignItems:'center', justifyContent:'center' }}>
                    <Ionicons name="chevron-back" size={18} color={THEME.muted} />
                  </TouchableOpacity>
                  <View style={{ flex:1 }} />
                  <TouchableOpacity onPress={() => { setProfilPartage(null); setGrantedOpen(false); }} activeOpacity={0.7}
                    hitSlop={{ top:10, bottom:10, left:10, right:10 }}
                    style={{ width:TAILLES.icone, height:TAILLES.icone, borderRadius:TAILLES.icone / 2, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, alignItems:'center', justifyContent:'center' }}>
                    <Ionicons name="close" size={18} color={THEME.muted} />
                  </TouchableOpacity>
                </View>
                {pu.profileImage
                  ? <Image source={{ uri: pu.profileImage }} style={{ width:84, height:84, borderRadius:42, backgroundColor:THEME.subtle }} />
                  : <View style={{ width:84, height:84, borderRadius:42, alignItems:'center', justifyContent:'center', backgroundColor:THEME.brandSoft }}>
                      <Ionicons name="person" size={38} color={THEME.brandDark} />
                    </View>}
                <Text style={{ fontSize:18, fontWeight:'800', color:THEME.ink, marginTop:12 }} numberOfLines={1}>{nom}</Text>
                <Text style={{ fontSize: 13, color:THEME.faint, marginTop:2 }} numberOfLines={1}>@{pu.username}</Text>
                {profilPartage.loading ? (
                  <ActivityIndicator style={{ marginTop:16 }} color={THEME.brand} />
                ) : (
                  <>
                    {(pu.followers_count != null || pu.following_count != null) && (
                      <View style={{ flexDirection:'row', marginTop:16 }}>
                        <View style={{ alignItems:'center', marginHorizontal:18 }}>
                          <Text style={{ fontSize:16, fontWeight:'800', color:THEME.ink }}>{pu.followers_count ?? 0}</Text>
                          <Text style={{ fontSize: 13, color:THEME.faint }}>{t('listScreen.profileFollowers', 'Abonnés')}</Text>
                        </View>
                        <View style={{ alignItems:'center', marginHorizontal:18 }}>
                          <Text style={{ fontSize:16, fontWeight:'800', color:THEME.ink }}>{pu.following_count ?? 0}</Text>
                          <Text style={{ fontSize: 13, color:THEME.faint }}>{t('listScreen.profileFollowing', 'Abonnements')}</Text>
                        </View>
                      </View>
                    )}
                    {!!(pu.bio && String(pu.bio).trim()) && (
                      <TexteEquilibre style={{ fontSize: 13, color:THEME.muted, textAlign:'center', marginTop:12 }} numberOfLines={4}>{String(pu.bio).trim()}</TexteEquilibre>
                    )}
                  </>
                )}
                <TouchableOpacity
                  onPress={() => Linking.openURL(`https://pearlstreets.com/user-profile/share-profile-link?userName=${encodeURIComponent(pu.username || '')}`).catch(() => {})}
                  activeOpacity={0.8}
                  style={{ alignSelf:'stretch', marginTop:24, height:TAILLES.bouton, borderRadius:RAYON.bouton, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.borderInput, alignItems:'center', justifyContent:'center' }}>
                  <Text style={{ color:THEME.ink, ...TYPO.bouton }} numberOfLines={1}>{t('listScreen.profileOpenFull', 'Voir le profil sur Pearl Streets')}</Text>
                </TouchableOpacity>
              </View>
            );
          })() : (
          <View style={lstyles.modalBox}>
            <View style={{ flexDirection:'row', alignItems:'center', marginBottom:12 }}>
              <TexteEquilibre style={[lstyles.modalTitle, { flex:1, marginBottom:0 }]}>{t('listScreen.grantedTitle', 'Qui a accès à ma liste')}</TexteEquilibre>
              <TouchableOpacity onPress={() => setGrantedOpen(false)} activeOpacity={0.7}
                hitSlop={{ top:10, bottom:10, left:10, right:10 }}
                style={{ width:TAILLES.icone, height:TAILLES.icone, borderRadius:TAILLES.icone / 2, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, alignItems:'center', justifyContent:'center', marginLeft:8 }}>
                <Ionicons name="close" size={18} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {granted.accepted.length === 0 && granted.pending.length === 0 && (
                <TexteEquilibre style={{ color:THEME.faint, paddingVertical:12 }}>{t('listScreen.grantedNobody', 'Personne pour le moment.')}</TexteEquilibre>
              )}
              {granted.accepted.map((g) => (
                <View key={`a-${g.share_id}`} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth:1, borderBottomColor:THEME.border }}>
                  <TouchableOpacity onPress={() => ouvrirProfilPartage(g.user)} activeOpacity={0.7} style={{ flex:1, flexDirection:'row', alignItems:'center' }}>
                  {g.user?.profileImage
                    ? <Image source={{ uri: g.user.profileImage }} style={lstyles.suggestAvatar} />
                    : <View style={[lstyles.suggestAvatar, { alignItems:'center', justifyContent:'center', backgroundColor:THEME.brandSoft }]}>
                        <Ionicons name="person" size={16} color={THEME.brandDark} />
                      </View>}
                  <View style={{ flex:1, marginLeft:12 }}>
                    <Text style={{ fontSize:14, fontWeight:'700', color:THEME.ink }} numberOfLines={1}>{g.user?.name || g.user?.username}</Text>
                    <Text style={{ fontSize: 13, color:THEME.faint }} numberOfLines={1}>@{g.user?.username}</Text>
                  </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      try { await revokeShare(g.user?.username); } catch {}
                      try {
                        const r = await getGrantedShares();
                        if (r && r.status && r.data) setGranted({ accepted: r.data.accepted || [], pending: r.data.pending || [], count: r.data.count || 0 });
                      } catch {}
                    }}
                    activeOpacity={0.7} style={{ paddingHorizontal:8, paddingVertical:6 }}>
                    <Text style={{ color:THEME.danger, ...TYPO.boutonPetit }} numberOfLines={1}>{t('listScreen.revoke', 'Retirer')}</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {granted.pending.length > 0 && (
                <Text style={{ fontSize:12, fontWeight:'700', color:THEME.terraDark, textTransform:'uppercase', letterSpacing:1, marginTop:12, marginBottom:2 }}>
                  {t('listScreen.grantedPending', 'En attente de réponse')}
                </Text>
              )}
              {granted.pending.map((g) => (
                <View key={`p-${g.share_id}`} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12 }}>
                  <TouchableOpacity onPress={() => ouvrirProfilPartage(g.user)} activeOpacity={0.7} style={{ flex:1, flexDirection:'row', alignItems:'center' }}>
                  <Ionicons name="time-outline" size={18} color={THEME.faint} />
                  <Text style={{ flex:1, marginLeft:12, fontSize:14, color:THEME.muted }} numberOfLines={1}>@{g.user?.username}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      try { await revokeShare(g.user?.username); } catch {}
                      try {
                        const r = await getGrantedShares();
                        if (r && r.status && r.data) setGranted({ accepted: r.data.accepted || [], pending: r.data.pending || [], count: r.data.count || 0 });
                      } catch {}
                    }}
                    activeOpacity={0.7} style={{ paddingHorizontal:8, paddingVertical:6 }}>
                    <Text style={{ color:THEME.danger, ...TYPO.boutonPetit }} numberOfLines={1}>{t('listScreen.revoke', 'Retirer')}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={() => { setGrantedOpen(false); setTimeout(ouvrirPartage, 350); }}
              activeOpacity={0.8}
              style={{ flexDirection:'row', alignItems:'center', justifyContent:'center', marginTop:12, height:TAILLES.bouton, borderRadius:RAYON.bouton, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.borderInput }}>
              <Ionicons name="person-add-outline" size={18} color={THEME.ink} />
              <Text style={{ color:THEME.ink, ...TYPO.bouton, marginLeft:8 }} numberOfLines={1}>{t('listScreen.grantedAdd', 'Ajouter une personne')}</Text>
            </TouchableOpacity>
          </View>
          )}
        </View>
      </Modal>
      {/* Partager ma liste */}
      <Modal visible={shareModalOpen} transparent animationType="fade" onRequestClose={() => setShareModalOpen(false)}
        onShow={() => setTimeout(() => shareInputRef.current?.focus(), 80)}>
        <KeyboardAvoidingView behavior="padding" style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShareModalOpen(false)} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.shareTitle', 'Partager ma liste')}</TexteEquilibre>
            <TexteEquilibre style={{ color:THEME.faint, marginBottom:12 }}>{t('listScreen.shareHint', 'Email ou pseudo de la personne. Elle recevra une demande à accepter.')}</TexteEquilibre>
            {!isLoggedIn && (
              <TouchableOpacity activeOpacity={0.8} accessibilityRole="button"
                onPress={() => { setShareModalOpen(false); setTimeout(() => DeviceEventEmitter.emit('OPEN_AUTH'), 350); }}
                style={{ flexDirection:'row', alignItems:'center', backgroundColor:THEME.brandSoft, borderRadius:12, padding:12, marginBottom:12 }}>
                <Ionicons name="information-circle-outline" size={18} color={THEME.brandDark} style={{ marginRight:8 }} />
                <TexteEquilibre style={{ flex:1, fontSize: 13, color:THEME.brandDark, fontWeight:'600' }}>
                  {t('listScreen.shareNeedsLogin', 'Connectez-vous pour pouvoir envoyer une demande de partage.')} {t('auth.loginBtn')}
                </TexteEquilibre>
              </TouchableOpacity>
            )}
            {shareModalOpen ? (
            <TextInput
              ref={shareInputRef}
              key={`share-${shareInputKey}`}
              defaultValue={shareInput}
              onChangeText={onShareInputChange}
              placeholder={t('listScreen.sharePlaceholder', 'email ou pseudo')}
              placeholderTextColor={THEME.faint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="send"
              onSubmitEditing={submitShareRequest}
              style={[lstyles.input, { flex: 0 }]}
            />
            ) : null}
            {isLoggedIn && shareSuggestions.length > 0 && (
              <View style={lstyles.suggestBox}>
                {shareSuggestions.map((u, i) => (
                  <TouchableOpacity key={String(u.id ?? i)} onPress={() => pickShareUser(u)} activeOpacity={0.7}
                    style={[lstyles.suggestRow, i < shareSuggestions.length - 1 && { borderBottomWidth: 1, borderBottomColor: THEME.border }]}>
                    {u.profileImage
                      ? <Image source={{ uri: u.profileImage }} style={lstyles.suggestAvatar} />
                      : <View style={[lstyles.suggestAvatar, { alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.brandSoft }]}>
                          <Ionicons name="person" size={16} color={THEME.brandDark} />
                        </View>}
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: THEME.ink }} numberOfLines={1}>{u.display_name || u.firstName || u.username}</Text>
                      <Text style={{ fontSize: 13, color: THEME.faint }} numberOfLines={1}>@{u.username}</Text>
                    </View>
                    <Ionicons name="add-circle-outline" size={20} color={THEME.brand} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <TouchableOpacity activeOpacity={0.9} disabled={shareBusy}
              style={[lstyles.cta, { marginTop:12 }, shareBusy && { opacity:0.5 }]}
              onPress={submitShareRequest}>
              <Ionicons name="paper-plane-outline" size={18} color={MARCHE.surAccent} />
              <Text style={lstyles.ctaTxt} numberOfLines={1}>{t('listScreen.sendRequest', 'Envoyer la demande')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
