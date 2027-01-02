// Accueil Muscu, ruban d'élan (sous le héros) : carte blanche à deux cases. Case 1 : semaines d'affilée (flamme
// et grand chiffre ; à zéro, jamais de 0 affiché mais « Lancez votre série »). Case 2 : anneau de l'objectif de
// la semaine qui se REMPLIT de 0 vers sa valeur (le conteneur ne tourne pas). Dessous, un seul message choisi
// par messageElan (danger, objectif atteint, médaille proche, séances qui restent). Touché, il ouvre Progrès.
// Objectif atteint : or, rebond et vibration une fois par semaine (claimProposal), bouton de partage.
// Réutilisé par l'accueil Menus : t et textes (unités, message, a11y) passés en props, hors du contexte Muscu.
import React, { memo, useEffect, useRef } from 'react';
import { Animated, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, Card, RingTimer, MARCHE, useRangeeSens, MAX_FONT } from './kit';
import { ESPACE, RAYON } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import { claimProposal } from '../../../services/partageMenus';
import { succes } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { messageElan } from '../../../lib/menus/muscuSerie';
import ShareLink from '../ShareLink';
import { useCompteur, usePulsation, useProgresAnime, rebondir } from './useMouvementReduit';

/** Or de l'objectif atteint (anneau et flamme). */
export const OR = '#FFC83D';
/** Texte du bandeau de danger : orange doux, lu au rendu (clair ou sombre). */
export const orangeTexte = () => (SOMBRE ? '#FFC88A' : '#7A4300');

const ANNEAU = 64;
const EPAISSEUR = 8;
const NUM = { fontVariant: ['tabular-nums'] };

/** Anneau de l'objectif : se remplit de 0 vers progres ; point de départ vert fluo quand rien n'est fait. */
const AnneauObjectif = memo(function AnneauObjectif({ progres, couleur, cle, reduit, children }) {
  const p = useProgresAnime(progres, { cle, reduit });
  return (
    <View style={s.anneau}>
      <RingTimer
        progress={p}
        size={ANNEAU}
        thickness={EPAISSEUR}
        color={couleur}
        trackColor={A.line}
      >
        {children}
      </RingTimer>
      {progres <= 0 ? (
        <View pointerEvents="none" style={[s.pointDepart, { backgroundColor: MARCHE.accent }]} />
      ) : null}
    </View>
  );
});

