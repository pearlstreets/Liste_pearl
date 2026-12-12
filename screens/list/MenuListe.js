import React from "react";
import { View, Text, TouchableOpacity, Switch } from "react-native";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

function Ligne({ icone, libelle, onPress, danger, droite, etat }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={lstyles.menuLigne}
      accessibilityRole={etat ? 'switch' : 'button'} accessibilityState={etat} accessibilityLabel={libelle}>
      <Ionicons name={icone} size={20} color={danger ? THEME.danger : THEME.brandDark} />
      <Text style={[lstyles.menuTxt, danger && lstyles.menuTxtDanger]} numberOfLines={2}>{libelle}</Text>
      {droite}
    </TouchableOpacity>
  );
}

// Menu ⋯ de Ma Liste : les actions rares, libellés actuels.
export default function MenuListe({
  t, onFermer, nbArticles, toutCoche, toutBarre, nbCoches, modeSelection, hideCrossed,
  onSelectionner, onToutSelectionner, onToutBarrer, onSupprimerSelection, onMasquerBarres,
  onMesListes, onScanner, onEssentiels,
}) {
  return (
    <View style={lstyles.modalBox}>
      <View style={lstyles.feuilleTete}>
        <TexteEquilibre style={[lstyles.modalTitle, { flex: 1, marginBottom: 0 }]}>{t('tabs.myList')}</TexteEquilibre>
        <TouchableOpacity onPress={onFermer} activeOpacity={0.7} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={lstyles.fermerBtn}
          accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')}>
          <Ionicons name="close" size={18} color={THEME.muted} />
        </TouchableOpacity>
      </View>
      {nbArticles > 0 && !modeSelection && (
        <Ligne icone="checkbox-outline" libelle={t('listScreen.selectionner', 'Sélectionner')} onPress={onSelectionner} />
      )}
      {nbArticles > 0 && (
        <Ligne icone="checkmark-done-outline" libelle={t(toutCoche ? 'listScreen.deselectAll' : 'listScreen.selectAll')} onPress={onToutSelectionner} />
      )}
      {nbArticles > 0 && (
        <Ligne icone="checkmark-circle-outline" libelle={t('listScreen.strikeAll')} onPress={onToutBarrer}
          droite={toutBarre ? <Ionicons name="checkmark" size={18} color={THEME.terra} /> : null} />
      )}
      {nbCoches > 0 && (
        <Ligne icone="trash-outline" danger libelle={`${t('listScreen.deleteConfirm')} · ${t('counts.listSelected', { count: nbCoches })}`} onPress={onSupprimerSelection} />
      )}
      {nbArticles > 0 && (
        <Ligne icone="eye-off-outline" libelle={t('listScreen.hideStriked')} onPress={onMasquerBarres} etat={{ checked: !!hideCrossed }}
          droite={(
            <Switch value={!!hideCrossed} onValueChange={onMasquerBarres} pointerEvents="none"
              trackColor={{ true: THEME.terra, false: THEME.borderInput }} thumbColor="#fff" style={{ transform: [{ scale: 0.85 }] }} />
          )} />
      )}
      <Ligne icone="list-outline" libelle={t('listScreen.myLists', 'Mes listes')} onPress={onMesListes} />
      <Ligne icone="scan-outline" libelle={t('listScreen.videScanner')} onPress={onScanner} />
      <Ligne icone="basket-outline" libelle={t('listScreen.videEssentiels')} onPress={onEssentiels} />
    </View>
  );
}
