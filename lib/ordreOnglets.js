// Ordre des onglets d'une barre, changé au doigt (Semaine / Recettes, volets de Muscu) : calculs purs.
// Les positions sont celles mesurées à l'écran : la règle vaut aussi de droite à gauche (arabe).

/** Ordre mémorisé, s'il contient exactement les onglets attendus ; sinon l'ordre d'origine. */
export function ordreValable(brut, onglets) {
  let lu = null;
  try {
    lu = JSON.parse(brut);
  } catch {}
  const bon =
    Array.isArray(lu) && lu.length === onglets.length && onglets.every((x) => lu.includes(x));
  return bon ? lu : onglets;
}

/**
 * Onglet `tenu` déplacé de `dx` : { dx (sans sortir de la barre), fin (décalage une fois déposé),
 * decalages { onglet: décalage des autres }, ordre (nouvel ordre, ou l'ordre reçu si rien ne change) }.
 * Un onglet cède sa place quand celui qu'on tient dépasse sa moitié. `places` = { onglet: { x, width } }.
 */
export function deplacer(ordre, places, tenu, dx) {
  const rien = { dx: 0, fin: 0, decalages: {}, ordre };
  if (!ordre.includes(tenu) || ordre.some((x) => !places[x])) return rien;
  const rang = [...ordre].sort((a, b) => places[a].x - places[b].x);
  const i = rang.indexOf(tenu);
  const sens = dx < 0 ? -1 : 1;
  const largeur = places[tenu].width;
  const decalages = {};
  let j = i;
  let passe = 0; // largeur des onglets rencontrés jusqu'ici
  let fin = 0;
  for (let n = i + sens; n >= 0 && n < rang.length; n += sens) {
    const w = places[rang[n]].width;
    if (Math.abs(dx) > passe + w / 2) {
      j = n;
      fin = sens * (passe + w);
      decalages[rang[n]] = -sens * largeur;
    }
    passe += w;
  }
  const borne = sens * Math.min(Math.abs(dx), passe) || 0;
  if (j === i) return { ...rien, dx: borne };
  const suivant = rang.filter((x) => x !== tenu);
  suivant.splice(j, 0, tenu);
  const inverse = places[ordre[0]].x > places[ordre[ordre.length - 1]].x;
  return { dx: borne, fin, decalages, ordre: inverse ? suivant.reverse() : suivant };
}
