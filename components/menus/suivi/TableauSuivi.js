// Graphiques du suivi (volet Progrès de Muscu) : vues Jour / Semaine / Mois / Année, petits graphiques (poids,
// kcal mangées et objectif, séances, eau, sommeil ; FC au repos, séances montre, masse grasse, distance si la
// santé connectée en donne). L'ancien écran plein écran « Tableau de suivi » est retiré
// (doublon du volet Progrès, qui monte aussi « Avant / après »). Calculs purs : lib/menus/suivi.js.
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import useT from '../useT';
import { Barres, Courbe } from './Graphiques';
import { C, Carte, Etiquette, Segments, Bouton } from './kit';
import { ESPACE } from '../../ui/marche';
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
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const VUES = ['jour', 'semaine', 'mois', 'annee'];
const fmt = (n, lang, d = 1) =>
  n === null || n === undefined || !Number.isFinite(Number(n))
    ? '-'
    : Number(n).toLocaleString(lang || 'fr', { maximumFractionDigits: d });

function Bloc({ titre, valeur, children }) {
  return (
    <Carte>
      <View style={s.blocTete}>
        <Etiquette style={{ marginBottom: 0, flex: 1 }}>{titre}</Etiquette>
        {valeur ? (
          <Text style={s.blocValeur} numberOfLines={1}>
            {valeur}
          </Text>
        ) : null}
      </View>
      <View style={{ marginTop: 12 }}>{children}</View>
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
        <Carte>
          {[
            [
              'poids',
              ctxJour.jour.poids !== undefined
                ? t('suivi.kg', { n: fmt(ctxJour.jour.poids, lang) })
                : '-',
            ],
            [
              'kcal',
              ctxJour.objectifs.kcal > 0
                ? t('suivi.kcalSur', { mange: totJour.kcal, vise: ctxJour.objectifs.kcal })
                : texteKcalSansObjectif(
                    t,
                    totJour.kcal,
                    repasPrevusManges(sv, today, ctxJour.prevus),
                    ctxJour.prevus.length
                  ),
            ],
            [
              'seances',
              ctxJour.jour.seance.faite
                ? ctxJour.jour.seance.minutes
                  ? t('suivi.seanceFaiteMin', { n: ctxJour.jour.seance.minutes })
                  : t('suivi.seanceFaite')
                : t('suivi.seanceNon'),
            ],
            ['eau', t('suivi.verres', { count: ctxJour.jour.eau, n: ctxJour.jour.eau })],
            [
              'sommeil',
              ctxJour.jour.sommeilH !== undefined
                ? t('suivi.heuresN', { n: fmt(ctxJour.jour.sommeilH, lang) })
                : '-',
            ],
            ...[
              ctxJour.jour.fcRepos !== undefined
                ? ['fcRepos', t('suivi.bpm', { n: ctxJour.jour.fcRepos })]
                : null,
              jourMontre
                ? [
                    'seancesMontre',
                    `${t('suivi.seancesN', { count: jourMontre.nombre, n: jourMontre.nombre })}, ${t('suivi.minN', { n: jourMontre.minutes })}`,
                  ]
                : null,
              ctxJour.jour.masseGrasse !== undefined
                ? ['masseGrasse', t('suivi.pourcent', { n: fmt(ctxJour.jour.masseGrasse, lang) })]
                : null,
              ctxJour.jour.distanceKm !== undefined
                ? ['distance', t('suivi.km', { n: fmt(ctxJour.jour.distanceKm, lang) })]
                : null,
            ].filter(Boolean),
          ].map(([k, v]) => (
            <View key={k} style={s.ligneJour}>
              <Text style={s.ligneNom} numberOfLines={1}>
                {t(`suivi.g_${k}`)}
              </Text>
              <Text style={s.ligneVal} numberOfLines={1}>
                {v}
              </Text>
            </View>
          ))}
        </Carte>
      ) : (
        <>
          <Bloc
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
              <TexteEquilibre style={s.vide}>{t('suivi.pasDePesee')}</TexteEquilibre>
            )}
            {vue !== 'annee' ? (
              <TexteEquilibre style={s.note}>{t('suivi.tendanceAide')}</TexteEquilibre>
            ) : null}
          </Bloc>
          <Bloc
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
            titre={t('suivi.g_seances')}
            valeur={t('suivi.seancesN', { count: seances, n: seances })}
          >
            <Barres
              valeurs={serie.map((x) => ({ cle: x.cle, v: x.seances }))}
              etiquettes={etiquettes}
              hauteur={60}
            />
          </Bloc>
          <Bloc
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
                hauteur={70}
                couleur={C.muted}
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
                hauteur={70}
                couleur={C.muted}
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
              titre={t('suivi.g_fcRepos')}
              valeur={t('suivi.moyenneBpm', { n: fmt(moyenne('fcRepos'), lang, 0) })}
            >
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.fcRepos }))}
                etiquettes={etiquettes}
                hauteur={70}
                couleur={C.muted}
              />
            </Bloc>
          ) : null}
          {minutesMontre > 0 ? (
            <Bloc titre={t('suivi.g_seancesMontre')} valeur={t('suivi.minN', { n: minutesMontre })}>
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.minutesMontre }))}
                etiquettes={etiquettes}
                hauteur={60}
              />
            </Bloc>
          ) : null}
          {aDes('masseGrasse') ? (
            <Bloc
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
              titre={t('suivi.g_distance')}
              valeur={t('suivi.moyenneKm', { n: fmt(moyenne('distance'), lang) })}
            >
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.distance }))}
                etiquettes={etiquettes}
                hauteur={70}
                couleur={C.muted}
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
  blocTete: { flexDirection: 'row', alignItems: 'baseline' },
  blocValeur: {
    fontWeight: '700',
    fontSize: 18,
    color: C.ink,
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  note: { fontSize: 12, color: C.muted, marginTop: 8 },
  vide: { fontSize: 13, color: C.muted, paddingVertical: 20, textAlign: 'center' },
  videBloc: { alignItems: 'center', justifyContent: 'center', paddingVertical: ESPACE.l, gap: ESPACE.m },
  videTxt: { fontSize: 13, color: C.muted, textAlign: 'center' },
  videBtn: { alignSelf: 'center' },
  ligneJour: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: ESPACE.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  ligneNom: { fontSize: 15, color: C.muted },
  ligneVal: {
    fontSize: 15,
    color: C.ink,
    fontWeight: '500',
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
}));
