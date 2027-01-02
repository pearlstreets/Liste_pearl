import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, useWindowDimensions, Alert, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import RepeatButton from "../../components/ui/RepeatButton";
import { QtyInput } from "../../components/commun/QtyInput";
import { MARCHE, RAYON, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { useFocusDiffere } from "./FeuilleListes";
import { ChoixPersonne, ChampPrecision } from "./Personnes";
import { demarrerDictee, arreterDictee, annulerDictee } from "../../lib/natif/dictee";

const UNITES = ['u','g','kg','mL','cL','L','mg'];

// « Modifier l'article » : nom (enregistré par Enregistrer), quantité −/+ et
// unité (appliquées tout de suite ; Annuler les remet comme à l'ouverture),
// « Supprimer cet article ». Ouverte depuis la quantité : pas de clavier.
// Précision facultative sous le nom (`precisionRef`, enregistrée par Enregistrer).
// Micro dans le champ du nom (`dicteePossible`) : le texte dicté remplace le nom.
// Peu de hauteur (clavier ouvert, petit écran) : le milieu (nom, quantité, unité) défile,
// les boutons restent dans la carte, en bas, toujours visibles. Hauteur bornée aussi
// explicitement (fenêtre moins zones sûres et marges du Modal de ListScreen), sans compter
// sur le seul rétrécissement des parents.
export default function FeuilleEdition({ t, item, focusQuantite, editText, setEditText, editInputRef, closeEdit, saveEdit, deleteEditedItem, precisionRef, onMinus, onPlus, setQty, setUnit, dicteePossible = false, langue, personnes, moi, onConfier }) {
  useFocusDiffere(editInputRef, !focusQuantite);
  // Dictée du nom : texte entendu (null = pas d'écoute). `cle` remonte le champ
  // (non contrôlé) pour qu'il affiche le nom dicté.
  const [dicte, setDicte] = useState(null);
  const [cle, setCle] = useState(0);
  const ecoute = dicte !== null;
  const texteDicte = useRef('');
  useEffect(() => () => annulerDictee(), []);
  const basculerDictee = async () => {
    if (ecoute) { arreterDictee(); return; }
    texteDicte.current = '';
    const r = await demarrerDictee({
      lang: langue,
      onPartiel: (p) => { texteDicte.current = p; setDicte(p); },
      onFinal: (f) => { texteDicte.current = f; },
      onFin: () => {
        const dit = String(texteDicte.current || '').trim();
        texteDicte.current = '';
        setDicte(null);
        if (dit) setEditText(dit.charAt(0).toUpperCase() + dit.slice(1));
        setCle(c => c + 1);
      },
    });
    if (r === 'ok') { setDicte(''); return; }
    if (r === 'refus') {
      Alert.alert(t('natif.dicter'), t('natif.dicteeRefus'), [
        { text: t('natif.annuler'), style: 'cancel' },
        { text: t('natif.reglages'), onPress: () => { Linking.openSettings().catch(() => {}); } },
      ]);
    } else Alert.alert(t('natif.dicter'), t('natif.dicteeIndispo'));
  };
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
        <View style={{ justifyContent: 'center' }}>
        <TextInput
          key={cle}
          ref={editInputRef}
          defaultValue={editText}
          value={ecoute ? dicte : undefined}
          editable={!ecoute}
          placeholder={ecoute ? t('natif.dicteeEcoute') : undefined}
          onChangeText={setEditText}
          maxLength={200}
          style={[lstyles.modalInput, { backgroundColor: THEME.card }, dicteePossible && { paddingEnd: 48 }]}
          autoCorrect={true}
          spellCheck={true}
          autoCapitalize="sentences"
          keyboardType="default"
          textContentType="none"
          returnKeyType="done"
          onSubmitEditing={saveEdit}
        />
        {dicteePossible && (
          <Pressable onPress={basculerDictee}
            style={[{ position: 'absolute', end: 6, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, ecoute && { backgroundColor: MARCHE.accent }]}
            accessibilityRole="button"
            accessibilityLabel={ecoute ? t('natif.dicteeArreter') : t('natif.dicter')}
            accessibilityState={{ selected: ecoute }}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Ionicons name={ecoute ? 'mic' : 'mic-outline'} size={20} color={ecoute ? MARCHE.surAccent : THEME.ink} />
          </Pressable>
        )}
        </View>
        <ChampPrecision t={t} precisionRef={precisionRef} onValider={saveEdit} />
        <Text style={[lstyles.sectionTitre, { marginTop: 16 }]}>{t('listScreen.unit')}</Text>
        <View style={[lstyles.unitGrid, { marginTop: 4 }]}>
          {UNITES.map((u) => {
            const active = unite === u;
            return (
              <View key={u} style={{ width: '25%' }}>
                <Pressable onPress={() => setUnit(item.id, u)} style={[lstyles.unitOpt, { minWidth: 0, paddingHorizontal: 4 }, active && lstyles.unitOptOn]}
                  accessibilityRole="radio" accessibilityState={{ selected: active }}>
                  <Text style={[lstyles.unitOptTxt, active && lstyles.unitOptTxtOn]} numberOfLines={1}>{u === 'u' ? t('listScreen.unitPiece', 'u') : u}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
        {/* Quantité centrée, sous les unités. */}
        <View style={[lstyles.stepperGrand, { alignSelf: 'center', marginTop: 20, backgroundColor: THEME.card }]}>
          <RepeatButton onPress={() => onMinus(item.id)} onLongAction={() => onMinus(item.id)} style={[lstyles.stepBtnGrand, { borderWidth: 1, borderColor: THEME.border }]} accessibilityLabel={t('listeAvancee.diminuer', 'Diminuer la quantité')}>
            <Ionicons name="remove" size={16} color={THEME.ink} />
          </RepeatButton>
          <QtyInput value={item.qty || 1} onCommit={(q) => setQty(item.id, q)} />
          <RepeatButton onPress={() => onPlus(item.id)} onLongAction={() => onPlus(item.id)} style={[lstyles.stepBtnGrand, { borderWidth: 1, borderColor: THEME.border }]} accessibilityLabel={t('listeAvancee.augmenter', 'Augmenter la quantité')}>
            <Ionicons name="add" size={16} color={THEME.ink} />
          </RepeatButton>
        </View>
        {/* Liste partagée : qui achète cet article (appliqué tout de suite, comme la quantité). */}
        {personnes && personnes.length > 1 && onConfier ? (
          <>
            <Text style={[lstyles.sectionTitre, { marginTop: 16 }]}>{t('listeDirect.qui')}</Text>
            <ChoixPersonne t={t} personnes={personnes} moi={moi} choisie={item.assigne ?? null} onChoisir={(qui) => onConfier(item.id, qui)} />
          </>
        ) : null}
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
