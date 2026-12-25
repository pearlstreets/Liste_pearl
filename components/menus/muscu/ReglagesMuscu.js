// Réglages Muscu en plus des rubriques de la fiche : repos par défaut (polyarticulaires / isolation),
// programmes précédents (restaurer un programme remplacé) et rappels (séance, séance manquée, pesée).
// Chaque bloc est indépendant et ne plante jamais : valeurs absentes ou d'avant = réglage automatique.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Switch, Linking, AppState } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { useMenus } from '../MenusContext';
import { A, TYPE, Sheet, ChipToggle, clock } from './kit';
import { Stepper } from '../ui';
import { RAYON, ESPACE, MARCHE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { persoDe } from '../../../lib/menus/muscuAnim';
import { snapshotsOf } from '../../../lib/menus/muscuProgramme';
import { reposApres } from '../../../lib/menus/muscuSeanceReglages';
import { cleanReminders, SEANCE_AVANCES } from '../../../lib/menus/reminders';
import {
  getMenuReminderPermission,
  requestMenuReminderPermission,
} from '../../../services/menuReminders';
import { NOMS as MODELE_NOMS } from './ModelesSheet';

const p2 = (n) => String(n).padStart(2, '0');
const heure = (m) => `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
const JOURS = [0, 1, 2, 3, 4, 5, 6];
const REPOS_MAX = 300;

/** Titre de groupe et carte blanche, comme les autres réglages. */
export function Groupe({ titre, children }) {
  return (
    <View>
      <Text style={s.grp}>{titre}</Text>
      <View style={s.list}>{children}</View>
    </View>
  );
}

/* ----------------------------------------- animations femme ou homme ---------------------------------------- */

/** Personnage des animations : femme ou homme (au départ, celui du sexe de la fiche). */
export function PersonnageAnimations() {
  const { t, profile, patchProfile } = useMuscu();
  const perso = persoDe(profile);
  const choix = (v, label) => (
    <ChipToggle
      key={v}
      label={label}
      on={perso === v}
      onPress={() => {
        try {
          patchProfile({ animPerso: v });
        } catch {
          // réglage non enregistré : l'ancien reste
        }
      }}
      style={s.choix}
    />
  );
  return (
    <Groupe titre={t('muscu.mp_animGrp', 'Animations')}>
      <View style={[s.row, s.deux]}>
        {choix('f', t('muscu.av_hub_female', 'Femme'))}
        {choix('m', t('muscu.av_hub_male', 'Homme'))}
      </View>
    </Groupe>
  );
}

/* ------------------------------------------- repos par défaut ------------------------------------------- */

/** Deux compteurs : 0 = « Auto » (repos de chaque exercice), sinon le repos choisi en secondes. */
export function ReposDefaut() {
  const { t, profile, patchProfile } = useMuscu();
  const repos = (profile && profile.repos) || {};
  const auto = t('muscu.mp_auto_court', 'Auto');
  const fmt = (v) => (v > 0 ? clock(v) : auto);
  const regler = (cle, propose) => {
    const v = reposApres(cle, repos[cle], propose);
    try {
      patchProfile({ repos: { poly: repos.poly ?? null, iso: repos.iso ?? null, [cle]: v > 0 ? v : null } });
    } catch {
      // réglage non enregistré : l'ancien reste
    }
  };
  const ligne = (cle, label, i) => (
    <View key={cle} style={[s.row, i > 0 && s.sep]}>
      <Text style={[s.rowT, { flex: 1 }]} numberOfLines={2}>
        {label}
      </Text>
      <Stepper
        compact
        value={repos[cle] || 0}
        min={0}
        max={REPOS_MAX}
        step={15}
        format={fmt}
        onChange={(v) => regler(cle, v)}
        label={label}
      />
    </View>
  );
  return (
    <Groupe titre={t('muscu.mp_reposGrp', 'Repos par défaut')}>
      {ligne('poly', t('muscu.mp_reposPoly', 'Exercices polyarticulaires'), 0)}
      {ligne('iso', t('muscu.mp_reposIso', "Exercices d'isolation"), 1)}
      <TexteEquilibre style={s.aide}>
        {t('muscu.mp_reposAide', 'Auto : le repos conseillé pour chaque exercice. Un repos réglé sur un exercice du programme reste prioritaire.')}
      </TexteEquilibre>
    </Groupe>
  );
}

/* ----------------------------------------- programmes précédents ----------------------------------------- */

/** Rangée « Programmes précédents » et sa feuille : un appui restaure (Annuler possible ensuite). */
export function ProgrammesPrecedents() {
  const { t, program, restoreProgram, lang, dayName } = useMuscu();
  const [open, setOpen] = useState(false);
  const list = snapshotsOf(program);

  const raison = (sn) => {
    if (sn.why === 'modele' && MODELE_NOMS[sn.label])
      return t('muscu.mp_prevModele', {
        nom: t(`muscu.mp_modele_${sn.label}`, MODELE_NOMS[sn.label][0]),
        defaultValue: 'Avant le modèle « {{nom}} »',
      });
    if (sn.why === 'commande') return t('muscu.mp_prevCommande', 'Avant une demande rapide');
    if (sn.why === 'restauration') return t('muscu.mp_prevRestauration', 'Avant une restauration');
    if (sn.why === 'compose') return t('muscu.co_prev', 'Avant votre semaine composée');
    return t('muscu.mp_prevRecree', 'Avant « Recréer »');
  };
  const quand = (at) => {
    try {
      return new Date(at).toLocaleString(lang, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };
  const restaurer = (i) => {
    setOpen(false);
    try {
      restoreProgram(i);
    } catch {
      // programme inchangé
    }
  };

  return (
    <>
      <Groupe titre={t('muscu.mp_prevGrp', 'Programme')}>
        <TouchableOpacity
          onPress={() => setOpen(true)}
          activeOpacity={0.7}
          accessibilityRole="button"
          style={s.row}
        >
          <Ionicons name="time-outline" size={20} color={A.ink} style={s.icone} />
          <View style={{ flex: 1 }}>
            <Text style={s.rowT}>{t('muscu.mp_prevTitre', 'Programmes précédents')}</Text>
            <Text style={s.rowS} numberOfLines={2}>
              {list.length
                ? t('muscu.mp_prevN', {
                    count: list.length,
                    defaultValue: '{{count}} programmes gardés, un appui pour revenir en arrière',
                  })
                : t('muscu.mp_prevVide', 'Gardés ici quand vous recréez le programme ou utilisez un modèle')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={A.muted} />
        </TouchableOpacity>
      </Groupe>
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('muscu.mp_prevTitre', 'Programmes précédents')}
      >
        {!list.length ? (
          <View style={s.vide}>
            <Ionicons name="time-outline" size={28} color={A.faint} />
            <Text style={s.videT}>{t('muscu.mp_prevAucun', "Aucun programme précédent pour l'instant")}</Text>
          </View>
        ) : null}
        {list.map((sn, i) => {
          const days = (sn.program && sn.program.days) || [];
          const noms = days.map((d) => dayName(d)).join(', ');
          return (
            <TouchableOpacity
              key={`${sn.at}-${i}`}
              onPress={() => restaurer(i)}
              activeOpacity={0.7}
              accessibilityRole="button"
              style={[s.prev, i > 0 && s.sep]}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.rowT} numberOfLines={1}>
                  {raison(sn)}
                </Text>
                <Text style={s.rowS} numberOfLines={2}>
                  {`${quand(sn.at)} · ${t('muscu.mp_seancesN', {
                    count: days.length,
                    defaultValue: '{{count}} séances',
                  })}${noms ? ` · ${noms}` : ''}`}
                </Text>
              </View>
              <Text style={s.restaurer}>{t('muscu.mp_restaurer', 'Restaurer')}</Text>
            </TouchableOpacity>
          );
        })}
        <TexteEquilibre style={[s.aide, s.aideFeuille, !list.length && s.aideCentre]}>
          {list.length
            ? t('muscu.mp_prevAide', 'Le programme actuel est gardé à sa place : vous pouvez y revenir.')
            : t('muscu.mp_prevVide', 'Gardés ici quand vous recréez le programme ou utilisez un modèle')}
        </TexteEquilibre>
      </Sheet>
    </>
  );
}

/* ------------------------------------------------ rappels ------------------------------------------------ */

/** Rangée à interrupteur, détails dessous quand elle est activée. */
function Interrupteur({ label, hint, on, onChange, children, first }) {
  return (
    <View style={[s.rappel, !first && s.sep]}>
      <View style={s.rappelHaut}>
        <View style={{ flex: 1 }}>
          <Text style={s.rowT}>{label}</Text>
          {hint ? <Text style={s.rowS}>{hint}</Text> : null}
        </View>
        <Switch
          value={on}
          onValueChange={onChange}
          accessibilityLabel={label}
          trackColor={{ false: A.line, true: MARCHE.accent }}
          thumbColor="#fff"
          ios_backgroundColor={A.line}
        />
      </View>
      {on && children ? <View style={s.details}>{children}</View> : null}
    </View>
  );
}

/** Rappels Muscu (personne principale seulement : ils suivent sa fiche et son journal). */
export function RappelsMuscu() {
  const { t } = useMuscu();
  const { reminders, updateReminders } = useMenus();
  const r = cleanReminders(reminders);
  const [permission, setPermission] = useState(null);

  const relire = useCallback(() => {
    getMenuReminderPermission()
      .then(setPermission)
      .catch(() => setPermission(null));
  }, []);
  useEffect(() => {
    relire();
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') relire();
    });
    return () => sub.remove();
  }, [relire]);

  const changer = (cle, patch) => {
    try {
      Promise.resolve(updateReminders(cle, patch)).catch(() => {});
    } catch {
      // réglage non enregistré
    }
  };
  // Activation : la permission n'est demandée qu'à ce moment (même parcours que les rappels des menus).
  const basculer = async (cle, valeur) => {
    if (!valeur) {
      changer(cle, { on: false });
      return;
    }
    try {
      const p = await requestMenuReminderPermission();
      setPermission(p);
      if (p && p.granted) changer(cle, { on: true });
    } catch {
      // notifications indisponibles : rien n'est activé
    }
  };

  if (permission && !permission.available) return null;
  const refusee = !!permission && permission.status === 'denied';
  const minutes = (x) => x.hour * 60 + x.minute;
  const versHeure = (m) => ({ hour: Math.floor(m / 60), minute: m % 60 });
  const avanceLabel = (m) =>
    m === 0
      ? t('muscu.mp_rapAHeure', "À l'heure")
      : m < 60
        ? t('muscu.mp_rapAvantMin', { n: m, defaultValue: '{{n}} min avant' })
        : t('muscu.mp_rapAvantH', { count: m / 60, defaultValue: '{{count}} h avant' });

  return (
    <Groupe titre={t('muscu.mp_rapGrp', 'Rappels')}>
      {refusee ? (
        <View style={s.alerte}>
          <TexteEquilibre style={s.rowS}>
            {t('muscu.mp_rapRefuse', 'Les notifications sont désactivées pour Pearl List dans les réglages du téléphone.')}
          </TexteEquilibre>
          <TouchableOpacity onPress={() => Linking.openSettings().catch(() => {})} accessibilityRole="button">
            <Text style={s.lien}>{t('muscu.mp_rapOuvrir', 'Ouvrir les réglages')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      <Interrupteur
        first
        label={t('muscu.mp_rapSeance', 'Séance du jour')}
        hint={t('muscu.mp_rapSeanceAide', "Les jours d'entraînement, avant votre heure habituelle")}
        on={r.seance.on}
        onChange={(v) => basculer('seance', v)}
      >
        <View style={s.puces}>
          {SEANCE_AVANCES.map((m) => (
            <ChipToggle
              key={m}
              label={avanceLabel(m)}
              on={r.seance.avance === m}
              onPress={() => changer('seance', { avance: m })}
            />
          ))}
        </View>
      </Interrupteur>
      <Interrupteur
        label={t('muscu.mp_rapManquee', 'Séance manquée')}
        hint={t('muscu.mp_rapManqueeAide', "Le lendemain matin, si la séance prévue n'a pas été faite")}
        on={r.manquee.on}
        onChange={(v) => basculer('manquee', v)}
      >
        <View style={s.heure}>
          <Text style={s.rowS}>{t('muscu.mp_rapHeure', 'Heure')}</Text>
          <Stepper
            compact
            value={minutes(r.manquee)}
            min={5 * 60}
            max={12 * 60}
            step={30}
            format={heure}
            onChange={(m) => changer('manquee', versHeure(m))}
            label={t('muscu.mp_rapHeure', 'Heure')}
          />
        </View>
      </Interrupteur>
      <Interrupteur
        label={t('muscu.mp_rapPesee', 'Pesée')}
        hint={
          r.pesee.weekday === null
            ? t('muscu.mp_rapPeseeJour', 'Chaque matin')
            : t('muscu.mp_rapPeseeSemaine', 'Une fois par semaine')
        }
        on={r.pesee.on}
        onChange={(v) => basculer('pesee', v)}
      >
        <View style={s.puces}>
          <ChipToggle
            label={t('muscu.mp_rapChaqueJour', 'Chaque jour')}
            on={r.pesee.weekday === null}
            onPress={() => changer('pesee', { weekday: null })}
          />
          {JOURS.map((j) => (
            <ChipToggle
              key={j}
              label={t(`days.short.${j}`)}
              on={r.pesee.weekday === j}
              onPress={() => changer('pesee', { weekday: j })}
            />
          ))}
        </View>
        <View style={s.heure}>
          <Text style={s.rowS}>{t('muscu.mp_rapHeure', 'Heure')}</Text>
          <Stepper
            compact
            value={minutes(r.pesee)}
            min={5 * 60}
            max={11 * 60}
            step={15}
            format={heure}
            onChange={(m) => changer('pesee', versHeure(m))}
            label={t('muscu.mp_rapHeure', 'Heure')}
          />
        </View>
      </Interrupteur>
    </Groupe>
  );
}

const s = creerStyles(() => ({
  grp: {
    fontSize: 13,
    fontWeight: '600',
    color: A.muted,
    textTransform: 'uppercase',
    marginTop: ESPACE.xl,
    marginBottom: ESPACE.s,
    marginLeft: ESPACE.xs,
  },
  list: {
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: ESPACE.m,
    paddingHorizontal: ESPACE.l,
  },
  deux: { gap: ESPACE.s },
  choix: { flex: 1 },
  prev: { flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.m },
  sep: { borderTopWidth: 1, borderTopColor: A.line },
  rowT: { ...TYPE.title },
  rowS: { ...TYPE.small, marginTop: 3 },
  icone: { marginRight: ESPACE.m },
  aide: { ...TYPE.small, paddingHorizontal: ESPACE.l, paddingBottom: ESPACE.m },
  aideFeuille: { paddingHorizontal: 0, marginTop: ESPACE.m },
  aideCentre: { textAlign: 'center' },
  vide: { alignItems: 'center', justifyContent: 'center', paddingVertical: ESPACE.xl, gap: ESPACE.s },
  videT: { ...TYPE.body, textAlign: 'center' },
  restaurer: { ...TYPE.small, fontWeight: '700', color: A.ink, marginLeft: ESPACE.m },
  rappel: { paddingVertical: ESPACE.m, paddingHorizontal: ESPACE.l },
  rappelHaut: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m },
  details: { marginTop: ESPACE.m, gap: ESPACE.m },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
  heure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  alerte: { paddingHorizontal: ESPACE.l, paddingTop: ESPACE.m },
  lien: { ...TYPE.small, fontWeight: '700', color: A.ink, marginTop: ESPACE.s, textDecorationLine: 'underline' },
}));
