// « Composer ma semaine » (Muscu > Programme) : un seul jour affiché à la fois. Les 7 ronds choisissent le jour,
// la carte montre sa séance (thème, exercices, choisir ou tirer au hasard). Rien n'est écrit avant « Utiliser ma
// semaine » ; l'ancien programme est gardé (« Annuler », « Programmes précédents »).
// Le brouillon vit dans le panneau Programme : fermer la feuille ne le perd pas.
import React, { memo, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Animated } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { Cascade, usePop } from '../../ui/anim';
import { useMuscu } from './MuscuContext';
import {
  Sheet,
  BlackButton,
  TextLink,
  ChipToggle,
  A,
  TYPE,
  MAX_FONT,
  MUSCLE_TINT,
  muscleColor,
  useRangeeSens,
} from './kit';
import ExercisePicker from './ExercisePicker';
import { AnimPoster } from './AnimLoop';
import { animFor } from '../../../lib/menus/muscuAnim';
import { exerciseById } from '../../../lib/menus/muscuExercises';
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

/** Un jour : rempli = séance, vide = repos, entouré = jour affiché. */
const Rond = memo(function Rond({ court, long, etat, etatLu, sel, onPress }) {
  const echelle = usePop(sel);
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: sel }}
      accessibilityLabel={`${long}, ${etatLu}`}
      style={s.rondCol}
    >
      <Text
        maxFontSizeMultiplier={MAX_FONT}
        style={[s.rondJour, sel && s.rondJourFort]}
        numberOfLines={1}
      >
        {court}
      </Text>
      <Animated.View
        style={[
          s.rond,
          etat === 'repos' ? s.rondRepos : s.rondSeance,
          sel && s.rondSel,
          { transform: [{ scale: echelle }] },
        ]}
      >
        {etat === 'repos' ? null : (
          <Ionicons name={etat === 'vide' ? 'add' : 'barbell'} size={16} color={MARCHE.surAccent} />
        )}
      </Animated.View>
    </TouchableOpacity>
  );
});

const Vignette = memo(function Vignette({ exId }) {
  const anim = animFor(exId);
  if (anim && anim.poster) return <AnimPoster anim={anim} style={s.poster} />;
  const ex = exerciseById(exId);
  const fond = ex && MUSCLE_TINT[ex.muscle] ? MUSCLE_TINT[ex.muscle][0] : A.rest;
  return (
    <View style={[s.poster, s.vignette, { backgroundColor: fond }]}>
      <Ionicons name="barbell-outline" size={18} color={ex ? muscleColor(ex.muscle) : A.muted} />
    </View>
  );
});

