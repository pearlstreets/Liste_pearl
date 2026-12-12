import React from "react";
import Modal from '../../components/DeuxEcrans';
import { View, Text, Pressable, StyleSheet, ScrollView } from "react-native";
import { MARCHE } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

// Scan : articles lus sur la photo, à cocher avant l'ajout.
export default function FeuilleScan({ t, scanArticles, setScanArticles, scanCoches, ajouterScan }) {
  return (
    <>
      {/* Scan : articles lus sur la photo, à cocher avant l'ajout */}
      <Modal visible={scanArticles !== null} transparent animationType="fade" onRequestClose={() => setScanArticles(null)}>
        <View style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setScanArticles(null)} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.scanFoundTitle')}</TexteEquilibre>
            <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
              {(scanArticles || []).map((a, i) => (
                <Pressable key={a.key} accessibilityRole="checkbox" accessibilityState={{ checked: a.on }}
                  onPress={() => setScanArticles(prev => (prev || []).map(x => x.key === a.key ? { ...x, on: !x.on } : x))}
                  style={[{ flexDirection:'row', alignItems:'center', paddingVertical:12 }, i < scanArticles.length - 1 && { borderBottomWidth:1, borderBottomColor:THEME.border }]}>
                  <Ionicons name={a.on ? 'checkbox' : 'square-outline'} size={22} color={a.on ? MARCHE.terra : THEME.faint} />
                  <Text style={{ flex:1, marginLeft:12, fontSize:15, color:THEME.ink }} numberOfLines={2}>{a.name}</Text>
                  <Text style={{ marginLeft:8, fontSize:14, fontWeight:'600', color:THEME.ink }}>
                    {a.qty} {a.unit === 'u' ? t('listScreen.unitPiece', 'u') : a.unit}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={lstyles.modalRow}>
              <Pressable onPress={() => setScanArticles(null)} style={lstyles.modalCancel}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </Pressable>
              <Pressable onPress={ajouterScan} disabled={scanCoches.length === 0}
                style={[lstyles.modalSave, { opacity: scanCoches.length > 0 ? 1 : 0.5 }]}>
                <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.scanAdd', { count: scanCoches.length })}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
