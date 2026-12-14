// Accueil Menus : données de l'élan lues dans le suivi (MENUS_SUIVI, mêmes coches « Mangé » que les cartes repas
// et l'écran Aujourd'hui) et les coûts de Ma semaine. Économies cumulées gardées par semaine (menus_elan_economies).
import { useEffect, useMemo, useState } from 'react';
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
  semainesDAffilee,
  totalEconomies,
  totalFaitsMaison,
} from '../../../lib/menus/menusElan';

export const CLE_ECONOMIES = 'menus_elan_economies';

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

  const base = useMemo(() => {
    const { faits, prevus } = faitsSurPrevus(plan, suivi);
    const semaines = semainesDAffilee(suivi, today);
    const total = totalFaitsMaison(suivi);
    return {
      faits,
      prevus,
      semaines,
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
    };
  }, [base, economie, today, suivi]);
}
