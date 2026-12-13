// Séances rangées dans les archives annuelles du journal (au-delà des séances gardées au journal), relues à
// la demande pour l'historique du volet Progrès, une année à la fois (de la plus récente à la plus ancienne).
// Lecture seule par lib/menus/storage.js : rien n'est jamais écrit ni effacé ici. Rien n'est lu tant que
// l'historique ne le demande pas (l'ouverture de Progrès reste rapide).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { anneesArchiveMuscu, loadMuscuArchive } from '../../../../lib/menus/storage';

/**
 * { disponible, chargement, seances, charger } : disponible = encore au moins une année d'archive à lire ;
 * seances = null tant que rien n'est chargé, sinon séances archivées lues absentes de `journal`, plus récente
 * d'abord. charger() lit l'année suivante.
 */
export default function useArchives(personneId, journal) {
  const [annees, setAnnees] = useState([]);
  const [lues, setLues] = useState([]); // années déjà lues, dans l'ordre
  const [brutes, setBrutes] = useState(null); // séances lues (toutes années), avant retrait du journal
  const [chargement, setChargement] = useState(false);
  const vivant = useRef(true);
  const luesRef = useRef(lues);
  luesRef.current = lues;
  const nb = Array.isArray(journal) ? journal.length : 0;

  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
    };
  }, []);

  // Années disponibles (noms des clés seulement) ; relues quand le journal change (archivage possible). Les
  // années déjà affichées sont relues aussi (séances tout juste archivées), sans rien perdre de l'affichage.
  // Autre personne : on repart de zéro.
  const pidLu = useRef(personneId);
  useEffect(() => {
    let actif = true;
    let deja0 = luesRef.current;
    if (pidLu.current !== personneId) {
      pidLu.current = personneId;
      luesRef.current = [];
      deja0 = [];
      setLues([]);
      setBrutes(null);
    }
    (async () => {
      const a = await anneesArchiveMuscu(personneId);
      if (!actif || !vivant.current) return;
      setAnnees(a);
      const deja = deja0.filter((x) => a.includes(x));
      if (!deja.length) return;
      const s = await loadMuscuArchive(personneId, deja);
      if (actif && vivant.current) setBrutes(s);
    })();
    return () => {
      actif = false;
    };
  }, [personneId, nb]);

  const reste = useMemo(() => annees.filter((a) => !lues.includes(a)), [annees, lues]);

  const charger = useCallback(async () => {
    if (chargement || !reste.length) return;
    const annee = reste[0];
    setChargement(true);
    try {
      const s = await loadMuscuArchive(personneId, annee);
      if (!vivant.current) return;
      setBrutes((cur) => {
        const vus = new Set((cur || []).map((x) => x.id));
        return [...(cur || []), ...s.filter((x) => !vus.has(x.id))].sort(
          (a, b) => b.startedAt - a.startedAt
        );
      });
      setLues((cur) => (cur.includes(annee) ? cur : [...cur, annee]));
    } finally {
      if (vivant.current) setChargement(false);
    }
  }, [chargement, reste, personneId]);

  const seances = useMemo(() => {
    if (!brutes) return null;
    const ids = new Set((Array.isArray(journal) ? journal : []).filter(Boolean).map((x) => x.id));
    return brutes.filter((x) => !ids.has(x.id));
  }, [brutes, journal]);

  return { disponible: reste.length > 0, chargement, seances, charger };
}
