// Etapes d'une recette pour l'affichage. Recette ecrite a la main ou generee : synchrone (texts.recipeSteps).
// Recette du monde (w-...) : etapes du CDN, en memoire, sur le disque ou telechargees (lib/menus/mondePacks.js).
// Sans reseau ni cache : status 'offline' (message menus.recipe.stepsOffline et bouton menus.common.retry).
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { isMondeId } from '../../lib/menus/catalog';
import { mondeStepsCached, ensureSteps, forgetMondeFailures } from '../../lib/menus/mondePacks';
import { T } from './theme';
import { PrimaryButton } from './ui';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';

/** -> { steps: string[], status: 'ready' | 'loading' | 'offline', retry() } ; id null : aucune etape. */
export default function useRecipeSteps(id, texts) {
  const lang = texts && texts.lang;
  const monde = isMondeId(id);
  const [essai, setEssai] = useState(0);
  const [got, setGot] = useState({ key: '', steps: null, done: false });
  const key = `${id}|${lang}|${essai}`;

  const sync = useMemo(() => {
    if (!id || !texts) return [];
    if (!monde) {
      try {
        return texts.recipeSteps(id);
      } catch {
        return [];
      }
    }
    return mondeStepsCached(id, lang);
  }, [id, texts, lang, monde]);

  useEffect(() => {
    if (!monde || sync) return undefined;
    let off = false;
    ensureSteps(id, lang)
      .then((steps) => {
        if (!off) setGot({ key, steps, done: true });
      })
      .catch(() => {
        if (!off) setGot({ key, steps: null, done: true });
      });
    return () => {
      off = true;
    };
  }, [monde, sync, id, lang, key]);

  const retry = useCallback(() => {
    forgetMondeFailures();
    setEssai((n) => n + 1);
  }, []);

  if (!monde) return { steps: Array.isArray(sync) ? sync : [], status: 'ready', retry };
  if (sync) return { steps: sync, status: 'ready', retry };
  if (got.key === key && got.done)
    return got.steps
      ? { steps: got.steps, status: 'ready', retry }
      : { steps: [], status: 'offline', retry };
  return { steps: [], status: 'loading', retry };
}

/** Bloc affiche a la place des etapes : chargement, ou message hors connexion avec « Reessayer ». */
export function StepsPending({ status, retry, t, style }) {
  if (status === 'loading')
    return (
      <View style={[st.box, style]}>
        <ActivityIndicator color={T.ink} />
      </View>
    );
  if (status !== 'offline') return null;
  return (
    <View style={[st.box, style]}>
      <TexteEquilibre style={st.txt}>{t('recipe.stepsOffline')}</TexteEquilibre>
      <PrimaryButton soft icon="refresh" label={t('common.retry')} onPress={retry} style={st.btn} />
    </View>
  );
}

const st = creerStyles(() => ({
  box: { paddingVertical: 16, alignItems: 'stretch', justifyContent: 'center' },
  txt: { color: T.ink, fontSize: 15, lineHeight: 21, textAlign: 'center', marginBottom: 12 },
  btn: { alignSelf: 'center', minWidth: 180 },
}));
