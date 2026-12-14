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

// Ligne courte des cartes boutique : « Ville, Pays » tirée de l'adresse
// (« 28 rue X, 69003 Lyon Lyon France » -> « Lyon, France »). La ville suit le
// code postal, le pays termine l'adresse ; un code pays (« FR ») est traduit
// dans la langue de l'app. Ville introuvable : l'adresse est rendue telle quelle.
const PAYS_EN_PLUSIEURS_MOTS = [
  'United Kingdom', 'United States', 'United Arab Emirates', 'Émirats arabes unis',
  'Arabie saoudite', 'Saudi Arabia', 'Pays-Bas', 'Costa Rica', 'Hong Kong', 'New Zealand', 'Nouvelle-Zélande',
];

function nomDuPays(pays, langue) {
  if (/^[A-Za-z]{2}$/.test(pays)) {
    try {
      const nom = new Intl.DisplayNames([langue || 'fr'], { type: 'region' }).of(pays.toUpperCase());
      if (nom) return nom;
    } catch { /* Intl.DisplayNames absent : code tel quel */ }
  }
  return pays;
}

export function villePays(adresse, langue) {
  const propre = sansMotRepete(adresse || '').trim();
  if (!propre) return propre;
  const m = propre.match(/(?:^|.*[\s,])\d{4,6}\s+(.+)$/);
  if (!m) return propre;
  const reste = m[1].replace(/\s+/g, ' ').trim();
  let ville = '';
  let pays = '';
  if (reste.includes(',')) {
    const parts = reste.split(',').map((x) => x.trim()).filter(Boolean);
    ville = parts[0] || '';
    pays = parts.length > 1 ? parts[parts.length - 1] : '';
  } else {
    const bas = reste.toLocaleLowerCase();
    const long = PAYS_EN_PLUSIEURS_MOTS.find((p) => bas.endsWith(' ' + p.toLocaleLowerCase()));
    if (long) {
      ville = reste.slice(0, reste.length - long.length).trim();
      pays = reste.slice(reste.length - long.length);
    } else {
      const mots = reste.split(' ');
      if (mots.length > 1) { pays = mots.pop(); ville = mots.join(' '); } else { ville = mots[0]; }
    }
  }
  if (!ville || /^\d+$/.test(ville)) return propre;
  pays = pays ? nomDuPays(pays, langue) : '';
  return pays && pays.toLocaleLowerCase() !== ville.toLocaleLowerCase() ? `${ville}, ${pays}` : ville;
}
