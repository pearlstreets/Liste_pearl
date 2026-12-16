// Colonne des étapes de l'écran de séance, à gauche de la grande animation (portrait et paysage, demande du
// 16/12) : INFOS SEULEMENT, aucune image (le visuel est à droite, demande du 16/12). Carte de l'étape EN COURS
// bordée de jaune (nom de l'exercice en gras et bandeau jaune « Série 1/2 | Répétitions 3/6 », ou « Temps de
// récupération » et ses secondes pendant le repos), petit triangle jaune tourné vers l'animation, flèche grise,
// puis carte grise texte de l'étape SUIVANTE (le repos qui suit la série, ou l'exercice qui suit le repos).
// Simple affichage : ne capte aucun toucher. Paysage (plein écran) : la LISTE des étapes suivantes jusqu'à la
// fin de la séance, qui défile dans la colonne (prop suivants, demande du 16/12).
import React, { memo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { A, MARCHE } from './kit';
import { secondesTexte } from './ChronoRepos';
import { Ionicons } from '../../ui/IoniconsSens';
import { creerStyles, selonMode } from '../../ui/apparence';

const TRI = 10; // demi-hauteur du triangle jaune

/**
 * Props :
 *  - t, largeur (points) ;
 *  - nom : nom de l'exercice en cours (en haut de la carte en cours, en gras) ;
 *  - repos : { end, total } pendant le repos (carte en cours = « Temps de récupération » et ses secondes), sinon null ;
 *  - serie : { label, valeur } (« Série », « 1/2 ») ; reps : { label, valeur } (« Répétitions », « 3/6 »)
 *    ou la durée d'un exercice en secondes ; repsA11y : libellé lu du compteur ;
 *  - reposApres : secondes du repos qui suit la série (carte suivante « Repos · 90 s ») ;
 *  - enPause : série en pause (chiffre des répétitions estompé) ;
 *  - suivant : { nom } exercice ou série qui suit (carte suivante pendant le repos, ou sans repos après) ;
 *  - suivants : paysage seulement, liste de toutes les étapes suivantes { nom } ou { repos: secondes, nom }
 *    (remplace reposApres / suivant), en cartes grises compactes dans une liste qui défile.
 */
export function ColonneEtapesVue({
  t,
  largeur,
  nom,
  repos,
  serie,
  reps,
  repsA11y,
  reposApres,
  suivant,
  suivants,
  enPause = false,
}) {
  const recup = t('muscu.sx.col_recup', 'Temps de récupération');
  const secondes = (n) => secondesTexte(t, n);
  const reposCourt = (n) => t('muscu.sx.col_repos', { defaultValue: 'Repos · {{n}} s', n });

  const enCours = repos ? (
    <View style={s.carteEnCours}>
      <View style={[s.bandeau, s.bandeauSeul]}>
        <Text style={s.bandeauTitre} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>
          {recup}
        </Text>
        <Text style={s.bandeauSous} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {secondes(Math.round(repos.total || 0))}
        </Text>
      </View>
      <View style={s.triangle} />
    </View>
  ) : (
    <View style={s.carteEnCours}>
      {nom ? (
        <Text style={s.nom} numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {nom}
        </Text>
      ) : null}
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
      <View style={s.triangle} />
    </View>
  );

  /** Carte grise compacte, texte seulement (petite icône : chrono pour un repos, haltère pour un exercice). */
  const carte = (cle, texte, estRepos, a11y, style) => (
    <View key={cle} style={[s.carteSuivante, style]} accessible accessibilityLabel={a11y || texte}>
      <Ionicons name={estRepos ? 'timer-outline' : 'barbell-outline'} size={15} color={A.muted} style={s.icone} />
      <Text style={s.legendeTxt} numberOfLines={2} maxFontSizeMultiplier={1.2}>
        {texte}
      </Text>
    </View>
  );

  // Étape suivante : le repos qui suit la série ; pendant le repos (ou sans repos après), l'exercice suivant.
  let apres = null;
  if (!repos && reposApres > 0) apres = carte('r', reposCourt(reposApres), true, `${recup}, ${secondes(reposApres)}`);
  else if (suivant && suivant.nom) apres = carte('s', suivant.nom, false);

  // Paysage : liste de toutes les étapes suivantes, en cartes compactes.
  const liste = Array.isArray(suivants);
  if (liste)
    apres = suivants.length ? (
      <ScrollView
        style={s.liste}
        contentContainerStyle={s.listeContenu}
        showsVerticalScrollIndicator={false}
      >
        {suivants.map((e, n) => carte(n, e.nom, !!e.repos, undefined, n > 0 && s.espace))}
      </ScrollView>
    ) : null;

  return (
    <View style={[{ width: largeur }, liste && s.racineListe]} pointerEvents={liste ? 'box-none' : 'none'}>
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

const s = creerStyles(() => ({
  carteEnCours: {
    borderWidth: 2,
    borderColor: MARCHE.accent,
    backgroundColor: A.bg,
  },
  nom: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '800',
    color: A.ink,
    textAlign: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  bandeau: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: MARCHE.accent,
    minHeight: 52,
  },
  bandeauSeul: { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 6 },
  bandeauTitre: { fontSize: 14, fontWeight: '800', color: MARCHE.surAccent, textAlign: 'center' },
  bandeauSous: { fontSize: 14, fontWeight: '600', color: MARCHE.surAccent, marginTop: 2, textAlign: 'center' },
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
    top: '50%',
    marginTop: -TRI,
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
  carteSuivante: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: gris(),
    paddingVertical: 7,
    paddingHorizontal: 8,
    minHeight: 34,
  },
  icone: { marginRight: 6 },
  legendeTxt: { flex: 1, fontSize: 12, fontWeight: '600', color: A.muted },
  espace: { marginTop: 6 },
  racineListe: { flex: 1 },
  liste: { flex: 1 },
  listeContenu: { paddingBottom: 6 },
}));
