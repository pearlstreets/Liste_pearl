// Colonne des étapes de l'écran de séance, à gauche de la grande animation (portrait et paysage) : INFOS
// SEULEMENT, aucune image (le visuel est à droite). Frise d'étapes façon grandes apps de sport (demande du
// 16/12) : étiquette « MAINTENANT » puis carte jaune pleine de l'étape en cours (nom en gras, deux gros
// chiffres « 4/5 » SÉRIE et « 3/6 » RÉPÉTITIONS ; pendant le repos « Récupération » et le temps restant),
// triangle tourné vers l'animation ; puis « ENSUITE » et les étapes suivantes, même forme de carte en gris
// clair (nom + une ligne de détail). Les repos ne sont pas des cartes : une petite ligne chrono + « 150 s » sur
// le trait vertical qui relie les cartes. Portrait : une seule carte ensuite ; paysage (defile) : toute la
// suite, qui défile. Simple affichage : ne capte aucun toucher.
import React, { memo, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { A, MARCHE } from './kit';
import { secondesRestantes, secondesTexte } from './ChronoRepos';
import { Ionicons } from '../../ui/IoniconsSens';
import { creerStyles, selonMode } from '../../ui/apparence';

const TRI = 10; // demi-hauteur du triangle jaune
const PAD = 12; // marge intérieure des cartes
const ECART = 8; // entre les deux chiffres

/** Le libellé en capitales (13 pt) tient-il sur une ligne de `largeur` points ? Estimation prudente. */
export const tient = (texte, largeur, taille = 13) => String(texte || '').length * taille * 0.72 <= largeur;

/** Secondes restantes du repos, en gros, mises à jour 4 fois par seconde. */
export function ResteRepos({ end, t, style }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!end) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end]);
  return (
    <Text style={style} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.1}>
      {t('muscu.sx.col_s', { defaultValue: '{{n}} s', n: secondesRestantes(end, now) })}
    </Text>
  );
}

/**
 * Props :
 *  - t, largeur (points) ;
 *  - nom : nom de l'exercice en cours (carte en cours, en gras) ;
 *  - repos : { end, total } pendant le repos (carte « Récupération » et le temps restant), sinon null ;
 *  - serie : { label, court?, valeur } (« Série », « 4/5 ») ; reps : { label, court?, valeur } (« Répétitions »,
 *    « 3/6 », ou la durée) ; court : libellé court quand le long ne tient pas ; repsA11y : libellé lu ;
 *  - enPause : série en pause (chiffre des répétitions estompé) ;
 *  - suite : étapes suivantes, { repos: secondes } (petite ligne) ou { nom, detail } (carte grise) ;
 *  - defile : paysage, toute la suite dans une liste qui défile ; sinon la première carte seulement (et le
 *    repos qui la précède).
 */
