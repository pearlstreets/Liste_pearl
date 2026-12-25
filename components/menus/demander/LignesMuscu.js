// Lignes de résultats côté Muscu : Voir, Ajouter au programme, Remplacer dans le programme, séance proposée.
// Le programme n'est jamais modifié sans confirmation. Commandes rapides : « Appliquer » puis « Annuler ».
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { RAYON } from '../../ui/marche';
import Bouton from './Bouton';
import { useMuscu } from '../muscu/MuscuContext';
import useT from '../useT';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { dureeLongue, texteDuree } from '../../../lib/menus/muscuDuree';
import { creerAnnulationFermeture } from '../../../lib/menus/muscuAnnulerFermeture';
import {
  addToProgram,
  editInProgram,
  swapInProgram,
  estimateMinutes,
} from '../../../lib/menus/muscuTraining';
import { remplacerDansProgramme } from '../../../lib/menus/demander';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const MAX_PAR_SEANCE = 15; // même plafond que cleanProgram

// Libellés des commandes rapides (repli français ; clés dans i18n-nouvelles-cles/m-programme).
const CMD_FR = {
  duree: ['Séances de {{n}} min', 'Le programme et la séance du jour s’adaptent à cette durée.'],
  materiel: ['Aujourd’hui : {{liste}} seulement', 'La séance du jour n’utilise que ce matériel.'],
  sans: ['Pas de {{liste}} cette semaine', 'Ces muscles sont laissés de côté jusqu’à dimanche.'],
  plus: ['Plus de {{liste}}', 'Ajoutés à vos muscles prioritaires, avec un exercice s’il en manquait.'],
};

// Bandeau « … · Annuler » montré sur l'écran Muscu une fois la feuille fermée (clés de AnnulerToast).
export const UNDO_CMD = {
  duree: 'mp_undoCmd_duree',
  materiel: 'mp_undoCmd_materiel',
  sans: 'mp_undoCmd_sans',
  plus: 'mp_undoCmd_plus',
};

/**
 * Commande rapide (« séance de 45 min »…) : « Appliquer », puis « Fait » et « Annuler » (tout est rendu tel
 * quel : fiche et programme d'avant). Rien n'est changé sans l'appui. Après « Appliquer », l'annulation
 * est gardée (annulation) et offerte par le bandeau de l'écran Muscu à la fermeture de la feuille, pour 8 s
 * (une seule annulation possible, qu'elle vienne de la carte ou du bandeau).
 */
function CarteCommande({ cmd, cle, marquerFait, annulation }) {
  const t = useT();
  const mu = useMuscu();
  const [etat, setEtat] = useState(null); // null | { undo } | 'rien' | 'annule'
  const bandeau = useRef(null); // annulation gardée pour le bandeau de l'écran Muscu
  if (!cmd || !CMD_FR[cmd.type]) return null;
  const liste = (cmd.type === 'materiel' ? cmd.equip || [] : cmd.muscles || [])
    .map((x) => {
      try {
        return cmd.type === 'materiel' ? t(`muscu.equip_${x}`) : mu.muscleName(x);
      } catch {
        return x;
      }
    })
    .join(', ');
  const [titreFr, aideFr] = CMD_FR[cmd.type];
  const titre = t(`muscu.mp_cmd_${cmd.type}`, {
    n: cmd.min,
    liste,
    defaultValue: titreFr,
    interpolation: { escapeValue: false },
  });
  const appliquer = () => {
    let r = null;
    try {
      r = mu.runCommand(cmd);
    } catch {
      r = null;
    }
    const ok = r && typeof r.undo === 'function';
    if (!ok) {
      setEtat('rien');
      return;
    }
    let defait = false;
    const undoUneFois = () => {
      if (defait) return;
      defait = true;
      r.undo();
    };
    // Annulé depuis le bandeau : la carte (si elle est encore là) le montre aussi.
    const depuisBandeau = () => {
      undoUneFois();
      setEtat('annule');
      if (marquerFait) marquerFait(cle, false);
    };
    setEtat({ undo: undoUneFois });
    if (marquerFait) marquerFait(cle);
    bandeau.current = depuisBandeau;
    if (annulation) annulation.garder(UNDO_CMD[cmd.type], depuisBandeau, { n: cmd.min, liste });
  };
  const annuler = () => {
    try {
      if (etat && etat.undo) etat.undo();
    } catch {
      // rien n'a changé
    }
    // Annulée ici : rien à offrir au bandeau à la fermeture.
    if (annulation) annulation.oublier(bandeau.current);
    setEtat('annule');
    if (marquerFait) marquerFait(cle, false);
  };
  const fait = etat && typeof etat === 'object';
  return (
    <View style={s.carte}>
      <Text style={s.titre}>{titre}</Text>
      <TexteEquilibre style={s.meta}>
        {etat === 'rien'
          ? t('muscu.mp_cmdRien', 'C’est déjà réglé ainsi : rien à changer.')
          : etat === 'annule'
            ? t('muscu.mp_cmdAnnule', 'Annulé : tout est revenu comme avant.')
            : t(`muscu.mp_cmdAide_${cmd.type}`, aideFr)}
      </TexteEquilibre>
      {etat === 'rien' ? null : (
        <View style={s.actions}>
          {fait ? (
            <>
              <Bouton icon="checkmark" label={t('muscu.mp_cmdFait', 'Fait')} disabled />
              <Bouton blanc icon="arrow-undo" label={t('muscu.mp_annuler', 'Annuler')} onPress={annuler} />
            </>
          ) : (
            <Bouton icon="flash" label={t('muscu.mp_cmdAppliquer', 'Appliquer')} onPress={appliquer} />
          )}
        </View>
      )}
    </View>
  );
}

