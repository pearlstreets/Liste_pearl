import React from "react";
import { View, Text, TouchableOpacity, Pressable } from "react-native";
import RepeatButton from "../../components/ui/RepeatButton";
import { QtyInput } from "../../components/commun/QtyInput";
import { listItemPack } from "../../lib/menus/shopping";
import { MARCHE } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";

// Ligne d'un article de Ma Liste. `drag` n'est fourni que pour les articles actifs
// de la liste déplaçable ; les barrés sont rendus sans lui (pied de liste fixe).
function LigneArticle({ item, drag, readOnly, t, tMenus, optsPaquet, onToggleSelected, onOpenEdit, onMinus, onPlus, onSetQty, onUnitPicker, onToggleCrossed }) {
    const isCrossed = !!item.crossed;
    const paquet = listItemPack(item, tMenus, optsPaquet);
    if (readOnly) {
      // Vue lecture seule d'une liste partagée par quelqu'un d'autre.
      return (
        <View style={[lstyles.card, isCrossed && { opacity: 0.55 }]}>
          <View style={[lstyles.check, item.selected && !isCrossed && lstyles.checkOn]}>
            {item.selected && !isCrossed ? <Ionicons name="checkmark-sharp" size={16} color={MARCHE.surAccent} /> : null}
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>{paquet.name}</Text>
            {paquet.detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{paquet.detail}</Text> : null}
          </View>
          <Text style={lstyles.stepQty} numberOfLines={1}>{(item.qty || 1)}{item.unit && item.unit !== 'u' ? ' ' + item.unit : ''}</Text>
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
      {/* Select checkbox */}
      <TouchableOpacity onPress={() => !isCrossed && onToggleSelected(item.id)} activeOpacity={0.7} hitSlop={{top:9,bottom:9,left:9,right:9}}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!(item.selected && !isCrossed) }} accessibilityLabel={paquet.name}>
        <View style={[lstyles.check, item.selected && !isCrossed && lstyles.checkOn]}>
          {item.selected && !isCrossed ? <Ionicons name="checkmark-sharp" size={16} color={MARCHE.surAccent} /> : null}
        </View>
      </TouchableOpacity>

      {/* Name — tap to edit, appui long pour déplacer la ligne */}
      <TouchableOpacity onPress={() => onOpenEdit(item)} onLongPress={drag} delayLongPress={220} activeOpacity={0.7} style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
        <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>{paquet.name}</Text>
        {paquet.detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{paquet.detail}</Text> : null}
      </TouchableOpacity>

      {/* Quantity stepper */}
      <View style={[lstyles.stepper, isCrossed && { opacity: 0.5 }]}>
        <RepeatButton onPress={() => !isCrossed && onMinus(item.id)} onLongAction={() => !isCrossed && onMinus(item.id)} style={lstyles.stepBtn}><Ionicons name="remove" size={14} color={THEME.ink} /></RepeatButton>
        {isCrossed ? (
          <Text style={lstyles.stepQty} numberOfLines={1}>{item.qty || 1}</Text>
        ) : (
          <QtyInput value={item.qty || 1} onCommit={(q) => onSetQty(item.id, q)} />
        )}
        <RepeatButton onPress={() => !isCrossed && onPlus(item.id)} onLongAction={() => !isCrossed && onPlus(item.id)} style={lstyles.stepBtn}><Ionicons name="add" size={14} color={THEME.ink} /></RepeatButton>
      </View>

      {/* Unit chip — tap to choose kg/g/L/mL/cL/mg */}
      <TouchableOpacity
        onPress={() => !isCrossed && onUnitPicker(item.id)}
        activeOpacity={0.7}
        disabled={isCrossed}
        hitSlop={{top:6,bottom:6,left:4,right:4}}
        style={[lstyles.unitChip, (item.unit && item.unit !== 'u') && lstyles.unitChipOn, isCrossed && { opacity: 0.5 }]}
      >
        <Text style={[lstyles.unitChipTxt, (item.unit && item.unit !== 'u') && lstyles.unitChipTxtOn]} numberOfLines={1}>
          {item.unit && item.unit !== 'u' ? item.unit : t('listScreen.unitPiece', 'u')}
        </Text>
      </TouchableOpacity>

      {/* Done toggle */}
      <TouchableOpacity onPress={() => onToggleCrossed(item.id)} activeOpacity={0.7} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} style={{ marginLeft: 8 }}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!isCrossed }} accessibilityLabel={t('listScreen.markBought', 'Marquer comme acheté')}>
        <View style={[lstyles.doneBtn, isCrossed && lstyles.doneBtnOn]}>
          <Ionicons name="checkmark" size={15} color={isCrossed ? MARCHE.surAccent : THEME.faint} />
        </View>
      </TouchableOpacity>
    </Pressable>
    );
}

export default React.memo(LigneArticle);
