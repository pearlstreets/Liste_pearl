// Écran de séance en portrait « style lecteur vidéo » (design 3, demande du 16/12), sous l'image de l'exercice
// (ou le chrono au repos) posée en pleine largeur dans WorkoutScreen :
//  1. barre de progression fine : répétitions faites / cible (secondes pour un exercice en secondes) ; au repos,
//     temps de récupération écoulé ;
//  2. rangée de boutons centrée : ⏮ exercice précédent (grisé au premier), gros rond ⏸ / ▶ (BoutonVideo :
//     Commencer, Pause, Reprendre), ⏭ suivant (passer l'exercice, au repos passer le repos), son (BoutonSon) ;
//  3. nom de l'exercice centré en gras ;
//  4. carte jaune « Série 1/2 · Rép. 1/6 » (au repos « Récupération 90 s ») et carte grise « Ensuite ».
// Le plein écran couché (PlayerLandscape) garde sa colonne des étapes.
import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { A } from './kit';
import BoutonSon from './BoutonSon';
import BoutonVideo from './BoutonVideo';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';

export const TAILLE_PLAY = 64;
const TOUCHE = 44; // zone de toucher minimale

/** Part 0..1 de la série faite (compte / cible), bornée. */
export const partSerie = (n, cible) => (cible > 0 ? Math.max(0, Math.min(1, (n || 0) / cible)) : 0);

/** Part 0..1 du repos écoulée : repos { end, total, gel? } (gel : ms restantes figées), now en ms. */
export function partRepos(repos, now) {
  if (!repos) return 0;
  const total = Math.max(1, repos.total || 0) * 1000;
  const reste = repos.gel != null ? repos.gel : (repos.end || 0) - now;
  return Math.max(0, Math.min(1, 1 - reste / total));
}

/** Barre fine : part (0..1) ; au repos, suit seule le temps écoulé (4 fois par seconde, figée en pause). */
export function BarreLecteur({ part = 0, repos = null }) {
  const [now, setNow] = useState(Date.now());
  const end = repos ? repos.end : 0;
  const gel = repos && repos.gel != null ? repos.gel : null;
  useEffect(() => {
    if (!end || gel != null) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end, gel]);
  const p = repos ? partRepos(repos, now) : Math.max(0, Math.min(1, part || 0));
  return (
    <View style={s.barre} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={[s.barrePleine, { width: `${Math.round(p * 1000) / 10}%` }]} />
    </View>
  );
}

function Touche({ icone, label, onPress, off }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={off}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off }}
      style={[s.touche, off && s.off]}
    >
      <Ionicons name={icone} size={28} color={A.ink} />
    </TouchableOpacity>
  );
}

/**
 * Props : t ; etat / onPlay (BoutonVideo) ; onPrev, prevOff ; onNext, nextOff, auRepos (⏭ = passer le repos) ;
 * nom ; jaune : texte de la carte jaune ; jauneA11y : libellé lu ; ensuite : { repos } ou { nom, detail } (null :
 * pas de carte grise) ; part / repos : barre de progression.
 */
export default function LecteurPortrait({
  t,
  etat,
  onPlay,
  onPrev,
  prevOff = false,
  onNext,
  nextOff = false,
  auRepos = false,
  nom,
  jaune,
  jauneA11y,
  ensuite,
  part = 0,
  repos = null,
}) {
  const sec = (n) => t('muscu.sx.col_s', { defaultValue: '{{n}} s', n });
  const recup = t('muscu.sx.col_recuperation', 'Récupération');
  const ensuiteTxt = !ensuite
    ? ''
    : ensuite.repos > 0
      ? `${recup} ${sec(ensuite.repos)}`
      : ensuite.nom || '';
  return (
    <View style={s.racine}>
      <BarreLecteur part={part} repos={repos} />
      <View style={s.commandes}>
        <Touche icone="play-skip-back" label={t('muscu.wk_col_prev')} onPress={onPrev} off={prevOff} />
        <BoutonVideo t={t} etat={etat} onPress={onPlay} size={TAILLE_PLAY} style={s.play} />
        <Touche
          icone="play-skip-forward"
          label={t(auRepos ? 'muscu.wk_rest_skip' : 'muscu.av_wk_p_next')}
          onPress={onNext}
          off={nextOff}
        />
        <View style={s.toucheSon}>
          <BoutonSon t={t} size={TOUCHE} />
        </View>
      </View>
      {nom ? (
        <Text style={s.nom} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.86} maxFontSizeMultiplier={1.2}>
          {nom}
        </Text>
      ) : null}
      <View style={s.infos}>
        <View style={s.carteJaune} accessible accessibilityLabel={jauneA11y || jaune} accessibilityLiveRegion="polite">
          <Text style={s.jauneTxt} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2}>
            {jaune}
          </Text>
        </View>
        {ensuiteTxt ? (
          <View
            style={s.carteGrise}
            accessible
            accessibilityLabel={`${t('muscu.av_wk_p_then')}, ${ensuiteTxt}${ensuite.detail ? `, ${ensuite.detail}` : ''}`}
          >
            <Text style={s.ensuiteLabel} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {t('muscu.av_wk_p_then')}
            </Text>
            <Text style={s.ensuiteNom} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.86} maxFontSizeMultiplier={1.2}>
              {ensuiteTxt}
            </Text>
            {ensuite.detail ? (
              <Text style={s.ensuiteDetail} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.86} maxFontSizeMultiplier={1.2}>
                {ensuite.detail}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  racine: { marginBottom: ESPACE.m },
  barre: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: A.ring, marginTop: ESPACE.s },
  barrePleine: { height: 4, borderRadius: 2, backgroundColor: MARCHE.accent },
  commandes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ESPACE.m,
  },
  touche: { width: TOUCHE, height: TOUCHE, alignItems: 'center', justifyContent: 'center', marginHorizontal: 6 },
  off: { opacity: 0.3 },
  play: { backgroundColor: MARCHE.accent, marginHorizontal: 10 },
  toucheSon: { marginLeft: 6 },
  nom: {
    marginTop: ESPACE.m,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '800',
    color: A.ink,
    textAlign: 'center',
  },
  infos: { flexDirection: 'row', alignItems: 'stretch', marginTop: ESPACE.m },
  carteJaune: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jauneTxt: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: MARCHE.surAccent,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  carteGrise: {
    flex: 1,
    minWidth: 0,
    marginLeft: ESPACE.s,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: selonMode('#F0F1EF', '#1F2225'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  ensuiteLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: A.muted, textAlign: 'center' },
  ensuiteNom: { fontSize: 14, lineHeight: 18, fontWeight: '800', color: A.ink, textAlign: 'center' },
  ensuiteDetail: { fontSize: 13, lineHeight: 16, fontWeight: '700', color: A.muted, textAlign: 'center' },
}));
