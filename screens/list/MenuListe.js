import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';

function Ligne({ icone, libelle, onPress, danger, droite, choix }) {
  // `choix` (booléen) : ligne d'un choix exclusif (radio), cochée quand vrai.
  const radio = typeof choix === 'boolean';
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={lstyles.menuLigne}
      accessibilityRole={radio ? 'radio' : 'button'} accessibilityState={radio ? { selected: choix } : undefined}
      accessibilityLabel={libelle}>
      <Ionicons name={icone} size={20} color={danger ? THEME.danger : THEME.brandDark} />
      <Text style={[lstyles.menuTxt, danger && lstyles.menuTxtDanger]} numberOfLines={2}>{libelle}</Text>
      {droite}
    </TouchableOpacity>
  );
}

// Menu ⋯ de Ma liste : les actions rares. « Masquer les articles barrés » est
// devenu le titre repliable « Achetés (n) » en bas de la liste. « Sans regroupement » /
// « Par rayon » : choix exclusif, coché selon l'état (préférence mémorisée) ;
// `onParRayon(vrai | faux)`.
export default function MenuListe({
  t, onFermer, nbArticles, toutBarre, modeSelection,
  onSelectionner, onToutBarrer, onEssentiels, parRayon, onParRayon,
}) {
  return (
    <View style={[lstyles.modalBox, { flexShrink: 1 }]}>
      <View style={lstyles.feuilleTete}>
        <TexteEquilibre style={[lstyles.modalTitle, { flex: 1, marginBottom: 0 }]}>{t('listScreen.plusDOptions', "Plus d'options")}</TexteEquilibre>
        <TouchableOpacity onPress={onFermer} activeOpacity={0.7} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={lstyles.fermerBtn}
          accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')}>
          <Ionicons name="close" size={18} color={THEME.muted} />
        </TouchableOpacity>
      </View>
      {nbArticles > 0 && !modeSelection && (
        <Ligne icone="checkbox-outline" libelle={t('listScreen.selectionner', 'Sélectionner')} onPress={onSelectionner} />
      )}
      {nbArticles > 0 && (
        <Ligne icone="checkmark-circle-outline" libelle={t('listScreen.strikeAll')} onPress={onToutBarrer}
          droite={toutBarre ? <Ionicons name="checkmark" size={18} color={THEME.terra} /> : null} />
      )}
      {nbArticles > 0 && onParRayon && (
        <>
          <Ligne icone="list-outline" libelle={t('listeAvancee.sansRegroupement', 'Sans regroupement')} onPress={() => onParRayon(false)}
            choix={!parRayon} droite={!parRayon ? <Ionicons name="checkmark" size={18} color={THEME.terra} /> : null} />
          <Ligne icone="albums-outline" libelle={t('listeAvancee.parRayon', 'Par rayon')} onPress={() => onParRayon(true)}
            choix={!!parRayon} droite={parRayon ? <Ionicons name="checkmark" size={18} color={THEME.terra} /> : null} />
        </>
      )}
      <Ligne icone="basket-outline" libelle={t('listScreen.videEssentiels')} onPress={onEssentiels} />
    </View>
  );
}
