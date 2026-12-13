// Calendrier du mois : un point sous chaque jour avec une séance (deux points s'il y en a plusieurs),
// flèches pour changer de mois. Toucher un jour : résumé de ses séances, touchables pour le détail.
import React, { memo, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../ui/IoniconsSens';
import { useMuscu } from '../MuscuContext';
import { A, Card, IconBtn } from '../kit';
import { calendrierMois, moisVoisin } from '../../../../lib/menus/muscuStats';
import { sessionStats } from '../../../../lib/menus/muscuTraining';
import { ESPACE, RAYON } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';
import TexteEquilibre from '../../../ui/TexteEquilibre';
import { Titre } from './commun';

/** Noms courts des jours (lundi d'abord) dans la langue de l'app. */
function nomsJours(lang) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    // 5 janvier 2026 : un lundi.
    const d = new Date(2026, 0, 5 + i, 12);
    let n;
    try {
      n = d.toLocaleDateString(lang, { weekday: 'narrow' });
    } catch {
      n = '';
    }
    out.push(n || 'LMMJVSD'[i]);
  }
  return out;
}

function CalendrierSeances({ onOuvrir, journal }) {
  const ctx = useMuscu();
  const { t, today, lang, dayName, fmt } = ctx;
  const log = Array.isArray(journal) ? journal : ctx.log;
  const depart = useMemo(() => {
    const [y, m] = String(today || '')
      .split('-')
      .map(Number);
    return y > 1900 && m >= 1
      ? { annee: y, mois: m }
      : { annee: new Date().getFullYear(), mois: new Date().getMonth() + 1 };
  }, [today]);
  const [vue, setVue] = useState(null);
  const cur = vue || depart;
  const [jour, setJour] = useState(null);
  const cal = useMemo(() => calendrierMois(log, cur.annee, cur.mois), [log, cur.annee, cur.mois]);
  const jours = useMemo(() => nomsJours(lang), [lang]);
  const titreMois = useMemo(() => {
    try {
      return new Date(cal.annee, cal.mois - 1, 15).toLocaleDateString(lang, {
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return `${cal.mois}/${cal.annee}`;
    }
  }, [cal.annee, cal.mois, lang]);
  const auMax = cur.annee > depart.annee || (cur.annee === depart.annee && cur.mois >= depart.mois);
  const aller = (d) => {
    setJour(null);
    setVue(moisVoisin(cur.annee, cur.mois, d));
  };
  const cases = [];
  for (let i = 0; i < cal.decalage; i++) cases.push(null);
  for (let d = 1; d <= cal.nbJours; d++)
    cases.push(`${cal.annee}-${String(cal.mois).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  while (cases.length % 7) cases.push(null);
  const duJour = jour ? cal.jours[jour] || [] : [];

  return (
    <>
      <Titre>{t('muscu.pg_calendrier', 'Calendrier')}</Titre>
      <Card style={s.carte}>
        <View style={s.tete}>
          <IconBtn
            name="chevron-back"
            onPress={() => aller(-1)}
            size={36}
            label={t('muscu.pg_moisPrec', 'Mois précédent')}
          />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={s.mois}>{titreMois}</Text>
            <Text style={s.total}>
              {t('muscu.pg_seancesMois', { count: cal.total, defaultValue: '{{count}} séances' })}
            </Text>
          </View>
          {auMax ? (
            <View style={{ width: 36 }} />
          ) : (
            <IconBtn
              name="chevron-forward"
              onPress={() => aller(1)}
              size={36}
              label={t('muscu.pg_moisSuiv', 'Mois suivant')}
            />
          )}
        </View>
        <View style={s.rang}>
          {jours.map((j, i) => (
            <Text key={i} style={s.jSem}>
              {j}
            </Text>
          ))}
        </View>
        {Array.from({ length: cases.length / 7 }, (_, r) => (
          <View key={r} style={s.rang}>
            {cases.slice(r * 7, r * 7 + 7).map((d, i) => {
              if (!d) return <View key={i} style={s.case} />;
              const n = (cal.jours[d] || []).length;
              const on = jour === d;
              const auj = d === today;
              return (
                <TouchableOpacity
                  key={d}
                  onPress={() => setJour(on ? null : d)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${Number(d.slice(8))}, ${t('muscu.pg_seancesMois', {
                    count: n,
                    defaultValue: '{{count}} séances',
                  })}`}
                  style={s.case}
                >
                  <View style={[s.num, auj && s.numAuj, on && s.numOn]}>
                    <Text style={[s.numTxt, n > 0 && s.numFait, on && s.numTxtOn]}>
                      {Number(d.slice(8))}
                    </Text>
                  </View>
                  <View style={s.points}>
                    {n > 0 ? <View style={s.point} /> : null}
                    {n > 1 ? <View style={s.point} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
        {jour ? (
          <View style={s.resume}>
            {duJour.length ? (
              duJour.map((x) => {
                const st = sessionStats(x);
                return (
                  <TouchableOpacity
                    key={x.id}
                    onPress={() => onOuvrir && onOuvrir(x.id)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    style={s.seance}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.seanceNom} numberOfLines={1}>
                        {dayName(x)}
                      </Text>
                      <Text style={s.seanceMeta} numberOfLines={1}>
                        {[
                          t('muscu.pr_minutes', { n: st.minutes }),
                          t('muscu.pg_series', {
                            count: st.sets,
                            n: st.sets,
                            defaultValue: '{{n}} séries',
                          }),
                          st.volume > 0 ? t('muscu.kg', { n: fmt(st.volume, 0) }) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={A.faint} />
                  </TouchableOpacity>
                );
              })
            ) : (
              <TexteEquilibre style={s.vide}>
                {t('muscu.pg_jourVide', 'Pas de séance ce jour-là.')}
              </TexteEquilibre>
            )}
          </View>
        ) : null}
      </Card>
    </>
  );
}

export default memo(CalendrierSeances);

const s = creerStyles(() => ({
  carte: { paddingVertical: ESPACE.m, paddingHorizontal: ESPACE.m },
  tete: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.s },
  mois: { fontSize: 16, fontWeight: '700', color: A.ink, textTransform: 'capitalize' },
  total: { fontSize: 12, color: A.muted, marginTop: 2 },
  rang: { flexDirection: 'row' },
  jSem: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: A.faint,
    paddingVertical: 4,
  },
  case: { flex: 1, alignItems: 'center', height: 44, justifyContent: 'center' },
  num: {
    width: 32,
    height: 30,
    borderRadius: RAYON.petit - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numAuj: { borderWidth: 1, borderColor: A.ring },
  numOn: { backgroundColor: A.black },
  numTxt: { fontSize: 14, fontWeight: '500', color: A.muted },
  numFait: { color: A.ink, fontWeight: '700' },
  numTxtOn: { color: A.white },
  points: { flexDirection: 'row', height: 6, marginTop: 1, gap: 3 },
  point: { width: 5, height: 5, borderRadius: 3, backgroundColor: A.green },
  resume: { borderTopWidth: 1, borderTopColor: A.line, marginTop: ESPACE.s, paddingTop: ESPACE.xs },
  seance: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    paddingHorizontal: ESPACE.xs,
  },
  seanceNom: { fontSize: 15, fontWeight: '700', color: A.ink },
  seanceMeta: { fontSize: 13, color: A.muted, marginTop: 2 },
  vide: { fontSize: 13, color: A.muted, textAlign: 'center', paddingVertical: ESPACE.m },
}));
