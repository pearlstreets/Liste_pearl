// Carte de récupération : silhouettes de face et de dos (mêmes formes que le corps cliquable du profil),
// chaque muscle coloré selon sa récupération (rouge = fatigué, orange = en cours, vert = prêt). Toucher un
// muscle : dernière séance, récupération, temps restant et prochaine séance du programme qui le travaille.
// Alerte de fatigue pour la prochaine séance du programme au-dessus.
import React, { memo, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useMuscu } from '../MuscuContext';
import { A, Card } from '../kit';
import { CORPS_W, CORPS_H, SILHOUETTE, ZONES } from '../../../../lib/menus/sport';
import { couleurRecup, ficheMuscle } from '../../../../lib/menus/muscuStats';
import { nextDay, exerciseById } from '../../../../lib/menus/muscuTraining';
import { recoveryStatus } from '../../../../lib/menus/muscuSetup';
import { ESPACE, MARCHE } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';
import TexteEquilibre from '../../../ui/TexteEquilibre';
import AlerteFatigue from './AlerteFatigue';
import { couleurEtat, ilYa, Titre } from './commun';

const LARGEUR = 118;

const Silhouette = memo(function Silhouette({ face, recovery, choisi, onChoisir, nom, t }) {
  const k = LARGEUR / CORPS_W;
  const box = (x, y, w, h, r) => ({
    position: 'absolute',
    left: x * k,
    top: y * k,
    width: w * k,
    height: h * k,
    borderRadius: r * k,
  });
  return (
    <View style={s.fig}>
      <View style={{ width: LARGEUR, height: CORPS_H * k }}>
        {SILHOUETTE.map(([x, y, w, h, r], i) => (
          <View key={`s${i}`} pointerEvents="none" style={[box(x, y, w, h, r), s.sil]} />
        ))}
        {(ZONES[face] || []).map(([m, x, y, w, h, r], i) => {
          const rec = recovery && recovery[m];
          const etat = rec ? couleurRecup(rec.pct) : null;
          const on = choisi === m;
          const pct = rec ? Math.round(rec.pct * 100) : 100;
          return (
            <TouchableOpacity
              key={`${face}${i}`}
              onPress={() => onChoisir(m)}
              activeOpacity={0.7}
              hitSlop={3}
              accessibilityRole="button"
              accessibilityLabel={`${nom(m)}, ${t('muscu.av_st_pct', { n: pct })}`}
              accessibilityState={{ selected: on }}
              style={[
                box(x, y, w, h, r),
                s.zone,
                etat
                  ? { backgroundColor: couleurEtat(etat), opacity: etat === 'pret' ? 0.55 : 0.9 }
                  : null,
                on && s.zoneOn,
              ]}
            />
          );
        })}
      </View>
      <Text style={s.figTxt}>{t(`muscu.sp_corps_${face}`)}</Text>
    </View>
  );
});

/**
 * journal : séances ; sansTitre : titre de section caché (carte montrée dans une feuille déjà titrée) ;
 * muscle : muscle choisi à l'ouverture (ligne touchée dans « Cette semaine par muscle »).
 */
