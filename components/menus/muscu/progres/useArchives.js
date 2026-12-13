// Séances rangées dans les archives annuelles du journal (au-delà des séances gardées au journal), relues à
// la demande pour l'historique du volet Progrès. Lecture seule : rien n'est jamais écrit ni effacé ici.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clesArchivePersonne, seancesArchivees } from '../../../../lib/menus/muscuStatsArchive';

/**
 * { disponible, chargement, seances, charger } : disponible = au moins une archive pour la personne ;
 * seances = null tant que pas chargées, sinon séances archivées absentes de `journal`, plus récente d'abord.
 */
export default function useArchives(personneId, journal) {
  const [cles, setCles] = useState([]);
  const [brutes, setBrutes] = useState(null);
  const [chargement, setChargement] = useState(false);
  const vivant = useRef(true);
  const nb = Array.isArray(journal) ? journal.length : 0;

  // Recherche des clés (sans lire leur contenu) ; refaite quand le journal grandit (archivage possible).
  useEffect(() => {
    vivant.current = true;
    AsyncStorage.getAllKeys()
      .then((k) => {
        if (vivant.current) setCles(clesArchivePersonne(k, personneId));
      })
      .catch(() => {});
    return () => {
      vivant.current = false;
    };
  }, [personneId, nb]);

  const charger = useCallback(async () => {
    if (chargement || !cles.length) return;
    setChargement(true);
    try {
      const paires = await AsyncStorage.multiGet(cles);
      if (vivant.current) setBrutes(paires.map((p) => p && p[1]).filter(Boolean));
    } catch {
      if (vivant.current) setBrutes([]);
    } finally {
      if (vivant.current) setChargement(false);
    }
  }, [chargement, cles]);

  const seances = useMemo(() => {
    if (!brutes) return null;
    const ids = new Set((Array.isArray(journal) ? journal : []).filter(Boolean).map((x) => x.id));
    return seancesArchivees(brutes, ids);
  }, [brutes, journal]);

  return { disponible: cles.length > 0, chargement, seances, charger };
}
