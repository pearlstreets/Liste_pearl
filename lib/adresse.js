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

// Drapeau après le pays (cartes boutique, 16/12) : code à 2 lettres, ou nom du pays en français, anglais ou
// langue locale. Pays inconnu : pas de drapeau.
const CODES_PAYS = {
  france: 'FR', belgique: 'BE', belgium: 'BE', belgie: 'BE', suisse: 'CH', switzerland: 'CH', schweiz: 'CH',
  luxembourg: 'LU', monaco: 'MC', espagne: 'ES', spain: 'ES', espana: 'ES', italie: 'IT', italy: 'IT',
  italia: 'IT', allemagne: 'DE', germany: 'DE', deutschland: 'DE', portugal: 'PT', 'pays-bas': 'NL',
  netherlands: 'NL', nederland: 'NL', 'royaume-uni': 'GB', 'united kingdom': 'GB', uk: 'GB',
  'etats-unis': 'US', 'united states': 'US', usa: 'US', 'emirats arabes unis': 'AE',
  'united arab emirates': 'AE', uae: 'AE', canada: 'CA', maroc: 'MA', morocco: 'MA', japon: 'JP', japan: 'JP',
  chine: 'CN', china: 'CN', 'arabie saoudite': 'SA', 'saudi arabia': 'SA', suede: 'SE', sweden: 'SE',
  sverige: 'SE', thailande: 'TH', thailand: 'TH', philippines: 'PH', russie: 'RU', russia: 'RU',
  'hong kong': 'HK', 'costa rica': 'CR', 'nouvelle-zelande': 'NZ', 'new zealand': 'NZ', australie: 'AU',
  australia: 'AU', irlande: 'IE', ireland: 'IE', autriche: 'AT', austria: 'AT', grece: 'GR', greece: 'GR',
  tunisie: 'TN', tunisia: 'TN', algerie: 'DZ', algeria: 'DZ',
};

export function drapeauPays(pays) {
  const brut = String(pays || '').trim();
  let code = /^[A-Za-z]{2}$/.test(brut) ? brut.toUpperCase() : '';
  if (!code) {
    const cle = brut.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    code = CODES_PAYS[cle] || '';
  }
  if (!code) return '';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

// Même découpe, drapeau à part (la carte le garde visible quand la ville est coupée par « … »).
export function villePaysDrapeau(adresse, langue) {
  const texte = villePays(adresse, langue);
  const avec = villePays(adresse, langue, { drapeau: true });
  return { texte, drapeau: avec !== texte ? avec.slice(texte.length).trim() : '' };
}

export function villePays(adresse, langue, { drapeau = false } = {}) {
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
  const brut = pays;
  pays = pays ? nomDuPays(pays, langue) : '';
  if (!pays || pays.toLocaleLowerCase() === ville.toLocaleLowerCase()) return ville;
  const emoji = drapeau ? drapeauPays(brut) || drapeauPays(pays) : '';
  return emoji ? `${ville}, ${pays} ${emoji}` : `${ville}, ${pays}`;
}
