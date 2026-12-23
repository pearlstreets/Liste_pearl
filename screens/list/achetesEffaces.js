// « Vider les achetés » avec « Annuler » : les achats effacés ne sont notés (`noter(listId, articles)`, noterAchetes de
// lib/menus/listBridge.js) qu'une fois l'annulation passée. Annulé : rien n'a été noté, tout est comme avant.
export function creerAchetesEffaces(noter) {
  let attente = null;
  const confirmer = () => {
    const a = attente;
    attente = null;
    if (a) Promise.resolve(noter(a.listId, a.articles)).catch(() => {});
  };
  return {
    /** Nouvelle suppression : la précédente ne peut plus être annulée, elle est notée. */
    effacer(listId, articles) {
      confirmer();
      attente = { listId, articles };
    },
    annuler() {
      attente = null;
    },
    confirmer,
  };
}

/** Annulation en cours, fermée (null) si elle porte sur des achats venus des menus, désormais notés. */
export const sansAchetes = (a) =>
  a && a.retires && a.retires.some((r) => r.item.crossed && r.item.menusKey) ? null : a;
