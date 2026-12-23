// Hauteur de la photo des diapos d'accueil de Menus (partagée avec leur écran gris de chargement).
// La photo laisse toujours la place du titre et du texte (deux lignes chacun) au-dessus des boutons.
export function hauteurPhotoDiapo({ width, height, fontScale = 1, zoneH = 0 }) {
  const voulue = Math.min(height * 0.5, width * 1.1);
  if (!zoneH) return Math.round(voulue);
  const placeTexte = 60 + 112 * fontScale;
  return Math.round(Math.max(120, Math.min(voulue, zoneH - placeTexte)));
}
