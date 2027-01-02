import React from "react";
import { View, Text, TouchableOpacity, Pressable, Animated } from "react-native";
import { listItemPack } from "../../lib/menus/shopping";
import { nomAffiche } from "../../lib/nomArticle";
import { MARCHE } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { creerStyles } from "../../components/ui/apparence";
import { precisionPropre } from "../../lib/fusionListe";
import { libelleQuantite, quantiteVisible, auMinimum } from "./logiqueListe";
import { PastillePersonne } from "./Personnes";
import { usePop, useMouvementReduit, DUREES, SORTIE } from "../../components/ui/anim";

const ZONE = { top: 9, bottom: 9, left: 9, right: 9 };
// Boutons −/+ de 32 px : zone de toucher portée à 44 × 44 px.
const ZONE_PAS = { top: 6, bottom: 6, left: 6, right: 6 };
// Article coché il y a moins de ce délai : on joue l'animation de coche (la ligne cochée est un
// nouveau montage dans la section « Achetés », le geste se repère donc par `crossedAt`).
const COCHE_RECENTE_MS = 800;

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
// `confie` : personne à qui l'article est confié (sa photo ou son initiale avant « − + »),
// `libelleConfie` : la même chose pour le lecteur d'écran. `libelleNom` : rôle de l'appui sur le nom.
function LigneArticle({ item, confie, libelleConfie, libelleNom, drag, readOnly, modeSelection, selectionne, langue, t, tMenus, optsPaquet, onToggleSelected, onOpenEdit, onToggleCrossed, onQte }) {
  const isCrossed = !!item.crossed;
  // Nom dans la langue de l'app (essentiels, ingrédients de Menus) ; le nom enregistré ne change pas.
  const nomLangue = nomAffiche(item, langue);
  const paquet = listItemPack(nomLangue === item.name ? item : { ...item, name: nomLangue, menusPackFor: item.menusPackFor === item.name ? nomLangue : null }, tMenus, optsPaquet);
  // Détail du paquet et précision (« demi-écrémé ») : une seule ligne sous le nom.
  const precision = precisionPropre(item.precision);
  const detail = [paquet.detail, precision].filter(Boolean).join(' · ');
  const nomLu = precision ? `${paquet.name}, ${precision}` : paquet.name;
  const qteVisible = quantiteVisible(item);
  const qteTexte = libelleQuantite(item);
  const choix = modeSelection && !isCrossed;

  // Coche animée : pop de la case et nom barré qui apparaît en fondu (rendu final inchangé).
  const reduit = useMouvementReduit();
  const [cocheRecente, setCocheRecente] = React.useState(false);
  React.useEffect(() => {
    setCocheRecente(isCrossed && Date.now() - (Number(item.crossedAt) || 0) < COCHE_RECENTE_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCrossed]);
  const popCase = usePop(cocheRecente);
  const fonduNom = React.useRef(new Animated.Value(1)).current;
  React.useEffect(() => {
    if (!cocheRecente || reduit !== false) return undefined;
    fonduNom.setValue(0.3);
    const a = Animated.timing(fonduNom, { toValue: 1, duration: DUREES.moyen, easing: SORTIE, useNativeDriver: true });
    a.start();
    // Arrêt (décoché tout de suite ou démontage) : retour à l'opacité normale.
    return () => { a.stop(); fonduNom.setValue(1); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cocheRecente]);

  const caseAchete = (
    <Animated.View style={[lstyles.check, isCrossed && lstyles.checkOn, { transform: [{ scale: popCase }] }]}>
      {isCrossed ? <Ionicons name="checkmark-sharp" size={16} color={MARCHE.surAccent} /> : null}
    </Animated.View>
  );
  const nom = (
    <Animated.View style={{ opacity: fonduNom }}>
      <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>
        {qteVisible ? <Text style={[styles.qteDevant, isCrossed && styles.qteDevantBarre]}>{qteVisible}{' '}</Text> : null}
        {paquet.name}
      </Text>
      {detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{detail}</Text> : null}
    </Animated.View>
  );

  if (readOnly) {
    // Vue lecture seule d'une liste partagée par quelqu'un d'autre.
    return (
      <View style={[lstyles.card, isCrossed && { opacity: 0.45 }]}>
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
        accessibilityRole="checkbox" accessibilityState={{ checked: !!selectionne }} accessibilityLabel={nomLu}
      >
        <Ionicons name={selectionne ? 'checkbox' : 'square-outline'} size={26} color={selectionne ? THEME.ink : THEME.faint} />
        <View style={{ flex: 1, marginLeft: 12 }}>{nom}</View>
      </Pressable>
    );
  }

  const lu = `${nomLu}, ${qteTexte}${confie && libelleConfie ? `, ${libelleConfie}` : ''}`;
  const minimum = auMinimum(item);
  const pas = (onQte && !isCrossed) ? (
    <View style={styles.pas}>
      <TouchableOpacity onPress={() => { if (!minimum) onQte(item, -1); }} disabled={minimum} activeOpacity={0.6} hitSlop={ZONE_PAS}
        style={[styles.pasBtn, minimum && styles.pasBtnOff]}
        accessibilityRole="button" accessibilityState={{ disabled: minimum }}
        accessibilityLabel={`${t('listeAvancee.diminuer', 'Diminuer la quantité')}, ${paquet.name}`}>
        <Ionicons name="remove" size={16} color={THEME.ink} />
      </TouchableOpacity>
      <View style={styles.pasEcart} />
      <TouchableOpacity onPress={() => onQte(item, 1)} activeOpacity={0.6} hitSlop={ZONE_PAS} style={styles.pasBtn}
        accessibilityRole="button" accessibilityLabel={`${t('listeAvancee.augmenter', 'Augmenter la quantité')}, ${paquet.name}`}>
        <Ionicons name="add" size={16} color={THEME.ink} />
      </TouchableOpacity>
    </View>
  ) : null;

  return (
    <Pressable
      onLongPress={drag}
      delayLongPress={220}
      style={({ pressed }) => [lstyles.card, isCrossed && { opacity: 0.45 }, pressed && drag && { opacity: 0.9 }]}
      accessibilityHint={drag ? t('listScreen.dragHint', 'Appui long pour déplacer') : undefined}
    >
      <TouchableOpacity onPress={() => onToggleCrossed(item.id, item)} activeOpacity={0.7} hitSlop={ZONE}
        accessibilityRole="checkbox" accessibilityState={{ checked: isCrossed }} accessibilityLabel={`${t('listScreen.markBought', 'Marquer comme acheté')}, ${paquet.name}`}>
        {caseAchete}
      </TouchableOpacity>

      {onOpenEdit ? (
        <TouchableOpacity onPress={() => onOpenEdit(item, false)} onLongPress={drag} delayLongPress={220} activeOpacity={0.7} style={{ flex: 1, marginLeft: 12, minHeight: 36, justifyContent: 'center' }}
          accessibilityRole="button" accessibilityLabel={`${libelleNom || t('listScreen.editItem')}, ${lu}`}>
          {nom}
        </TouchableOpacity>
      ) : (
        <View style={{ flex: 1, marginLeft: 12, minHeight: 36, justifyContent: 'center' }} accessible accessibilityLabel={lu}>
          {nom}
        </View>
      )}

      {confie ? <View style={styles.confie}><PastillePersonne personne={confie} petite /></View> : null}
      {pas}
    </Pressable>
  );
}

const styles = creerStyles(() => ({
  confie: { marginLeft: 8, flexShrink: 0 },
  pas: { flexDirection: 'row', alignItems: 'center', marginLeft: 8, flexShrink: 0 },
  pasBtn: { width: 32, height: 32, minWidth: 32, borderRadius: 16, flexShrink: 0, backgroundColor: THEME.subtle, alignItems: 'center', justifyContent: 'center' },
  pasBtnOff: { opacity: 0.35 },
  pasEcart: { width: 10 },
  qteDevant: { fontWeight: '700', color: THEME.terra },
  qteDevantBarre: { color: THEME.faint },
}));

export default React.memo(LigneArticle);
