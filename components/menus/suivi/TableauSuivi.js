// Tableau de suivi : vues Jour / Semaine / Mois / Année, petits graphiques (poids, kcal mangées et objectif,
// séances, eau, sommeil ; FC au repos, séances montre, masse grasse, distance si la santé connectée en donne),
// puis « Avant / après ». Calculs purs : lib/menus/suivi.js.
import React, { useCallback, useContext, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { Ionicons } from '../../ui/IoniconsSens';
import useT from '../useT';
import useSuivi from './useSuivi';
import usePersonnes from '../personnes/usePersonnes';
import SelecteurPersonne from '../personnes/SelecteurPersonne';
import AvantApres from './AvantApres';
import { Barres, Courbe } from './Graphiques';
import { C, Carte, Etiquette, Segments, SERIF, TAILLES } from './kit';
import { ESPACE } from '../../ui/marche';
import {
  dateDe,
  contexteJour,
  serieVue,
  pointsPoids,
  tendancePoids,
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
        {valeur ? <Text style={s.blocValeur} numberOfLines={1}>{valeur}</Text> : null}
      </View>
      <View style={{ marginTop: 12 }}>{children}</View>
    </Carte>
  );
}

export default function TableauSuivi({ m, onClose }) {
  const t = useT();
  const p = usePersonnes();
  const { suivi, ext, modifier } = useSuivi(true, p.personneId, p.lecture);
  const [vue, setVue] = useState('semaine');
  const tabH = useContext(BottomTabBarHeightContext);
  const lang = m.lang;
  const today = dateDe();

  const recetteDe = useCallback(
    (id) => (m.recipeById && typeof m.recipeById.get === 'function' ? m.recipeById.get(id) : null),
    [m.recipeById]
  );
  const opts = useMemo(
    () => ({ muscu: ext.muscu, log: ext.log, sante: ext.sante, plan: m.plan, recetteDe }),
    [ext, m.plan, recetteDe]
  );

  const serie = useMemo(() => {
    const cache = new Map();
    const ctx = (d) => {
      if (!cache.has(d)) cache.set(d, contexteJour(suivi, d, opts));
      return cache.get(d);
    };
    return serieVue(
      vue,
      today,
      (d) => ctx(d).jour,
      (d) => ctx(d).objectifs.kcal
    );
  }, [vue, today, suivi, opts]);

  // Poids : tendance lissée sur 7 jours (vues par jour), moyenne du mois (vue Année).
  const poids = useMemo(() => {
    const lisse = new Map(tendancePoids(pointsPoids(suivi, ext)).map((p) => [p.date, p]));
    if (vue === 'annee') return { courbe: serie.map((x) => x.poids), brut: null };
    return {
      courbe: serie.map((x) => (lisse.has(x.cle) ? lisse.get(x.cle).lisse : null)),
      brut: serie.map((x) => (lisse.has(x.cle) ? lisse.get(x.cle).kg : null)),
    };
  }, [serie, suivi, ext, vue]);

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
  const ctxJour = useMemo(() => contexteJour(suivi, today, opts), [suivi, today, opts]);
  const totJour = totauxJour(ctxJour.jour);
  const dernierPoidsVu = [...poids.courbe].reverse().find((v) => Number.isFinite(v));
  // Santé connectée : blocs montrés seulement quand la période a des valeurs.
  const aDes = (k) => serie.some((x) => Number(x[k]) > 0);
  const minutesMontre = serie.reduce((n, x) => n + (x.minutesMontre || 0), 0);
  const derniereGraisse = [...serie].reverse().map((x) => x.masseGrasse).find((v) => Number.isFinite(v));
  const jourMontre = ctxJour.jour.seancesMontre;

  return (
    <View style={s.fill}>
      <View style={s.tete}>
        <TouchableOpacity
          onPress={onClose}
          style={s.retour}
          accessibilityRole="button"
          accessibilityLabel={t('suivi.retour')}
        >
          <Ionicons name="chevron-back" size={24} color={C.ink} />
        </TouchableOpacity>
        <Text style={s.titre} numberOfLines={1}>
          {t('suivi.tableau')}
        </Text>
      </View>
      <ScrollView
        style={s.fill}
        contentContainerStyle={[s.page, { paddingBottom: Math.max(60, (tabH || 0) + 24) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SelecteurPersonne p={p} ajout={false} />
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
              ['kcal', t('suivi.kcalSur', { mange: totJour.kcal, vise: ctxJour.objectifs.kcal })],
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
                <Text style={s.ligneNom} numberOfLines={1}>{t(`suivi.g_${k}`)}</Text>
                <Text style={s.ligneVal} numberOfLines={1}>{v}</Text>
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
              {vue !== 'annee' ? <TexteEquilibre style={s.note}>{t('suivi.tendanceAide')}</TexteEquilibre> : null}
            </Bloc>
            <Bloc
              titre={t('suivi.g_kcal')}
              valeur={
                moyenne('kcal') !== null
                  ? t('suivi.moyenneKcal', { n: fmt(moyenne('kcal'), lang, 0) })
                  : null
              }
            >
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.kcal, objectif: x.kcalObjectif }))}
                etiquettes={etiquettes}
              />
              <TexteEquilibre style={s.note}>{t('suivi.objectifTrait')}</TexteEquilibre>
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
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.eau }))}
                etiquettes={etiquettes}
                hauteur={70}
                couleur={C.muted}
              />
            </Bloc>
            <Bloc
              titre={t('suivi.g_sommeil')}
              valeur={
                moyenne('sommeil') !== null
                  ? t('suivi.moyenneHeures', { n: fmt(moyenne('sommeil'), lang) })
                  : null
              }
            >
              <Barres
                valeurs={serie.map((x) => ({ cle: x.cle, v: x.sommeil }))}
                etiquettes={etiquettes}
                hauteur={70}
                couleur={C.muted}
              />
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

        <AvantApres suivi={suivi} ext={ext} modifier={modifier} lang={lang} lecture={p.lecture} />
      </ScrollView>
    </View>
  );
}

const s = creerStyles(() => ({
  fill: { flex: 1, backgroundColor: C.bg },
  tete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge - 6,
    paddingTop: ESPACE.s,
    paddingBottom: ESPACE.s,
  },
  retour: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titre: {
    flexShrink: 1,
    fontWeight: '800',
    fontSize: 34,
    letterSpacing: -0.68,
    color: C.ink,
    marginLeft: 4,
  },
  page: { paddingHorizontal: TAILLES.marge, paddingTop: ESPACE.s },
  blocTete: { flexDirection: 'row', alignItems: 'baseline' },
  blocValeur: {
    fontWeight: '700',
    fontSize: 18,
    color: C.ink,
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  note: { fontSize: 12, color: C.faint, marginTop: 8 },
  vide: { fontSize: 13, color: C.faint, paddingVertical: 20, textAlign: 'center' },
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
