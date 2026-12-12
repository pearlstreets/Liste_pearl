// Décision pure du geste « toucher le haut ou glisser vers le bas pour fermer » (sans React Native : testable seule).
const SEUIL = 80; // px glissés vers le bas pour fermer
const VITESSE = 0.8; // ou un geste rapide vers le bas
const TOUCHE = 6; // en dessous : c'est un simple toucher

/** Décision pure (testée) : que faire au relâcher ? 'fermer' | 'toucher' | 'revenir'. */
export function decisionRelacher(dx, dy, vy) {
  const x = Number(dx) || 0;
  const y = Number(dy) || 0;
  const v = Number(vy) || 0;
  if (Math.abs(x) < TOUCHE && Math.abs(y) < TOUCHE) return 'toucher';
  if (y > SEUIL || (y > TOUCHE && v > VITESSE)) return 'fermer';
  return 'revenir';
}
