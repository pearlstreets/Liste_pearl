// Démarrage de la section Muscu en un seul écran, plus un second facultatif.
// 0. En tête : muscu, yoga ou les deux (yoga : ni objectif ni lieu, seulement les séances par semaine).
// 1. Objectif, lieu et séances par semaine, déjà pré-choisis (ceux de la fiche, sinon Prendre du muscle, En
//    salle, 4 séances) : « Voir mon programme » compose tout de suite, un lien ouvre l'écran facultatif.
// 2. Facultatif, « Vous », tout sur un écran et sans clavier : sexe, âge, taille et poids avec − et + (rester
//    appuyé pour avancer vite), niveau. Pré-rempli depuis la fiche, sinon par des valeurs de départ.
//    « Composer mon programme » enregistre ce qui est affiché, « Passer » seulement ce qui a été touché.
// 3. CompositionProgramme : animation plein écran du programme qui se compose, puis onFinish(patch) une
//    seule fois. Muscles prioritaires et matériel de la maison restent ceux de la fiche.
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TouchableOpacity,
  BackHandler,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, ScreenTitle, RoundChoice, BlackButton, TextLink, a11yLabel } from './kit';
import {
  BORNES,
  ChoixActivite,
  ChoixSexe,
  DEPART,
  Mesures,
  mesureAffichee,
  mesureSuivante,
  vousAffiche,
} from './ChampsVous';
import CompositionProgramme from './CompositionProgramme';
import { SEXES, LEVELS, currentWeight } from '../../../lib/menus/muscu';
import { LIEUX, COUT_LIEU, lieuAffiche, choisirLieu } from '../../../lib/menus/sport';
import { activiteAffichee } from '../../../lib/menus/muscuActivite';
import { useSportPrefs } from './MaterielManquant';
import { MARCHE, RAYON, TAILLES, ESPACE, rondNav, ICONE_NAV } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';

export { BORNES, DEPART, mesureAffichee, mesureSuivante, vousAffiche };

const GOALS = ['masse', 'seche', 'recompo', 'maintien'];
// 1 à 7 séances : 7 ronds de 42 pt tiennent sur une ligne à 375 pt (335 pt utiles, environ 7 pt entre deux).
const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Étapes du démarrage : objectif et lieu, vous, composition animée. */
export const ETAPES = ['base', 'vous', 'compo'];
/** Étape précédente (jamais avant la première). */
export const etapePrecedente = (i) => Math.max(0, (Number(i) || 0) - 1);

const dansBornes = (n, [min, max]) =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;

/**
 * Fiche à créer : celle de la première étape, plus le niveau et chaque mesure valide de l'étape « Vous »
 * (une mesure absente ou hors bornes n'écrase pas la fiche).
 */
export function patchComplet(base, vous) {
  const patch = { ...(base || {}) };
  const v = vous || {};
  if (LEVELS.includes(v.level)) patch.level = v.level;
  if (SEXES.includes(v.sex)) patch.sex = v.sex;
  Object.keys(BORNES).forEach((k) => {
    if (dansBornes(v[k], BORNES[k])) patch[k] = v[k];
  });
  return patch;
}

/** Valeurs de départ de l'étape « Vous » d'après la fiche (poids : la dernière pesée s'il y en a une). */
export function vousDepuisFiche(profile) {
  const p = profile || {};
  let poids = null;
  try {
    poids = currentWeight(p);
  } catch {
    poids = p.weightKg;
  }
  const garde = (n, b) => (dansBornes(n, b) ? n : null);
  return {
    sex: SEXES.includes(p.sex) ? p.sex : null,
    age: garde(p.age, BORNES.age),
    heightCm: garde(p.heightCm, BORNES.heightCm),
    weightKg: garde(poids, BORNES.weightKg),
    level: LEVELS.includes(p.level) ? p.level : 'debutant',
  };
}

/**
 * Carte de choix compacte (deux par ligne) : titre, sous-titre et, pour le lieu, son coût. Fond vert quand
 * elle est choisie.
 */
