// Messages du serveur écrits en dur (français, parfois anglais) : traduits quand on les connaît, sinon gardés
// en français seulement ; dans une autre langue, le texte de repli déjà traduit est montré.
const CONNUS = {
  'Aucun utilisateur trouvé avec cet email ou pseudo.': 'erreursServeur.personneInconnue',
  'Demande déjà en attente.': 'erreursServeur.demandeEnAttente',
  'Code introuvable.': 'erreursServeur.codeInconnu',
  'Ce code a expiré.': 'erreursServeur.codeExpire',
  'Trop de tentatives. Réessayez dans quelques minutes.': 'erreursServeur.tropEssais',
};

/** Message à montrer pour une réponse d'échec du serveur. */
export function messageServeur(message, langue, t, repli) {
  const brut = String(message || '').trim();
  if (CONNUS[brut]) return t(CONNUS[brut]);
  const min = brut.match(/^Minimum (\d+) item\(s\) required\.$/);
  if (min) return t('erreursServeur.codeMinArticles', { n: min[1] });
  return brut && String(langue || '').toLowerCase().startsWith('fr') ? brut : repli;
}

/** Refus d'un code promo : montant minimum traduit (`fmtPrice` : prix dans la devise de l'app). */
export function messageRefusCode(reponse, langue, t, fmtPrice, repli) {
  const r = reponse || {};
  const montant = Number(r.data && r.data.min_amount);
  if (r.reason === 'promo_min_basket' && montant > 0)
    return t('erreursServeur.codeMinPanier', { montant: fmtPrice(montant) });
  return messageServeur(r.message, langue, t, repli);
}
