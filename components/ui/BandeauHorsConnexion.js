// Bandeau discret « Hors connexion », posé en haut de l'app sous la barre d'état (app/Racine.js). Il
// apparaît en fondu quand le système dit que le réseau est coupé et disparaît au retour. Sans le module
// natif netinfo (ancien binaire), lib/natif/reseau.js ne s'abonne pas : le bandeau ne s'affiche jamais.
import React from 'react';
import { Animated, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from './IoniconsSens';
import { MARCHE, RAYON, TYPO, ESPACE } from './marche';
import { creerStyles } from './apparence';
import { ecouterReseau, lireConnexion } from '../../lib/natif/reseau';

export default function BandeauHorsConnexion() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [horsLigne, setHorsLigne] = React.useState(false);
  const opacite = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    let vivant = true;
    lireConnexion().then((c) => vivant && setHorsLigne(!c)).catch(() => {});
    const fin = ecouterReseau((c) => setHorsLigne(!c));
    return () => {
      vivant = false;
      fin();
    };
  }, []);

  // Monté tant que le fondu de sortie n'est pas fini : le bandeau s'efface au lieu de disparaître d'un coup.
  const [monte, setMonte] = React.useState(false);
  React.useEffect(() => {
    if (horsLigne) setMonte(true);
    const anim = Animated.timing(opacite, { toValue: horsLigne ? 1 : 0, duration: 220, useNativeDriver: true });
    anim.start(({ finished }) => {
      if (finished && !horsLigne) setMonte(false);
    });
    return () => anim.stop();
  }, [horsLigne, opacite]);

  if (!horsLigne && !monte) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.cadre, { top: insets.top + ESPACE.xs, opacity: opacite }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      accessibilityLabel={t('reseau.horsConnexion')}
    >
      <View style={styles.pilule}>
        <Ionicons name="cloud-offline-outline" size={14} color={MARCHE.bg} />
        <Text style={styles.texte} numberOfLines={1}>
          {t('reseau.horsConnexion')}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = creerStyles(() => ({
  cadre: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 1000, elevation: 1000 },
  pilule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.ink,
    borderRadius: RAYON.pilule,
    paddingHorizontal: ESPACE.m,
    paddingVertical: 6,
  },
  texte: { ...TYPO.boutonPetit, fontSize: 12, color: MARCHE.bg, marginLeft: 6 },
}));
