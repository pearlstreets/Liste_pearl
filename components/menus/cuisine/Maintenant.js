// La grande carte « Maintenant » du mode cuisine : une action à la fois, son geste en très grand (« Coupez »), une
// carte par aliment, ses repères en pastilles, minuteur. Jamais de paragraphe : la consigne entière s'ouvre par
// « Voir la consigne ». Elle prend toute la place restante et se réduit d'elle-même pour tenir sans défiler ; en
// dernier recours (police agrandie), la carte seule défile.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  I18nManager,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { creerStyles } from '../../ui/apparence';
import { useMouvementReduit, SORTIE } from '../../ui/anim';
import TexteEquilibre from '../../ui/TexteEquilibre';
import BoutonLectureVoix from '../BoutonLectureVoix';
import { longueurVue } from '../../../lib/menus/phrases';
import LignesAliments, { pastilles, titreAction, titreComplet } from './LignesAliments';
import useT from '../useT';
import { TAILLES } from '../theme';
import { C, Progression, RappelRemplacement, toucher } from './ui';

const natif = Platform.OS !== 'web';

// Crans de réduction : le titre part d'un cran selon sa longueur, puis tout descend tant que ça déborde.
const TITRES = [35, 31, 27, 24, 21, 19];
const TEMPS = [56, 50, 44, 40, 38, 34];
const PLUS_PETIT = TITRES.length - 1;
const CRAN_MAX = PLUS_PETIT + 1; // dernier recours : les cartes passent sur deux colonnes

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

/** Remplissage du segment de l'étape à l'action i sur n : 0,2 à la première, il avance avec les suivantes. */
export const partActions = (i, n) => 0.2 + 0.6 * (n > 1 ? i / n : 0);

// marges de la carte
const HAUT = 14;
const BAS = 18;
const MARGES = HAUT + BAS;

/**
 * action : celle de actionsDesEtapes, ou null (première phrase en titre, lignes simples) ; texte : l'étape entière,
 * jamais affichée ici ; etiquette : ligne au-dessus du titre, facultative ; onConsigne : ouvre le texte entier.
 * minuteur : { temps, valeur (0..1), pause, fini, labelFini, aide, actions } ou null ; info : ligne sous le texte
 * d'une étape pas encore lancée.
 */
export default function Maintenant({
  etiquette,
  texte,
  lang,
  voix,
  lignes,
  action,
  onConsigne,
  rappel,
  info,
  minuteur,
  onPlus,
  a11yPlus,
}) {
  const { width, fontScale } = useWindowDimensions();
  const t = useT();
  const titre = useMemo(() => titreAction(action, texte, lang, t), [action, texte, lang, t]);
  const complet = useMemo(() => titreComplet(action, texte, lang), [action, texte, lang]);
  const reperes = pastilles(action && action.reperes, t, lang);
  // aliments déjà coupés : repère du cuisinier, propre à l'action, sans effet sur « C'est fait »
  const [faits, setFaits] = useState({});
  const cocher = (cle) => {
    toucher('coche');
    setFaits((f) => ({ ...f, [cle]: !f[cle] }));
  };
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
  const temps = TEMPS[Math.min(cran, PLUS_PETIT)];
  const petit = cran >= 2;
  const boutonVoix = <BoutonLectureVoix voix={voix} compact />;
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={s.contenu}
      onLayout={surVue}
      showsVerticalScrollIndicator={false}
    >
      <View onLayout={(e) => setMesure({ h: Math.round(e.nativeEvent.layout.height), cran })}>
        {etiquette ? (
          <Text style={s.etiquette} numberOfLines={1}>
            {etiquette}
          </Text>
        ) : null}
        <View style={s.rangTitre}>
          <TexteEquilibre
            key={taille}
            style={[
              s.titre,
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
          {boutonVoix}
        </View>
        <RappelRemplacement
          texte={rappel}
          style={{ marginTop: petit ? 8 : 12, justifyContent: 'flex-start' }}
        />
        <LignesAliments
          lignes={lignes}
          coupes={action ? action.lignes : null}
          geste={action ? action.geste : null}
          cran={cran}
          faits={faits}
          onCocher={cocher}
          style={{ marginTop: petit ? 8 : 10 }}
          onPlus={onPlus}
          a11yPlus={a11yPlus}
          lang={lang}
        />
        {reperes.length ? (
          <View style={[s.reperes, petit && s.reperesPetit]}>
            {reperes.map((r) => (
              <View key={r.cle} style={[s.repere, petit && s.reperePetit]}>
                <Ionicons name={r.icone} size={petit ? 19 : 24} color={C.vert} />
                <Text style={[s.repereTxt, petit && s.repereTxtPetit]} maxFontSizeMultiplier={1.5}>
                  {r.texte}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {onConsigne && !complet ? (
          <TouchableOpacity
            style={s.consigne}
            onPress={onConsigne}
            accessibilityRole="button"
            accessibilityLabel={t('cook.consigne')}
          >
            <Ionicons name="document-text-outline" size={18} color={C.second} />
            <Text style={s.consigneTxt}>{t('cook.consigne')}</Text>
          </TouchableOpacity>
        ) : null}
        {info && cran < PLUS_PETIT ? <TexteEquilibre style={s.info}>{info}</TexteEquilibre> : null}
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
                { fontSize: temps, lineHeight: Math.round(temps * 1.15) },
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
          {minuteur.aide && cran < PLUS_PETIT ? <Text style={s.aide}>{minuteur.aide}</Text> : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const s = creerStyles(() => ({
  contenu: { flexGrow: 1, paddingHorizontal: TAILLES.marge, paddingTop: HAUT, paddingBottom: BAS },
  etiquette: { fontSize: 15, fontWeight: '700', color: C.vert, textAlign: 'left' },
  titre: { fontWeight: '800', color: C.texte, textAlign: 'left', flexShrink: 1 },
  rangTitre: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    columnGap: 12,
  },
  reperes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  reperesPetit: { gap: 8, marginTop: 8 },
  repere: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    minHeight: 52,
    columnGap: 8,
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.filet,
    backgroundColor: C.carte,
  },
  reperePetit: { minHeight: 40, paddingHorizontal: 12, borderRadius: 14 },
  repereTxt: { flexShrink: 1, fontSize: 20, fontWeight: '800', color: C.texte, textAlign: 'left' },
  repereTxtPetit: { fontSize: 16 },
  consigne: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: 44,
    minWidth: 44,
    columnGap: 6,
    marginTop: 6,
  },
  consigneTxt: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
    color: C.second,
    textAlign: 'left',
  },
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
