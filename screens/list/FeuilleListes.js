import React from "react";
import { Alert, View, Text, TextInput, TouchableOpacity, ScrollView } from "react-native";
import { DEFAULT_LIST_ID } from "../../lib/constants";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

// Focus fiable d'un champ de feuille (New Arch : autoFocus peu fiable), 80 ms
// après son apparition ; minuterie annulée au démontage.
export function useFocusDiffere(ref, actif = true) {
  React.useEffect(() => {
    if (!actif) return undefined;
    const tm = setTimeout(() => { try { ref.current?.focus(); } catch {} }, 80);
    return () => clearTimeout(tm);
  }, [ref, actif]);
}

export function TeteFeuille({ titre, onFermer, t, onRetour }) {
  return (
    <View style={lstyles.feuilleTete}>
      {onRetour ? (
        <TouchableOpacity onPress={onRetour} activeOpacity={0.7} hitSlop={{ top:10, bottom:10, left:10, right:10 }} style={[lstyles.fermerBtn, { marginRight: 8 }]}
          accessibilityRole="button" accessibilityLabel={t('common.back', 'Retour')}>
          <Ionicons name="chevron-back" size={18} color={THEME.muted} />
        </TouchableOpacity>
      ) : null}
      <TexteEquilibre style={[lstyles.modalTitle, { flex:1, marginBottom:0 }]}>{titre}</TexteEquilibre>
      <TouchableOpacity onPress={onFermer} activeOpacity={0.7} hitSlop={{ top:10, bottom:10, left:10, right:10 }} style={[lstyles.fermerBtn, { marginLeft: 8 }]}
        accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')}>
        <Ionicons name="close" size={18} color={THEME.muted} />
      </TouchableOpacity>
    </View>
  );
}

