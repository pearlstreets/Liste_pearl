// Minuteurs touchables dans les étapes de la fiche recette (« ⏱ 10 min »). Même logique et même
// rangement que les minuteurs libres du mode cuisine (lib/menus/minuteurs.js, clé par recette) :
// un minuteur lancé sur la fiche continue dans le mode cuisine, sonne par la même notification,
// et survit à la fermeture de l'écran. Toucher : lancer, puis pause / reprise ; × l'arrête.
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../../ui/IoniconsSens';
import {
  creerLibre,
  basculerLibre,
  arreterFinis,
  cleanLibres,
  resteDe,
  LIBRES_MAX,
} from '../../../lib/menus/minuteurs';
import { feedback, askCookPermission, scheduleCookAlarms } from '../../../services/cookAlerts';
import { T } from '../theme';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import useT from '../useT';
import { idMinuteurEtape } from './logique';
import { jouerSon } from '../../../lib/natif/sons';
import { useSonsMinuteurs, sonLancement } from '../../../lib/natif/sonsMinuteur';
import { phraseDuree } from '../../../lib/menus/duree';

// Mêmes clé et groupe d'alarmes que KitchenMode / MinuteursLibres.
const cleDe = (id) => `menus.minuteursLibres.${id}`;
const groupeDe = (id) => `${String(id)}-libres`;

const fmt = (sec) => {
  const x = Math.max(0, Math.ceil(sec));
  const h = Math.floor(x / 3600);
  const m = Math.floor((x % 3600) / 60);
  const ss = x % 60;
  const s2 = `${ss < 10 ? '0' : ''}${ss}`;
  return h ? `${h}:${m < 10 ? '0' : ''}${m}:${s2}` : `${m}:${s2}`;
};

