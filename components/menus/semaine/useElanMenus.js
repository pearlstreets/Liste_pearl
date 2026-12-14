// Accueil Menus : données de l'élan lues dans le suivi (MENUS_SUIVI, mêmes coches « Mangé » que les cartes repas
// et l'écran Aujourd'hui) et les coûts de Ma semaine. Économies cumulées gardées par semaine (menus_elan_economies).
import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { dateDe, ecouterSuivi, lireSuivi, suiviEnMemoire } from '../../../lib/menus/suivi';
import {
  cumulerEconomies,
  economieRealisee,
  etatsSemaine,
  faitsSurPrevus,
  faitsDuJour,
  lundiDe,
  medaillesMenus,
  medaillesObtenuesMenus,
  messageMenus,
  recordSemaines,
  semainesDAffilee,
  totalEconomies,
  totalFaitsMaison,
} from '../../../lib/menus/menusElan';
import { absenceMenus } from '../../../lib/menus/reprise';

export const CLE_ECONOMIES = 'menus_elan_economies';
/** Carte « Bon retour » des Menus fermée : date du dernier repas coché de l'absence vue. */
export const CLE_REPRISE_VUE = 'menus_reprise_vue';

/** Repas faits maison de la semaine en cours (lundi à aujourd'hui) dans le suivi. */
function faitsCetteSemaine(suivi, today) {
  const lundi = lundiDe(today);
  const jours = (suivi && suivi.jours) || {};
  if (!lundi) return 0;
  let n = 0;
  for (const date of Object.keys(jours)) if (date >= lundi && date <= today) n += faitsDuJour(suivi, date);
  return n;
}

export default function useElanMenus({ plan, costs }) {
  const [suivi, setSuivi] = useState(() => suiviEnMemoire());
  useEffect(() => {
    let vivant = true;
    const off = ecouterSuivi((s) => {
      if (vivant) setSuivi(s);
    });
    lireSuivi()
      .then((s) => {
        if (vivant && s) setSuivi(s);
      })
      .catch(() => {});
    return () => {
      vivant = false;
      off();
    };
  }, []);

  const today = dateDe();
  const [economies, setEconomies] = useState(null);
  useEffect(() => {
    let vivant = true;
    AsyncStorage.getItem(CLE_ECONOMIES)
      .then((raw) => {
        if (!vivant) return;
        try {
          const v = raw ? JSON.parse(raw) : {};
          setEconomies(v && typeof v === 'object' && !Array.isArray(v) ? v : {});
        } catch {
          setEconomies({});
        }
      })
      .catch(() => vivant && setEconomies({}));
    return () => {
      vivant = false;
    };
  }, []);

  // Reprise après une absence : carte montrée tant que cette absence n'a pas été vue (ou reprise).
  const [repriseVue, setRepriseVue] = useState(undefined);
  useEffect(() => {
    let vivant = true;
    AsyncStorage.getItem(CLE_REPRISE_VUE)
      .then((v) => vivant && setRepriseVue(typeof v === 'string' ? v : null))
      .catch(() => vivant && setRepriseVue(null));
    return () => {
      vivant = false;
    };
  }, []);
  const absence = useMemo(() => (suivi ? absenceMenus(suivi, today) : null), [suivi, today]);
  const reprise =
    absence && repriseVue !== undefined && repriseVue !== absence.depuis && !(plan && plan.repriseDu === today)
      ? absence
      : null;
  // Montrée une seule fois : notée vue dès l'affichage (elle reste à l'écran jusqu'au prochain retour sur Ma
  // semaine), fermée tout de suite après « Reprendre à partir d'aujourd'hui ».
  const depuisMontre = reprise ? reprise.depuis : null;
  useEffect(() => {
    if (depuisMontre) AsyncStorage.setItem(CLE_REPRISE_VUE, depuisMontre).catch(() => {});
  }, [depuisMontre]);
  const masquerReprise = useCallback(() => {
    if (!absence) return;
    setRepriseVue(absence.depuis);
    AsyncStorage.setItem(CLE_REPRISE_VUE, absence.depuis).catch(() => {});
  }, [absence]);

  const base = useMemo(() => {
    const { faits, prevus } = faitsSurPrevus(plan, suivi);
    const semaines = semainesDAffilee(suivi, today);
    const record = recordSemaines(suivi, today);
    const total = totalFaitsMaison(suivi);
    return {
      faits,
      prevus,
      semaines,
      record,
      total,
      faitsSemaine: faitsCetteSemaine(suivi, today),
      etats: etatsSemaine(plan, suivi, today),
      ecoSemaine: economieRealisee(plan, suivi, costs || {}),
    };
  }, [plan, suivi, costs, today]);

  // Économie de la semaine du plan mémorisée (remplacée à chaque calcul) : total pour la médaille des 100 €.
  const lundiPlan = plan && plan.weekStart ? lundiDe(plan.weekStart) : null;
  const carte = useMemo(
    () => (economies && lundiPlan ? cumulerEconomies(economies, lundiPlan, base.ecoSemaine) : economies),
    [economies, lundiPlan, base.ecoSemaine]
  );
  useEffect(() => {
    if (!economies || !carte || carte === economies) return;
    setEconomies(carte);
    AsyncStorage.setItem(CLE_ECONOMIES, JSON.stringify(carte)).catch(() => {});
  }, [carte, economies]);

  const economie = totalEconomies(carte);
  return useMemo(() => {
    const stats = { total: base.total, semaines: base.semaines, economie };
    return {
      ...base,
      today,
      lundi: lundiDe(today),
      economie,
      medailles: medaillesMenus(stats),
      obtenues: medaillesObtenuesMenus(stats),
      message: messageMenus(base),
      suivi,
      pret: suivi !== null,
      reprise,
      masquerReprise,
    };
  }, [base, economie, today, suivi, reprise, masquerReprise]);
}
