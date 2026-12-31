// La grande carte « Maintenant » du mode cuisine : le geste en très grand (« Coupez ») et la consigne entière
// dessous, ou la première phrase en grand si le geste n'est pas sûr ; une ligne par aliment, minuteur. Elle prend toute la place restante et se réduit d'elle-même pour tenir
// sans défiler ; en dernier recours (texte très long, police agrandie), la carte seule défile.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  I18nManager,
  Platform,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { creerStyles } from '../../ui/apparence';
import { useMouvementReduit, SORTIE } from '../../ui/anim';
import TexteEquilibre from '../../ui/TexteEquilibre';
import BoutonLectureVoix from '../BoutonLectureVoix';
import { premierePhrase, longueurVue } from '../../../lib/menus/phrases';
import LignesAliments, { gesteSur, lignesAMontrer } from './LignesAliments';
import useT from '../useT';
import { TAILLES } from '../theme';
import { C, Progression, RappelRemplacement, toucher } from './ui';

const natif = Platform.OS !== 'web';

// Crans de réduction : le titre part d'un cran selon sa longueur, puis tout descend tant que ça déborde.
const TITRES = [35, 31, 27, 24, 21, 19];
// hauteur des images d'une ligne ; sous 48, les aliments passent sur deux colonnes
const IMAGES = [68, 58, 50, 48, 44, 38];
const IMAGES_SERREES = [46, 46, 44, 40, 38, 36];
const TEMPS = [56, 50, 44, 40, 38, 34];
const CRAN_MAX = IMAGES.length - 1;
// au-delà, une ligne par aliment ne tient jamais : deux colonnes d'emblée
const LIGNES_SEULES = 6;

/** Cran de départ du titre selon sa longueur (en lettres latines) et la largeur de l'écran. */
const cranTitre = (longueur, largeur) => {
  const l = longueur * (375 / Math.max(280, Math.min(largeur || 375, 520)));
  if (l <= 48) return 0;
  if (l <= 80) return 1;
  if (l <= 120) return 2;
  if (l <= 180) return 3;
  return 4;
};

/**
 * Passage d'une étape à l'autre : la carte glisse un peu et apparaît (sens 1 : suivante, -1 : retour). À
 * monter avec une key par étape. Animations réduites : rien ne bouge.
 */