/** Minuteurs de la recette : { liste, now, lancer(index, sec), basculer(index), retirer(index) }. */
export function useMinuteursEtapes(recipeId) {
  const t = useT();
  const [liste, setListe] = useState([]);
  const listeRef = useRef(liste);
  listeRef.current = liste;
  const [now, setNow] = useState(Date.now());
  const [charge, setCharge] = useState(false);
  const demande = useRef(false);
  // rien à annuler ni à effacer tant qu'aucun minuteur n'a existé pour cette recette
  const avaitDes = useRef(false);

  useEffect(() => {
    let vivant = true;
    setCharge(false);
    if (!recipeId) return undefined;
    AsyncStorage.getItem(cleDe(recipeId))
      .then((raw) => {
        if (!vivant) return;
        try {
          setListe(cleanLibres(raw ? JSON.parse(raw) : [], Date.now()));
        } catch {
          setListe([]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (vivant) setCharge(true);
      });
    return () => {
      vivant = false;
    };
  }, [recipeId]);

  // sauvegarde et alarmes à chaque changement (mêmes titres que les minuteurs libres du mode cuisine)
  useEffect(() => {
    if (!charge || !recipeId) return;
    if (liste.length) avaitDes.current = true;
    if (!avaitDes.current) return;
    try {
      const at = Date.now();
      const alarmes = liste
        .filter((m) => m.endAt)
        .map((m) => ({
          id: m.id,
          inSec: (m.endAt - at) / 1000,
          title: t('recettesPlus.timer.done'),
          body: phraseDuree(t, 'recettesPlus.timer.label', 'duree.minuteur', { min: Math.round(m.total / 60) }),
        }));
      scheduleCookAlarms(alarmes, t('cook.k.channel'), groupeDe(recipeId));
    } catch {}
    if (liste.length) AsyncStorage.setItem(cleDe(recipeId), JSON.stringify(liste)).catch(() => {});
    else AsyncStorage.removeItem(cleDe(recipeId)).catch(() => {});
  }, [liste, charge, recipeId, t]);

  const enMarche = liste.some((m) => m.endAt);
  // tic-tac des minuteurs d'étape qui tournent, écran de la recette ouvert (lib/natif/sonsMinuteur.js)
  useSonsMinuteurs(
    `recette-${recipeId || ''}`,
    liste.filter((m) => m.endAt).map((m) => ({ cle: m.id, finA: m.endAt }))
  );
  useEffect(() => {
    if (!enMarche) return undefined;
    const h = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(h);
  }, [enMarche]);
  useEffect(() => {
    if (!enMarche) return;
    const r = arreterFinis(liste, now);
    if (r.finis.length) {
      try {
        feedback('timer');
      } catch {}
      setListe(r.list);
    }
  }, [now, enMarche, liste]);

  const lancer = useCallback((index, sec) => {
    if (!demande.current) {
      demande.current = true;
      askCookPermission()
        .then(() => setListe((cur) => [...cur]))
        .catch(() => {});
    }
    const at = Date.now();
    const id = idMinuteurEtape(index);
    setNow(at);
    setListe((cur) =>
      [...cur.filter((m) => m.id !== id), creerLibre(Math.max(1, Math.round(sec / 60)), id, at)].slice(
        -LIBRES_MAX
      )
    );
    // lancement : remontage
    sonLancement(null);
  }, []);
  const basculer = useCallback((index) => {
    const id = idMinuteurEtape(index);
    const at = Date.now();
    // mise en pause : son « pause » ; reprise : aucun son
    if (listeRef.current.some((m) => m.id === id && m.endAt)) jouerSon('pause');
    setNow(at);
    setListe((cur) => cur.map((m) => (m.id === id ? basculerLibre(m, at) : m)));
  }, []);
  const retirer = useCallback((index) => {
    const id = idMinuteurEtape(index);
    // minuteur arrêté en marche : son d'annulation
    if (listeRef.current.some((m) => m.id === id && m.endAt)) jouerSon('cancel');
    setListe((cur) => cur.filter((m) => m.id !== id));
  }, []);
  return { liste, now, lancer, basculer, retirer };
}

/** Puce du minuteur d'une étape : « ⏱ 10 min », puis le compte à rebours. */
export const PuceMinuteur = memo(function PuceMinuteur({ index, sec, minuteurs }) {
  const t = useT();
  if (!(sec > 0) || !minuteurs) return null;
  const m = minuteurs.liste.find((x) => x.id === idMinuteurEtape(index));
  const reste = m ? resteDe(m, minuteurs.now) : 0;
  const fini = !!m && reste === 0 && !m.endAt;
  const min = Math.max(1, Math.round(sec / 60));
  const libelle = !m
    ? phraseDuree(t, 'gouts.minuteur.lancer', 'duree.valeur', { min })
    : fini
      ? t('recettesPlus.timer.done')
      : fmt(reste);
  const onPress = () => {
    if (!m || fini) minuteurs.lancer(index, sec);
    else minuteurs.basculer(index);
  };
  return (
    <View style={s.rangee}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPress}
        style={[s.puce, m && !fini && s.puceOn, fini && s.puceFini]}
        accessibilityRole="button"
        accessibilityLabel={
          !m || fini
            ? phraseDuree(t, 'gouts.minuteur.lancerA11y', 'duree.lancerMinuteur', { min })
            : m.endAt
              ? t('cook.pause')
              : t('cook.resume')
        }
      >
        <Ionicons
          name={m && m.endAt ? 'pause' : fini ? 'refresh' : 'timer-outline'}
          size={15}
          color={m && !fini ? MARCHE.surAccent : T.ink}
        />
        <Text
          style={[s.puceTxt, m && !fini && { color: MARCHE.surAccent }, { fontVariant: ['tabular-nums'] }]}
          numberOfLines={1}
        >
          {libelle}
        </Text>
      </TouchableOpacity>
      {m ? (
        <TouchableOpacity
          onPress={() => minuteurs.retirer(index)}
          style={s.retirer}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={t('recettesPlus.timer.remove')}
        >
          <Ionicons name="close" size={16} color={T.muted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

const s = creerStyles(() => ({
  rangee: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  puce: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.second,
    paddingHorizontal: 12,
  },
  puceOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  puceFini: { borderColor: MARCHE.reussiContour, backgroundColor: MARCHE.reussiFond },
  puceTxt: { ...TYPO.boutonPetit, color: T.ink, marginLeft: 6 },
  retirer: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
}));
