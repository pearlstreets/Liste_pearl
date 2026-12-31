// Colonne des étapes de l'écran de séance, à gauche de la grande animation, « comme la vidéo » en mieux
// (portrait et paysage, demande du 16/12) :
//  1. carte EN COURS bordée de jaune, coins arrondis, triangle tourné vers l'animation : petite vignette de
//     l'exercice (jamais rognée), son NOM en gras, puis le bandeau jaune à deux cases séparées par un filet,
//     petit libellé « Série » / « Répétitions » et GROS chiffres « 4/5 » « 3/6 » ; pendant le repos le bandeau
//     montre « Récupération » et les secondes restantes ;
//  2. flèche discrète puis carte SUIVANTE, même largeur, même forme, fond gris clair : le repos qui suit
//     (chrono, « Temps de récupération », « 150 s » en gros) ou l'étape qui suit (vignette, nom, « 3 × 6 ») ;
//  3. paysage seulement (reste) : sous les deux cartes, « À suivre » et la liste qui défile du reste de la
//     séance, lignes compactes (icône + texte), séries d'un même exercice regroupées, repos en petite ligne.
// Simple affichage : ne capte aucun toucher (en paysage, la colonne défile).
import React, { memo, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { A, MARCHE } from './kit';
import { AnimPoster } from './AnimLoop';
import { ChronoDessin, secondesRestantes, secondesTexte } from './ChronoRepos';
import { Ionicons } from '../../ui/IoniconsSens';
import { creerStyles, selonMode } from '../../ui/apparence';

const TRI = 10; // demi-hauteur du triangle jaune
const BORD = 2; // bordure jaune de la carte en cours

/** Le libellé (12 pt) tient-il sur une ligne de `largeur` points ? Estimation prudente. */
export const tient = (texte, largeur, taille = 12) => String(texte || '').length * taille * 0.62 <= largeur;

/** Secondes restantes du repos, en gros, mises à jour 4 fois par seconde. */
export function ResteRepos({ end, gel, t, style }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!end || gel != null) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end, gel]);
  return (
    <Text style={style} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.1}>
      {t('muscu.sx.col_s', { defaultValue: '{{n}} s', n: secondesRestantes(end, now, gel) })}
    </Text>
  );
}

/**
 * Props :
 *  - t, largeur (points) ; hautVignette / hautSuivant : hauteur de la vignette de la carte en cours / suivante ;
 *  - nom, anim : exercice en cours (nom en gras sous la vignette) ;
 *  - repos : { end, total } pendant le repos (bandeau « Récupération » et secondes restantes), sinon null ;
 *  - serie : { label, court?, valeur } (« Série », « 4/5 ») ; reps : { label, court?, valeur } (« Répétitions »,
 *    « 3/6 », ou la durée) ; court : libellé court quand le long ne tient pas ; repsA11y : libellé lu ;
 *  - enPause : série en pause (chiffre des répétitions estompé) ;
 *  - suivant : carte suivante, { repos: secondes } ou { nom, detail, anim } (null : rien après) ;
 *  - reste : paysage, liste « À suivre » ({ repos } ou { nom, detail }) ; absent en portrait ;
 *  - onHautEnCours(h) : hauteur mesurée de la carte en cours (portrait : l'animation prend cette hauteur).
 */
