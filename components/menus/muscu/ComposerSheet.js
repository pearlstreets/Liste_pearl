// « Composer ma semaine » (Muscu > Programme) : un seul jour affiché à la fois. Les 7 ronds choisissent le jour,
// la grille montre sa séance en grandes images (croix pour retirer, « Ajouter » pour ouvrir la galerie). Rien n'est écrit avant « Utiliser ma
// semaine » ; l'ancien programme est gardé (« Annuler », « Programmes précédents »).
// Le brouillon vit dans le panneau Programme : fermer la feuille ne le perd pas.
import React, { useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { Cascade } from '../../ui/anim';
import { useMuscu } from './MuscuContext';
import {
  Sheet,
  BlackButton,
  TextLink,
  ChipToggle,
  A,
  TYPE,
  MAX_FONT,
  useRangeeSens,
} from './kit';
import ExercisePicker from './ExercisePicker';
import ExerciseDetail from './ExerciseDetail';
import ExerciseTile, { TuileAjouter, GRILLE, COLONNE } from './ExerciseTile';
import JourSemaine from './JourSemaine';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { plageDuree } from '../../../lib/menus/muscuDuree';
import { estimateMinutes } from '../../../lib/menus/muscuTraining';
import {
  THEMES,
  ajouterExercice,
  ajouterSeance,
  autreExercice,
  avecVariantes,
  changerTheme,
  joursActifs,
  manque,
  mettreAuRepos,
  programmeDe,
  remplacants,
  retirerExercice,
  semaineDepart,
  themeDe,
  tirerSeance,
  tirerSemaine,
} from '../../../lib/menus/muscuComposer';
import { leger, selection, succes } from '../../../lib/natif/haptique';
import { MARCHE, RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const JOURS = [0, 1, 2, 3, 4, 5, 6];
/** Exercices d'une séance, au plus (même limite que le programme). */
const MAX_EXERCICES = 15;

/** « 3 x 8-12 » (ou secondes). */
const seriesDe = (x, t) => {
  const ex = exerciseById(x.exId);
  const plage = x.repsMin === x.repsMax ? `${x.repsMin}` : `${x.repsMin}-${x.repsMax}`;
  return `${x.sets} x ${ex && ex.unit === 'sec' ? plageDuree(t, x.repsMin, x.repsMax) : plage}`;
};

// Langues où le nom d'un jour garde sa majuscule dans une phrase.
const JOUR_MAJUSCULE = ['de', 'en'];

/** Bouton secondaire : une icône et son mot. */
// Gris neutre des puces et des boutons secondaires : le citron reste à ce qui est choisi et à l'action principale.
const neutre = () => (SOMBRE ? '#24262A' : '#EEF0EB');

const Bouton = ({ icon, label, onPress, disabled, style }) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    activeOpacity={0.75}
    accessibilityRole="button"
    accessibilityState={{ disabled: !!disabled }}
    style={[s.bouton, disabled && s.inactif, style]}
  >
    <Ionicons name={icon} size={18} color={A.ink} />
    <Text maxFontSizeMultiplier={MAX_FONT} style={s.boutonTxt} numberOfLines={1}>
      {label}
    </Text>
  </TouchableOpacity>
);

/**
 * Props : visible, onClose, brouillon (semaine en cours ou null), setBrouillon, jour (index affiché ou null),
 * setJour, onValide (semaine enregistrée).
 */
export default function ComposerSheet({
  visible,
  onClose,
  brouillon,
  setBrouillon,
  jour,
  setJour,
  onValide,
}) {
  const { t, lang, exName, program, log, weekdays, today, profile, ownedFor, planOf, applyComposition, lecture } =
    useMuscu();
  const sens = useRangeeSens();
  const [choisir, setChoisir] = useState(false);
  // Exercice ouvert en grand (place dans la séance).
  const [fiche, setFiche] = useState(null);

  const depart = useMemo(
    () => (visible ? semaineDepart({ program, log, weekdays, today, profile }) : null),
    [visible, program, log, weekdays, today, profile]
  );
  // Feuille qui se ferme : elle garde son contenu le temps de glisser hors de l'écran.
  const dernier = useRef(null);
  const jours = brouillon || depart || dernier.current;
  dernier.current = jours;
  // Dernière semaine connue : deux appuis rapprochés s'enchaînent sans se perdre.
  const joursRef = useRef(jours);
  joursRef.current = jours;
  // Semaine d'avant le dernier tirage au hasard : « Annuler » la rend, tant que rien d'autre n'a changé.
  const [avant, setAvant] = useState(null);
  const modifier = (fn, hasard) => {
    const prec = joursRef.current;
    const next = fn(prec);
    joursRef.current = next;
    setBrouillon(next);
    setAvant(hasard && next !== prec ? { prec, next } : null);
  };
  const annulable = avant && avant.next === brouillon ? avant.prec : null;

  // Séries et durée affichées : celles de la semaine de montée, comme dans le programme ensuite.
  const apercu = useMemo(() => {
    if (!visible || !jours || !joursActifs(jours).length) return null;
    const p = programmeDe(jours, profile, 0);
    const pl = planOf(p);
    return pl ? pl.program : p;
  }, [visible, jours, profile, planOf]);

  if (!jours) return <Sheet visible={false} onClose={onClose} full title="" />;

  const actifs = joursActifs(jours);
  const [an, mo, jo] = String(today).split('-').map(Number);
  const auj = ((an ? new Date(an, mo - 1, jo, 12) : new Date()).getDay() + 6) % 7;
  const w = jour !== null ? jour : jours[auj].actif || !actifs.length ? auj : actifs[0];
  const j = jours[w];
  const ctx = { profile, today, ownedFor };
  const long = (i) => t(`days.long.${i}`);
  // Mots courts : les thèmes tiennent sur une rangée qui défile.
  const puces = {
    full: t('muscu.co_full', 'Tout'),
    haut: t('muscu.co_haut', 'Haut'),
    bas: t('muscu.co_bas', 'Bas'),
    push: t('muscu.split_push'),
    pull: t('muscu.split_pull'),
    yoga: t('muscu.split_yoga'),
  };

  const vu = j.actif && apercu ? apercu.days[actifs.indexOf(w)] : null;
  const affiche = (x, i) => (vu && vu.exercises.find((y) => y.src === i)) || x;
  const lignes = j.exercises.map(affiche);
  const affiches = lignes.map((x) => x.exId);
  const attente = manque(jours);
  // Clé stable d'une ligne : un exercice nouveau entre en douceur, les autres ne bougent pas.
  const cle = (i) => {
    const id = j.exercises[i].exId;
    return `${id}-${j.exercises.slice(0, i).filter((x) => x.exId === id).length}`;
  };

  const minutes = t('muscu.pg_minutes', { n: estimateMinutes(vu || j) });
  const plein = lignes.length >= MAX_EXERCICES;
  const ouvert = fiche === null ? null : lignes[fiche];
  const jourPhrase = JOUR_MAJUSCULE.includes(lang) ? long(w) : long(w).toLocaleLowerCase(lang);
  const ajouterA = t('muscu.co_ajouterA', { jour: jourPhrase, defaultValue: 'Ajouter à {{jour}}' });
  // Galerie : un appui ajoute, un second retire. Une variante d'un exercice déjà pris (autre niveau du même
  // mouvement) prend sa place : la séance ne garde qu'une seule version de chaque mouvement.
  const basculer = (exId) => {
    leger();
    const pris = j.exercises.findIndex((x, i) => x.exId === exId || affiches[i] === exId);
    if (pris >= 0) return modifier((c) => retirerExercice(c, w, pris));
    const proche = j.exercises.findIndex((x) => avecVariantes([x.exId]).has(exId));
    return modifier((c) =>
      ajouterExercice(proche >= 0 ? retirerExercice(c, w, proche) : c, w, exId, profile)
    );
  };

  const auHasard = () => {
    leger();
    modifier((c) => tirerSeance(c, w, ctx), true);
  };
  const toutAuHasard = () => {
    leger();
    modifier((c) => tirerSemaine(c, ctx), true);
  };
  const valider = () => {
    if (!applyComposition(joursRef.current)) return;
    succes();
    setBrouillon(null);
    setJour(null);
    onValide();
  };

  return (
    <Sheet
      visible={!!visible}
      onClose={onClose}
      full
      title={t('muscu.co_titre', 'Composer ma semaine')}
      footer={
        <View style={s.pied}>
          {attente ? (
            <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={s.attente}>
              {attente === 'aucun'
                ? t('muscu.co_aucunJour', 'Ajoutez au moins une séance')
                : t('muscu.co_jourVide', {
                    jour: long(attente.vide),
                    defaultValue: '{{jour}} : ajoutez des exercices',
                  })}
            </TexteEquilibre>
          ) : null}
          <BlackButton
            label={t('muscu.co_utiliser', 'Utiliser ma semaine')}
            icon="checkmark"
            onPress={valider}
            disabled={!!attente || lecture}
            height={54}
          />
        </View>
      }
    >
      <View style={s.pad}>
        <View style={[s.ronds, sens]}>
          {JOURS.map((i) => {
            const d = jours[i];
            return (
              <JourSemaine
                key={i}
                label={t(`days.short.${i}`)}
                a11y={`${long(i)}, ${d.actif ? t(`muscu.split_${themeDe(d.split)}`) : t('muscu.v2_rest')}`}
                state={d.actif ? 'train' : 'rest'}
                vide={!d.exercises.length}
                yoga={themeDe(d.split) === 'yoga'}
                today={i === auj}
                selected={i === w}
                cercle={i === w}
                onPress={() => {
                  selection();
                  setJour(i);
                }}
              />
            );
          })}
        </View>
        <View style={[s.outils, sens]}>
          <Bouton
            icon="dice"
            label={t('muscu.co_tout', 'Tout au hasard')}
            onPress={toutAuHasard}
            disabled={!actifs.length}
            style={s.tout}
          />
          {annulable ? (
            <Bouton
              icon="arrow-undo"
              label={t('muscu.sx.undo', 'Annuler')}
              onPress={() => {
                selection();
                modifier(() => annulable);
              }}
              style={s.tout}
            />
          ) : null}
        </View>

        {!j.actif ? (
          <Cascade key={`repos-${w}`} style={[s.carte, s.repos]}>
            <Text maxFontSizeMultiplier={MAX_FONT} style={s.jour} numberOfLines={1}>
              {long(w)}
            </Text>
            <View style={s.reposIcone}>
              <Ionicons name="moon" size={24} color={A.muted} />
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT} style={s.reposTxt}>
              {t('muscu.v2_rest')}
            </Text>
            <Bouton
              icon="add"
              label={t('muscu.co_ajouter', 'Ajouter une séance')}
              onPress={() => {
                leger();
                modifier((c) => ajouterSeance(c, w, profile));
              }}
              style={s.reposBouton}
            />
          </Cascade>
        ) : (
          <Cascade key={`seance-${w}`} style={s.seance}>
            <View style={s.tete}>
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={MAX_FONT} style={s.jour} numberOfLines={1}>
                  {long(w)}
                </Text>
                {lignes.length ? (
                  <Text maxFontSizeMultiplier={MAX_FONT} style={s.duree} numberOfLines={1}>
                    {[
                      puces[themeDe(j.split)],
                      profile.place === 'mixte'
                        ? t(j.where === 'salle' ? 'muscu.v2_salle' : 'muscu.v2_maison')
                        : null,
                      minutes,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </Text>
                ) : null}
              </View>
              <Bouton icon="dice" label={t('muscu.co_hasard', 'Au hasard')} onPress={auHasard} />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.themes}
              contentContainerStyle={[s.themesIn, sens]}
            >
              {THEMES.map((th) => (
                <ChipToggle
                  key={th}
                  label={puces[th]}
                  on={themeDe(j.split) === th}
                  onPress={() => {
                    selection();
                    modifier((c) => changerTheme(c, w, th, ctx), true);
                  }}
                  style={[s.puce, themeDe(j.split) !== th && s.puceOff]}
                />
              ))}
            </ScrollView>

            {lignes.length ? null : (
              <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={s.vide}>
                {t('muscu.co_vide', 'Choisissez, ou laissez faire le hasard')}
              </TexteEquilibre>
            )}
            <View style={[s.grille, sens]}>
              {lignes.map((x, i) => (
                <Cascade key={cle(i)} rang={i} style={COLONNE}>
                  <ExerciseTile
                    exId={x.exId}
                    nom={exName(x.exId)}
                    detail={seriesDe(x, t)}
                    onVoir={() => setFiche(i)}
                    action={{
                      ton: 'retirer',
                      icon: 'close',
                      label: t('muscu.co_retirer', 'Retirer'),
                      onPress: () => {
                        selection();
                        modifier((c) => retirerExercice(c, w, i));
                      },
                    }}
                  />
                </Cascade>
              ))}
              {plein ? null : (
                <View style={COLONNE}>
                  <TuileAjouter label={t('muscu.add', 'Ajouter')} onPress={() => setChoisir(true)} />
                </View>
              )}
            </View>
            <TextLink
              label={t('muscu.co_repos', 'Mettre au repos')}
              onPress={() => {
                selection();
                // Le jour affiché reste le même : on voit « Repos », pas un autre jour.
                setJour(w);
                modifier((c) => mettreAuRepos(c, w));
              }}
              style={s.lienRepos}
            />
          </Cascade>
        )}
      </View>

      <ExercisePicker
        galerie
        visible={choisir}
        onClose={() => setChoisir(false)}
        onPick={basculer}
        choisis={[...j.exercises.map((x) => x.exId), ...affiches]}
        plein={plein}
        place={ownedFor(j)}
        title={ajouterA}
        ajouterLabel={ajouterA}
        pied={
          <View style={s.piedGalerie}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={MAX_FONT} style={s.piedTitre} numberOfLines={1}>
                {t('muscu.pg_exercises', { count: lignes.length })}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT} style={s.piedSous} numberOfLines={1}>
                {[long(w), lignes.length ? minutes : null].filter(Boolean).join(', ')}
              </Text>
            </View>
            <BlackButton
              label={t('muscu.co_voirJour', { jour: jourPhrase, defaultValue: 'Voir {{jour}}' })}
              onPress={() => setChoisir(false)}
              height={50}
              style={s.piedBouton}
            />
          </View>
        }
      />
      <ExerciseDetail
        exId={ouvert ? ouvert.exId : null}
        visible={!!ouvert}
        onClose={() => setFiche(null)}
        footer={
          ouvert && remplacants(jours, w, fiche, ctx, affiches).length ? (
            <BlackButton
              white
              icon="dice"
              label={t('muscu.co_autre', 'Autre exercice au hasard')}
              onPress={() => {
                leger();
                modifier((c) => autreExercice(c, w, fiche, ctx, affiches), true);
              }}
              height={54}
              style={{ marginTop: ESPACE.m }}
            />
          ) : null
        }
      />
    </Sheet>
  );
}

