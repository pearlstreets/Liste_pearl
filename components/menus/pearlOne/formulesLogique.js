// Pop-up des formules Pearl One : mise en forme pure (prix, date, durée de garantie, avantages à citer).
// Aucun prix en dur : tout vient des formules du serveur.

/** « 4,99 € » dans la langue de l'app. */
export function formaterPrix(cents, langue) {
  const v = (Number(cents) || 0) / 100;
  try {
    return new Intl.NumberFormat(langue || 'fr', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
    }).format(v);
  } catch {
    return `${v.toFixed(2).replace('.', ',')}\u00A0€`;
  }
}

/** « 1 janvier 2027 » (heure de Paris, comme la fin du tarif de lancement). '' si la date est illisible. */
export function formaterDate(iso, langue) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  try {
    const f = new Intl.DateTimeFormat(langue || 'fr', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Europe/Paris',
    });
    const texte = f.format(d);
    // Français : « 1er janvier 2027 ».
    if (String(langue || 'fr').startsWith('fr')) {
      const jour = f.formatToParts(d).find((x) => x.type === 'day');
      if (jour && jour.value === '1') return texte.replace(/^1\b/, '1er');
    }
    return texte;
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Durée de garantie : { cle: 'dureeAns' | 'dureeMois', count } (36 mois = 3 ans). */
export function dureeGarantie(mois) {
  const n = Number(mois);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n % 12 === 0 ? { cle: 'dureeAns', count: n / 12 } : { cle: 'dureeMois', count: n };
}

/**
 * Avantages à citer sur une carte, dans l'ordre d'importance : [{ cle, params }].
 * Les clés sont celles de menus.formules.av.* ; les valeurs viennent du serveur.
 */
export function lignesAvantages(av, langue, max = Infinity) {
  const a = av && typeof av === 'object' ? av : {};
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const lignes = [];
  if (n(a.personnes) > 0) lignes.push({ cle: 'personnes', params: { n: n(a.personnes) } });
  if (n(a.ia_budget_eur) > 0) lignes.push({ cle: 'ia' });
  if (n(a.livraison_offerte_par_mois) > 0)
    lignes.push({ cle: 'livraison', params: { n: n(a.livraison_offerte_par_mois) } });
  if (n(a.xp_multiplicateur) > 1)
    lignes.push({
      cle: 'xp',
      params: {
        n: new Intl.NumberFormat(langue || 'fr', { maximumFractionDigits: 2 }).format(
          n(a.xp_multiplicateur)
        ),
      },
    });
  if (n(a.avant_premiere_heures) > 0)
    lignes.push({ cle: 'avantPremiereH', params: { n: n(a.avant_premiere_heures) } });
  else if (n(a.avant_premiere_heures) < 0) lignes.push({ cle: 'avantPremiere' });
  if (n(a.sejour_quota) > 0)
    lignes.push({
      cle: a.sejour_periode === 'jour' ? 'sejourJour' : 'sejourMois',
      params: { n: n(a.sejour_quota) },
    });
  if (a.sante) lignes.push({ cle: 'sante' });
  if (a.reduction_boutique) lignes.push({ cle: 'reduction' });
  if (a.rencontres) lignes.push({ cle: 'rencontres' });
  return lignes.slice(0, max);
}

// Famille d'un avantage : deux lignes de la même famille se comparent (Pearl Séjour par jour ou par mois).
const famille = (cle) => (cle === 'sejourJour' || cle === 'sejourMois' ? 'sejour' : cle === 'avantPremiereH' ? 'avantPremiere' : cle);

/**
 * Ce qu'une formule apporte de plus que la précédente (formules triées du moins cher au plus cher) :
 * { base: nom de la formule précédente ou null, lignes: [{ cle, params }] }. Une ligne est gardée si sa
 * famille est absente de la formule précédente ou si sa valeur change. Sans différence trouvée, toutes
 * les lignes sont rendues (rien n'est caché).
 */
export function lignesEnPlus(formules, code, langue) {
  const l = (Array.isArray(formules) ? formules : [])
    .filter((f) => f && f.code)
    .slice()
    .sort((a, b) => (Number(a.prix) || 0) - (Number(b.prix) || 0));
  const i = l.findIndex((f) => f.code === code);
  if (i < 0) return { base: null, lignes: [] };
  const toutes = lignesAvantages(l[i].avantages, langue);
  if (i === 0) return { base: null, lignes: toutes };
  const avant = lignesAvantages(l[i - 1].avantages, langue);
  const cleAvant = new Map(avant.map((x) => [famille(x.cle), JSON.stringify([x.cle, x.params || null])]));
  const plus = toutes.filter((x) => cleAvant.get(famille(x.cle)) !== JSON.stringify([x.cle, x.params || null]));
  return plus.length ? { base: l[i - 1].nom || null, lignes: plus } : { base: null, lignes: toutes };
}

const ORDRE_FAMILLES = ['personnes', 'ia', 'xp', 'livraison', 'avantPremiere', 'sejour', 'reduction', 'sante', 'rencontres'];

/**
 * Tableau « Comparer » : une colonne par formule (du moins cher au plus cher), une ligne par avantage.
 * Cellule : { oui: true } (coche), { val: { cle, params } } (valeur à afficher) ou null (tiret).
 */
export function tableauComparaison(formules, langue) {
  const cols = (Array.isArray(formules) ? formules : [])
    .filter((f) => f && f.code)
    .slice()
    .sort((a, b) => (Number(a.prix) || 0) - (Number(b.prix) || 0));
  const parCol = cols.map((f) => new Map(lignesAvantages(f.avantages, langue).map((l) => [famille(l.cle), l])));
  const lignes = ORDRE_FAMILLES.filter((fam) => parCol.some((m) => m.has(fam))).map((fam) => ({
    famille: fam,
    cellules: parCol.map((m) => {
      const l = m.get(fam);
      if (!l) return null;
      return l.params && l.params.n != null ? { val: { cle: l.cle, params: l.params } } : { oui: true };
    }),
  }));
  return { colonnes: cols, lignes };
}

/** Code de la formule mise en avant : « plus », sinon celle du milieu. */
export function formuleRecommandee(formules) {
  const l = Array.isArray(formules) ? formules : [];
  if (!l.length) return null;
  const plus = l.find((f) => f.code === 'plus');
  return (plus || l[Math.floor((l.length - 1) / 2)]).code;
}

/** Prix le plus bas des formules (centimes), null sans formule. */
export function prixDepart(formules) {
  const prix = (Array.isArray(formules) ? formules : [])
    .map((f) => f && f.prix)
    .filter((p) => typeof p === 'number' && p > 0);
  return prix.length ? Math.min(...prix) : null;
}