// Nom d'une liste à saisir (création ou renommage).
function SaisieNom({ t, titre, valeurInitiale, onChange, valeur, onValider, onAnnuler, libelleValider, inputRef }) {
  useFocusDiffere(inputRef);
  const ok = !!(valeur || '').trim();
  return (
    <View style={[lstyles.modalBox, { flexShrink: 1 }]}>
      <TexteEquilibre style={lstyles.modalTitle}>{titre}</TexteEquilibre>
      <TextInput
        ref={inputRef}
        defaultValue={valeurInitiale}
        onChangeText={onChange}
        maxLength={100}
        placeholder={t('listScreen.newListPrompt', 'Nom de la liste')}
        placeholderTextColor={THEME.faint}
        returnKeyType="done"
        onSubmitEditing={onValider}
        style={[lstyles.input, { flex: 0 }]}
      />
      <View style={lstyles.modalRow}>
        <TouchableOpacity onPress={onAnnuler} activeOpacity={0.8} style={lstyles.modalCancel}>
          <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onValider} activeOpacity={0.85} disabled={!ok} style={[lstyles.modalSave, { opacity: ok ? 1 : 0.5 }]}>
          <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{libelleValider}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// Quitter une liste reçue : confirmé avant.
export function confirmerQuitter(t, liste, onQuitter) {
  Alert.alert(t('listScreen.quitterListe'), t('listScreen.quitterListeMsg', { name: liste.owner?.name || '-' }), [
    { text: t('listScreen.cancel'), style: 'cancel' },
    { text: t('listScreen.quitter'), style: 'destructive', onPress: () => onQuitter(liste) },
  ]);
}

// Mes listes (choisir, créer, renommer, supprimer) et listes partagées avec moi.
// `mode` : 'listes' | 'creerListe' | 'renommerListe'.
export default function FeuilleListes({ t, mode, onFermer, myLists, readOnly, activeListId, switchOwnList, renameList, deleteList, createList, sharedLists, viewingShareId, onVoirPartagee, onQuitter,
  createInputRef, setNewListName, newListName, confirmCreateList,
  renameInputRef, renameName, setRenameName, confirmRenameList }) {
  if (mode === 'creerListe') {
    return (
      <SaisieNom t={t} titre={t('listScreen.newListTitle', 'Nouvelle liste')} valeurInitiale="" valeur={newListName} onChange={setNewListName}
        onValider={confirmCreateList} onAnnuler={onFermer} libelleValider={t('listScreen.create', 'Créer')} inputRef={createInputRef} />
    );
  }
  if (mode === 'renommerListe') {
    return (
      <SaisieNom t={t} titre={t('listScreen.renameListTitle', 'Renommer la liste')} valeurInitiale={renameName} valeur={renameName} onChange={setRenameName}
        onValider={confirmRenameList} onAnnuler={onFermer} libelleValider={t('listScreen.save', 'Enregistrer')} inputRef={renameInputRef} />
    );
  }
  return (
    <View style={[lstyles.modalBox, { flexShrink: 1 }]}>
      <TeteFeuille t={t} titre={t('listScreen.chooseList', 'Choisir une liste')} onFermer={onFermer} />
      <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
        <Text style={[lstyles.sectionTitre, { marginTop: 4 }]}>{t('listScreen.myLists', 'Mes listes')}</Text>
        {myLists.map((l) => {
          const isActive = !readOnly && activeListId === l.id;
          return (
            <View key={l.id} style={lstyles.ligneListe}>
              <TouchableOpacity onPress={() => switchOwnList(l.id)} activeOpacity={0.8} style={lstyles.ligneBtn}
                accessibilityRole="button" accessibilityState={{ selected: isActive }}>
                <Ionicons name="list" size={20} color={THEME.brandDark} />
                <Text style={[lstyles.ligneTxt, isActive && { fontWeight: '800' }]} numberOfLines={1}>{l.name || t('tabs.myList')}</Text>
                {isActive && <Ionicons name="checkmark" size={18} color={THEME.terra} />}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => renameList(l)} activeOpacity={0.7} style={lstyles.ligneIcone}
                accessibilityRole="button" accessibilityLabel={t('listScreen.renameListTitle', 'Renommer la liste')}>
                <Ionicons name="create-outline" size={18} color={THEME.muted} />
              </TouchableOpacity>
              {l.id !== DEFAULT_LIST_ID && (
                <TouchableOpacity onPress={() => deleteList(l.id)} activeOpacity={0.7} style={lstyles.ligneIcone}
                  accessibilityRole="button" accessibilityLabel={t('listScreen.deleteListTitle', 'Supprimer la liste')}>
                  <Ionicons name="trash-outline" size={18} color={THEME.danger} />
                </TouchableOpacity>
              )}
            </View>
          );
        })}
        <TouchableOpacity onPress={createList} activeOpacity={0.8} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12 }}>
          <Ionicons name="add-circle-outline" size={20} color={THEME.brand} />
          <Text style={{ marginLeft:12, fontWeight:'700', color:THEME.brand, flex:1 }}>{t('listScreen.createList', 'Créer une liste')}</Text>
        </TouchableOpacity>

        {sharedLists.length > 0 && (
          <>
            <Text style={lstyles.sectionTitre}>{t('listScreen.sharedWithMe', 'Partagées avec moi')}</Text>
            {/* Listes nommées d'une personne : en retrait sous son nom. */}
            {sharedLists.map((l) => (
              <View key={String(l.share_id)} style={[lstyles.ligneListe, l.nommee && { marginStart: 32 }]}>
              <TouchableOpacity onPress={() => onVoirPartagee(l.share_id)} activeOpacity={0.8}
                accessibilityRole="button" accessibilityState={{ selected: String(viewingShareId) === String(l.share_id) }}
                accessibilityLabel={l.nommee ? `${l.nom || '-'}, ${l.owner?.name || ''}` : (l.owner?.name || '-')}
                style={lstyles.ligneBtn}>
                <Ionicons name={l.nommee ? 'list' : 'people-outline'} size={20} color={THEME.brandDark} />
                <Text style={lstyles.ligneTxt} numberOfLines={1}>{(l.nommee ? l.nom : l.owner?.name) || '-'}</Text>
                {String(viewingShareId) === String(l.share_id) && <Ionicons name="checkmark" size={18} color={THEME.terra} />}
              </TouchableOpacity>
              {!l.nommee && l.owner?.id != null && (
                <TouchableOpacity onPress={() => confirmerQuitter(t, l, onQuitter)} activeOpacity={0.7} style={lstyles.ligneIcone}
                  accessibilityRole="button" accessibilityLabel={`${t('listScreen.quitterListe')}, ${l.owner.name || '-'}`}>
                  <Ionicons name="exit-outline" size={18} color={THEME.muted} />
                </TouchableOpacity>
              )}
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
