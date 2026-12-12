import React from "react";
import { View, Text, TouchableOpacity, Pressable } from "react-native";
import { listItemPack } from "../../lib/menus/shopping";
import { MARCHE } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { libelleQuantite } from "./logiqueListe";

const ZONE = { top: 9, bottom: 9, left: 9, right: 9 };

// Ligne d'un article de Ma Liste : case ronde « acheté » à gauche, nom et
// détail au centre (appui = feuille d'édition, appui long = déplacer), quantité
// et unité en texte à droite (appui = feuille d'édition sur la quantité).
// En mode sélection, une case carrée « sélectionné » précède la case ronde.
// `drag` n'est fourni que pour les articles actifs de la liste déplaçable.
function LigneArticle({ item, drag, readOnly, modeSelection, t, tMenus, optsPaquet, onToggleSelected, onOpenEdit, onToggleCrossed }) {
  const isCrossed = !!item.crossed;
  const paquet = listItemPack(item, tMenus, optsPaquet);
  const qte = libelleQuantite(item);
  const coche = !!(item.selected && !isCrossed);

  const caseAchete = (
    <View style={[lstyles.check, isCrossed && lstyles.checkOn]}>
      {isCrossed ? <Ionicons name="checkmark-sharp" size={16} color={MARCHE.surAccent} /> : null}
    </View>
  );
  const nom = (
    <>
      <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>{paquet.name}</Text>
      {paquet.detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{paquet.detail}</Text> : null}
    </>
  );

  if (readOnly) {
    // Vue lecture seule d'une liste partagée par quelqu'un d'autre.
    return (
      <View style={[lstyles.card, isCrossed && { opacity: 0.55 }]}>
        {caseAchete}
        <View style={{ flex: 1, marginLeft: 12 }}>{nom}</View>
        <View style={lstyles.qteBtn}>
          <Text style={lstyles.qteTxt} numberOfLines={1}>{qte}</Text>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      onLongPress={drag}
      delayLongPress={220}
      style={({ pressed }) => [lstyles.card, isCrossed && { opacity: 0.62 }, pressed && drag && { opacity: 0.9 }]}
      accessibilityHint={drag ? t('listScreen.dragHint', 'Appui long pour déplacer') : undefined}
    >
      {modeSelection && !isCrossed ? (
        <TouchableOpacity onPress={() => onToggleSelected(item.id)} activeOpacity={0.7} hitSlop={ZONE} style={lstyles.caseSelection}
          accessibilityRole="checkbox" accessibilityState={{ checked: coche }} accessibilityLabel={paquet.name}>
          <Ionicons name={coche ? 'checkbox' : 'square-outline'} size={24} color={coche ? THEME.ink : THEME.faint} />
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity onPress={() => onToggleCrossed(item.id)} activeOpacity={0.7} hitSlop={ZONE}
        accessibilityRole="checkbox" accessibilityState={{ checked: isCrossed }} accessibilityLabel={`${t('listScreen.markBought', 'Marquer comme acheté')}, ${paquet.name}`}>
        {caseAchete}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => onOpenEdit(item, false)} onLongPress={drag} delayLongPress={220} activeOpacity={0.7} style={{ flex: 1, marginLeft: 12 }}
        accessibilityRole="button" accessibilityLabel={`${t('listScreen.editItem')}, ${paquet.name}`}>
        {nom}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => onOpenEdit(item, true)} activeOpacity={0.7} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }} style={lstyles.qteBtn}
        accessibilityRole="button" accessibilityLabel={`${t('listScreen.quantite', 'Quantité')} ${qte}`}>
        <Text style={lstyles.qteTxt} numberOfLines={1}>{qte}</Text>
      </TouchableOpacity>
    </Pressable>
  );
}

export default React.memo(LigneArticle);
