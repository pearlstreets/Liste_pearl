// Remplaçant TEMPORAIRE du moteur de goûts (lib/menus/gouts.js, écrit à part) : mêmes noms exportés,
// valeurs neutres, rien n'est écrit. components/menus/gouts/api.js prend le vrai moteur dès qu'il existe.

export async function noterRecette() {
  return false;
}
export async function refuserRecette() {
  return false;
}
export async function preferenceIngredient() {
  return false;
}
export async function lireGouts() {
  return {};
}
export async function effacerRefus() {
  return false;
}
export async function listeRefusDefinitifs() {
  return [];
}
export function raisonsRepas() {
  return [];
}
export function duelSuivant() {
  return null;
}
export async function enregistrerDuel() {
  return false;
}
