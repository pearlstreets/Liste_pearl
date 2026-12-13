// Calcul pur (sans React Native) de la place de la poignée en haut d'une page plein écran.
// La page ne devient jamais plus courte qu'avant : la poignée reprend la marge haute de
// l'en-tête, et ne passe jamais sous la barre d'état ou l'encoche.
const BARRE = 5; // hauteur de la barre de la poignée
const DESSOUS = 6; // espace sous la barre

export function calculerPoigneePage(hautZoneSure, margeEntete, sousZoneSure) {
  const marge = Math.max(0, Number(margeEntete) || 0);
  const top = Math.max(0, Number(hautZoneSure) || 0);
  // Page déjà sous la zone sûre : barre juste sous la barre d'état.
  // Sinon : barre juste au-dessous de l'encoche (au moins 16 du bord).
  const dessus = sousZoneSure ? 4 : Math.max(top - 4, 16);
  const hauteur = dessus + BARRE + DESSOUS;
  return {
    zoneStyle: { minHeight: 0, paddingTop: dessus, paddingBottom: DESSOUS },
    paddingTopEntete: Math.max(sousZoneSure ? 0 : 4, marge - hauteur),
  };
}
