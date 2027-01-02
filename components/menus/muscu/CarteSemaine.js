// Accueil Muscu, carte unique « Cette semaine » sous le héros : remplace le ruban d'élan, la section semaine et le
// carrousel de médailles. En haut : flamme et série (semaines d'affilée), compteur des séances sur l'objectif ;
// barre en segments (un par séance de l'objectif) ; les 7 jours en ronds (pills : BandeSemaines, défilables) ; un seul
// message (messageElan) ; bandeau du prochain palier (masqué sans série). Touchée (hors jours), elle ouvre Progrès.
// Objectif atteint : or, rebond, vibration et son une fois par semaine (claimProposal), bouton de partage.
import React, { memo, useEffect, useRef } from 'react';
import { Animated, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, Card, MARCHE, useRangeeSens, MAX_FONT } from './kit';
import { ESPACE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import { claimProposal } from '../../../services/partageMenus';
import { succes } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { messageElan, prochainPalier } from '../../../lib/menus/muscuSerie';
import { cleObjectif } from '../../../lib/menus/muscuAccueil';
import { seanceEstAffichee } from '../../../lib/menus/muscuResume';
import { noterFete } from '../../../services/muscuFetes';
import ShareLink from '../ShareLink';
import { rebondir } from './useMouvementReduit';
import { OR, orangeTexte } from './RubanElan';

const NUM = { fontVariant: ['tabular-nums'] };
const FLAMME = '#FF7A1A';

// Repli français des messages du repos (les autres messages sont déjà traduits partout).
const REPLIS = {
  'muscu.serie_repos': 'Repos prévu, série conservée',
  'muscu.serie_repos_zero': 'Votre série commencera à la prochaine séance',
};

/** Barre de la semaine : un segment par séance de l'objectif (7 au plus), dorée une fois l'objectif atteint. */
export function BarreSemaine({ seances, objectif, atteint, style }) {
  const rangee = useRangeeSens();
  const segments = Math.min(objectif, 7);
  const pleins = Math.min(segments, Math.round((seances / objectif) * segments));
  const couleur = atteint ? OR : SOMBRE ? MARCHE.accent : A.green;
  return (
    <View style={[s.barre, rangee, style]}>
      {Array.from({ length: segments }, (_, i) => (
        <View key={i} style={[s.seg, i < pleins && { backgroundColor: couleur }]} />
      ))}
    </View>
  );
}

export default memo(function CarteSemaine({
  resume,
  lundi,
  danger,
  repos = false,
  aFeter = true,
  today,
  onPress,
  reduit = true,
  lecture = false,
  avecSerie = true,
  // Séances de la semaine affichée quand ce n'est pas celle en cours (compteur et barre seulement), sinon null.
  vue = null,
  pills,
  partageLabel,
  partageMessage,
}) {
  const { t, personneId } = useMuscu();
  const rangee = useRangeeSens();
  const semaines = (resume && resume.semaines) || 0;
  const seances = (resume && resume.seances) || 0;
  const objectif = Math.max(1, (resume && resume.objectif) || 1);
  // aFeter faux : objectif atteint grâce à une séance faite un jour de repos. Le compteur la montre, mais ni or, ni
  // message, ni partage, ni fête.
  const atteint = avecSerie && aFeter && seances >= objectif;
  const msg = avecSerie ? messageElan({ semaines, seances, objectif, danger, repos, fete: aFeter }) : null;
  const compte = vue === null ? seances : vue;
  const plein = vue === null ? atteint : vue >= objectif;
  const enDanger = !!msg && msg.cle === 'muscu.serie_danger';
  const texteMsg = msg
    ? msg.cle === 'muscu.serie_danger'
      ? t('muscu.serie_danger', { count: semaines })
      : REPLIS[msg.cle]
        ? t(msg.cle, REPLIS[msg.cle])
        : t(msg.cle, msg.opts)
    : avecSerie && !semaines && !seances
      ? t('muscu.serie_accroche_zero')
      : null;
  // Palier affiché dès la première semaine seulement : un seul nombre à lire.
  const pp = avecSerie && semaines > 0 ? prochainPalier(semaines) : null;
  const textePalier = pp
    ? t('muscu.serie_prochain', {
        count: pp.palier,
        defaultValue: 'Prochain palier : {{count}} semaines',
      })
    : null;

  // Objectif atteint : rebond et vibration une seule fois par semaine (même clé que l'ancien ruban d'élan).
  // Pendant une séance et son bilan, la fête appartient au bilan (il réserve la clé) : la carte est déjà dorée au
  // retour.
  const rebond = useRef(new Animated.Value(1)).current;
  const reduitRef = useRef(reduit);
  reduitRef.current = reduit;
  useEffect(() => {
    if (!atteint || !lundi || seanceEstAffichee()) return undefined;
    let vivant = true;
    claimProposal(cleObjectif(lundi, personneId)).then((ok) => {
      if (!vivant || !ok) return;
      noterFete(today);
      if (reduitRef.current === false) rebondir(rebond, 1.04);
      try {
        succes();
      } catch {}
      jouerSon('objectif_semaine');
    });
    return () => {
      vivant = false;
    };
    // today : seulement la date notée, elle ne relance rien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atteint, lundi, personneId, rebond]);

  const avecPartage = atteint && semaines >= 1 && !lecture && !!partageMessage;

  const ouvrir = onPress
    ? {
        onPress,
        activeOpacity: 0.85,
        accessibilityRole: 'button',
      }
    : { disabled: true };

  return (
    <Animated.View style={{ transform: [{ scale: rebond }] }}>
      <Card style={s.carte}>
        {avecSerie ? (
          <TouchableOpacity
            {...ouvrir}
            accessibilityLabel={t('muscu.serie_a11y', {
              count: semaines,
              n: compte,
              goal: objectif,
            })}
          >
            <View style={[s.tete, rangee]}>
              <View style={[s.ligne, rangee]}>
                <Ionicons
                  name={semaines > 0 ? 'flame' : 'flame-outline'}
                  size={20}
                  color={semaines > 0 ? (atteint ? OR : FLAMME) : A.muted}
                />
                <Text style={s.titre} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {semaines > 0
                    ? t('muscu.serie_medaille_semaines', { count: semaines, n: semaines })
                    : t('muscu.serie_lancez')}
                </Text>
              </View>
              <Text style={[s.compte, NUM]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                {`${compte}/${objectif}`}
                <Text style={s.compteUnite}>{` ${t('muscu.serie_unite_seances')}`}</Text>
              </Text>
            </View>
            <BarreSemaine seances={compte} objectif={objectif} atteint={plein} />
          </TouchableOpacity>
        ) : null}
        {pills ? (
          <View style={!avecSerie && { marginTop: -12 }}>{pills}</View>
        ) : null}
        {texteMsg ? (
          <Text
            style={[s.message, enDanger && { color: orangeTexte() }]}
            numberOfLines={2}
            maxFontSizeMultiplier={MAX_FONT}
          >
            {texteMsg}
          </Text>
        ) : null}
        {pp ? (
          <TouchableOpacity
            {...ouvrir}
            accessibilityLabel={`${t('muscu.section_medailles')}, ${textePalier}`}
            style={[s.medaille, rangee]}
          >
            <Ionicons name="medal-outline" size={20} color={SOMBRE ? OR : '#BA7517'} />
            <Text style={s.medailleTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
              {textePalier}
            </Text>
            {onPress ? (
              <Ionicons name="chevron-forward" size={16} color={SOMBRE ? OR : '#633806'} />
            ) : null}
          </TouchableOpacity>
        ) : null}
        {avecPartage ? (
          <ShareLink label={partageLabel} message={partageMessage} etape="partage_sport" style={s.partage} />
        ) : null}
      </Card>
    </Animated.View>
  );
});

const s = creerStyles(() => ({
  carte: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, borderWidth: 0 },
  tete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 8,
  },
  ligne: { flexDirection: 'row', alignItems: 'center', columnGap: 6, flexShrink: 1 },
  titre: { flexShrink: 1, fontSize: 16, fontWeight: '800', color: A.ink },
  compte: { fontSize: 15, fontWeight: '800', color: A.ink },
  compteUnite: { fontSize: 13, fontWeight: '600', color: A.muted },
  barre: { flexDirection: 'row', columnGap: 4, marginTop: 10 },
  seg: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: SOMBRE ? 'rgba(255,255,255,0.10)' : '#DADDD6',
  },
  message: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: A.muted, marginTop: 10 },
  medaille: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: 8,
    marginTop: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: SOMBRE ? 'rgba(255,200,61,0.18)' : '#FFE2A8',
  },
  medailleTxt: { flex: 1, fontSize: 13, fontWeight: '600', color: SOMBRE ? '#FFE2A0' : '#633806' },
  partage: { marginTop: ESPACE.m },
}));
