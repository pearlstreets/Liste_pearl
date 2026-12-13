// Annulation d'une commande rapide (« séance de 45 min »…) gardée pendant que la feuille « Demander » est
// ouverte, puis offerte au bandeau de l'écran Muscu à la fermeture : ses 8 s ne courent qu'une fois la
// feuille fermée (le bandeau serait sinon caché derrière elle). Seule la dernière commande appliquée et
// pas encore annulée est offerte (une seule annulation possible à la fois).

export function creerAnnulationFermeture() {
  let derniere = null; // { cle, run, params }
  return {
    /** Commande appliquée : son annulation remplace la précédente. */
    garder(cle, run, params) {
      if (typeof run === 'function') derniere = { cle, run, params: params || {} };
    },
    /** Commande annulée depuis la feuille : plus rien à offrir pour elle. */
    oublier(run) {
      if (derniere && derniere.run === run) derniere = null;
    },
    /** Fermeture : offre l'annulation gardée (une seule fois). Rend true si elle a été offerte. */
    offrir(offerUndo) {
      const d = derniere;
      derniere = null;
      if (!d || typeof offerUndo !== 'function') return false;
      try {
        offerUndo(d.cle, d.run, d.params);
        return true;
      } catch {
        return false;
      }
    },
  };
}
