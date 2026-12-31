// Dernier résultat d'un calcul lourd, gardé au niveau du module : un écran démonté puis rouvert avec les mêmes
// entrées le retrouve tout de suite. Une seule entrée par calcul, comparée comme les dépendances d'un useMemo.

/**
 * garder(entrees, calcul) : résultat gardé si toutes les entrées sont identiques, sinon calcul(nePasGarder).
 * Un calcul qui appelle nePasGarder (repli, données pas prêtes) n'est pas retenu : il sera refait.
 */
export default function dernierCalcul() {
  let garde = null;
  return (entrees, calcul) => {
    if (
      garde &&
      garde.entrees.length === entrees.length &&
      entrees.every((x, i) => Object.is(x, garde.entrees[i]))
    )
      return garde.valeur;
    let retenir = true;
    const valeur = calcul(() => {
      retenir = false;
    });
    if (retenir) garde = { entrees, valeur };
    return valeur;
  };
}
