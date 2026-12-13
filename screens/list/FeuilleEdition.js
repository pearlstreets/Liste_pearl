import React from "react";
import { View, Text, TextInput, Pressable, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import RepeatButton from "../../components/ui/RepeatButton";
import { QtyInput } from "../../components/commun/QtyInput";
import { RAYON, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { useFocusDiffere } from "./FeuilleListes";

const UNITES = ['u','g','kg','mL','cL','L','mg'];

// « Modifier l'article » : nom (enregistré par Enregistrer), quantité −/+ et
// unité (appliquées tout de suite ; Annuler les remet comme à l'ouverture),
// « Supprimer cet article ». Ouverte depuis la quantité : pas de clavier.
// Peu de hauteur (clavier ouvert, petit écran) : le milieu (nom, quantité, unité) défile,
// les boutons restent dans la carte, en bas, toujours visibles. Hauteur bornée aussi
// explicitement (fenêtre moins zones sûres et marges du Modal de ListScreen), sans compter
// sur le seul rétrécissement des parents.
export default function FeuilleEdition({ t, item, focusQuantite, editText, setEditText, editInputRef, closeEdit, saveEdit, deleteEditedItem, onMinus, onPlus, setQty, setUnit }) {
  useFocusDiffere(editInputRef, !focusQuantite);
  const { height: hauteurFenetre } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (!item) return null;
  // Marges du Modal : paddingTop insets.top + 8, marginBottom insets.bottom + 8.
  const hauteurMax = Math.max(200, hauteurFenetre - insets.top - insets.bottom - 16);
  const unite = item.unit || 'u';
  return (
    <View style={[lstyles.modalBox, { flexShrink: 1, maxHeight: hauteurMax }]}>
      <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.editItem')}</TexteEquilibre>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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
        <View style={lstyles.stepperGrand}>
          <RepeatButton onPress={() => onMinus(item.id)} onLongAction={() => onMinus(item.id)} style={lstyles.stepBtnGrand} accessibilityLabel="-">
            <Ionicons name="remove" size={16} color={THEME.ink} />
          </RepeatButton>
          <QtyInput value={item.qty || 1} onCommit={(q) => setQty(item.id, q)} />
          <RepeatButton onPress={() => onPlus(item.id)} onLongAction={() => onPlus(item.id)} style={lstyles.stepBtnGrand} accessibilityLabel="+">
            <Ionicons name="add" size={16} color={THEME.ink} />
          </RepeatButton>
        </View>
        <Text style={[lstyles.sectionTitre, { marginTop: 16 }]}>{t('listScreen.unit')}</Text>
        <View style={[lstyles.unitGrid, { marginTop: 4 }]}>
          {UNITES.map((u) => {
            const active = unite === u;
            return (
              <Pressable key={u} onPress={() => setUnit(item.id, u)} style={[lstyles.unitOpt, active && lstyles.unitOptOn]}
                accessibilityRole="radio" accessibilityState={{ selected: active }}>
                <Text style={[lstyles.unitOptTxt, active && lstyles.unitOptTxtOn]} numberOfLines={1}>{u === 'u' ? t('listScreen.unitPiece', 'u') : u}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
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
  );
}
