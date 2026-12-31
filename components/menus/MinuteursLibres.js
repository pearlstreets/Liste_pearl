// Minuteurs libres du mode cuisine (« + Minuteur », durée choisie) : en plus des minuteurs des étapes.
// Chacun a « +1 min », pause et retrait ; ils sonnent par la notification du mode cuisine (services/cookAlerts.js)
// et survivent à la fermeture de l'écran (sauvegarde par recette ou par lot). Logique pure : lib/menus/minuteurs.js.
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import {
  creerLibre,
  plusUneMinute,
  basculerLibre,
  arreterFinis,
  cleanLibres,
  resteDe,
  LIBRES_MAX,
  LIBRES_DUREES,
  MINUTEUR_MIN,
  MINUTEUR_MAX,
} from '../../lib/menus/minuteurs';
import {
  feedback,
  askCookPermission,
  scheduleCookAlarms,
  cancelCookAlarms,
} from '../../services/cookAlerts';
import { MARCHE } from '../ui/marche';
import { TAILLES, RAYON } from './theme';
import useT from './useT';
import { creerStyles } from '../ui/apparence';
import { jouerSon } from '../../lib/natif/sons';
import { useSonsMinuteurs, sonLancement } from '../../lib/natif/sonsMinuteur';

const fmt = (sec) => {
  const x = Math.max(0, Math.ceil(sec));
  const h = Math.floor(x / 3600);
  const m = Math.floor((x % 3600) / 60);
  const s = x % 60;
  const ss = `${s < 10 ? '0' : ''}${s}`;
  return h ? `${h}:${m < 10 ? '0' : ''}${m}:${ss}` : `${m}:${ss}`;
};

const groupeDe = (group) => `${group}-libres`;

/** Efface les minuteurs libres d'une recette ou d'un lot (repas terminé). */
export function oublierMinuteursLibres(storageKey, group) {
  cancelCookAlarms(groupeDe(group));
  AsyncStorage.removeItem(storageKey).catch(() => {});
}

/**
 * Rappel compact des minuteurs libres rangés ailleurs : celui qui a sonné, sinon le plus proche de la fin.
 * liste : celle donnée par onEtat. Toucher : onPress.
 */
export function RappelMinuteurs({ liste, onPress }) {
  const t = useT();
  const [now, setNow] = useState(Date.now());
  const tourne = (liste || []).some((m) => m.endAt);
  useEffect(() => {
    setNow(Date.now());
    if (!tourne) return undefined;
    const h = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(h);
  }, [tourne, liste]);
  if (!liste || !liste.length) return null;
  const etats = liste.map((m) => ({ reste: resteDe(m, now), marche: !!m.endAt }));
  const fini = etats.some((m) => m.reste === 0 && !m.marche);
  const enMarche = etats.filter((m) => m.marche);
  const reste = Math.min(...(enMarche.length ? enMarche : etats).map((m) => m.reste));
  const texte = fini ? t('recettesPlus.timer.done') : fmt(reste);
  return (
    <TouchableOpacity
      style={[s.rappel, fini && s.rappelFini]}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={`${t('cook.timer')}, ${texte}`}
    >
      <Ionicons name="timer-outline" size={16} color={fini ? MARCHE.surAccent : MARCHE.ink} />
      <Text style={[s.rappelTxt, fini && { color: MARCHE.surAccent }]} numberOfLines={1}>
        {texte}
      </Text>
    </TouchableOpacity>
  );
}