const s = creerStyles(() => ({
  pad: { paddingBottom: ESPACE.l },
  ronds: { flexDirection: 'row', justifyContent: 'space-between' },
  outils: { flexDirection: 'row', justifyContent: 'center' },
  tout: { backgroundColor: 'transparent' },
  carte: {
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    paddingHorizontal: ESPACE.l,
    paddingTop: ESPACE.m,
    paddingBottom: ESPACE.s,
    marginTop: ESPACE.xs,
  },
  seance: { marginTop: ESPACE.xs },
  grille: { ...GRILLE, marginTop: ESPACE.m },
  tete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  jour: {
    ...TYPE.title,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
    color: A.ink,
    flexShrink: 1,
  },
  duree: { fontSize: 14, fontWeight: '700', color: A.muted, marginTop: 1 },
  themes: { marginTop: ESPACE.m, flexGrow: 0 },
  themesIn: {
    flexDirection: 'row',
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: ESPACE.xs,
  },
  puce: {
    height: TAILLES.boutonPetit,
    minWidth: TAILLES.boutonPetit,
    paddingHorizontal: ESPACE.s,
    marginRight: 0,
    marginBottom: 0,
  },
  puceOff: { backgroundColor: neutre() },
  inactif: { opacity: 0.35 },
  vide: { ...TYPE.small, textAlign: 'center', paddingTop: ESPACE.l },
  bouton: {
    minHeight: TAILLES.boutonPetit,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.bouton,
    backgroundColor: neutre(),
    paddingHorizontal: ESPACE.m,
  },
  boutonTxt: { ...TYPO.boutonPetit, color: A.ink, marginLeft: ESPACE.s, flexShrink: 1 },
  lienRepos: { minHeight: 44, justifyContent: 'center' },
  repos: { alignItems: 'center', paddingBottom: ESPACE.xl },
  reposIcone: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neutre(),
    marginTop: ESPACE.xl,
  },
  reposTxt: { fontSize: 16, fontWeight: '600', color: A.muted, marginTop: ESPACE.s },
  reposBouton: { alignSelf: 'stretch', marginTop: ESPACE.xl },
  pied: { paddingTop: ESPACE.m },
  piedGalerie: { flexDirection: 'row', alignItems: 'center', paddingTop: ESPACE.m },
  piedTitre: { fontSize: 16, lineHeight: 21, fontWeight: '800', color: A.ink },
  piedSous: { fontSize: 13, fontWeight: '500', color: A.muted, marginTop: 1 },
  piedBouton: { paddingHorizontal: ESPACE.l, marginLeft: ESPACE.m, maxWidth: '55%' },
  attente: { ...TYPE.small, textAlign: 'center', marginBottom: ESPACE.s },
}));