export function ColonneEtapesVue({
  t,
  largeur,
  hautVignette = 80,
  hautSuivant = 64,
  nom,
  anim,
  repos,
  serie,
  reps,
  repsA11y,
  enPause = false,
  suivant,
  reste,
  onHautEnCours,
}) {
  const recup = t('muscu.sx.col_recup', 'Temps de récupération');
  const sec = (n) => t('muscu.sx.col_s', { defaultValue: '{{n}} s', n });
  const interieur = Math.max(40, largeur - 2 * BORD);
  const caseW = interieur / 2 - 8;
  const libelle = (x) => (x.court && !tient(x.label, caseW) ? x.court : x.label);

  const chiffre = (x, a11y, live, estompe) => (
    <View
      style={s.case}
      accessible
      accessibilityLabel={a11y || `${x.label} ${x.valeur}`}
      accessibilityLiveRegion={live ? 'polite' : undefined}
    >
      <Text style={s.caseLabel} numberOfLines={1} maxFontSizeMultiplier={1.1}>
        {libelle(x)}
      </Text>
      <Text
        style={[s.caseValeur, String(x.valeur).length > 9 && s.valeurLongue, estompe && s.valeurPause]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={String(x.valeur).length > 5 ? 0.6 : String(x.valeur).length === 5 ? 0.8 : 0.85}
        maxFontSizeMultiplier={1.1}
      >
        {x.valeur}
      </Text>
    </View>
  );

  const enCours = (
    <View
      style={s.carteEnCours}
      onLayout={onHautEnCours ? (e) => onHautEnCours(Math.round(e.nativeEvent.layout.height)) : undefined}
    >
      <View style={s.dedans}>
        <View style={[s.image, { height: hautVignette }]}>
          {repos ? (
            <ChronoDessin progress={1} size={Math.round(hautVignette * 0.8)} />
          ) : anim ? (
            <AnimPoster
              anim={anim}
              width={interieur}
              height={hautVignette}
              radius={0}
              resizeMode="contain"
              style={s.poster}
            />
          ) : null}
        </View>
        {!repos && nom ? (
          <View style={s.nomBox}>
            <Text style={s.nom} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.86} maxFontSizeMultiplier={1.2}>
              {nom}
            </Text>
          </View>
        ) : null}
        {repos ? (
          <View
            style={[s.bandeau, s.bandeauSeul]}
            accessible
            accessibilityLabel={`${recup}, ${secondesTexte(t, Math.round(repos.total || 0))}`}
          >
            <Text style={s.caseLabel} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {t('muscu.sx.col_recuperation', 'Récupération')}
            </Text>
            <ResteRepos end={repos.end} gel={repos.gel} t={t} style={s.caseValeur} />
          </View>
        ) : (
          <View style={s.bandeau}>
            {chiffre(serie)}
            <View style={s.filet} />
            {chiffre(reps, repsA11y, true, enPause)}
          </View>
        )}
      </View>
      <View style={[s.triangle, { top: hautVignette / 2 - TRI }]} />
    </View>
  );

  let carte = null;
  if (suivant && suivant.repos > 0)
    carte = (
      <View style={s.carteSuivante} accessible accessibilityLabel={`${recup}, ${secondesTexte(t, suivant.repos)}`}>
        <View style={[s.image, { height: hautSuivant }]}>
          <ChronoDessin progress={1} size={Math.round(hautSuivant * 0.8)} />
        </View>
        <View style={s.texteSuivant}>
          <Text style={s.petitSuivant} numberOfLines={2} maxFontSizeMultiplier={1.2}>
            {recup}
          </Text>
          <Text style={s.grosSuivant} numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {sec(suivant.repos)}
          </Text>
        </View>
      </View>
    );
  else if (suivant && suivant.nom)
    carte = (
      <View
        style={s.carteSuivante}
        accessible
        accessibilityLabel={suivant.detail ? `${suivant.nom}, ${suivant.detail}` : suivant.nom}
      >
        <View style={[s.image, { height: hautSuivant }]}>
          {suivant.anim ? (
            <AnimPoster
              anim={suivant.anim}
              width={largeur}
              height={hautSuivant}
              radius={0}
              resizeMode="contain"
              style={s.poster}
            />
          ) : null}
        </View>
        <View style={s.texteSuivant}>
          <Text style={s.nomSuivant} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.86} maxFontSizeMultiplier={1.2}>
            {suivant.nom}
          </Text>
          {suivant.detail ? (
            <Text style={s.detail} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9} maxFontSizeMultiplier={1.2}>
              {suivant.detail}
            </Text>
          ) : null}
        </View>
      </View>
    );

  const liste = Array.isArray(reste);
  const lignes = liste && carte ? reste.filter(Boolean) : [];

  const contenu = (
    <>
      {enCours}
      {carte ? (
        <>
          <View style={s.flecheBox}>
            <View style={s.fleche} />
          </View>
          {carte}
        </>
      ) : null}
      {lignes.length ? (
        <View style={s.liste}>
          <Text style={s.etiquette} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {t('muscu.sx.col_a_suivre', 'À suivre')}
          </Text>
          {lignes.map((e, n) =>
            e.repos ? (
              <View key={n} style={s.ligneRepos} accessible accessibilityLabel={`${recup}, ${secondesTexte(t, e.repos)}`}>
                <Ionicons name="timer-outline" size={14} color={A.muted} />
                <Text style={s.reposTxt} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {`${t('muscu.sx.col_recuperation', 'Récupération')} · ${sec(e.repos)}`}
                </Text>
              </View>
            ) : (
              <View
                key={n}
                style={s.ligne}
                accessible
                accessibilityLabel={e.detail ? `${e.nom}, ${e.detail}` : e.nom}
              >
                <Ionicons name="barbell-outline" size={16} color={A.ink} />
                <Text style={s.ligneTxt} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                  <Text style={s.ligneNom}>{e.nom}</Text>
                  {e.detail ? ` · ${e.detail}` : ''}
                </Text>
              </View>
            )
          )}
        </View>
      ) : null}
    </>
  );

  // Paysage : toute la colonne défile (cartes puis « À suivre »), rien n'est caché même sur iPhone SE ; la
  // liste est plus large que la colonne de la pointe du triangle, qui n'est donc pas rognée.
  return liste ? (
    <ScrollView
      style={[{ width: largeur + TRI + BORD }, s.racineListe]}
      contentContainerStyle={[s.defileContenu, { width: largeur }]}
      showsVerticalScrollIndicator={false}
    >
      {contenu}
    </ScrollView>
  ) : (
    <View style={{ width: largeur }} pointerEvents="none">
      {contenu}
    </View>
  );
}

