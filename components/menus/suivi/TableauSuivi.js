// Graphiques du suivi (volet Progrès de Muscu) : vues Jour / Semaine / Mois / Année, petits graphiques (poids,
// kcal mangées et objectif, séances, eau, sommeil ; FC au repos, séances montre, masse grasse, distance si la
// santé connectée en donne). L'ancien écran plein écran « Tableau de suivi » est retiré
// (doublon du volet Progrès, qui monte aussi « Avant / après »). Calculs purs : lib/menus/suivi.js.
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import useT from '../useT';
import { Barres, Courbe } from './Graphiques';
import { BarreFine, C, Carte, Segments, Bouton } from './kit';
import { ESPACE, RAYON } from '../../ui/marche';
import {
  dateDe,
  defaultSuivi,
  contexteJour,
  serieVue,
  pointsPoids,
  repasPrevusManges,
  tendancePoids,
  texteKcalSansObjectif,
  totauxJour,
} from '../../../lib/menus/suivi';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import { tailleQuiTient } from '../../../lib/menus/tailleTexte';
import { WATER_GLASS_L } from '../../../lib/menus/muscu';
import TexteEquilibre from '../../ui/TexteEquilibre';

const VUES = ['jour', 'semaine', 'mois', 'annee'];
const fmt = (n, lang, d = 1) =>
  n === null || n === undefined || !Number.isFinite(Number(n))
    ? '-'
    : Number(n).toLocaleString(lang || 'fr', { maximumFractionDigits: d });

// Une icône et une couleur par mesure, les mêmes dans la vue Jour et dans les graphiques.
const ICONES = {
  poids: 'scale-outline',
  kcal: 'restaurant-outline',
  seances: 'barbell-outline',
  eau: 'water-outline',
  sommeil: 'moon-outline',
  fcRepos: 'heart-outline',
  seancesMontre: 'watch-outline',
  masseGrasse: 'body-outline',
  distance: 'walk-outline',
};
// Lue au rendu : suit le mode clair ou sombre. Bleu de la carte Eau.
const couleurDe = (cle) => {
  if (cle === 'eau') return SOMBRE ? '#3E8FB5' : '#7DC4E8';
  if (cle === 'sommeil') return SOMBRE ? '#7E78C8' : '#A9A4E6';
  return C.accent;
};

function Pastille({ cle }) {
  return (
    <View style={s.pastille}>
      <Ionicons name={ICONES[cle]} size={18} color={C.ink} />
    </View>
  );
}

