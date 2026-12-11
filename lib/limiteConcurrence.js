// Applique `tache` à chaque élément avec au plus `limite` appels en cours en
// même temps. Résultats dans l'ordre des éléments ; une tâche qui échoue donne
// null (jamais d'erreur levée vers l'appelant).
export async function avecConcurrence(elements, limite, tache) {
  const liste = Array.isArray(elements) ? elements : [];
  const n = Math.max(1, Math.floor(Number(limite)) || 1);
  const out = new Array(liste.length).fill(null);
  let suivant = 0;
  const ouvrier = async () => {
    while (suivant < liste.length) {
      const i = suivant++;
      try {
        out[i] = await tache(liste[i], i);
      } catch {
        out[i] = null;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, liste.length) }, ouvrier));
  return out;
}