/** Un exercice : image, nom, « 3 x 8-12 », puis un dé (autre exercice du même muscle) et une croix. */
const Ligne = memo(function Ligne({ x, premier, change, onDe, onRetirer }) {
  const { t, exName } = useMuscu();
  const ex = exerciseById(x.exId);
  const nom = exName(x.exId);
  const plage = x.repsMin === x.repsMax ? `${x.repsMin}` : `${x.repsMin}-${x.repsMax}`;
  const reps = ex && ex.unit === 'sec' ? t('muscu.pg_seconds', { n: plage }) : plage;
  return (
    <View style={[s.ligne, !premier && s.ligneSep]}>
      <Vignette exId={x.exId} />
      <View style={s.ligneTxt}>
        <Text maxFontSizeMultiplier={MAX_FONT} style={s.exNom} numberOfLines={2}>
          {nom}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT} style={s.exSeries} numberOfLines={1}>
          {`${x.sets} x ${reps}`}
        </Text>
      </View>
      {/* Aucun autre exercice possible avec ce matériel : pas de dé, la place reste vide. */}
      {change ? (
        <TouchableOpacity
          onPress={onDe}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel={`${t('muscu.co_autre', 'Autre exercice au hasard')}, ${nom}`}
          style={s.action}
        >
          <Ionicons name="dice-outline" size={22} color={A.ink} />
        </TouchableOpacity>
      ) : (
        <View style={s.action} />
      )}
      <TouchableOpacity
        onPress={onRetirer}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={`${t('muscu.co_retirer', 'Retirer')}, ${nom}`}
        style={s.action}
      >
        <Ionicons name="close" size={20} color={A.muted} />
      </TouchableOpacity>
    </View>
  );
});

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
  const { t, program, log, weekdays, today, profile, ownedFor, planOf, applyComposition, lecture } =
    useMuscu();
  const sens = useRangeeSens();
  const [choisir, setChoisir] = useState(false);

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
  // Mots courts : les 5 thèmes tiennent sur une rangée d'iPhone.
  const puces = {
    full: t('muscu.co_full', 'Tout'),
    haut: t('muscu.co_haut', 'Haut'),
    bas: t('muscu.co_bas', 'Bas'),
    push: t('muscu.split_push'),
    pull: t('muscu.split_pull'),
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
            const etat = !d.actif ? 'repos' : d.exercises.length ? 'seance' : 'vide';
            return (
              <Rond
                key={i}
                court={t(`days.short.${i}`)}
                long={long(i)}
                etat={etat}
                etatLu={d.actif ? t(`muscu.split_${themeDe(d.split)}`) : t('muscu.v2_rest')}
                sel={i === w}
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
          <Cascade key={`seance-${w}`} style={s.carte}>
            <View style={s.tete}>
              <Text maxFontSizeMultiplier={MAX_FONT} style={s.jour} numberOfLines={1}>
                {long(w)}
              </Text>
              {lignes.length ? (
                <Text maxFontSizeMultiplier={MAX_FONT} style={s.duree}>
                  {[
                    profile.place === 'mixte'
                      ? t(j.where === 'salle' ? 'muscu.v2_salle' : 'muscu.v2_maison')
                      : null,
                    t('muscu.pg_minutes', { n: estimateMinutes(vu || j) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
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

            {lignes.length ? (
              lignes.map((x, i) => (
                <Cascade key={cle(i)} rang={i}>
                  <Ligne
                    x={x}
                    premier={i === 0}
                    change={remplacants(jours, w, i, ctx, affiches).length > 0}
                    onDe={() => {
                      leger();
                      modifier((c) => autreExercice(c, w, i, ctx, affiches), true);
                    }}
                    onRetirer={() => {
                      selection();
                      modifier((c) => retirerExercice(c, w, i));
                    }}
                  />
                </Cascade>
              ))
            ) : (
              <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={s.vide}>
                {t('muscu.co_vide', 'Choisissez, ou laissez faire le hasard')}
              </TexteEquilibre>
            )}

            <View style={s.boutons}>
              <Bouton
                icon="search"
                label={t('muscu.co_choisir', 'Choisir')}
                onPress={() => setChoisir(true)}
                disabled={lignes.length >= MAX_EXERCICES}
                style={s.moitie}
              />
              <Bouton
                icon="dice"
                label={t('muscu.co_hasard', 'Au hasard')}
                onPress={auHasard}
                style={s.moitie}
              />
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
        visible={choisir}
        onClose={() => setChoisir(false)}
        onPick={(exId) => {
          leger();
          modifier((c) => ajouterExercice(c, w, exId, profile));
        }}
        place={ownedFor(j)}
        title={t('muscu.pg_addExercise')}
        exclude={[...avecVariantes([...j.exercises.map((x) => x.exId), ...affiches])]}
      />
    </Sheet>
  );
}

const s = creerStyles(() => ({
  pad: { paddingBottom: ESPACE.l },
  ronds: { flexDirection: 'row', justifyContent: 'space-between' },
  rondCol: { flex: 1, alignItems: 'center', minHeight: 60 },
  rondJour: { fontSize: 12, fontWeight: '600', color: A.muted, marginBottom: ESPACE.xs },
  rondJourFort: { color: A.ink, fontWeight: '800' },
  // Taille verrouillée : toujours des ronds, jamais d'ovale.
  rond: {
    width: 38,
    height: 38,
    borderRadius: 19,
    flexShrink: 0,
    flexGrow: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondSeance: { backgroundColor: MARCHE.accent },
  rondRepos: { backgroundColor: SOMBRE ? 'rgba(255,255,255,0.10)' : '#DADDD6' },
  rondSel: { borderWidth: 3, borderColor: A.ink },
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
  tete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  jour: {
    ...TYPE.title,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
    color: A.ink,
    flexShrink: 1,
  },
  duree: { fontSize: 14, fontWeight: '700', color: A.muted, marginLeft: ESPACE.s },
  themes: { marginTop: ESPACE.s, marginHorizontal: -ESPACE.l, flexGrow: 0 },
  themesIn: {
    flexDirection: 'row',
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: ESPACE.xs,
    paddingHorizontal: ESPACE.l,
  },
  puce: {
    height: TAILLES.boutonPetit,
    minWidth: TAILLES.boutonPetit,
    paddingHorizontal: ESPACE.s,
    marginRight: 0,
    marginBottom: 0,
  },
  puceOff: { backgroundColor: neutre() },
  ligne: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.xs },
  ligneSep: { borderTopWidth: 1, borderTopColor: A.line },
  poster: { marginRight: ESPACE.m },
  vignette: {
    width: 64,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ligneTxt: { flex: 1 },
  exNom: { fontSize: 15, lineHeight: 18, fontWeight: '600', color: A.ink },
  exSeries: { fontSize: 13, fontWeight: '600', color: A.muted, marginTop: 1 },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  inactif: { opacity: 0.35 },
  vide: { ...TYPE.small, textAlign: 'center', paddingVertical: ESPACE.xl },
  boutons: { flexDirection: 'row', gap: ESPACE.s, marginTop: ESPACE.s },
  moitie: { flex: 1 },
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
  attente: { ...TYPE.small, textAlign: 'center', marginBottom: ESPACE.s },
}));