export function ColonneEtapesVue({ t, largeur, nom, repos, serie, reps, repsA11y, enPause = false, suite, defile = false }) {
  const recup = t('muscu.sx.col_recup', 'Temps de récupération');
  const caseW = (largeur - 2 * PAD - ECART) / 2;
  const libelle = (x) => (x.court && !tient(x.label, caseW) ? x.court : x.label);

  const chiffre = (x, a11y, live, estompe) => (
    <View
      style={s.case}
      accessible
      accessibilityLabel={a11y || `${x.label} ${x.valeur}`}
      accessibilityLiveRegion={live ? 'polite' : undefined}
    >
      <Text
        style={[s.valeur, estompe && s.valeurPause]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={1.1}
      >
        {x.valeur}
      </Text>
      <Text style={s.legende} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.1}>
        {libelle(x)}
      </Text>
    </View>
  );

  const enCours = (
    <View style={s.carteEnCours}>
      {repos ? (
        <View accessible accessibilityLabel={`${recup}, ${secondesTexte(t, Math.round(repos.total || 0))}`}>
          <Text style={s.nom} numberOfLines={2} maxFontSizeMultiplier={1.2}>
            {t('muscu.sx.col_recuperation', 'Récupération')}
          </Text>
          <ResteRepos end={repos.end} t={t} style={s.reste} />
        </View>
      ) : (
        <>
          {nom ? (
            <Text style={s.nom} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2}>
              {nom}
            </Text>
          ) : null}
          <View style={s.chiffres}>
            {chiffre(serie)}
            <View style={s.ecart} />
            {chiffre(reps, repsA11y, true, enPause)}
          </View>
        </>
      )}
      <View style={s.triangle} />
    </View>
  );

  // Portrait : jusqu'à la première carte (le repos qui la précède compris) ; paysage : tout.
  let items = Array.isArray(suite) ? suite.filter(Boolean) : [];
  if (!defile) {
    const k = items.findIndex((e) => !e.repos);
    items = k < 0 ? [] : items.slice(0, k + 1);
  }

  /** Petite ligne de la frise : trait vertical, et le repos (chrono + « 150 s ») s'il y en a un. */
  const liaison = (cle, secondes) =>
    secondes > 0 ? (
      <View key={cle} style={s.liaison} accessible accessibilityLabel={`${recup}, ${secondesTexte(t, secondes)}`}>
        <Ionicons name="timer-outline" size={15} color={A.muted} />
        <Text style={s.reposTxt} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {t('muscu.sx.col_s', { defaultValue: '{{n}} s', n: secondes })}
        </Text>
      </View>
    ) : (
      <View key={cle} style={[s.liaison, s.liaisonVide]} />
    );

  const carte = (cle, e) => (
    <View key={cle} style={s.carteSuivante} accessible accessibilityLabel={e.detail ? `${e.nom}, ${e.detail}` : e.nom}>
      <Text style={s.nomSuivant} numberOfLines={2} maxFontSizeMultiplier={1.2}>
        {e.nom}
      </Text>
      {e.detail ? (
        <Text style={s.detail} numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {e.detail}
        </Text>
      ) : null}
    </View>
  );

  // Frise : liaison (repos ou simple trait), ENSUITE, carte, liaison, carte…
  const frise = [];
  if (items.length) {
    let n = 0;
    if (items[0].repos) {
      frise.push(liaison('l0', items[0].repos));
      n = 1;
    } else frise.push(liaison('l0', 0));
    frise.push(
      <Text key="ensuite" style={[s.etiquette, s.etiquetteEnsuite]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {t('muscu.sx.col_ensuite', 'Ensuite')}
      </Text>
    );
    let colle = true; // la carte suit directement l'étiquette ou un repos
    for (; n < items.length; n += 1) {
      const e = items[n];
      if (e.repos) {
        frise.push(liaison(`r${n}`, e.repos));
        colle = true;
      } else {
        if (!colle) frise.push(liaison(`t${n}`, 0));
        frise.push(carte(`c${n}`, e));
        colle = false;
      }
    }
  }

  return (
    <View style={[{ width: largeur }, defile && s.racineListe]} pointerEvents={defile ? 'box-none' : 'none'}>
      <Text style={s.etiquette} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {t('muscu.sx.col_maintenant', 'Maintenant')}
      </Text>
      {enCours}
      {frise.length ? (
        defile ? (
          <ScrollView style={s.liste} contentContainerStyle={s.listeContenu} showsVerticalScrollIndicator={false}>
            {frise}
          </ScrollView>
        ) : (
          frise
        )
      ) : null}
    </View>
  );
}

export default memo(ColonneEtapesVue);

const gris = () => selonMode('#F0F1EF', '#1F2225');

const s = creerStyles(() => ({
  etiquette: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: A.muted,
    marginBottom: 8,
  },
  etiquetteEnsuite: { marginTop: 4 },
  carteEnCours: {
    backgroundColor: MARCHE.accent,
    borderRadius: 16,
    padding: PAD,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  nom: { fontSize: 16, lineHeight: 20, fontWeight: '800', color: MARCHE.surAccent, textAlign: 'left' },
  chiffres: { flexDirection: 'row', marginTop: 8 },
  ecart: { width: ECART },
  case: { flex: 1, alignItems: 'flex-start' },
  valeur: {
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '800',
    color: MARCHE.surAccent,
    fontVariant: ['tabular-nums'],
    textAlign: 'left',
  },
  valeurPause: { opacity: 0.6 },
  legende: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: MARCHE.surAccent,
    textAlign: 'left',
  },
  reste: {
    marginTop: 4,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '800',
    color: MARCHE.surAccent,
    fontVariant: ['tabular-nums'],
    textAlign: 'left',
  },
  triangle: {
    position: 'absolute',
    top: '50%',
    marginTop: -TRI,
    right: -TRI + 1,
    width: 0,
    height: 0,
    borderTopWidth: TRI,
    borderBottomWidth: TRI,
    borderLeftWidth: TRI,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: MARCHE.accent,
  },
  liaison: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 16,
    paddingLeft: 12,
    paddingVertical: 8,
    borderLeftWidth: 2,
    borderLeftColor: A.ring,
  },
  liaisonVide: { paddingVertical: 0, height: 12 },
  reposTxt: { marginLeft: 6, fontSize: 13, lineHeight: 16, fontWeight: '700', color: A.muted, fontVariant: ['tabular-nums'] },
  carteSuivante: { backgroundColor: gris(), borderRadius: 14, paddingHorizontal: PAD, paddingVertical: PAD },
  nomSuivant: { fontSize: 14, lineHeight: 18, fontWeight: '800', color: A.ink, textAlign: 'left' },
  detail: { marginTop: 4, fontSize: 13, lineHeight: 16, fontWeight: '600', color: A.muted, textAlign: 'left' },
  racineListe: { flex: 1 },
  liste: { flex: 1 },
  listeContenu: { paddingBottom: 8 },
}));
