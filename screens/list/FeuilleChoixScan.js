import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

function Choix({ icone, libelle, onPress }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={lstyles.menuLigne}
      accessibilityRole="button" accessibilityLabel={libelle}>
      <Ionicons name={icone} size={20} color={THEME.brandDark} />
      <Text style={lstyles.menuTxt} numberOfLines={2}>{libelle}</Text>
    </TouchableOpacity>
  );
}

// Bouton Scan de Ma Liste : lire un code (QR ou code-barres), prendre une photo, ou en choisir une.
// `onCode` absent (téléphone sans lecteur de code) : la ligne n'apparaît pas.
export default function FeuilleChoixScan({ t, onFermer, onCode, onPhoto, onGalerie }) {
  return (
    <View style={[lstyles.modalBox, { flexShrink: 1 }]}>
      <View style={lstyles.feuilleTete}>
        <TexteEquilibre style={[lstyles.modalTitle, { flex: 1, marginBottom: 0 }]}>{t('listScreen.scan')}</TexteEquilibre>
        <TouchableOpacity onPress={onFermer} activeOpacity={0.7} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={lstyles.fermerBtn}
          accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')}>
          <Ionicons name="close" size={18} color={THEME.muted} />
        </TouchableOpacity>
      </View>
      {onCode && <Choix icone="qr-code-outline" libelle={t('natif.scannerCode')} onPress={onCode} />}
      <Choix icone="camera-outline" libelle={t('menus.cook.v2.end.photo')} onPress={onPhoto} />
      <Choix icone="image-outline" libelle={t('menus.myRecipes.addPhoto')} onPress={onGalerie} />
      <TexteEquilibre style={{ marginTop: 12, fontSize: 13, color: THEME.muted }}>{t('listScreen.scanAide')}</TexteEquilibre>
    </View>
  );
}