function CarteRecup({ journal, sansTitre, muscle }) {
  const ctx = useMuscu();
  const { t, program, muscleName, dayName } = ctx;
  const log = Array.isArray(journal) ? journal : ctx.log;
  // Journal affiché par le volet (séance en cours de suppression retirée, import tout juste écrit) : la
  // récupération est recalculée dessus pour rester cohérente avec le reste de l'écran.
  const recovery = useMemo(() => {
    if (!Array.isArray(journal)) return ctx.recovery;
    try {
      return recoveryStatus(journal, exerciseById, Date.now());
    } catch {
      return ctx.recovery;
    }
  }, [journal, ctx.recovery]);
  const [choisi, setChoisi] = useState(typeof muscle === 'string' ? muscle : null);
  const prochaine = useMemo(() => {
    try {
      return program ? nextDay(program, log) : null;
    } catch {
      return null;
    }
  }, [program, log]);
  const fiche = useMemo(
    () => (choisi ? ficheMuscle(choisi, { recovery, program, log }) : null),
    [choisi, recovery, program, log]
  );
  const aRecup = !!recovery && Object.keys(recovery).length > 0;
  if (!aRecup && !prochaine && !choisi) return null;
  const nom = (m) => muscleName(m);

  let detail = null;
  if (fiche) {
    const pct = Math.round(fiche.pct * 100);
    const lignes = [
      fiche.lastMs
        ? t('muscu.pg_dernier', {
            quand: ilYa(t, fiche.lastMs),
            defaultValue: 'Dernière séance {{quand}}',
          })
        : t('muscu.pg_jamais7j', 'Pas travaillé ces 7 derniers jours'),
      fiche.hoursLeft > 0
        ? t('muscu.pg_recupRestant', {
            pct,
            h: fiche.hoursLeft,
            defaultValue: 'Récupéré à {{pct}} %, prêt dans environ {{h}} h',
          })
        : t('muscu.pg_recupPret', 'Récupéré, prêt à travailler'),
    ];
    if (fiche.prochain)
      lignes.push(
        fiche.prochain.rang === 0
          ? t('muscu.pg_prochaineIci', {
              seance: dayName(fiche.prochain.day),
              defaultValue: 'Prochaine séance : {{seance}}',
            })
          : t('muscu.pg_prochaineDans', {
              seance: dayName(fiche.prochain.day),
              count: fiche.prochain.rang,
              defaultValue: '{{seance}}, dans {{count}} séances',
            })
      );
    detail = (
      <View style={s.fiche} accessibilityLiveRegion="polite">
        <View style={s.ficheTete}>
          <View style={[s.pastille, { backgroundColor: couleurEtat(fiche.couleur) }]} />
          <Text style={s.ficheNom}>{nom(choisi)}</Text>
          <Text style={s.fichePct}>{t('muscu.av_st_pct', { n: pct })}</Text>
        </View>
        {lignes.map((l, i) => (
          <Text key={i} style={s.ficheLigne}>
            {l}
          </Text>
        ))}
      </View>
    );
  }

  return (
    <>
      {sansTitre ? null : <Titre>{t('muscu.av_st_recovery')}</Titre>}
      {prochaine ? (
        <AlerteFatigue plan={prochaine} journal={log} recovery={recovery} style={s.alerte} />
      ) : null}
      <Card style={s.carte}>
        <View style={s.figs}>
          {['face', 'dos'].map((f) => (
            <Silhouette
              key={f}
              face={f}
              recovery={recovery}
              choisi={choisi}
              onChoisir={(m) => setChoisi((c) => (c === m ? null : m))}
              nom={nom}
              t={t}
            />
          ))}
        </View>
        <View style={s.legende}>
          {['fatigue', 'moyen', 'pret'].map((c) => (
            <View key={c} style={s.leg}>
              <View style={[s.pastille, { backgroundColor: couleurEtat(c) }]} />
              <Text style={s.legTxt}>
                {c === 'fatigue'
                  ? t('muscu.pg_etatFatigue', 'Fatigué')
                  : c === 'moyen'
                    ? t('muscu.pg_etatMoyen', 'En récupération')
                    : t('muscu.pg_etatPret', 'Prêt')}
              </Text>
            </View>
          ))}
        </View>
        {detail || (
          <TexteEquilibre style={s.indice}>
            {t('muscu.pg_toucherMuscle', 'Touchez un muscle pour voir sa récupération.')}
          </TexteEquilibre>
        )}
      </Card>
    </>
  );
}

export default memo(CarteRecup);

const s = creerStyles(() => ({
  alerte: { marginBottom: ESPACE.s },
  carte: { paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.m },
  figs: { flexDirection: 'row', justifyContent: 'space-around' },
  fig: { alignItems: 'center' },
  figTxt: { fontSize: 12, fontWeight: '600', color: A.muted, marginTop: ESPACE.xs },
  sil: { backgroundColor: MARCHE.subtle },
  zone: { backgroundColor: MARCHE.anneau, borderWidth: 1, borderColor: MARCHE.card },
  zoneOn: { borderWidth: 2, borderColor: A.ink, opacity: 1 },
  legende: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: ESPACE.m,
    marginTop: ESPACE.m,
  },
  leg: { flexDirection: 'row', alignItems: 'center' },
  pastille: { width: 8, height: 8, borderRadius: 4, marginEnd: 6 },
  legTxt: { fontSize: 12, color: A.muted },
  indice: { fontSize: 13, color: A.faint, textAlign: 'center', marginTop: ESPACE.m },
  fiche: {
    marginTop: ESPACE.m,
    paddingTop: ESPACE.m,
    borderTopWidth: 1,
    borderTopColor: A.line,
    paddingHorizontal: ESPACE.s,
  },
  ficheTete: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.xs },
  ficheNom: { flex: 1, fontSize: 15, fontWeight: '700', color: A.ink },
  fichePct: { fontSize: 14, fontWeight: '700', color: A.ink },
  ficheLigne: { fontSize: 13, lineHeight: 19, color: A.muted },
}));
