// Note privée d'une recette : note connue (moteur de goûts ou dernière note donnée ici), invitation
// « Vous avez aimé ? » à proposer (cuisinée il y a moins de 7 jours, pas encore notée ni écartée).
import { useCallback, useEffect, useState } from 'react';
import { noterRecette, lireGouts } from './api';
import { lireVuesNote, marquerNoteVue } from './stockage';
import { doitDemanderNote, noteDepuisGouts } from './logique';

export default function useNotePrivee(id, cuit) {
  const [note, setNote] = useState(null);
  const [demander, setDemander] = useState(false);
  const last = cuit && Number(cuit.last) ? Number(cuit.last) : 0;
  useEffect(() => {
    let vivant = true;
    setNote(null);
    setDemander(false);
    if (!id) return undefined;
    (async () => {
      try {
        const [vues, gouts] = await Promise.all([lireVuesNote(), lireGouts()]);
        if (!vivant) return;
        const n = noteDepuisGouts(gouts, id) || (vues[id] && vues[id].note) || null;
        setNote(n);
        setDemander(doitDemanderNote(id, last ? { last } : null, vues, Date.now()));
      } catch {}
    })();
    return () => {
      vivant = false;
    };
  }, [id, last]);

  const noter = useCallback(
    (n, personId) => {
      if (!id) return;
      // note du foyer affichée ; une note pour une personne ne change pas celle du foyer
      if (!personId) setNote(n);
      setDemander(false);
      noterRecette(id, n, personId || undefined).catch(() => {});
      marquerNoteVue(id, personId ? undefined : n).catch(() => {});
    },
    [id]
  );
  const ecarter = useCallback(() => {
    setDemander(false);
    if (id) marquerNoteVue(id).catch(() => {});
  }, [id]);

  return { note, demander, noter, ecarter };
}