/** Tuile de la vue Jour : icône et nom, grande valeur, puis barre vers l'objectif, détail ou « Noter ». */
function Tuile({ cle, nom, valeur, detail, part, noter, onPress, large }) {
  const valeurVue = valeur ? (
    <Text
      style={[s.tuileValeur, large && s.valeurLarge, { fontSize: tailleQuiTient(valeur, large ? 245 : 122, 24, 0.6) }]}
      numberOfLines={1}
    >
      {valeur}
    </Text>
  ) : null;
  // « Noter » : quand rien n'est encore noté et que la saisie est possible.
  const action = noter && onPress ? noter : null;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.8}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={[nom, valeur, detail, action].filter(Boolean).join(', ')}
      style={[s.tuile, large && s.tuileLarge]}
    >
      <View style={s.tuileTete}>
        <Pastille cle={cle} />
        <View style={s.tuileTextes}>
          <Text style={s.tuileNom} numberOfLines={2}>
            {nom}
          </Text>
          {large ? valeurVue : null}
        </View>
      </View>
      {large ? null : valeurVue}
      {part ? (
        <View style={s.tuileBarre}>
          <BarreFine valeur={part[0]} max={part[1]} hauteur={10} couleur={couleurDe(cle)} />
        </View>
      ) : null}
      {detail || (!valeur && !action) ? (
        <Text style={s.tuileDetail} numberOfLines={2}>
          {detail || '-'}
        </Text>
      ) : null}
      {action ? (
        <Text style={s.tuileNoter} numberOfLines={2}>
          {action}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

function Bloc({ cle, titre, valeur, children }) {
  return (
    <Carte>
      <View style={s.blocTete}>
        <Pastille cle={cle} />
        <View style={s.blocTextes}>
          <Text style={s.blocNom} numberOfLines={1}>
            {titre}
          </Text>
          {valeur ? (
            <Text style={[s.blocValeur, { fontSize: tailleQuiTient(valeur, 245, 20, 0.7) }]} numberOfLines={1}>
              {valeur}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={s.blocCorps}>{children}</View>
    </Carte>
  );
}

/** État vide centré d'un graphique (rien de noté sur la période) : une phrase et, si possible, où le noter. */
function VideGraphique({ texte, action, onPress }) {
  return (
    <View style={s.videBloc}>
      <TexteEquilibre style={s.videTxt}>{texte}</TexteEquilibre>
      {onPress ? <Bouton petit blanc label={action} onPress={onPress} style={s.videBtn} /> : null}
    </View>
  );
}

const aDesValeurs = (serie, k) => serie.some((x) => Number(x[k]) > 0);

/**
 * Vues Jour / Semaine / Mois / Année et leurs petits graphiques (poids, kcal, séances, eau, sommeil), sans
 * défilement ni en-tête : rendu dans le volet Progrès de Muscu.
 * suivi, ext ({ muscu, log }) : données déjà lues par le parent (useSuivi).
 */
export function GraphiquesSuivi({ m, suivi, ext, style, onAjouter }) {
  const t = useT();
  const menus = m || {};
  const sv = suivi || SUIVI_VIDE;
  const ex = ext || EXT_VIDE;
  const [vue, setVue] = useState('semaine');
  const lang = menus.lang;
  const today = dateDe();

  const recetteDe = useCallback(
    (id) =>
      menus.recipeById && typeof menus.recipeById.get === 'function'
        ? menus.recipeById.get(id)
        : null,
    [menus.recipeById]
  );
  const opts = useMemo(
    () => ({ muscu: ex.muscu, log: ex.log, sante: ex.sante, plan: menus.plan, recetteDe }),
    [ex, menus.plan, recetteDe]
  );

  const serie = useMemo(() => {
    const cache = new Map();
    const ctx = (d) => {
      if (!cache.has(d)) cache.set(d, contexteJour(sv, d, opts));
      return cache.get(d);
    };
    return serieVue(
      vue,
      today,
      (d) => ctx(d).jour,
      (d) => ctx(d).objectifs.kcal
    );
  }, [vue, today, sv, opts]);

  // Poids : tendance lissée sur 7 jours (vues par jour), moyenne du mois (vue Année).
  const poids = useMemo(() => {
    const lisse = new Map(tendancePoids(pointsPoids(sv, ex)).map((p) => [p.date, p]));
    if (vue === 'annee') return { courbe: serie.map((x) => x.poids), brut: null };
    return {
      courbe: serie.map((x) => (lisse.has(x.cle) ? lisse.get(x.cle).lisse : null)),
      brut: serie.map((x) => (lisse.has(x.cle) ? lisse.get(x.cle).kg : null)),
    };
  }, [serie, sv, ex, vue]);

  const etiquettes = useMemo(() => {
    if (vue === 'semaine')
      return serie.map((x) =>
        new Date(`${x.debut}T12:00:00`).toLocaleDateString(lang || 'fr', { weekday: 'narrow' })
      );
    if (vue === 'annee')
      return serie.map((x) =>
        new Date(`${x.debut}T12:00:00`).toLocaleDateString(lang || 'fr', { month: 'narrow' })
      );
    if (vue === 'mois')
      return serie.map((x, i) =>
        i % 5 === 4 || i === serie.length - 1 ? String(Number(x.debut.slice(8))) : ''
      );
    return null;
  }, [serie, vue, lang]);

  const moyenne = (k) => {
    const l = serie.map((x) => x[k]).filter((v) => v !== null && v !== undefined);
    return l.length ? l.reduce((n, v) => n + v, 0) / l.length : null;
  };
  const seances = serie.reduce((n, x) => n + x.seances, 0);
  const ctxJour = useMemo(() => contexteJour(sv, today, opts), [sv, today, opts]);
  const totJour = totauxJour(ctxJour.jour);
  const dernierPoidsVu = [...poids.courbe].reverse().find((v) => Number.isFinite(v));
  // Santé connectée : blocs montrés seulement quand la période a des valeurs.
  const aDes = (k) => serie.some((x) => Number(x[k]) > 0);
  const minutesMontre = serie.reduce((n, x) => n + (x.minutesMontre || 0), 0);
  const derniereGraisse = [...serie].reverse().map((x) => x.masseGrasse).find((v) => Number.isFinite(v));
  const jourMontre = ctxJour.jour.seancesMontre;
  const vise = ctxJour.objectifs.kcal;
  // Dernière pesée connue, avec sa date quand elle n'est pas du jour.
  const pesee = useMemo(() => pointsPoids(sv, ex).filter((x) => x.date <= today).pop(), [sv, ex, today]);
  // Tranche en cours (jour ou mois d'aujourd'hui) : toujours la dernière, sauf dans la semaine civile.
  const actif = serie.reduce((n, x, i) => (x.debut <= today ? i : n), -1);

  return (
    <View style={style}>
      <Segments
        style={{ marginBottom: 16 }}
        valeur={vue}
        onChange={setVue}
        options={VUES.map((v) => ({
          cle: v,
          label: t(`suivi.vue${v[0].toUpperCase()}${v.slice(1)}`),
        }))}
      />

      {vue === 'jour' ? (
        <View style={s.tuiles}>
          <Tuile
            large
            cle="kcal"
            nom={t('suivi.g_kcal')}
            valeur={
              vise > 0
                ? t('suivi.kcalSur', { mange: totJour.kcal, vise })
                : texteKcalSansObjectif(
                    t,
                    totJour.kcal,
                    repasPrevusManges(sv, today, ctxJour.prevus),
                    ctxJour.prevus.length
                  )
            }
            part={vise > 0 ? [totJour.kcal, vise] : null}
            noter={totJour.kcal > 0 ? null : t('suivi.noterRepas', 'Noter un repas')}
            onPress={onAjouter}
          />
          <Tuile
            cle="eau"
            nom={t('suivi.g_eau')}
            valeur={
              ctxJour.jour.eau > 0
                ? t('suivi.verres', { count: ctxJour.jour.eau, n: ctxJour.jour.eau })
                : null
            }
            part={[ctxJour.jour.eau, ctxJour.objectifs.eauVerres]}
            detail={t('muscu.planning_waterOf', {
              n: fmt(ctxJour.jour.eau * WATER_GLASS_L, lang, 2),
              goal: fmt(ctxJour.eauVisee || ctxJour.objectifs.eauVerres * WATER_GLASS_L, lang, 2),
            })}
            noter={ctxJour.jour.eau > 0 ? null : t('suivi.noterEau', 'Noter un verre')}
            onPress={onAjouter}
          />
          <Tuile
            cle="seances"
            nom={t('suivi.g_seances')}
            valeur={
              ctxJour.jour.seance.faite
                ? ctxJour.jour.seance.minutes
                  ? t('suivi.minN', { n: ctxJour.jour.seance.minutes })
                  : t('suivi.seanceFaite')
                : null
            }
            detail={
              !ctxJour.jour.seance.faite
                ? t('suivi.seanceNon')
                : ctxJour.jour.seance.minutes
                  ? t('suivi.seanceFaite')
                  : null
            }
            onPress={onAjouter}
          />
          <Tuile
            cle="poids"
            nom={t('suivi.g_poids')}
            valeur={pesee ? t('suivi.kg', { n: fmt(pesee.kg, lang) }) : null}
            detail={
              pesee
                ? pesee.date === today
                  ? t('muscu.v2_today')
                  : new Date(`${pesee.date}T12:00:00`).toLocaleDateString(lang || 'fr', {
                      day: 'numeric',
                      month: 'long',
                    })
                : null
            }
            noter={pesee ? null : t('suivi.noterPoids')}
            onPress={onAjouter}
          />
          <Tuile
            cle="sommeil"
            nom={t('suivi.g_sommeil')}
            valeur={
              ctxJour.jour.sommeilH !== undefined
                ? t('suivi.heuresN', { n: fmt(ctxJour.jour.sommeilH, lang) })
                : null
            }
            noter={ctxJour.jour.sommeilH !== undefined ? null : t('suivi.noterNuit', 'Noter ma nuit')}
            onPress={onAjouter}
          />
          {ctxJour.jour.fcRepos !== undefined ? (
            <Tuile
              cle="fcRepos"
              nom={t('suivi.g_fcRepos')}
              valeur={t('suivi.bpm', { n: ctxJour.jour.fcRepos })}
            />
          ) : null}
          {jourMontre ? (
            <Tuile
              cle="seancesMontre"
              nom={t('suivi.g_seancesMontre')}
              valeur={t('suivi.minN', { n: jourMontre.minutes })}
              detail={t('suivi.seancesN', { count: jourMontre.nombre, n: jourMontre.nombre })}
            />
          ) : null}
          {ctxJour.jour.masseGrasse !== undefined ? (
            <Tuile
              cle="masseGrasse"
              nom={t('suivi.g_masseGrasse')}
              valeur={t('suivi.pourcent', { n: fmt(ctxJour.jour.masseGrasse, lang) })}
            />
          ) : null}
          {ctxJour.jour.distanceKm !== undefined ? (
            <Tuile
              cle="distance"
              nom={t('suivi.g_distance')}
              valeur={t('suivi.km', { n: fmt(ctxJour.jour.distanceKm, lang) })}
            />
          ) : null}
        </View>
      ) : (
        <>
          <Bloc
            cle="poids"
            titre={t('suivi.g_poids')}
            valeur={
              Number.isFinite(dernierPoidsVu)
                ? t('suivi.kg', { n: fmt(dernierPoidsVu, lang) })
                : null
            }
          >
            {poids.courbe.some((v) => Number.isFinite(v)) ? (
              <Courbe points={poids.courbe} secondaire={poids.brut} />
            ) : (
              <VideGraphique
                texte={t('suivi.pasDePesee')}
                action={t('suivi.noterPoids')}
                onPress={onAjouter}
              />
            )}
            {vue !== 'annee' && poids.courbe.some((v) => Number.isFinite(v)) ? (
              <TexteEquilibre style={s.note}>{t('suivi.tendanceAide')}</TexteEquilibre>
            ) : null}
          </Bloc>
          <Bloc
            cle="kcal"
            titre={t('suivi.g_kcal')}
            valeur={
              moyenne('kcal') !== null
                ? t('suivi.moyenneKcal', { n: fmt(moyenne('kcal'), lang, 0) })
                : null
            }
          >
            {aDesValeurs(serie, 'kcal') ? (
              <>
                <Barres
                  valeurs={serie.map((x) => ({ cle: x.cle, v: x.kcal, objectif: x.kcalObjectif }))}
                  etiquettes={etiquettes}
                  actif={actif}
                />
                {serie.some((x) => x.kcalObjectif > 0) ? (
                  <TexteEquilibre style={s.note}>{t('suivi.objectifTrait')}</TexteEquilibre>
                ) : null}
              </>
            ) : (
              <VideGraphique
                texte={t('suivi.kcalVide', 'Aucun repas noté sur cette période.')}
                action={t('suivi.noterRepas', 'Noter un repas')}
                onPress={onAjouter}
              />
            )}
          </Bloc>
          <Bloc
            cle="seances"
            titre={t('suivi.g_seances')}
            valeur={t('suivi.seancesN', { count: seances, n: seances })}
          >
            <Barres
              valeurs={serie.map((x) => ({ cle: x.cle, v: x.seances }))}
              etiquettes={etiquettes}
              actif={actif}
              hauteur={60}
            />
          </Bloc>
          <Bloc
            cle="eau"
            titre={t('suivi.g_eau')}
            valeur={
              moyenne('eau') !== null
                ? t('suivi.moyenneVerres', { n: fmt(moyenne('eau'), lang) })
                : null
            }
          >
            {aDesValeurs(serie, 'eau') ? (
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.eau }))}
                etiquettes={etiquettes}
                actif={actif}
                hauteur={70}
                couleur={couleurDe('eau')}
              />
            ) : (
              <VideGraphique
                texte={t('suivi.eauVide', "Aucun verre d'eau noté sur cette période.")}
                action={t('suivi.noterEau', 'Noter un verre')}
                onPress={onAjouter}
              />
            )}
          </Bloc>
          <Bloc
            cle="sommeil"
            titre={t('suivi.g_sommeil')}
            valeur={
              moyenne('sommeil') !== null
                ? t('suivi.moyenneHeures', { n: fmt(moyenne('sommeil'), lang) })
                : null
            }
          >
            {aDesValeurs(serie, 'sommeil') ? (
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.sommeil }))}
                etiquettes={etiquettes}
                actif={actif}
                hauteur={70}
                couleur={couleurDe('sommeil')}
              />
            ) : (
              <VideGraphique
                texte={t('suivi.sommeilVide', 'Aucune nuit notée sur cette période.')}
                action={t('suivi.noterNuit', 'Noter ma nuit')}
                onPress={onAjouter}
              />
            )}
          </Bloc>
          {aDes('fcRepos') ? (
            <Bloc
              cle="fcRepos"
              titre={t('suivi.g_fcRepos')}
              valeur={t('suivi.moyenneBpm', { n: fmt(moyenne('fcRepos'), lang, 0) })}
            >
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.fcRepos }))}
                etiquettes={etiquettes}
                actif={actif}
                hauteur={70}
                couleur={C.accent}
              />
            </Bloc>
          ) : null}
          {minutesMontre > 0 ? (
            <Bloc cle="seancesMontre" titre={t('suivi.g_seancesMontre')} valeur={t('suivi.minN', { n: minutesMontre })}>
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.minutesMontre }))}
                etiquettes={etiquettes}
                actif={actif}
                hauteur={60}
              />
            </Bloc>
          ) : null}
          {aDes('masseGrasse') ? (
            <Bloc
              cle="masseGrasse"
              titre={t('suivi.g_masseGrasse')}
              valeur={
                Number.isFinite(derniereGraisse)
                  ? t('suivi.pourcent', { n: fmt(derniereGraisse, lang) })
                  : null
              }
            >
              <Courbe points={serie.map((x) => x.masseGrasse)} />
            </Bloc>
          ) : null}
          {aDes('distance') ? (
            <Bloc
              cle="distance"
              titre={t('suivi.g_distance')}
              valeur={t('suivi.moyenneKm', { n: fmt(moyenne('distance'), lang) })}
            >
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.distance }))}
                etiquettes={etiquettes}
                actif={actif}
                hauteur={70}
                couleur={C.accent}
              />
            </Bloc>
          ) : null}
        </>
      )}
    </View>
  );
}

