import React from "react";
import Modal from '../../components/DeuxEcrans';
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView } from "react-native";
import { TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

// Choix de l'unité et « Modifier l'article ».
export default function FeuilleEdition({ t, items, unitPickerId, setUnitPickerId, setUnit, editVisible, editText, setEditText, editInputRef, closeEdit, saveEdit, deleteEditedItem }) {
  return (
    <>
      {/* Unit picker modal */}
      <Modal visible={unitPickerId !== null} transparent animationType="fade" onRequestClose={() => setUnitPickerId(null)}>
        <Pressable style={lstyles.modalBackdrop} onPress={() => setUnitPickerId(null)}>
          <Pressable style={lstyles.modalBox} onPress={() => {}}>
            <Text style={lstyles.modalTitle}>{t('listScreen.unit')}</Text>
            <View style={lstyles.unitGrid}>
              {['u','g','kg','mL','cL','L','mg'].map((u) => {
                const current = items.find(i => i.id === unitPickerId)?.unit || 'u';
                const active = current === u;
                return (
                  <Pressable
                    key={u}
                    onPress={() => { setUnit(unitPickerId, u); setUnitPickerId(null); }}
                    style={[lstyles.unitOpt, active && lstyles.unitOptOn]}
                  >
                    <Text style={[lstyles.unitOptTxt, active && lstyles.unitOptTxtOn]} numberOfLines={1}>{u === 'u' ? t('listScreen.unitPiece', 'u') : u}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={[lstyles.modalRow, { marginTop: 16 }]}>
              <Pressable onPress={() => setUnitPickerId(null)} style={[lstyles.modalCancel, { flex: 1, marginRight: 0 }]}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={editVisible} transparent animationType="fade" onRequestClose={closeEdit}
        onShow={() => setTimeout(() => editInputRef.current?.focus(), 80)}>
        <KeyboardAvoidingView behavior="padding" style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeEdit} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.editItem')}</TexteEquilibre>
            {editVisible ? (
            <TextInput
              ref={editInputRef}
              defaultValue={editText}
              onChangeText={setEditText}
              style={lstyles.modalInput}
              autoCorrect={true}
              spellCheck={true}
              autoCapitalize="sentences"
              keyboardType="default"
              textContentType="none"
              returnKeyType="done"
              onSubmitEditing={saveEdit}
            />
            ) : null}
            <View style={lstyles.modalRow}>
              <Pressable onPress={closeEdit} style={lstyles.modalCancel}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </Pressable>
              <Pressable onPress={saveEdit} style={lstyles.modalSave}>
                <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.save')}</Text>
              </Pressable>
            </View>
            <Pressable onPress={deleteEditedItem} accessibilityRole="button"
              style={{ marginTop:12, height:TAILLES.bouton, borderRadius:RAYON.bouton, flexDirection:'row', alignItems:'center', justifyContent:'center', backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.borderInput }}>
              <Ionicons name="trash-outline" size={18} color={THEME.danger} />
              <Text style={{ marginLeft:8, color:THEME.danger, ...TYPO.bouton }} numberOfLines={1}>{t('listScreen.deleteThisItem')}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