export default memo(ColonneEtapesVue);

const gris = () => selonMode('#F0F1EF', '#1F2225');
const grisTexte = () => selonMode('#E4E6E2', '#2A2D31');

const s = creerStyles(() => ({
  carteEnCours: {
    borderWidth: BORD,
    borderColor: MARCHE.accent,
    borderRadius: 12,
    backgroundColor: MARCHE.accent,
  },
  dedans: { borderRadius: 10, overflow: 'hidden', backgroundColor: A.bg },
  image: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: gris() },
  poster: { backgroundColor: 'transparent' },
  nomBox: { paddingHorizontal: 8, paddingVertical: 8, backgroundColor: A.bg },
  nom: { fontSize: 14, lineHeight: 18, fontWeight: '800', color: A.ink, textAlign: 'center' },
  bandeau: { flexDirection: 'row', alignItems: 'stretch', backgroundColor: MARCHE.accent, minHeight: 56 },
  bandeauSeul: { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  case: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 8 },
  caseLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: MARCHE.surAccent, textAlign: 'center' },
  caseValeur: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '800',
    color: MARCHE.surAccent,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  valeurLongue: { fontSize: 16, lineHeight: 26 },
  valeurPause: { opacity: 0.6 },
  filet: { width: 1.5, marginVertical: 8, backgroundColor: 'rgba(20,22,10,0.35)' },
  triangle: {
    position: 'absolute',
    right: -TRI - BORD,
    width: 0,
    height: 0,
    borderTopWidth: TRI,
    borderBottomWidth: TRI,
    borderLeftWidth: TRI,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: MARCHE.accent,
  },
  flecheBox: { alignItems: 'center', paddingVertical: 4 },
  fleche: {
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: A.ring,
  },
  carteSuivante: { borderRadius: 12, overflow: 'hidden', backgroundColor: gris() },
  texteSuivant: { backgroundColor: grisTexte(), paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center' },
  petitSuivant: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: A.ink, textAlign: 'center' },
  grosSuivant: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '800',
    color: A.ink,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  nomSuivant: { fontSize: 13, lineHeight: 17, fontWeight: '800', color: A.ink, textAlign: 'center' },
  detail: { marginTop: 4, fontSize: 13, lineHeight: 16, fontWeight: '700', color: A.muted, textAlign: 'center' },
  racineListe: { flex: 1 },
  liste: { marginTop: 12 },
  etiquette: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: A.muted,
    marginBottom: 4,
  },
  defileContenu: { paddingBottom: 8 },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  ligneTxt: { flex: 1, marginLeft: 8, fontSize: 12, lineHeight: 16, fontWeight: '600', color: A.muted },
  ligneNom: { fontSize: 13, fontWeight: '800', color: A.ink },
  ligneRepos: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingLeft: 4 },
  reposTxt: { marginLeft: 8, fontSize: 12, lineHeight: 16, fontWeight: '600', color: A.muted, fontVariant: ['tabular-nums'] },
}));
