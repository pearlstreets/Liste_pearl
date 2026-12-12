import React from "react";
import Modal from '../../components/DeuxEcrans';
import { View, Text, TextInput, TouchableOpacity, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView } from "react-native";
import { DEFAULT_LIST_ID } from "../../lib/constants";
import { TAILLES } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

// Mes listes (choisir, créer, renommer, supprimer) et listes partagées avec moi.
export default function FeuilleListes({ t, switcherOpen, setSwitcherOpen, myLists, readOnly, activeListId, switchOwnList, renameList, deleteList, createList, sharedLists, viewingShareId, setViewingShareId,
  createListOpen, setCreateListOpen, createInputRef, setNewListName, newListName, confirmCreateList,
  renameOpen, setRenameOpen, renameInputRef, renameName, setRenameName, confirmRenameList }) {
  return (
    <>
      {/* Switcher : Mes listes (+ créer) / listes partagées avec moi */}
      <Modal visible={switcherOpen} transparent animationType="fade" onRequestClose={() => setSwitcherOpen(false)}>
        <Pressable style={lstyles.modalBackdrop} onPress={() => setSwitcherOpen(false)}>
          <Pressable style={lstyles.modalBox} onPress={() => {}}>
            <View style={{ flexDirection:'row', alignItems:'center', marginBottom:12 }}>
              <TexteEquilibre style={[lstyles.modalTitle, { flex:1, marginBottom:0 }]}>{t('listScreen.chooseList', 'Choisir une liste')}</TexteEquilibre>
              <TouchableOpacity onPress={() => setSwitcherOpen(false)} activeOpacity={0.7}
                hitSlop={{ top:10, bottom:10, left:10, right:10 }}
                style={{ width:TAILLES.icone, height:TAILLES.icone, borderRadius:TAILLES.icone / 2, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, alignItems:'center', justifyContent:'center', marginLeft:8 }}>
                <Ionicons name="close" size={18} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
              {/* --- Mes listes --- */}
              <Text style={{ fontSize:12, fontWeight:'700', color:THEME.terraDark, textTransform:'uppercase', letterSpacing:1, marginTop:4, marginBottom:2 }}>{t('listScreen.myLists', 'Mes listes')}</Text>
              {myLists.map((l) => {
                const isActive = !readOnly && activeListId === l.id;
                return (
                  <View key={l.id} style={{ flexDirection:'row', alignItems:'center', borderBottomWidth:1, borderBottomColor:THEME.border }}>
                    <TouchableOpacity onPress={() => switchOwnList(l.id)} activeOpacity={0.8}
                      style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, flex:1 }}>
                      <Ionicons name="list" size={20} color={THEME.brandDark} />
                      <Text style={{ marginLeft:12, fontWeight: isActive ? '800' : '600', color:THEME.ink, flex:1 }} numberOfLines={1}>{l.name || t('tabs.myList')}</Text>
                      {isActive && <Ionicons name="checkmark" size={18} color={THEME.terra} />}
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => renameList(l)} activeOpacity={0.7} style={{ paddingHorizontal:8, paddingVertical:12 }}>
                      <Ionicons name="create-outline" size={18} color={THEME.muted} />
                    </TouchableOpacity>
                    {l.id !== DEFAULT_LIST_ID && (
                      <TouchableOpacity onPress={() => deleteList(l.id)} activeOpacity={0.7} style={{ paddingHorizontal:8, paddingVertical:12 }}>
                        <Ionicons name="trash-outline" size={18} color={THEME.danger} />
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
              <TouchableOpacity onPress={createList} activeOpacity={0.8}
                style={{ flexDirection:'row', alignItems:'center', paddingVertical:12 }}>
                <Ionicons name="add-circle-outline" size={20} color={THEME.brand} />
                <Text style={{ marginLeft:12, fontWeight:'700', color:THEME.brand, flex:1 }}>{t('listScreen.createList', 'Créer une liste')}</Text>
              </TouchableOpacity>

              {/* --- Partagées avec moi --- */}
              {sharedLists.length > 0 && (
                <>
                  <Text style={{ fontSize:12, fontWeight:'700', color:THEME.terraDark, textTransform:'uppercase', letterSpacing:1, marginTop:12, marginBottom:2 }}>{t('listScreen.sharedWithMe', 'Partagées avec moi')}</Text>
                  {sharedLists.map((l) => (
                    <TouchableOpacity key={String(l.share_id)} onPress={() => { setViewingShareId(l.share_id); setSwitcherOpen(false); }} activeOpacity={0.8}
                      style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth:1, borderBottomColor:THEME.border }}>
                      <Ionicons name="people-outline" size={20} color={THEME.brandDark} />
                      <Text style={{ marginLeft:12, fontWeight:'600', color:THEME.ink, flex:1 }} numberOfLines={1}>{l.owner?.name || '-'}</Text>
                      {String(viewingShareId) === String(l.share_id) && <Ionicons name="checkmark" size={18} color={THEME.terra} />}
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      {/* Créer une liste (modale custom cross-platform) */}
      <Modal visible={createListOpen} transparent animationType="fade" onRequestClose={() => setCreateListOpen(false)}
        onShow={() => setTimeout(() => createInputRef.current?.focus(), 80)}>
        <KeyboardAvoidingView behavior="padding" style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCreateListOpen(false)} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.newListTitle', 'Nouvelle liste')}</TexteEquilibre>
            <TextInput
              ref={createInputRef}
              key={createListOpen ? 'cl-open' : 'cl-closed'}
              defaultValue=""
              onChangeText={setNewListName}
              placeholder={t('listScreen.newListPrompt', 'Nom de la liste')}
              placeholderTextColor={THEME.faint}
              returnKeyType="done"
              onSubmitEditing={confirmCreateList}
              style={[lstyles.input, { flex: 0 }]}
            />
            <View style={lstyles.modalRow}>
              <TouchableOpacity onPress={() => setCreateListOpen(false)} activeOpacity={0.8} style={lstyles.modalCancel}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmCreateList} activeOpacity={0.85} disabled={!newListName.trim()}
                style={[lstyles.modalSave, { opacity: newListName.trim() ? 1 : 0.5 }]}>
                <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.create', 'Créer')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Renommer une liste */}
      <Modal visible={renameOpen} transparent animationType="fade" onRequestClose={() => setRenameOpen(false)}
        onShow={() => setTimeout(() => renameInputRef.current?.focus(), 80)}>
        <View style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRenameOpen(false)} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.renameListTitle', 'Renommer la liste')}</TexteEquilibre>
            {renameOpen ? (
              <TextInput
                ref={renameInputRef}
                defaultValue={renameName}
                onChangeText={setRenameName}
                placeholder={t('listScreen.newListPrompt', 'Nom de la liste')}
                placeholderTextColor={THEME.faint}
                returnKeyType="done"
                onSubmitEditing={confirmRenameList}
                style={[lstyles.input, { flex: 0 }]}
              />
            ) : null}
            <View style={lstyles.modalRow}>
              <TouchableOpacity onPress={() => setRenameOpen(false)} activeOpacity={0.8} style={lstyles.modalCancel}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmRenameList} activeOpacity={0.85} disabled={!renameName.trim()}
                style={[lstyles.modalSave, { opacity: renameName.trim() ? 1 : 0.5 }]}>
                <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.save', 'Enregistrer')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