function OnbChoice({ title, subtitle, tag, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [s.choice, s.choiceShadow, pressed && s.choiceAppui]}
    >
      <View style={[s.choiceClip, selected ? s.choiceClipOn : s.choiceClipOff]}>
        <View style={[s.choiceIn, s.choiceInBord]}>
          <View style={s.choiceTop}>
            <Text
              style={[s.choiceT, selected && { color: MARCHE.surAccent }]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {title}
            </Text>
            <View style={[s.dot, selected && s.dotOn]}>
              {selected ? <Ionicons name="checkmark" size={14} color="#DAF25C" /> : null}
            </View>
          </View>
          {subtitle ? (
            <Text
              style={[s.choiceSub, selected && { color: MARCHE.surAccent, opacity: 0.7 }]}
              numberOfLines={2}
            >
              {tag ? `${subtitle} · ${tag}` : subtitle}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Trois barres qui montent : autant de barres pleines que le rang du niveau. */
function BarresNiveau({ rang, selected }) {
  return (
    <View style={s.barres}>
      {[10, 18, 26].map((h, i) => (
        <View
          key={h}
          style={[
            s.barreNiveau,
            { height: h },
            selected && { backgroundColor: MARCHE.surAccent },
            i >= rang && { opacity: 0.2 },
          ]}
        />
      ))}
    </View>
  );
}

// `reprise` : « Réinitialiser » (programme déjà là). Les deux écrans sont posés l'un après l'autre et la flèche
// du premier (`onRetour`) referme sans rien changer.
export default function Onboarding({ onFinish, reprise = false, onRetour, focused = true }) {
  const mu = useMuscu();
  const { profile, t } = mu;
  const [etape, setEtape] = useState(0);
  const [activite, setActivite] = useState(() => activiteAffichee(profile, mu.program));
  // Yoga seul : ni lieu ni objectif à demander, une seule question (les séances par semaine).
  const yoga = activite === 'yoga';
  const [goal, setGoal] = useState((profile.goalChosen && profile.goal) || 'masse');
  const [sport, patchSport] = useSportPrefs();
  // Lieu touché ; sinon celui de la fiche (l'extérieur se lit dans les préférences sport).
  const [lieuChoisi, setLieu] = useState(null);
  const lieu = lieuChoisi || lieuAffiche(profile.place || 'salle', sport);
  const place = choisirLieu(lieu).place;
  const [days, setDays] = useState(DAYS.includes(profile.trainDays) ? profile.trainDays : 4);
  const [vous, setVous] = useState(() => vousDepuisFiche(profile));
  const patchVous = (x) => setVous((v) => ({ ...v, ...x }));
  // Patch figé au lancement de la composition (l'animation le rend tel quel à la fin).
  const [patchFinal, setPatchFinal] = useState(null);
  const fini = useRef(false);
  // Retour Android sur le second écran : le premier, comme la flèche (réponses gardées).
  useEffect(() => {
    if (!focused || ETAPES[etape] !== 'vous') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setEtape(0);
      return true;
    });
    return () => sub.remove();
  }, [focused, etape]);

  const base = () => {
    // « Réinitialiser » avec autant de séances : les jours déjà choisis restent (aucune question ne les change).
    const jours = Array.isArray(profile.trainWeekdays) ? profile.trainWeekdays : null;
    const trainWeekdays = reprise && jours && jours.length === days ? jours : null;
    // Yoga : objectif déjà choisi et lieu gardés tels quels (retrouvés en revenant à la muscu).
    if (yoga)
      return {
        activite,
        goal: profile.goalChosen ? profile.goal : 'maintien',
        trainDays: days,
        trainWeekdays,
      };
    const patch = { activite, goal, goalChosen: true, place, trainDays: days, trainWeekdays };
    if (place === 'mixte') patch.gymDays = Math.max(1, Math.min(profile.gymDays || 2, days));
    return patch;
  };

  // Petit téléphone (iPhone SE) : lignes plus basses et sans sous-titre, pour que le niveau reste visible.
  const petit = useWindowDimensions().height < 700;
  const lancer = (v) => {
    setPatchFinal(patchComplet(base(), v));
    setEtape(2);
  };
  // Premier écran et « Passer » : seulement ce que la personne a réglé. Écran « Vous » : tout ce qu'il montre.
  const composer = () => lancer(vous);
  const composerAffiche = () => lancer(vousAffiche(vous));
  const regler = (cle, sens) => setVous((v) => ({ ...v, [cle]: mesureSuivante(v, cle, sens) }));

  // Fin de l'animation : une seule fois. Poids changé alors que des pesées existent : il devient la pesée du
  // jour, comme dans la fiche, pour que toute l'app suive la valeur saisie.
  const terminer = () => {
    if (fini.current || !patchFinal) return;
    fini.current = true;
    const lieuAvant = sport.lieu;
    if (!yoga) patchSport({ lieu: choisirLieu(lieu).lieu });
    const pesees = Array.isArray(profile.weights) ? profile.weights : [];
    const avant = vousDepuisFiche(profile).weightKg;
    if (
      pesees.length &&
      patchFinal.weightKg != null &&
      patchFinal.weightKg !== avant &&
      typeof mu.addWeighIn === 'function'
    ) {
      mu.addWeighIn(patchFinal.weightKg);
    }
    onFinish(patchFinal, yoga ? null : () => patchSport({ lieu: lieuAvant }));
  };

  if (ETAPES[etape] === 'compo' && patchFinal) {
    return (
      <CompositionProgramme
        patch={patchFinal}
        profile={profile}
        lieuLabel={t(
          yoga
            ? 'muscu.av_hub_place_maison'
            : lieu === 'exterieur'
              ? 'muscu.sp_lieu_exterieurCourt'
              : `muscu.av_hub_place_${lieu}`
        )}
        t={t}
        onFinish={terminer}
      />
    );
  }

  return (
    <View style={s.fill}>
      {/* Un seul écran suffit : ni barre d'étapes ni retour sur le premier. */}
      {etape > 0 || reprise ? (
        <View style={s.haut}>
          <TouchableOpacity
            onPress={() => (etape > 0 ? setEtape(etapePrecedente(etape)) : onRetour && onRetour())}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={a11yLabel(t('muscu.av_hub_back'))}
            style={s.retour}
          >
            <View style={rondNav()}>
              <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
            </View>
          </TouchableOpacity>
          <View
            style={s.barre}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t('muscu.compo_etape', { n: etape + 1, total: 2 })}
          >
            <View style={[s.barrePleine, { width: `${((etape + 1) / 2) * 100}%` }]} />
          </View>
          {etape > 0 ? (
            <TextLink label={t('muscu.compo_passer')} onPress={composer} style={s.passerHaut} />
          ) : null}
        </View>
      ) : null}

      {etape === 0 ? (
        <>
          <ScrollView
            style={s.fill}
            contentContainerStyle={s.scroll}
            showsVerticalScrollIndicator={false}
          >
            <ScreenTitle small style={s.title} title={t('muscu.ac_titre')} />
            <ChoixActivite
              value={activite}
              onChange={setActivite}
              t={t}
              style={{ marginTop: ESPACE.m }}
            />

            {yoga ? null : (
              <>
                <Text style={[s.lbl, { marginTop: ESPACE.m }]}>{t('muscu.av_hub_goalTitle')}</Text>
                <View style={s.grid}>
                  {GOALS.map((g) => (
                    <OnbChoice
                      key={g}
                      title={t(`muscu.av_hub_goal_${g}`)}
                      subtitle={t(`muscu.av_hub_goalSub_${g}`)}
                      selected={goal === g}
                      onPress={() => setGoal(g)}
                    />
                  ))}
                </View>

                <Text style={[s.lbl, { marginTop: ESPACE.m }]}>{t('muscu.av_hub_whereTitle')}</Text>
                <View style={s.grid}>
                  {LIEUX.map((p) => (
                    <OnbChoice
                      key={p}
                      title={t(
                        p === 'exterieur'
                          ? 'muscu.sp_lieu_exterieurCourt'
                          : `muscu.av_hub_place_${p}`
                      )}
                      subtitle={t(
                        p === 'exterieur'
                          ? 'muscu.sp_lieu_exterieurSub'
                          : `muscu.av_hub_placeSub_${p}`
                      )}
                      tag={t(`muscu.sp_cout_${COUT_LIEU[p]}`)}
                      selected={lieu === p}
                      onPress={() => setLieu(p)}
                    />
                  ))}
                </View>
              </>
            )}

            <Text style={[s.lbl, { marginTop: ESPACE.m }]}>{t('muscu.av_hub_perWeek')}</Text>
            <View style={s.nums}>
              {DAYS.map((n) => (
                <RoundChoice
                  key={n}
                  size={42}
                  label={String(n)}
                  selected={days === n}
                  onPress={() => setDays(n)}
                />
              ))}
            </View>

            {/* Mention santé courte, non bloquante, avant le premier programme. */}
            <Text style={s.avert}>{t('muscu.avertissementSante')}</Text>
          </ScrollView>

          <View style={s.foot}>
            {reprise ? (
              <BlackButton label={t('muscu.av_hub_continue')} onPress={() => setEtape(1)} />
            ) : (
              <>
                <BlackButton
                  label={t('muscu.compo_voir', 'Voir mon programme')}
                  icon="sparkles"
                  onPress={composer}
                />
                <TextLink
                  label={t('muscu.compo_ajouter', 'Ajouter âge et poids (facultatif)')}
                  onPress={() => setEtape(1)}
                  style={s.passer}
                />
              </>
            )}
          </View>
        </>
      ) : (
        <>
          <ScrollView
            style={s.fill}
            contentContainerStyle={s.scroll}
            showsVerticalScrollIndicator={petit}
          >
            <ScreenTitle
              small
              style={s.title}
              title={t('muscu.compo_vousTitre')}
              subtitle={petit ? undefined : t('muscu.compo_vousSous')}
            />

            <ChoixSexe value={vous.sex} onChange={(sex) => patchVous({ sex })} t={t} />
            <Mesures vous={vous} onRegler={regler} t={t} petit={petit} />

            <Text style={[s.lbl, { marginTop: ESPACE.m }]}>{t('muscu.level')}</Text>
            <View style={s.niveaux} accessibilityRole="radiogroup">
              {LEVELS.map((l, i) => {
                const on = vous.level === l;
                return (
                  <Pressable
                    key={l}
                    onPress={() => patchVous({ level: l })}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${t(`muscu.level_${l}`)}. ${t(`muscu.levelHint_${l}`)}`}
                    style={[s.niveau, on && s.niveauOn]}
                  >
                    <BarresNiveau rang={i + 1} selected={on} />
                    <Text
                      style={[s.niveauT, on && { color: MARCHE.surAccent }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.6}
                      maxFontSizeMultiplier={1.2}
                    >
                      {t(`muscu.level_${l}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.niveauAide}>{t(`muscu.levelHint_${vous.level}`)}</Text>
          </ScrollView>

          <View style={s.foot}>
            <BlackButton
              label={t('muscu.compo_composer')}
              icon="sparkles"
              onPress={composerAffiche}
            />
          </View>
        </>
      )}
    </View>
  );
}

// Espace sous le bouton du bas (la barre d'onglets est en dessous, hors de l'écran Muscu).
const FOOT_PAD = 12;

const s = creerStyles(() => ({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.m },
  title: { marginTop: ESPACE.s },
  // Haut : retour (étape 2) et petite barre de progression.
  haut: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: ESPACE.s,
    minHeight: 44,
  },
  retour: { marginRight: ESPACE.m },
  barre: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: MARCHE.subtle,
  },
  barrePleine: { height: 8, borderRadius: 4, backgroundColor: MARCHE.accent },
  passerHaut: { marginLeft: ESPACE.m },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: ESPACE.m,
  },
  choice: {
    width: '48.5%',
    borderRadius: RAYON.carte,
    backgroundColor: MARCHE.card,
    marginBottom: ESPACE.s,
  },
  // Ombre courte, nette et discrète, la même pour toutes les cartes, cochées ou non (14/12).
  choiceShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  // flex 1 : la couleur du choix remplit toute la carte quand sa voisine de rangée est plus haute.
  // Cartes de choix (14/12) : la bordure est prise sur la marge intérieure, la carte garde sa taille.
  choiceClip: { flex: 1, borderRadius: RAYON.carte, overflow: 'hidden' },
  // Non choisie : fond blanc (carte), fin contour 1 px.
  choiceClipOff: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: selonMode('#ECECE8', MARCHE.border),
  },
  // Choisie : fond vert citron (contour de la même couleur, même taille).
  choiceClipOn: { backgroundColor: MARCHE.accent, borderWidth: 1, borderColor: MARCHE.accent },
  choiceAppui: { transform: [{ scale: 0.98 }] },
  choiceIn: { minHeight: 78 },
  choiceInBord: {
    minHeight: 78 - 2,
    paddingHorizontal: ESPACE.m - 1,
    paddingVertical: ESPACE.m - 1,
  },
  choiceTop: { flexDirection: 'row', alignItems: 'center' },
  choiceT: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: selonMode('#141610', MARCHE.ink),
  },
  choiceSub: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
    color: selonMode('#5C6058', MARCHE.muted),
    marginTop: 3,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: selonMode('#B8BBB0', MARCHE.caseVide),
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  // Choisi (14/12) : rond plein noir, coche vert citron (lisible sur le fond vert citron, clair et sombre).
  dotOn: { backgroundColor: '#141610', borderColor: '#141610' },
  lbl: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2, color: A.ink },
  // Niveau : trois cartes côte à côte, l'explication du niveau choisi en dessous.
  niveaux: { flexDirection: 'row', marginTop: ESPACE.s, marginHorizontal: -4 },
  niveau: {
    flex: 1,
    marginHorizontal: 4,
    paddingVertical: ESPACE.m - 4,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: RAYON.carte,
    backgroundColor: MARCHE.card,
  },
  niveauOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  niveauT: { fontSize: 14, fontWeight: '600', color: A.ink, marginTop: 6 },
  barres: { flexDirection: 'row', alignItems: 'flex-end', height: 26 },
  barreNiveau: { width: 8, borderRadius: 2, marginHorizontal: 1.5, backgroundColor: A.ink },
  niveauAide: {
    fontSize: 14,
    lineHeight: 19,
    minHeight: 38,
    marginTop: ESPACE.s,
    color: selonMode('#5C6058', MARCHE.muted),
  },
  passer: { marginTop: ESPACE.xs },
  nums: { flexDirection: 'row', justifyContent: 'space-between', marginTop: ESPACE.m },
  avert: {
    fontSize: 12,
    lineHeight: 16,
    color: selonMode('#5C6058', MARCHE.muted),
    marginTop: ESPACE.m,
  },
  foot: { paddingHorizontal: TAILLES.marge, paddingTop: ESPACE.m, paddingBottom: FOOT_PAD },
}));
