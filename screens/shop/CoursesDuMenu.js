import React from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { allerA } from "../../app/onglets";
import { AvecMenus } from "../../components/menus/MenusPartage";
import { useMenus } from "../../components/menus/MenusContext";
import useT from "../../components/menus/useT";
import { ErrorBox, Loading, Empty, PrimaryButton } from "../../components/menus/ui";
import ShoppingScreen from "../../components/menus/ShoppingScreen";

// Courses du menu (source « Menus » de « À acheter »), dans leur propre module : AcheterScreen
// ne le charge (require paresseux) qu'à la première ouverture de cette source, avec le moteur des Menus.

// Mêmes états que l'onglet Menus (erreur avec Réessayer, chargement) avant la liste. Présentation pas
// faite : renvoi vers Menus (la présentation plein écran ne tient pas dans une
// partie de liste qui défile).
function CoursesContenu({ navigation, vue }) {
  const t = useT();
  const { t: tg } = useTranslation();
  const m = useMenus();
  const ouvrirSemaine = React.useCallback(() => {
    allerA(navigation, 'menus', { segment: 'week', n: Date.now() });
  }, [navigation]);
  if (m && m.loadError) {
    return <ErrorBox text={t('week.error')} onRetry={m.reload} />;
  }
  if (!m || !m.ready) return <View style={{ paddingVertical: 32 }}><Loading /></View>;
  if (!m.onboarded) {
    return (
      <Empty icon="basket-outline" title={t('shop.noneTitle')} text={t('shop.noneText')}
        action={<PrimaryButton icon="restaurant-outline" label={tg('tabs.menus')} onPress={ouvrirSemaine} />} />
    );
  }
  return <ShoppingScreen navigation={navigation} onOpenPlan={ouvrirSemaine} vueDemandee={vue} />;
}

function CoursesDuMenu(props) {
  return <AvecMenus><CoursesContenu {...props} /></AvecMenus>;
}

export default CoursesDuMenu;
