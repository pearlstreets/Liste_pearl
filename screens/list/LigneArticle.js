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
// - hors sélection : la case ronde « acheté » (appui = coché / décoché),
//   nom au centre (appui = feuille d'édition, appui long = déplacer),
//   quantité à droite TOUJOURS visible avec un mini « − 2 + » (un appui = un pas,
//   « 500 g » : pas de 10 ou 100 ; « − » grisé à 1). Appui sur le nombre = feuille
//   d'édition ouverte sur la quantité.
// - article barré, mode sélection ou liste en lecture seule : la quantité seule.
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
      <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>{paquet.name}</Text>
      {paquet.detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{paquet.detail}</Text> : null}
    </>
  );
  // Quantité seule (sans −/+), discrète.
  const qteSeule = (
    <Text style={styles.qteSeule} numberOfLines={1}
      accessibilityLabel={`${t('listScreen.quantite', 'Quantité')} ${qteTexte}`}>{qteTexte}</Text>
  );

  if (readOnly) {
    // Vue lecture seule d'une liste partagée par quelqu'un d'autre.
    return (
      <View style={[lstyles.card, isCrossed && { opacity: 0.55 }]}>
        {caseAchete}
        <View style={{ flex: 1, marginLeft: 12 }}>{nom}</View>
        {qteSeule}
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

  const minimum = auMinimum(item);
  const pas = (onQte && !isCrossed) ? (
    <View style={styles.pas}>
      <TouchableOpacity onPress={() => { if (!minimum) onQte(item, -1); }} disabled={minimum} activeOpacity={0.6} hitSlop={ZONE_PAS}
        style={[styles.pasBtn, minimum && styles.pasBtnOff]}
        accessibilityRole="button" accessibilityState={{ disabled: minimum }}
        accessibilityLabel={`${t('listeAvancee.diminuer', 'Diminuer la quantité')}, ${paquet.name}`}>
        <Ionicons name="remove" size={14} color={THEME.muted} />
      </TouchableOpacity>
      <TouchableOpacity onPress={onOpenEdit ? () => onOpenEdit(item, true) : undefined} disabled={!onOpenEdit} activeOpacity={0.7}
        hitSlop={{ top: 6, bottom: 6 }} accessibilityRole={onOpenEdit ? 'button' : 'text'}
        accessibilityLabel={`${t('listScreen.quantite', 'Quantité')} ${qteTexte}`}>
        <Text style={styles.pasQte} numberOfLines={1}>{qteTexte}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => onQte(item, 1)} activeOpacity={0.6} hitSlop={ZONE_PAS} style={styles.pasBtn}
        accessibilityRole="button" accessibilityLabel={`${t('listeAvancee.augmenter', 'Augmenter la quantité')}, ${paquet.name}`}>
        <Ionicons name="add" size={14} color={THEME.muted} />
      </TouchableOpacity>
    </View>
  ) : qteSeule;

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
  pasQte: { minWidth: 22, maxWidth: 72, textAlign: 'center', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], color: THEME.ink, marginHorizontal: 6 },
  qteSeule: { marginLeft: 8, flexShrink: 0, maxWidth: 80, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], color: THEME.muted },
}));

export default React.memo(LigneArticle);
