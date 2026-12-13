import React from "react";
import { View, Text, TouchableOpacity, Pressable } from "react-native";
import { listItemPack } from "../../lib/menus/shopping";
import { MARCHE } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { creerStyles } from "../../components/ui/apparence";
import { libelleQuantite, quantiteVisible, auMinimum } from "./logiqueListe";

const ZONE = { top: 9, bottom: 9, left: 9, right: 9 };
// Boutons −/+ de 26 px : zone de toucher portée à 38 × 34 px.
const ZONE_PAS = { top: 6, bottom: 6, left: 4, right: 4 };

// Ligne d'un article de Ma liste. UNE seule case à gauche :
// - la quantité est écrite DEVANT le nom, en gras vert (« 1 kg Tomates »,
//   « 6 Oeufs ») ; rien devant pour une seule pièce (« Fraises »).
// - hors sélection : la case ronde « acheté » (appui = coché / décoché),
//   nom au centre (appui = feuille d'édition, appui long = déplacer),
//   mini « − + » à droite (un appui = un pas, « 500 g » : pas de 10 ou 100 ;
//   « − » grisé à 1).
// - article barré, mode sélection ou liste en lecture seule : pas de « − + ».
// - en mode sélection : une case carrée remplace la case ronde, et toute la
//   ligne choisit ou retire l'article.
// `drag` n'est fourni que pour les articles actifs de la liste déplaçable.
// `onQte(item, sens)` absent = pas de −/+ ; `onOpenEdit` absent = nom non modifiable
// (liste partagée modifiable : cocher, quantité, glisser seulement).
function LigneArticle({ item, drag, readOnly, modeSelection, selectionne, t, tMenus, optsPaquet, onToggleSelected, onOpenEdit, onToggleCrossed, onQte }) {
  const isCrossed = !!item.crossed;
  const paquet = listItemPack(item, tMenus, optsPaquet);
  const qteVisible = quantiteVisible(item);
  const qteTexte = libelleQuantite(item);
  const choix = modeSelection && !isCrossed;

  const caseAchete = (
    <View style={[lstyles.check, isCrossed && lstyles.checkOn]}>
      {isCrossed ? <Ionicons name="checkmark-sharp" size={16} color={MARCHE.surAccent} /> : null}
    </View>
  );
  const nom = (
    <>
      <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>
        {qteVisible ? <Text style={[styles.qteDevant, isCrossed && styles.qteDevantBarre]}>{qteVisible}{' '}</Text> : null}
        {paquet.name}
      </Text>
      {paquet.detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{paquet.detail}</Text> : null}
    </>
  );

  if (readOnly) {
    // Vue lecture seule d'une liste partagée par quelqu'un d'autre.
    return (
      <View style={[lstyles.card, isCrossed && { opacity: 0.55 }]}>
        {caseAchete}
        <View style={{ flex: 1, marginLeft: 12 }}>{nom}</View>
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
      </Pressable>
    );
  }

  const minimum = auMinimum(item);
  const pas = (onQte && !isCrossed) ? (
    <View style={styles.pas}>
      <TouchableOpacity onPress={() => { if (!minimum) onQte(item, -1); }} disabled={minimum} activeOpacity={0.6} hitSlop={ZONE_PAS}
        style={[styles.pasBtn, minimum && styles.pasBtnOff]}
        accessibilityRole="button" accessibilityState={{ disabled: minimum }}
        accessibilityLabel={`${t('listeAvancee.diminuer', 'Diminuer la quantité')}, ${paquet.name}`}>
        <Ionicons name="remove" size={14} color={THEME.muted} />
      </TouchableOpacity>
      <View style={styles.pasEcart} />
      <TouchableOpacity onPress={() => onQte(item, 1)} activeOpacity={0.6} hitSlop={ZONE_PAS} style={styles.pasBtn}
        accessibilityRole="button" accessibilityLabel={`${t('listeAvancee.augmenter', 'Augmenter la quantité')}, ${paquet.name}`}>
        <Ionicons name="add" size={14} color={THEME.muted} />
      </TouchableOpacity>
    </View>
  ) : null;

  return (
    <Pressable
      onLongPress={drag}
      delayLongPress={220}
      style={({ pressed }) => [lstyles.card, isCrossed && { opacity: 0.62 }, pressed && drag && { opacity: 0.9 }]}
      accessibilityHint={drag ? t('listScreen.dragHint', 'Appui long pour déplacer') : undefined}
    >
      <TouchableOpacity onPress={() => onToggleCrossed(item.id, item)} activeOpacity={0.7} hitSlop={ZONE}
        accessibilityRole="checkbox" accessibilityState={{ checked: isCrossed }} accessibilityLabel={`${t('listScreen.markBought', 'Marquer comme acheté')}, ${paquet.name}`}>
        {caseAchete}
      </TouchableOpacity>

      {onOpenEdit ? (
        <TouchableOpacity onPress={() => onOpenEdit(item, false)} onLongPress={drag} delayLongPress={220} activeOpacity={0.7} style={{ flex: 1, marginLeft: 12, minHeight: 36, justifyContent: 'center' }}
          accessibilityRole="button" accessibilityLabel={`${t('listScreen.editItem')}, ${paquet.name}, ${qteTexte}`}>
          {nom}
        </TouchableOpacity>
      ) : (
        <View style={{ flex: 1, marginLeft: 12, minHeight: 36, justifyContent: 'center' }} accessible accessibilityLabel={`${paquet.name}, ${qteTexte}`}>
          {nom}
        </View>
      )}

      {pas}
    </Pressable>
  );
}

const styles = creerStyles(() => ({
  pas: { flexDirection: 'row', alignItems: 'center', marginLeft: 8, flexShrink: 0 },
  pasBtn: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  pasBtnOff: { opacity: 0.35 },
  pasEcart: { width: 10 },
  qteDevant: { fontWeight: '700', color: THEME.terra },
  qteDevantBarre: { color: THEME.faint },
}));

export default React.memo(LigneArticle);