export function CarteGlissee({ sens = 1, style, children }) {
  const reduit = useMouvementReduit();
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduit !== false) return undefined;
    a.setValue(0);
    const anim = Animated.timing(a, {
      toValue: 1,
      duration: 240,
      easing: SORTIE,
      useNativeDriver: natif,
    });
    anim.start();
    return () => {
      anim.stop();
      a.setValue(1);
    };
  }, [a, reduit]);
  const depart = 36 * sens * (I18nManager.isRTL ? -1 : 1);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: a,
          transform: [
            { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [depart, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// marges de la carte
const HAUT = 14;
const BAS = 18;
const MARGES = HAUT + BAS;

/**
 * coupe : l'étape vue par coupesDeRecette ({ geste, lignes }), ou null (première phrase en titre, lignes simples).
 * minuteur : { temps, valeur (0..1), pause, fini, labelFini, aide, actions } ou null ; info : ligne sous le texte
 * d'une étape pas encore lancée.
 */
export default function Maintenant({
  etiquette,
  texte,
  lang,
  voix,
  lignes: toutes,
  coupe,
  rappel,
  info,
  minuteur,
  onPlus,
  a11yPlus,
}) {
  const { width, fontScale } = useWindowDimensions();
  const t = useT();
  const geste = gesteSur(coupe);
  const lignes = lignesAMontrer(toutes, coupe, geste);
  // geste en titre : la consigne reste entière dessous, rien ne se perd
  const { titre, suite } = useMemo(
    () => (geste ? { titre: t(`cook.geste.${geste}`), suite: texte } : premierePhrase(texte, lang)),
    [geste, t, texte, lang]
  );
  // aliments déjà coupés : repère du cuisinier, propre à l'étape, sans effet sur « C'est fait »
  const [faits, setFaits] = useState({});
  const cocher = (cle) => {
    toucher('coche');
    setFaits((f) => ({ ...f, [cle]: !f[cle] }));
  };
  const nb = lignes ? lignes.length : 0;
  const [cran, setCran] = useState(0);
  const [vue, setVue] = useState(0);
  // hauteur naturelle du haut (au cran mesuré) et du minuteur, posé en bas : leur somme, pas la vue étirée
  const [mesure, setMesure] = useState({ h: 0, cran: 0 });
  const [hMin, setHMin] = useState(0);
  const besoin = MARGES + mesure.h + (minuteur ? hMin : 0);

  // déborde : un cran de moins, puis nouvelle mesure ; jamais plus petit que le dernier cran
  useEffect(() => {
    if (!vue || !mesure.h || cran >= CRAN_MAX) return undefined;
    if (mesure.cran !== cran) {
      // cran sans effet sur la hauteur : aucune mesure ne viendra, celle d'avant vaut toujours
      const id = setTimeout(() => setMesure((m) => (m.cran === cran ? m : { h: m.h, cran })), 80);
      return () => clearTimeout(id);
    }
    if (besoin > vue + 2) setCran(cran + 1);
    return undefined;
  }, [vue, mesure, besoin, cran]);

  const surVue = (e) => {
    const h = Math.round(e.nativeEvent.layout.height);
    // la place revient (actions d'une cuisson refermées) : on repart en grand
    if (vue && h > vue + 40) setCran(0);
    setVue(h);
  };

  const iTitre = Math.min(
    TITRES.length - 1,
    cranTitre(longueurVue(titre) * Math.min(1.4, fontScale || 1), width) + cran
  );
  const taille = TITRES[iTitre];
  const petit = cran >= 2;
  const aide = petit
    ? ''
    : geste === 'couper'
      ? t('cook.coupe.aide')
      : geste === 'ajouter' && nb > 1
        ? t('cook.coupe.ordre')
        : '';
  const boutonVoix = <BoutonLectureVoix voix={voix} compact />;
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={s.contenu}
      onLayout={surVue}
      showsVerticalScrollIndicator={false}
    >
      <View onLayout={(e) => setMesure({ h: Math.round(e.nativeEvent.layout.height), cran })}>
        {geste ? null : (
          <View style={s.haut}>
            <Text style={s.etiquette} numberOfLines={1}>
              {etiquette}
            </Text>
            {boutonVoix}
          </View>
        )}
        <View style={geste && s.rangTitre}>
          <TexteEquilibre
            key={taille}
            style={[
              s.titre,
              geste && s.titreGeste,
              {
                fontSize: taille,
                lineHeight: Math.round(taille * (lang === 'th' || lang === 'ar' ? 1.4 : 1.16)),
                letterSpacing: taille > 28 && lang !== 'ar' ? -0.6 : 0,
              },
            ]}
            maxFontSizeMultiplier={1.4}
            accessibilityRole="header"
          >
            {titre}
          </TexteEquilibre>
          {geste ? boutonVoix : null}
        </View>
        {suite ? (
          <Text style={[s.suite, geste && s.consigne, petit && s.suitePetit]}>{suite}</Text>
        ) : null}
        <RappelRemplacement
          texte={rappel}
          style={{ marginTop: petit ? 8 : 12, justifyContent: 'flex-start' }}
        />
        {aide ? <Text style={s.aideLignes}>{aide}</Text> : null}
        <LignesAliments
          lignes={lignes}
          coupes={coupe ? coupe.lignes : null}
          geste={geste}
          max={(nb > LIGNES_SEULES ? IMAGES_SERREES : IMAGES)[cran]}
          faits={faits}
          onCocher={cocher}
          style={{ marginTop: petit ? 8 : 10 }}
          onPlus={onPlus}
          a11yPlus={a11yPlus}
          lang={lang}
        />
        {info && cran < CRAN_MAX ? <TexteEquilibre style={s.info}>{info}</TexteEquilibre> : null}
      </View>
      {minuteur ? (
        <View
          style={[s.minuteur, petit && { paddingTop: 10 }]}
          onLayout={(e) => setHMin(Math.round(e.nativeEvent.layout.height))}
        >
          <View style={s.minuteurRang}>
            <Text
              style={[
                s.temps,
                { fontSize: TEMPS[cran], lineHeight: Math.round(TEMPS[cran] * 1.15) },
                minuteur.pause && { color: C.second },
                minuteur.fini && { color: C.orange },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {minuteur.temps}
            </Text>
            <View style={s.actions}>{minuteur.actions}</View>
          </View>
          <Progression valeur={minuteur.valeur} style={{ marginTop: 8 }} />
          {minuteur.fini ? (
            <Text style={s.fini} accessibilityLiveRegion="assertive">
              {minuteur.labelFini}
            </Text>
          ) : null}
          {minuteur.aide && cran < CRAN_MAX ? <Text style={s.aide}>{minuteur.aide}</Text> : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const s = creerStyles(() => ({
  contenu: { flexGrow: 1, paddingHorizontal: TAILLES.marge, paddingTop: HAUT, paddingBottom: BAS },
  haut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    columnGap: 12,
  },
  etiquette: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: C.vert, textAlign: 'left' },
  titre: { fontWeight: '800', color: C.texte, textAlign: 'left', marginTop: 2 },
  rangTitre: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  titreGeste: { flexShrink: 1, marginTop: 0 },
  consigne: { fontSize: 17, lineHeight: 23, fontWeight: '600', marginTop: 4 },
  aideLignes: { fontSize: 14, lineHeight: 19, color: C.second, textAlign: 'left', marginTop: 8 },
  suite: { fontSize: 18, lineHeight: 25, color: C.texte, textAlign: 'left', marginTop: 10 },
  suitePetit: { fontSize: 16, lineHeight: 22, marginTop: 6 },
  info: { fontSize: 15, lineHeight: 21, color: C.second, textAlign: 'left', marginTop: 14 },
  minuteur: { marginTop: 'auto', paddingTop: 16 },
  minuteurRang: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 6,
  },
  temps: {
    fontWeight: '800',
    letterSpacing: -1,
    color: C.texte,
    textAlign: 'left',
    fontVariant: ['tabular-nums'],
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  aide: { fontSize: 13, color: C.second, textAlign: 'left', marginTop: 8 },
  fini: { fontSize: 15, fontWeight: '700', color: C.orange, textAlign: 'left', marginTop: 8 },
}));
