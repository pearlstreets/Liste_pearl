import React from "react";
import { View, Text, TouchableOpacity, Pressable } from "react-native";
import { listItemPack } from "../../lib/menus/shopping";
import { MARCHE } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { libelleQuantite, quantiteVisible } from "./logiqueListe";

const ZONE = { top: 9, bottom: 9, left: 9, right: 9 };

// Ligne d'un article de Ma liste. UNE seule case à gauche :
// - hors sélection : la case ronde « acheté » (appui = coché / décoché),
//   nom au centre (appui = feuille d'édition, appui long = déplacer),
//   quantité à droite seulement si elle dit quelque chose (« ×2 », « 500 g »).
// - en mode sélection : une case carrée remplace la case ronde, et toute la
//   ligne choisit ou retire l'article.
// `drag` n'est fourni que pour les articles actifs de la liste déplaçable.
function LigneArticle({ item, drag, readOnly, modeSelection, selectionne, t, tMenus, optsPaquet, onToggleSelected, onOpenEdit, onToggleCrossed }) {
  const isCrossed = !!item.crossed;
  const paquet = listItemPack(item, tMenus, optsPaquet);
  const qteVisible = quantiteVisible(item);
  const choix = modeSelection && !isCrossed;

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
        {qteVisible ? (
          <View style={lstyles.qteBtn}>
            <Text style={lstyles.qteTxt} numberOfLines={1}>{qteVisible}</Text>
          </View>
        ) : null}
      </View>
    );
  }

  if (choix) {
    // Mode sélection : toute la ligne est la case à cocher.
    return (
      <Pressable
        onPress={() => onToggleSelected(item.id)}
        onLongPress={drag}
        delayLongPress={220}
        style={({ pressed }) => [lstyles.card, selectionne && lstyles.cardChoisie, pressed && { opacity: 0.9 }]}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!selectionne }} accessibilityLabel={paquet.name}
      >
        <Ionicons name={selectionne ? 'checkbox' : 'square-outline'} size={26} color={selectionne ? THEME.ink : THEME.faint} />
        <View style={{ flex: 1, marginLeft: 12 }}>{nom}</View>
        {qteVisible ? <Text style={[lstyles.qteTxt, { marginLeft: 8, color: THEME.muted }]} numberOfLines={1}>{qteVisible}</Text> : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      onLongPress={drag}
      delayLongPress={220}
      style={({ pressed }) => [lstyles.card, isCrossed && { opacity: 0.62 }, pressed && drag && { opacity: 0.9 }]}
      accessibilityHint={drag ? t('listScreen.dragHint', 'Appui long pour déplacer') : undefined}
    >
      <TouchableOpacity onPress={() => onToggleCrossed(item.id)} activeOpacity={0.7} hitSlop={ZONE}
        accessibilityRole="checkbox" accessibilityState={{ checked: isCrossed }} accessibilityLabel={`${t('listScreen.markBought', 'Marquer comme acheté')}, ${paquet.name}`}>
        {caseAchete}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => onOpenEdit(item, false)} onLongPress={drag} delayLongPress={220} activeOpacity={0.7} style={{ flex: 1, marginLeft: 12, minHeight: 36, justifyContent: 'center' }}
        accessibilityRole="button" accessibilityLabel={`${t('listScreen.editItem')}, ${paquet.name}, ${libelleQuantite(item)}`}>
        {nom}
      </TouchableOpacity>

      {qteVisible ? (
        <TouchableOpacity onPress={() => onOpenEdit(item, true)} activeOpacity={0.7} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }} style={lstyles.qteBtn}
          accessibilityRole="button" accessibilityLabel={`${t('listScreen.quantite', 'Quantité')} ${libelleQuantite(item)}`}>
          <Text style={lstyles.qteTxt} numberOfLines={1}>{qteVisible}</Text>
        </TouchableOpacity>
      ) : null}
    </Pressable>
  );
}

export default React.memo(LigneArticle);
