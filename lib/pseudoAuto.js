// Pseudo automatique à la création du compte, même règle que l'app client
// (AppUser src/utils/pseudoAuto.js) : prénom sans accent, sinon « pearl », puis
// 6 chiffres. Modifiable ensuite dans « Modifier le profil ».
export function pseudoAutomatique(prenom, hasard = Math.random) {
  const base = String(prenom || '')
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 20);
  return `${base || 'pearl'}${String(Math.floor(hasard() * 1000000)).padStart(6, '0')}`;
}
