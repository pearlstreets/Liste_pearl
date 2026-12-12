// Abonnement Pearl One (le même que sur Pearl Streets, côté serveur UserApp/pearl_one.py).
// Statut lu sur /users/pearl-one/status/ : { data: { is_member, plan, status, ... } }.
// Gratuit : 1 personne suivie, barre « Demander » sans IA. Pearl One : 2 personnes, IA.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { apiGet, getTokens } from './api';

const CLE_CACHE = 'PL_PEARL_ONE_STATUT';
const DUREE_CACHE_MS = 6 * 3600 * 1000;
export const PEARL_ONE_CHANGE = 'PL_PEARL_ONE_CHANGE';

export const LIMITE_PERSONNES = { gratuit: 1, pearlOne: 2 };
// Page d'abonnement (paiement sur le site, connecté au même compte).
export const URL_ABONNEMENT = 'https://pearlstreets.com/pearl-one';

let memoire = null; // { membre: bool, lu: ms }

async function lireCache() {
  if (memoire) return memoire;
  try {
    const brut = await AsyncStorage.getItem(CLE_CACHE);
    const v = brut ? JSON.parse(brut) : null;
    if (v && typeof v.membre === 'boolean' && typeof v.lu === 'number') memoire = v;
  } catch {
    // cache illisible : on relira le serveur
  }
  return memoire;
}

async function ecrireCache(membre) {
  memoire = { membre, lu: Date.now() };
  try {
    await AsyncStorage.setItem(CLE_CACHE, JSON.stringify(memoire));
  } catch {
    // sans cache, le statut sera relu au prochain lancement
  }
  DeviceEventEmitter.emit(PEARL_ONE_CHANGE, membre);
}

/**
 * true si le compte connecté est membre Pearl One. Ne lève jamais : hors ligne ou sans compte,
 * renvoie le dernier statut connu (false par défaut).
 */
export async function estPearlOne({ forcer = false } = {}) {
  const cache = await lireCache();
  if (!forcer && cache && Date.now() - cache.lu < DUREE_CACHE_MS) return cache.membre;
  try {
    const { access } = (await getTokens()) || {};
    if (!access) {
      await ecrireCache(false);
      return false;
    }
    const res = await apiGet('/users/pearl-one/status/');
    const membre = !!(res && res.data && res.data.is_member);
    await ecrireCache(membre);
    return membre;
  } catch {
    return cache ? cache.membre : false;
  }
}

/** Oublie le statut (déconnexion). */
export async function oublierPearlOne() {
  memoire = null;
  try {
    await AsyncStorage.removeItem(CLE_CACHE);
  } catch {
    // rien à faire
  }
  DeviceEventEmitter.emit(PEARL_ONE_CHANGE, false);
}

/** Hook : { membre, pret }. */
export function usePearlOne() {
  const [etat, setEtat] = useState({ membre: memoire ? memoire.membre : false, pret: !!memoire });
  useEffect(() => {
    let vivant = true;
    estPearlOne().then((membre) => vivant && setEtat({ membre, pret: true }));
    const sub = DeviceEventEmitter.addListener(PEARL_ONE_CHANGE, (membre) => {
      if (vivant) setEtat({ membre: !!membre, pret: true });
    });
    return () => {
      vivant = false;
      sub.remove();
    };
  }, []);
  return etat;
}