export default memo(function RubanElan({
  resume,
  lundi,
  today,
  danger,
  onPress,
  anime = false,
  reduit = true,
  lecture = false,
  partageLabel,
  partageMessage,
  onObjectifFete,
  // Autre écran que Muscu : traduction, textes déjà traduits, clé de la fête de la semaine, partage visible.
  t: tProp,
  textes,
  cleFete = 'muscu-objectif',
  partageVisible,
  // Rien de prévu (Menus, semaine sans repas avec plat) : anneau vide avec « — » au lieu de « 0/1 ».
  objectifVide = false,
}) {
  const ctx = useMuscu();
  const t = tProp || ctx.t;
  const tx = textes || {};
  const rangee = useRangeeSens();
  const semaines = (resume && resume.semaines) || 0;
  const seances = (resume && resume.seances) || 0;
  const objectif = Math.max(1, (resume && resume.objectif) || 1);
  const atteint = !objectifVide && seances >= objectif;
  const progres = objectifVide ? 0 : Math.min(1, seances / objectif);
  const msg =
    tx.message !== undefined ? tx.message : messageElan({ semaines, seances, objectif, danger });
  const enDanger = !!msg && (msg.danger || msg.cle === 'muscu.serie_danger');

  const chiffre = useCompteur(semaines, { cle: `${today}:serie`, duree: 600, reduit });
  const flamme = usePulsation(anime && semaines > 0, { haut: 1.08, periode: 1600 });

  // Objectif atteint : rebond et vibration une seule fois par semaine (mémoire locale par lundi).
  const rebond = useRef(new Animated.Value(1)).current;
  // Réglage lu via une ref : sa réponse asynchrone ne relance pas l'effet (la clé de la semaine serait consommée sans fête).
  const reduitRef = useRef(reduit);
  reduitRef.current = reduit;
  useEffect(() => {
    if (!atteint || !lundi) return undefined;
    let vivant = true;
    claimProposal(`${cleFete}:${lundi}`).then((ok) => {
      if (!vivant || !ok) return;
      if (reduitRef.current === false) rebondir(rebond, 1.06);
      try {
        succes();
      } catch {}
      // objectif de la semaine atteint (une fois par semaine)
      jouerSon('objectif_semaine');
      if (onObjectifFete) onObjectifFete();
    });
    return () => {
      vivant = false;
    };
    // onObjectifFete : rappel du parent, sa nouvelle identité ne relance rien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atteint, lundi, rebond, cleFete]);

  // Message de danger : un seul balancement à l'apparition.
  const balance = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enDanger || reduit !== false) return undefined;
    const pas = (x) =>
      Animated.timing(balance, { toValue: x, duration: 70, useNativeDriver: true });
    const anim = Animated.sequence([pas(4), pas(-4), pas(0)]);
    anim.start();
    return () => anim.stop();
  }, [enDanger, reduit, balance]);

  const couleur = atteint ? OR : MARCHE.accent;
  const a11y = tx.a11y || t('muscu.serie_a11y', { count: semaines, n: seances, goal: objectif });
  const avecPartage =
    (partageVisible !== undefined ? !!partageVisible : atteint && semaines >= 1) &&
    !lecture &&
    !!partageMessage;

  return (
    <Animated.View style={{ transform: [{ scale: rebond }] }}>
      <Card style={s.carte}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onPress}
          disabled={!onPress}
          accessibilityRole="button"
          accessibilityLabel={a11y}
        >
          <View style={[s.rangee, rangee]}>
            <View style={s.case1}>
              {semaines > 0 ? (
                <>
                  <View style={[s.ligne, rangee]}>
                    <Animated.View style={{ transform: [{ scale: flamme }] }}>
                      <View>
                        <Ionicons name="flame" size={28} color={atteint ? OR : MARCHE.accent} />
                        <Ionicons
                          name="flame-outline"
                          size={28}
                          color={MARCHE.surAccent}
                          style={s.contour}
                        />
                      </View>
                    </Animated.View>
                    <Text
                      style={[s.chiffre, NUM]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.6}
                      maxFontSizeMultiplier={MAX_FONT}
                    >
                      {chiffre}
                    </Text>
                  </View>
                  <Text style={s.unite} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                    {tx.unite || t('muscu.av_st_weeksUnit', { count: semaines })}
                  </Text>
                </>
              ) : (
                <>
                  <View style={[s.ligne, rangee]}>
                    <Ionicons name="flame-outline" size={28} color={A.muted} />
                    <Text style={s.lancez} numberOfLines={3} maxFontSizeMultiplier={MAX_FONT}>
                      {tx.lancez || t('muscu.serie_lancez')}
                    </Text>
                  </View>
                  <Text style={s.sous} numberOfLines={3} maxFontSizeMultiplier={MAX_FONT}>
                    {tx.accrocheZero || t('muscu.serie_accroche_zero')}
                  </Text>
                </>
              )}
            </View>
            <View style={s.colAnneau}>
              <AnneauObjectif
                progres={progres}
                couleur={couleur}
                cle={`${today}:anneau`}
                reduit={reduit}
              >
                <Text
                  style={[s.centre, NUM]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={MAX_FONT}
                >
                  {objectifVide ? '—' : `${seances}/${objectif}`}
                </Text>
              </AnneauObjectif>
              <Text
                style={s.uniteAnneau}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={MAX_FONT}
              >
                {tx.uniteAnneau || t('muscu.serie_unite_seances')}
              </Text>
            </View>
          </View>
          {msg ? (
            enDanger ? (
              <Animated.View style={[s.danger, rangee, { transform: [{ translateX: balance }] }]}>
                <Ionicons name="flame-outline" size={18} color={orangeTexte()} />
                <Text
                  style={[s.message, { color: orangeTexte(), flex: 1 }]}
                  maxFontSizeMultiplier={MAX_FONT}
                >
                  {msg.danger ? t(msg.cle, msg.opts) : t('muscu.serie_danger', { count: semaines })}
                </Text>
              </Animated.View>
            ) : (
              <Text
                style={[s.message, s.messageSimple]}
                numberOfLines={2}
                maxFontSizeMultiplier={MAX_FONT}
              >
                {t(msg.cle, msg.opts)}
              </Text>
            )
          ) : null}
        </TouchableOpacity>
        {avecPartage ? (
          <ShareLink label={partageLabel} message={partageMessage} etape="partage_bilan" style={s.partage} />
        ) : null}
      </Card>
    </Animated.View>
  );
});

const s = creerStyles(() => ({
  carte: { paddingVertical: ESPACE.m, paddingHorizontal: ESPACE.l, borderRadius: 20, borderWidth: 0 },
  rangee: { flexDirection: 'row', alignItems: 'center' },
  case1: { flex: 1, minWidth: 0, marginRight: ESPACE.m },
  ligne: { flexDirection: 'row', alignItems: 'center' },
  contour: { position: 'absolute', top: 0, left: 0 },
  chiffre: {
    flexShrink: 1,
    marginLeft: ESPACE.s,
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '800',
    letterSpacing: -1,
    color: A.ink,
  },
  unite: { fontSize: 12, fontWeight: '600', color: A.muted },
  lancez: {
    flexShrink: 1,
    marginLeft: ESPACE.s,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: A.ink,
  },
  sous: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: A.muted, marginTop: ESPACE.xs },
  anneau: { width: ANNEAU, height: ANNEAU },
  pointDepart: {
    position: 'absolute',
    top: 0,
    left: ANNEAU / 2 - EPAISSEUR / 2,
    width: EPAISSEUR,
    height: EPAISSEUR,
    borderRadius: EPAISSEUR / 2,
  },
  centre: {
    width: ANNEAU - EPAISSEUR * 2 - 4,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    color: A.ink,
  },
  colAnneau: { width: 72, alignItems: 'center' },
  uniteAnneau: {
    width: 72,
    marginTop: ESPACE.xs,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: A.muted,
  },
  message: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  messageSimple: { marginTop: ESPACE.s, color: A.ink },
  danger: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: ESPACE.s,
    paddingVertical: ESPACE.s,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.petit,
    backgroundColor: SOMBRE ? '#3A2A12' : '#FFEBD2',
    columnGap: ESPACE.s,
  },
  partage: {
    marginTop: ESPACE.s,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: MARCHE.accent,
  },
}));