/** onEtat(liste) : la liste à chaque changement, pour un rappel ailleurs sur l'écran (facultatif). */
export default function MinuteursLibres({ storageKey, group, style, onEtat }) {
  const t = useT();
  const [list, setList] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);
  const [picking, setPicking] = useState(false);
  const [minutes, setMinutes] = useState(5);
  const asked = useRef(false);

  // reprise après fermeture de l'écran ou de l'application
  useEffect(() => {
    let vivant = true;
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!vivant) return;
        try {
          setList(cleanLibres(raw ? JSON.parse(raw) : [], Date.now()));
        } catch {}
      })
      .catch(() => {})
      .finally(() => {
        if (vivant) setLoaded(true);
      });
    return () => {
      vivant = false;
    };
  }, [storageKey]);

  // sauvegarde et alarmes à chaque changement (ajout, +1 min, pause, retrait)
  useEffect(() => {
    if (!loaded) return;
    const at = Date.now();
    const alarmes = list
      .filter((m) => m.endAt)
      .map((m) => ({
        id: m.id,
        inSec: (m.endAt - at) / 1000,
        title: t('recettesPlus.timer.done'),
        body: t('recettesPlus.timer.label', { min: Math.round(m.total / 60) }),
      }));
    scheduleCookAlarms(alarmes, t('cook.k.channel'), groupeDe(group));
    if (list.length) AsyncStorage.setItem(storageKey, JSON.stringify(list)).catch(() => {});
    else AsyncStorage.removeItem(storageKey).catch(() => {});
  }, [list, loaded, storageKey, group, t]);

  useEffect(() => {
    if (onEtat) onEtat(list);
  }, [list, onEtat]);

  const running = list.some((m) => m.endAt);
  // tic-tac des minuteurs libres qui tournent, écran ouvert (lib/natif/sonsMinuteur.js)
  useSonsMinuteurs(
    `libres-${group}`,
    list.filter((m) => m.endAt).map((m) => ({ cle: m.id, finA: m.endAt }))
  );
  useEffect(() => {
    if (!running) return undefined;
    const h = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(h);
  }, [running]);

  // arrivé à zéro : arrêté à zéro, et il sonne
  useEffect(() => {
    if (!running) return;
    const r = arreterFinis(list, now);
    if (r.finis.length) {
      feedback('timer');
      setList(r.list);
    }
  }, [now, running, list]);

  const changer = useCallback((id, fn) => {
    const at = Date.now();
    setNow(at);
    setList((cur) => cur.map((m) => (m.id === id ? fn(m, at) : m)));
  }, []);

  const lancer = () => {
    if (!asked.current) {
      asked.current = true;
      // permission accordée : les alarmes sont reprogrammées
      askCookPermission()
        .then(() => setList((cur) => [...cur]))
        .catch(() => {});
    }
    const at = Date.now();
    const id = `l${at.toString(36)}`;
    setNow(at);
    setList((cur) => [...cur, creerLibre(minutes, id, at)].slice(-LIBRES_MAX));
    setPicking(false);
    // lancement : remontage
    sonLancement(null);
  };

  return (
    <View style={style}>
      {list.map((m) => {
        const reste = resteDe(m, now);
        const fini = reste === 0 && !m.endAt;
        return (
          <View key={m.id} style={[s.row, fini && s.rowDone]}>
            <View style={{ flex: 1 }}>
              <Text style={s.label} numberOfLines={1}>
                {fini
                  ? t('recettesPlus.timer.done')
                  : t('recettesPlus.timer.label', { min: Math.round(m.total / 60) })}
              </Text>
              <Text style={[s.time, !m.endAt && !fini && { color: MARCHE.muted }]}>
                {fmt(reste)}
              </Text>
            </View>
            <TouchableOpacity
              style={s.mini}
              onPress={() => changer(m.id, plusUneMinute)}
              accessibilityRole="button"
              accessibilityLabel={t('recettesPlus.timer.plusOneA11y')}
            >
              <Text style={s.miniTxt} numberOfLines={1}>
                {t('recettesPlus.timer.plusOne')}
              </Text>
            </TouchableOpacity>
            {fini ? null : (
              <TouchableOpacity
                style={s.icon}
                onPress={() => {
                  // mise en pause : son « pause » ; reprise : aucun son
                  if (m.endAt) jouerSon('pause');
                  changer(m.id, basculerLibre);
                }}
                accessibilityRole="button"
                accessibilityLabel={m.endAt ? t('cook.pause') : t('cook.resume')}
              >
                <Ionicons name={m.endAt ? 'pause' : 'play'} size={18} color={MARCHE.ink} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={s.icon}
              onPress={() => {
                // minuteur arrêté en marche : son d'annulation
                if (m.endAt) jouerSon('cancel');
                setList((cur) => cur.filter((x) => x.id !== m.id));
              }}
              accessibilityRole="button"
              accessibilityLabel={t('recettesPlus.timer.remove')}
            >
              <Ionicons name="close" size={20} color={MARCHE.muted} />
            </TouchableOpacity>
          </View>
        );
      })}

      {picking ? (
        <View style={s.picker}>
          <Text style={s.pickTitle}>{t('recettesPlus.timer.pickTitle')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {LIBRES_DUREES.map((d) => (
              <TouchableOpacity
                key={d}
                style={[s.chip, minutes === d && s.chipOn]}
                onPress={() => setMinutes(d)}
                accessibilityRole="radio"
                accessibilityState={{ selected: minutes === d }}
              >
                <Text style={[s.chipTxt, minutes === d && s.chipTxtOn]} numberOfLines={1}>
                  {t('recettesPlus.timer.min', { n: d })}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={s.stepper}>
            <TouchableOpacity
              style={s.icon}
              onPress={() => setMinutes((v) => Math.max(MINUTEUR_MIN, v - 1))}
              accessibilityRole="button"
              accessibilityLabel={t('recettesPlus.timer.less')}
            >
              <Ionicons name="remove" size={22} color={MARCHE.ink} />
            </TouchableOpacity>
            <Text style={s.stepVal}>{t('recettesPlus.timer.min', { n: minutes })}</Text>
            <TouchableOpacity
              style={s.icon}
              onPress={() => setMinutes((v) => Math.min(MINUTEUR_MAX, v + 1))}
              accessibilityRole="button"
              accessibilityLabel={t('recettesPlus.timer.more')}
            >
              <Ionicons name="add" size={22} color={MARCHE.ink} />
            </TouchableOpacity>
          </View>
          <View style={s.btns}>
            <TouchableOpacity
              style={[s.btnSec, { flex: 1, marginEnd: 12 }]}
              onPress={() => setPicking(false)}
              accessibilityRole="button"
            >
              <Text style={s.btnSecTxt} numberOfLines={1}>
                {t('common.cancel')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.btn, { flex: 1 }]}
              onPress={lancer}
              accessibilityRole="button"
            >
              <Ionicons name="play" size={16} color={MARCHE.surAccent} style={{ marginEnd: 6 }} />
              <Text style={s.btnTxt} numberOfLines={1}>
                {t('cook.start')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : list.length < LIBRES_MAX ? (
        <TouchableOpacity
          style={s.add}
          onPress={() => setPicking(true)}
          accessibilityRole="button"
          accessibilityLabel={t('recettesPlus.timer.add')}
        >
          <Ionicons name="timer-outline" size={18} color={MARCHE.ink} style={{ marginEnd: 8 }} />
          <Text style={s.addTxt} numberOfLines={1}>
            {t('recettesPlus.timer.add')}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  rappel: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 30,
    columnGap: 6,
    paddingHorizontal: 10,
    borderRadius: RAYON.pilule,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    backgroundColor: MARCHE.card,
  },
  rappelFini: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  rappelTxt: {
    color: MARCHE.ink,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    borderRadius: RAYON.carte,
    paddingStart: 16,
    paddingEnd: 4,
    paddingVertical: 8,
    marginBottom: 8,
  },
  rowDone: { borderColor: MARCHE.reussiContour, backgroundColor: MARCHE.terraSoft },
  label: { color: MARCHE.muted, fontSize: 13, fontWeight: '600' },
  time: { color: MARCHE.ink, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  mini: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: TAILLES.rayonBouton,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 4,
  },
  miniTxt: { color: MARCHE.ink, fontSize: 14, fontWeight: '700' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  add: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: TAILLES.rayonBouton,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  addTxt: { color: MARCHE.ink, fontSize: 15, fontWeight: '700' },
  picker: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    borderRadius: RAYON.carte,
    padding: 16,
    marginBottom: 12,
  },
  pickTitle: { color: MARCHE.ink, fontSize: 16, fontWeight: '700', marginBottom: 12 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: TAILLES.rayonBouton,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 8,
  },
  chipOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  chipTxt: { color: MARCHE.ink, fontSize: 14, fontWeight: '600' },
  chipTxtOn: { color: MARCHE.surAccent },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  stepVal: {
    color: MARCHE.ink,
    fontSize: 22,
    fontWeight: '800',
    minWidth: 110,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  btns: { flexDirection: 'row', marginTop: 12 },
  btn: {
    minHeight: 48,
    borderRadius: TAILLES.rayonBouton,
    backgroundColor: MARCHE.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  btnTxt: { color: MARCHE.surAccent, fontSize: 15, fontWeight: '800' },
  btnSec: {
    minHeight: 48,
    borderRadius: TAILLES.rayonBouton,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  btnSecTxt: { color: MARCHE.ink, fontSize: 15, fontWeight: '700' },
}));
