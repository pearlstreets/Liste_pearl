import React from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Linking, useWindowDimensions, Alert } from "react-native";
import ImageCache from "../../components/ui/ImageCache";
import { MARCHE, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { DemandesPartageContenu } from "./DemandesPartage";
import { TeteFeuille, useFocusDiffere } from "./FeuilleListes";
import InviterParLien from "./InviterParLien";
import CartePrevenirListe from "./CartePrevenirListe";
import { partager } from "../../services/partageApp";

function Avatar({ uri, style, taille = 16 }) {
  return uri
    // image-taille-ok: style toujours lstyles.suggestAvatar (32 x 32) ou lstyles.avatar (84 x 84)
    ? <ImageCache source={{ uri }} style={style} />
    : (
      <View style={[style, { alignItems:'center', justifyContent:'center', backgroundColor:THEME.brandSoft }]}>
        <Ionicons name="person" size={taille} color={THEME.brandDark} />
      </View>
    );
}

// Profil Pearl Streets d'une personne de « Qui a accès à ma liste ».
function ProfilInvite({ t, profilPartage, onRetour, onFermer }) {
  const pu = (profilPartage && profilPartage.user) || {};
  const nom = pu.display_name || pu.name || pu.username;
  return (
    <View style={[lstyles.modalBox, { alignItems:'center', flexShrink: 1 }]}>
      <View style={{ alignSelf:'stretch' }}>
        <TeteFeuille t={t} titre="" onRetour={onRetour} onFermer={onFermer} />
      </View>
      <Avatar uri={pu.profileImage} style={[lstyles.avatar, { backgroundColor: THEME.subtle }]} taille={38} />
      <Text style={{ fontSize:18, fontWeight:'800', color:THEME.ink, marginTop:12 }} numberOfLines={1}>{nom}</Text>
      <Text style={{ fontSize: 13, color:THEME.faint, marginTop:2 }} numberOfLines={1}>@{pu.username}</Text>
      {profilPartage && profilPartage.loading ? (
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
}

// Nom affiché d'une personne de « Qui a accès à ma liste ».
function nomAcces(g) {
  return (g && g.user && (g.user.name || g.user.username)) || '';
}

// Retrait d'un accès : toujours confirmé, un appui accidentel ne coupe rien.
export function confirmerRetrait(t, g, onRetirer) {
  const username = g && g.user && g.user.username;
  if (!username || typeof onRetirer !== 'function') return;
  Alert.alert(t('listScreen.revokeConfirmTitle'), t('listScreen.revokeConfirmMsg', { name: nomAcces(g) }), [
    { text: t('listScreen.cancel', 'Annuler'), style: 'cancel' },
    { text: t('listScreen.revoke', 'Retirer'), style: 'destructive', onPress: () => onRetirer(username) },
  ]);
}

// Personne qui a accès (ou demande en attente) avec « Retirer ».
function LigneAcces({ t, g, enAttente, onProfil, onRetirer }) {
  return (
    <View style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth: enAttente ? 0 : 1, borderBottomColor:THEME.border }}>
      <TouchableOpacity onPress={() => onProfil(g.user)} activeOpacity={0.7} style={{ flex:1, flexDirection:'row', alignItems:'center' }}>
        {enAttente ? (
          <>
            <Ionicons name="time-outline" size={18} color={THEME.faint} />
            <Text style={{ flex:1, marginLeft:12, fontSize:14, color:THEME.muted }} numberOfLines={1}>@{g.user?.username}</Text>
          </>
        ) : (
          <>
            <Avatar uri={g.user?.profileImage} style={lstyles.suggestAvatar} />
            <View style={{ flex:1, marginLeft:12 }}>
              <Text style={{ fontSize:14, fontWeight:'700', color:THEME.ink }} numberOfLines={1}>{g.user?.name || g.user?.username}</Text>
              <Text style={{ fontSize: 13, color:THEME.faint }} numberOfLines={1}>@{g.user?.username}</Text>
            </View>
          </>
        )}
      </TouchableOpacity>
      <TouchableOpacity onPress={() => confirmerRetrait(t, g, onRetirer)} activeOpacity={0.7}
        hitSlop={{ top:4, bottom:4, left:4, right:4 }}
        style={{ paddingHorizontal:8, minHeight:44, minWidth:44, alignItems:'center', justifyContent:'center' }}
        accessibilityRole="button" accessibilityLabel={`${t('listScreen.revoke', 'Retirer')}, ${nomAcces(g)}`}>
        <Text style={{ color:THEME.danger, ...TYPO.boutonPetit }} numberOfLines={1}>{t('listScreen.revoke', 'Retirer')}</Text>
      </TouchableOpacity>
    </View>
  );
}

// Envoi de la liste en texte (WhatsApp, SMS, e-mail…) par la feuille de partage du téléphone, sans compte.
function EnvoiMessage({ t, texte }) {
  const envoyer = () => { partager({ message: texte }, 'partage_liste'); };
  return (
    <View style={{ marginBottom: 24 }}>
      <Text style={[lstyles.sectionTitre, { marginTop: 0 }]}>{t('listScreen.sendListTitle')}</Text>
      <TexteEquilibre style={{ color:THEME.faint, marginBottom:12 }}>{t('listScreen.sendListHint')}</TexteEquilibre>
      <TouchableOpacity onPress={envoyer} activeOpacity={0.8} accessibilityRole="button"
        style={{ height:TAILLES.bouton, borderRadius:RAYON.bouton, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.borderInput, flexDirection:'row', alignItems:'center', justifyContent:'center', paddingHorizontal:16 }}>
        <Ionicons name="share-outline" size={18} color={THEME.ink} />
        <Text style={{ color:THEME.ink, ...TYPO.bouton, marginLeft:8, flexShrink:1 }} numberOfLines={1}>{t('listScreen.sendList')}</Text>
      </TouchableOpacity>
    </View>
  );
}

// Ce que verra la personne invitée : « Ma liste », les listes nommées partagées, la semaine si elle l'est.
function CeQuElleVerra({ t, listes, repas }) {
  const lignes = [
    { cle: 'maListe', icone: 'list', texte: t('tabs.myList') },
    ...listes.map((l) => ({ cle: `l-${l.id}`, icone: 'list', texte: l.name })),
    ...(repas ? [{ cle: 'repas', icone: 'restaurant-outline', texte: t('listScreen.inviteRepas', 'Vos repas de la semaine') }] : []),
  ];
  return (
    <View style={{ marginBottom: 12 }}>
      <TexteEquilibre style={{ color:THEME.muted, fontWeight:'600' }}>{t('listScreen.inviteVoit', 'La personne verra :')}</TexteEquilibre>
      {lignes.map((l) => (
        <View key={l.cle} style={{ flexDirection:'row', alignItems:'center', marginTop:6 }}>
          <Ionicons name={l.icone} size={16} color={THEME.brandDark} />
          <Text style={{ flex:1, marginStart:8, fontSize:14, color:THEME.ink }} numberOfLines={2}>{l.texte}</Text>
        </View>
      ))}
    </View>
  );
}

// Liste nommée : visible ou non par les personnes qui ont accès à « Ma liste ». `actif` null : pas encore lu.
function PartageListeNommee({ t, partageListe }) {
  const { actif, occupe, onChanger } = partageListe;
  return (
    <View style={{ marginBottom: actif ? 24 : 0 }}>
      <Text style={[lstyles.sectionTitre, { marginTop: 0 }]}>{t('listScreen.shareNamedTitle', 'Partager cette liste')}</Text>
      <TexteEquilibre style={{ color:THEME.faint, marginBottom:12 }}>
        {t('listScreen.shareNamedHint', 'Toutes les personnes qui ont accès à Ma Liste, aujourd\'hui et plus tard, la verront sans pouvoir la modifier. Leur app doit être à jour.')}
      </TexteEquilibre>
      {actif === null ? (
        <ActivityIndicator style={{ height:TAILLES.bouton }} color={THEME.brand} />
      ) : actif ? (
        <View style={{ flexDirection:'row', alignItems:'center' }}>
          <Ionicons name="checkmark-circle" size={20} color={THEME.brandDark} />
          <Text style={{ flex:1, marginStart:8, fontSize:14, fontWeight:'700', color:THEME.ink }} numberOfLines={2}>{t('listScreen.shareNamedOn', 'Liste partagée')}</Text>
          <TouchableOpacity onPress={() => onChanger(false)} disabled={occupe} activeOpacity={0.7}
            style={{ paddingHorizontal:8, minHeight:44, minWidth:44, alignItems:'center', justifyContent:'center' }}
            accessibilityRole="button" accessibilityState={{ busy: occupe, disabled: occupe }}>
            {occupe ? <ActivityIndicator size="small" color={THEME.muted} />
              : <Text style={{ color:THEME.muted, ...TYPO.boutonPetit }} numberOfLines={1}>{t('listScreen.shareNamedStop', 'Ne plus partager')}</Text>}
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity onPress={() => onChanger(true)} disabled={occupe} activeOpacity={0.9} style={[lstyles.cta, occupe && { opacity:0.5 }]}
          accessibilityRole="button" accessibilityState={{ busy: occupe, disabled: occupe }}>
          {occupe ? <ActivityIndicator size="small" color={MARCHE.surAccent} /> : <Ionicons name="people-outline" size={18} color={MARCHE.surAccent} />}
          <Text style={lstyles.ctaTxt} numberOfLines={1}>{t('listScreen.shareNamedBtn', 'Partager')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// Feuille unique de partage : Envoyer par message, Inviter, Ont accès, puis Demandes reçues et
// Utilisateurs bloqués. Une invitation donne accès à « Ma liste » et aux listes nommées partagées. Sur une
// liste nommée (`partageListe`), la partager d'abord ; Inviter et Ont accès viennent ensuite.
// `partageable` : Inviter et Ont accès sont montrés.
// `mode` : 'partage' | 'profilInvite'. `demandesEnvoyees` : demandes de partage envoyées depuis l'ouverture de l'écran.
export default function FeuillePartage({ t, mode, texteEnvoi, onFermer, onRetour, partageable, partageListe, listesPartagees = [], repasPartages, isLoggedIn, partage,
  profilPartage, granted, onRetirer, ouvrirProfilPartage, onConnexion, onConnexionLien, focusInvite,
  shareInputRef, shareInputKey, shareInput, onShareInputChange, submitShareRequest, shareSuggestions, pickShareUser, shareBusy, demandesEnvoyees = 0 }) {
  const { height } = useWindowDimensions();
  const [liensEnvoyes, setLiensEnvoyes] = React.useState(0);
  useFocusDiffere(shareInputRef, mode === 'partage' && !!focusInvite && partageable);
  if (mode === 'profilInvite') {
    return <ProfilInvite t={t} profilPartage={profilPartage} onRetour={onRetour} onFermer={onFermer} />;
  }
  const accepted = (granted && Array.isArray(granted.accepted)) ? granted.accepted : [];
  const pending = (granted && Array.isArray(granted.pending)) ? granted.pending : [];
  return (
    <View style={[lstyles.modalBox, { flexShrink: 1 }]}>
      <TeteFeuille t={t} titre={t('profile.listShares', 'Partage de listes')} onFermer={onFermer} />
      <ScrollView style={{ maxHeight: Math.max(320, height * 0.68) }} keyboardShouldPersistTaps="handled">
        {texteEnvoi ? <EnvoiMessage t={t} texte={texteEnvoi} /> : null}
        {partageListe ? <PartageListeNommee t={t} partageListe={partageListe} /> : null}
        {partageable && (
          <>
            <Text style={[lstyles.sectionTitre, { marginTop: 0 }]}>{partageListe ? t('listScreen.grantedAdd', 'Ajouter une personne') : t('listScreen.shareTitle', 'Partager ma liste')}</Text>
            <InviterParLien t={t} isLoggedIn={isLoggedIn} onConnexion={onConnexionLien || onConnexion} onInvite={() => setLiensEnvoyes((n) => n + 1)} />
            <CartePrevenirListe t={t} moment={liensEnvoyes} style={{ marginTop: 0, marginHorizontal: 0, marginBottom: 20 }} />
            <TexteEquilibre style={{ color:THEME.faint, marginBottom:12 }}>{t('listScreen.shareHint', 'Email ou pseudo de la personne. Elle recevra une demande à accepter.')}</TexteEquilibre>
            <CeQuElleVerra t={t} listes={listesPartagees} repas={repasPartages} />
            {!isLoggedIn && (
              <TouchableOpacity activeOpacity={0.8} accessibilityRole="button" onPress={onConnexion} style={lstyles.noteConnexion}>
                <Ionicons name="information-circle-outline" size={18} color={THEME.brandDark} style={{ marginRight:8 }} />
                <TexteEquilibre style={lstyles.noteConnexionTxt}>
                  {t('listScreen.shareNeedsLogin', 'Connectez-vous pour pouvoir envoyer une demande de partage.')} {t('auth.loginBtn')}
                </TexteEquilibre>
              </TouchableOpacity>
            )}
            <TextInput
              ref={shareInputRef}
              key={`share-${shareInputKey}`}
              defaultValue={shareInput}
              onChangeText={onShareInputChange}
              placeholder={t('listScreen.sharePlaceholder', '@pseudo ou e-mail')}
              placeholderTextColor={THEME.faint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="default"
              returnKeyType="send"
              onSubmitEditing={submitShareRequest}
              style={[lstyles.input, { flex: 0 }]}
            />
            {isLoggedIn && shareSuggestions.length > 0 && (
              <View style={lstyles.suggestBox}>
                {shareSuggestions.map((u, i) => (
                  <TouchableOpacity key={String(u.id ?? i)} onPress={() => pickShareUser(u)} activeOpacity={0.7}
                    style={[lstyles.suggestRow, i < shareSuggestions.length - 1 && { borderBottomWidth: 1, borderBottomColor: THEME.border }]}>
                    <Avatar uri={u.profileImage} style={lstyles.suggestAvatar} />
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
            <CartePrevenirListe t={t} moment={demandesEnvoyees} style={{ marginHorizontal: 0 }} />

            <Text style={[lstyles.sectionTitre, { marginTop: 24 }]}>{t('listScreen.grantedTitle', 'Qui a accès à ma liste')}</Text>
            {accepted.length === 0 && pending.length === 0 && (
              <TexteEquilibre style={{ color:THEME.faint, paddingVertical:8 }}>{t('listScreen.grantedNobody', 'Personne pour le moment.')}</TexteEquilibre>
            )}
            {accepted.map((g) => (
              <LigneAcces key={`a-${g.share_id}`} t={t} g={g} onProfil={ouvrirProfilPartage} onRetirer={onRetirer} />
            ))}
            {pending.length > 0 && (
              <Text style={lstyles.sectionTitre}>{t('listScreen.grantedPending', 'En attente de réponse')}</Text>
            )}
            {pending.map((g) => (
              <LigneAcces key={`p-${g.share_id}`} t={t} g={g} enAttente onProfil={ouvrirProfilPartage} onRetirer={onRetirer} />
            ))}
          </>
        )}
        {isLoggedIn && (
          <View style={{ marginTop: partageable || partageListe ? 24 : 0 }}>
            <DemandesPartageContenu t={t} partage={partage} styleTitre={lstyles.sectionTitre} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}
