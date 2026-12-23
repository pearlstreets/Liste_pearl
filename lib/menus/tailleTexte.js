// Taille de police pour qu'un texte court tienne sur une ligne. Remplace le rétrécissement automatique d'iOS, qui
// rend parfois le texte minuscule quand il est mesuré pendant l'ouverture d'une fenêtre.
const SANS_LARGEUR = /\p{M}/u;
const PLEINE_LARGEUR = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/;

/** Largeur approchée d'un texte, en nombre de « cadratins » (1 = la taille de police). */
export function largeurEm(texte) {
  let em = 0;
  for (const c of String(texte ?? '')) {
    if (SANS_LARGEUR.test(c)) continue;
    if (PLEINE_LARGEUR.test(c)) em += 1;
    else if (/[\s.,:;'’·]/.test(c)) em += 0.3;
    else em += 0.6;
  }
  return em;
}

/** Taille entre `base * mini` et `base` pour tenir dans `largeur` points. */
export function tailleQuiTient(texte, largeur, base, mini = 0.65) {
  const em = largeurEm(texte);
  if (!em) return base;
  return Math.round(Math.max(base * mini, Math.min(base, largeur / em)) * 10) / 10;
}
