import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { DEFAULT_LIST_ID } from "../../lib/constants";
import { MARCHE, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

// En-tête de Ma Liste. Le texte du champ d'ajout est local : la saisie ne
// re-rend pas toute la liste.
export default function EnteteListe({ t, readOnly, activeShared, items, activeListId, activeListName, ouvrirPartage, lancerScan, scanBusy, setSwitcherOpen, isLoggedIn, loadShareData, setShareRequestsVisible, shareRequests, granted, setGrantedOpen,
  onAjouter, toggleSelectAll, toggleStrikeAll, toutCoche, toutBarre, setItems, setSelectAll }) {
  const [text, setText] = useState("");
  const ajouter = (garderClavier) => { if (onAjouter(text, garderClavier)) setText(""); };
  return (
    <View style={lstyles.header}>
      <View style={lstyles.headerRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={lstyles.title} numberOfLines={1}>{readOnly ? (activeShared.owner?.name || t('tabs.myList')) : t('tabs.myList')}</Text>
          <Text style={lstyles.subtitle} numberOfLines={1}>{readOnly ? (t('listScreen.readOnlyShared', 'Liste partagée · lecture seule')) : t('counts.listSelected', { count: items.filter(it => it && it.selected && !it.crossed).length })}</Text>
        </View>
        {/* Seule « Ma liste » (par défaut) est partagée et sauvegardée sur le compte. */}
        {!readOnly && activeListId === DEFAULT_LIST_ID && (
          <TouchableOpacity onPress={ouvrirPartage} activeOpacity={0.8} style={lstyles.scanBtn}>
            <Ionicons name="share-social-outline" size={16} color={THEME.brandDark} />
            <Text style={lstyles.scanTxt} numberOfLines={1}>{t('listScreen.share', 'Partager')}</Text>
          </TouchableOpacity>
        )}
        {!readOnly && (
          <TouchableOpacity onPress={lancerScan} disabled={scanBusy} activeOpacity={0.8} style={lstyles.scanBtn}>
            {scanBusy
              ? <ActivityIndicator size="small" color={THEME.brandDark} />
              : <Ionicons name="scan-outline" size={16} color={THEME.brandDark} />}
            <Text style={lstyles.scanTxt} numberOfLines={1}>{t('listScreen.scan')}</Text>
          </TouchableOpacity>
        )}
      </View>
      {scanBusy && (
        <View style={{ flexDirection:'row', alignItems:'center', marginTop:8 }}>
          <ActivityIndicator size="small" color={THEME.brandDark} />
          <TexteEquilibre style={{ marginLeft:8, color:THEME.faint, fontSize:13 }}>{t('listScreen.scanReading')}</TexteEquilibre>
        </View>
      )}

      {/* Nom de liste à gauche, badge de partage aligné à DROITE sur la même ligne. */}
      <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginTop:12 }}>
        <TouchableOpacity onPress={() => setSwitcherOpen(true)} activeOpacity={0.8}
          style={{ flexDirection:'row', alignItems:'center', backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, borderRadius:RAYON.bouton, paddingHorizontal:12, height:TAILLES.boutonPetit, flexShrink:1 }}>
          <Ionicons name="swap-horizontal" size={16} color={THEME.brandDark} />
          <Text style={{ marginHorizontal:8, ...TYPO.boutonPetit, color:THEME.ink, maxWidth:190 }} numberOfLines={1}>
            {readOnly ? (activeShared.owner?.name || t('tabs.myList')) : activeListName}
          </Text>
          <Ionicons name="chevron-down" size={15} color={THEME.faint} />
        </TouchableOpacity>

        <View style={{ flexDirection:'row', alignItems:'center' }}>
        {/* Demandes de partage reçues et utilisateurs bloqués (connecté) : pastille rouge du nombre de demandes. */}
        {!readOnly && isLoggedIn && (
          <TouchableOpacity onPress={() => { loadShareData(); setShareRequestsVisible(true); }} activeOpacity={0.8}
            accessibilityRole="button" accessibilityLabel={shareRequests.length > 0 ? `${t('profile.listShares')}, ${t('counts.pendingRequests', { count: shareRequests.length })}` : t('profile.listShares')}
            style={{ flexDirection:'row', alignItems:'center', justifyContent:'center', backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, borderRadius:RAYON.bouton, paddingHorizontal:12, height:TAILLES.boutonPetit, marginLeft:8 }}>
            <Ionicons name="mail-outline" size={16} color={THEME.brandDark} />
            {shareRequests.length > 0 && (
              <View style={{ backgroundColor: THEME.danger, borderRadius:10, minWidth:20, height:20, alignItems:'center', justifyContent:'center', paddingHorizontal:5, marginLeft:6 }}>
                <Text style={{ color:'#fff', fontWeight:'800', fontSize: 12, fontVariant:['tabular-nums'] }} numberOfLines={1}>{shareRequests.length}</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
        {/* Ma liste est partagée : icône + nombre. Un appui montre qui y a accès. */}
        {!readOnly && (granted.accepted.length > 0 || granted.pending.length > 0) && (
          <TouchableOpacity onPress={() => setGrantedOpen(true)} activeOpacity={0.8}
            style={{ flexDirection:'row', alignItems:'center', justifyContent:'center', backgroundColor:THEME.terraSoft, borderRadius:RAYON.bouton, paddingHorizontal:12, height:TAILLES.boutonPetit, marginLeft:8 }}>
            <Ionicons name="people" size={16} color={THEME.terraDark} />
            <Text style={{ marginLeft:8, ...TYPO.boutonPetit, color:THEME.terraDark, fontVariant:['tabular-nums'] }} numberOfLines={1}>
              {granted.accepted.length}
              {granted.pending.length > 0 ? ` (+${granted.pending.length})` : ''}
            </Text>
          </TouchableOpacity>
        )}
        </View>
      </View>

      {!readOnly && (<>
      <View style={lstyles.inputWrap}>
        <TextInput
          autoCorrect={true}
          spellCheck={true}
          autoCapitalize="sentences"
          keyboardType="default"
          textContentType="none"
          secureTextEntry={false}
          value={text}
          onChangeText={setText}
          placeholder={t('listScreen.inputPlaceholderCourt', 'Ajouter un article (ex : 2 pommes)')}
          placeholderTextColor={THEME.faint}
          numberOfLines={1}
          style={lstyles.input}
          returnKeyType="done"
          blurOnSubmit={false}
          onSubmitEditing={() => ajouter(true)}
        />
        <TouchableOpacity onPress={() => ajouter(false)} activeOpacity={0.85} style={lstyles.addBtn}>
          <Ionicons name="add" size={26} color={MARCHE.ink} />
        </TouchableOpacity>
      </View>

      {items.length > 0 && (
      <View style={lstyles.toolRow}>
        <TouchableOpacity onPress={toggleSelectAll} activeOpacity={0.8} style={[lstyles.pill, toutCoche && lstyles.pillOn]}>
          <Text style={[lstyles.pillTxt, toutCoche && lstyles.pillTxtOn]} numberOfLines={1}>{t(toutCoche ? 'listScreen.deselectAll' : 'listScreen.selectAll')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={toggleStrikeAll} activeOpacity={0.8} style={[lstyles.pill, toutBarre && lstyles.pillOnDark]}>
          <Text style={[lstyles.pillTxt, toutBarre && lstyles.pillTxtOn]} numberOfLines={1}>{t('listScreen.strikeAll')}</Text>
        </TouchableOpacity>
        {items.some(it => it && it.selected && !it.crossed) && (
          <TouchableOpacity onPress={() => {
            const count = items.filter(it => it && it.selected && !it.crossed).length;
            Alert.alert(t('listScreen.deleteTitle'), `${t('listScreen.deleteConfirm')} ${t('counts.listSelected', { count })}`, [
              { text: t('listScreen.cancel'), style: 'cancel' },
              { text: t('listScreen.delete'), style: 'destructive', onPress: () => {
                setItems(prev => prev.filter(it => it && !(it.selected && !it.crossed)));
                setSelectAll(false);
              }}
            ]);
          }} activeOpacity={0.8} style={lstyles.delPill}>
            <Ionicons name="trash-outline" size={16} color={THEME.danger} />
            <Text style={lstyles.delTxt} numberOfLines={1}>{items.filter(it => it && it.selected && !it.crossed).length}</Text>
          </TouchableOpacity>
        )}
      </View>
      )}
      </>)}
    </View>
  );
}
