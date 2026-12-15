// Colonne des étapes de l'écran de séance, à gauche de la grande animation (portrait et paysage, demande du
// 16/12) : carte de l'étape EN COURS bordée de jaune (vignette de l'exercice et bandeau jaune « Série 1/2 |
// Répétitions 3/6 », ou « Temps de récupération » et son chrono pendant le repos), petit triangle jaune
// tourné vers l'animation, flèche grise, puis carte grise de l'étape SUIVANTE (le repos qui suit la série,
// ou l'exercice qui suit le repos). Simple affichage : ne capte aucun toucher.
import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { A, MARCHE } from './kit';
import { AnimPoster } from './AnimLoop';
import ChronoRepos, { ChronoDessin, secondesTexte } from './ChronoRepos';
import { creerStyles, selonMode } from '../../ui/apparence';

const TRI = 10; // demi-hauteur du triangle jaune

/**
 * Props :
 *  - t, largeur (points) ;
 *  - hautVignette / hautSuivant : hauteur de l'image de la carte en cours / suivante ;
 *  - repos : { end, total } pendant le repos (carte en cours = chrono), sinon null ;
 *  - anim : animation de l'exercice en cours (vignette) ;
 *  - serie : { label, valeur } (« Série », « 1/2 ») ; reps : { label, valeur } (« Répétitions », « 3/6 »)
 *    ou la durée d'un exercice en secondes ; repsA11y : libellé lu du compteur ;
 *  - reposApres : secondes du repos qui suit la série (carte suivante « Temps de récupération ») ;
 *  - enPause : série en pause (chiffre des répétitions estompé) ;
 *  - suivant : { anim, nom } exercice ou série qui suit (carte suivante pendant le repos, ou sans repos après).
 */
export function ColonneEtapesVue({
  t,
  largeur,
  hautVignette = 90,
  hautSuivant = 70,
  repos,
  anim,
  serie,
  reps,
  repsA11y,
  reposApres,
  suivant,
  enPause = false,
}) {
  const recup = t('muscu.sx.col_recup', 'Temps de récupération');
  const secondes = (n) => secondesTexte(t, n);
  const interieur = Math.max(40, largeur - 4); // largeur dans la bordure jaune de 2 points
  const chronoTaille = Math.round(Math.min(hautVignette, interieur) * 0.86);
  const chronoSuivant = Math.round(Math.min(hautSuivant, largeur) * 0.86);

  const enCours = repos ? (
    <View style={s.carteEnCours}>
      <View style={[s.image, { height: hautVignette }]}>
        <ChronoRepos rest={repos} size={chronoTaille} t={t} />
      </View>
      <View style={[s.bandeau, s.bandeauSeul]}>
        <Text style={s.bandeauTitre} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>
          {recup}
        </Text>
        <Text style={s.bandeauSous} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {secondes(Math.round(repos.total || 0))}
        </Text>
      </View>
      <View style={[s.triangle, { top: hautVignette / 2 - TRI }]} />
    </View>
  ) : (
    <View style={s.carteEnCours}>
      <View style={[s.image, { height: hautVignette }]}>
        {anim ? (
          <AnimPoster anim={anim} width={interieur} height={hautVignette} radius={0} style={s.poster} />
        ) : null}
      </View>
      <View style={s.bandeau}>
        <View style={s.case} accessible accessibilityLabel={`${serie.label} ${serie.valeur}`}>
          <Text style={s.caseLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>
            {serie.label}
          </Text>
          <Text style={s.caseValeur} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.1}>
            {serie.valeur}
          </Text>
        </View>
        <View style={s.separateur} />
        <View
          style={s.case}
          accessible
          accessibilityLabel={repsA11y || `${reps.label} ${reps.valeur}`}
          accessibilityLiveRegion="polite"
        >
          <Text style={s.caseLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>
            {reps.label}
          </Text>
          <Text
            style={[s.caseValeur, enPause && s.valeurPause]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            maxFontSizeMultiplier={1.1}
          >
            {reps.valeur}
          </Text>
        </View>
      </View>
      <View style={[s.triangle, { top: hautVignette / 2 - TRI }]} />
    </View>
  );

  // Étape suivante : le repos qui suit la série ; pendant le repos (ou sans repos après), l'exercice suivant.
  let apres = null;
  if (!repos && reposApres > 0)
    apres = (
      <View style={s.carteSuivante} accessible accessibilityLabel={`${recup}, ${secondes(reposApres)}`}>
        <View style={[s.image, s.imageGrise, { height: hautSuivant }]}>
          <ChronoDessin progress={1} size={chronoSuivant} />
        </View>
        <View style={s.legende}>
          <Text style={s.legendeTxt} numberOfLines={2} maxFontSizeMultiplier={1.2}>
            {recup}
          </Text>
        </View>
      </View>
    );
  else if (suivant && suivant.nom)
    apres = (
      <View style={s.carteSuivante} accessible accessibilityLabel={suivant.nom}>
        <View style={[s.image, s.imageGrise, { height: hautSuivant }]}>
          {suivant.anim ? (
            <AnimPoster anim={suivant.anim} width={largeur} height={hautSuivant} radius={0} style={s.poster} />
          ) : null}
        </View>
        <View style={s.legende}>
          <Text style={s.legendeTxt} numberOfLines={2} maxFontSizeMultiplier={1.2}>
            {suivant.nom}
          </Text>
        </View>
      </View>
    );

  return (
    <View style={{ width: largeur }} pointerEvents="none">
      {enCours}
      {apres ? (
        <>
          <View style={s.flecheBox}>
            <View style={s.fleche} />
          </View>
          {apres}
        </>
      ) : null}
    </View>
  );
}

export default memo(ColonneEtapesVue);

const gris = () => selonMode('#F0F1EF', '#1F2225');
const grisLegende = () => selonMode('#E2E4E1', '#2A2D31');

const s = creerStyles(() => ({
  carteEnCours: {
    borderWidth: 2,
    borderColor: MARCHE.accent,
    backgroundColor: A.bg,
  },
  image: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: A.bg },
  imageGrise: { backgroundColor: gris() },
  poster: { backgroundColor: 'transparent' },
  bandeau: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: MARCHE.accent,
    minHeight: 52,
  },
  bandeauSeul: { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 6 },
  bandeauTitre: { fontSize: 13, fontWeight: '800', color: MARCHE.surAccent, textAlign: 'center' },
  bandeauSous: { fontSize: 13, fontWeight: '600', color: MARCHE.surAccent, marginTop: 1, textAlign: 'center' },
  case: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 5, paddingHorizontal: 4 },
  caseLabel: { fontSize: 12, fontWeight: '600', color: MARCHE.surAccent, textAlign: 'center' },
  caseValeur: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '800',
    color: MARCHE.surAccent,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  valeurPause: { opacity: 0.6 },
  separateur: { width: 1.5, marginVertical: 6, backgroundColor: 'rgba(20,22,10,0.35)' },
  triangle: {
    position: 'absolute',
    right: -TRI - 2,
    width: 0,
    height: 0,
    borderTopWidth: TRI,
    borderBottomWidth: TRI,
    borderLeftWidth: TRI,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: MARCHE.accent,
  },
  flecheBox: { alignItems: 'center', paddingVertical: 6 },
  fleche: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: A.ring,
  },
  carteSuivante: { backgroundColor: gris() },
  legende: { backgroundColor: grisLegende(), paddingVertical: 6, paddingHorizontal: 6, minHeight: 32, justifyContent: 'center' },
  legendeTxt: { fontSize: 12, fontWeight: '600', color: A.muted, textAlign: 'center' },
}));
