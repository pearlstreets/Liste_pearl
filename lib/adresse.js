// Adresse affichee : le serveur repete parfois la ville
// (« 69003 Lyon Lyon France », « Le Perreux-sur-Marne Le Perreux-sur-Marne »).
// Retire une suite de 1 a 4 mots identique a celle qui la precede (casse et
// ponctuation ignorees). Les suites de chiffres seuls (numeros, codes
// postaux) ne sont jamais retirees.
const MAX_MOTS = 4;

export function sansMotRepete(adresse) {
  if (!adresse || typeof adresse !== 'string') return adresse || '';
  const cle = (m) => m.replace(/[,;.]+$/g, '').toLocaleLowerCase();
  const sortie = [];
  adresse.split(/\s+/).filter(Boolean).forEach((mot) => {
    sortie.push(mot);
    for (let n = Math.min(MAX_MOTS, Math.floor(sortie.length / 2)); n >= 1; n--) {
      const fin = sortie.slice(-n);
      const avant = sortie.slice(-2 * n, -n);
      // Le bloc precedent peut porter une virgule (« Lyon, Lyon ») : cle() l'ignore.
      const identiques = fin.every((m, i) => cle(m) === cle(avant[i]));
      if (!identiques || fin.every((m) => /^\d+$/.test(cle(m)))) continue;
      // Garde la ponctuation du dernier (« Lyon Lyon, France » -> « Lyon, France »).
      const ponct = (fin[n - 1].match(/[,;.]+$/) || [''])[0];
      sortie.splice(sortie.length - 2 * n, 2 * n, ...avant.slice(0, n - 1),
        avant[n - 1].replace(/[,;.]+$/g, '') + ponct);
      break;
    }
  });
  return sortie.join(' ');
}