const SUIVI_VIDE = defaultSuivi();
const EXT_VIDE = { muscu: null, log: [], sante: {} };

const s = creerStyles(() => ({
  pastille: {
    width: 36,
    height: 36,
    borderRadius: RAYON.puce,
    backgroundColor: C.terraSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tuiles: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.m, marginBottom: ESPACE.m },
  // Deux tuiles par ligne ; la dernière, seule, prend toute la largeur.
  tuile: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 0,
    padding: ESPACE.l,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  tuileLarge: { flexBasis: '100%' },
  tuileTete: { flexDirection: 'row', alignItems: 'center' },
  tuileTextes: { flex: 1, minWidth: 0, marginLeft: ESPACE.m },
  tuileNom: { fontSize: 15, lineHeight: 19, fontWeight: '600', color: C.muted },
  valeurLarge: { marginTop: 2 },
  tuileValeur: {
    marginTop: ESPACE.m,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    color: C.ink,
    fontVariant: ['tabular-nums'],
  },
  tuileNoter: { marginTop: ESPACE.m, fontSize: 15, lineHeight: 20, fontWeight: '700', color: C.terra },
  tuileBarre: { flexDirection: 'row', marginTop: ESPACE.m },
  tuileDetail: { marginTop: ESPACE.s, fontSize: 14, lineHeight: 19, color: C.muted },
  blocTete: { flexDirection: 'row', alignItems: 'center' },
  blocTextes: { flex: 1, minWidth: 0, marginLeft: ESPACE.m },
  blocNom: { fontSize: 14, fontWeight: '600', color: C.muted },
  blocValeur: {
    fontWeight: '800',
    fontSize: 20,
    lineHeight: 26,
    color: C.ink,
    fontVariant: ['tabular-nums'],
  },
  blocCorps: { marginTop: ESPACE.l },
  note: { fontSize: 13, lineHeight: 18, color: C.muted, marginTop: ESPACE.s, textAlign: 'center' },
  videBloc: { alignItems: 'center', justifyContent: 'center', gap: ESPACE.m },
  videTxt: { fontSize: 14, lineHeight: 19, color: C.muted, textAlign: 'center' },
  videBtn: { alignSelf: 'center' },
}));