export default function LignesMuscu({ actions, fait, marquerFait, onVoir }) {
  const t = useT();
  const mu = useMuscu();
  const occupe = useRef(false);
  // Annulation de la dernière commande appliquée, offerte au bandeau quand la feuille se ferme (démontage).
  const annulation = useRef(null);
  if (!annulation.current) annulation.current = creerAnnulationFermeture();
  const offrirRef = useRef(null);
  offrirRef.current = mu && mu.offerUndo;
  useEffect(() => {
    const a = annulation.current;
    return () => a.offrir(offrirRef.current);
  }, []);
  const [choix, setChoix] = useState(null); // { cle, exercices:[{exerciceId, series, reps}] }
  const program = mu && mu.program;
  const jours = (program && program.days) || [];
  const nom = (id) => {
    try {
      return mu.exName(id);
    } catch {
      return String(id);
    }
  };
  const nomJour = (d) => {
    try {
      return mu.dayName(d);
    } catch {
      return String(d && d.id);
    }
  };

  const appliquer = (cle, fn, message, titre) => {
    if (occupe.current) return;
    Alert.alert(titre, message, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('demander.oui'),
        onPress: () => {
          if (occupe.current) return;
          occupe.current = true;
          try {
            const next = fn();
            if (!next) {
              Alert.alert(t('demander.erreur'));
              return;
            }
            mu.setProgram(next);
            marquerFait(cle);
            setChoix(null);
          } catch {
            Alert.alert(t('demander.erreur'));
          } finally {
            occupe.current = false;
          }
        },
      },
    ]);
  };

  const ajouterA = (jour, liste, cle) => {
    const d = jours.find((x) => x.id === jour.id);
    if (!d) return;
    if (d.exercises.length + liste.length > MAX_PAR_SEANCE) {
      Alert.alert(t('demander.jourPlein'));
      return;
    }
    const but = (mu.profile && mu.profile.goal) || 'masse';
    appliquer(
      cle,
      () => {
        let p = program;
        for (const x of liste) {
          if (!exerciseById(x.exerciceId)) continue;
          p = addToProgram(p, d.id, x.exerciceId, but);
          if (p && x.series) {
            const j = p.days.find((y) => y.id === d.id);
            const idx = j ? j.exercises.length - 1 : -1;
            if (idx >= 0)
              p = editInProgram(p, d.id, idx, { sets: x.series, repsMin: x.reps, repsMax: x.reps });
          }
          if (!p) return null;
        }
        return p;
      },
      liste.length === 1
        ? t('demander.confirmerExoAjouter', { exo: nom(liste[0].exerciceId), seance: nomJour(d) })
        : t('demander.confirmerSeance', { seance: nomJour(d) }),
      t('demander.ajouterProgramme')
    );
  };

  if (choix) {
    return (
      <View>
        <TouchableOpacity
          onPress={() => setChoix(null)}
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={s.retour}
        >
          <Ionicons name="chevron-back" size={16} color={T.ink} />
          <Text style={s.retourTxt}>{t('demander.choisirSeance')}</Text>
        </TouchableOpacity>
        {jours.map((d) => (
          <TouchableOpacity
            key={d.id}
            onPress={() => ajouterA(d, choix.exercices, choix.cle)}
            accessibilityRole="button"
            style={s.jour}
          >
            <Text style={s.jourNom} numberOfLines={1}>
              {nomJour(d)}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={T.muted} />
          </TouchableOpacity>
        ))}
      </View>
    );
  }

  const sansProgramme = jours.length === 0;
  const voir = (id) =>
    onVoir ? (
      <Bouton blanc icon="eye-outline" label={t('demander.voir')} onPress={() => onVoir(id)} />
    ) : null;

  return (
    <View>
      {sansProgramme ? <TexteEquilibre style={s.info}>{t('demander.pasDeProgramme')}</TexteEquilibre> : null}
      {actions.map((a, k) => {
        if (a.type === 'commande')
          return (
            <CarteCommande
              key={`commande-${k}`}
              cmd={a.cmd}
              cle={`commande-${k}`}
              marquerFait={marquerFait}
              annulation={annulation.current}
            />
          );
        if (a.type === 'seance') {
          const liste = a.exercices.filter((x) => exerciseById(x.exerciceId));
          if (!liste.length) return null;
          const cle = `seance|${liste.map((x) => x.exerciceId).join(',')}`;
          const ok = !!fait[cle];
          let min = 0;
          try {
            min = estimateMinutes({
              exercises: liste.map((x) => ({
                sets: x.series,
                rest: exerciseById(x.exerciceId).kind === 'poly' ? 90 : 60,
              })),
            });
          } catch {
            min = 0;
          }
          return (
            <View key={`seance-${k}`} style={s.carte}>
              <Text style={s.titre}>{t('demander.seanceTitre')}</Text>
              {min ? <Text style={s.meta}>{t('demander.duree', { min })}</Text> : null}
              <View style={{ marginTop: 8 }}>
                {liste.map((x) => {
                  const ex = exerciseById(x.exerciceId);
                  return (
                    <TouchableOpacity
                      key={x.exerciceId}
                      disabled={!onVoir}
                      onPress={() => onVoir && onVoir(x.exerciceId)}
                      accessibilityRole="button"
                      style={s.ligne}
                    >
                      <Text style={s.ligneNom} numberOfLines={1}>
                        {nom(x.exerciceId)}
                      </Text>
                      <Text style={[s.meta, { flexShrink: 0, fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
                        {ex.unit === 'sec' && dureeLongue(x.reps)
                          ? `${x.series} x ${texteDuree(t, x.reps)}`
                          : t(ex.unit === 'sec' ? 'demander.seriesSec' : 'demander.series', {
                              series: x.series,
                              reps: x.reps,
                            })}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {!sansProgramme ? (
                <View style={s.actions}>
                  <Bouton
                    icon={ok ? 'checkmark' : 'add'}
                    label={ok ? t('demander.ajoute') : t('demander.ajouterSeance')}
                    disabled={ok}
                    onPress={() => setChoix({ cle, exercices: liste })}
                  />
                </View>
              ) : null}
            </View>
          );
        }
        const id = a.type === 'remplacer_exercice' ? a.nouveauId : a.exerciceId;
        const ex = exerciseById(id);
        if (!ex) return null;
        const cle = `${a.type}|${a.ancienId || ''}|${id}`;
        const ok = !!fait[cle];
        const sousTitre = [mu.muscleName(ex.muscle), t(`muscu.equip_${ex.lieu || ex.equip}`)]
          .filter(Boolean)
          .join(' · ');
        const jourFixe =
          a.type === 'ajouter_exercice' && a.jour ? jours.find((d) => d.id === a.jour) : null;
        return (
          <View key={`${a.type}-${id}-${k}`} style={s.carte}>
            <Text style={s.titre} numberOfLines={2}>
              {nom(id)}
            </Text>
            <Text style={s.meta}>{sousTitre}</Text>
            {a.type === 'remplacer_exercice' ? (
              <TexteEquilibre style={s.meta}>{t('demander.aLaPlaceDe', { exo: nom(a.ancienId) })}</TexteEquilibre>
            ) : null}
            <View style={s.actions}>
              {voir(id)}
              {sansProgramme ? null : a.type === 'remplacer_exercice' ? (
                <Bouton
                  icon={ok ? 'checkmark' : 'swap-horizontal'}
                  label={ok ? t('demander.remplace') : t('demander.remplacerExo')}
                  disabled={ok}
                  onPress={() =>
                    appliquer(
                      cle,
                      () => remplacerDansProgramme(program, a.ancienId, a.nouveauId, swapInProgram),
                      t('demander.confirmerExoRemplacer', {
                        ancien: nom(a.ancienId),
                        nouveau: nom(a.nouveauId),
                      }),
                      t('demander.remplacerExo')
                    )
                  }
                />
              ) : (
                <Bouton
                  icon={ok ? 'checkmark' : 'add'}
                  label={ok ? t('demander.ajoute') : t('demander.ajouterProgramme')}
                  disabled={ok}
                  onPress={() =>
                    jourFixe
                      ? ajouterA(jourFixe, [{ exerciceId: id }], cle)
                      : jours.length === 1
                        ? ajouterA(jours[0], [{ exerciceId: id }], cle)
                        : setChoix({ cle, exercices: [{ exerciceId: id }] })
                  }
                />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = creerStyles(() => ({
  info: { fontSize: 13, color: T.muted, marginBottom: 12 },
  carte: {
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 16,
    marginBottom: 12,
    backgroundColor: T.card,
  },
  titre: { fontSize: 15, fontWeight: '700', color: T.ink },
  meta: { fontSize: 12.5, color: T.muted, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 12, gap: 12 },
  ligne: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: T.border,
  },
  ligneNom: { flex: 1, fontSize: 14, color: T.ink, marginRight: 12 },
  retour: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  retourTxt: { fontSize: 14, fontWeight: '700', color: T.ink, marginLeft: 4 },
  jour: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  jourNom: { flex: 1, fontSize: 14, fontWeight: '700', color: T.ink },
}));
