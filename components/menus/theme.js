// Jetons de style de l'onglet Menus : mêmes valeurs que THEME (components/commun/theme.js),
// en clair ou en sombre selon Profil > Apparence.
import { MARCHE, SERIF, TAILLES, ESPACE, RAYON, TYPO, OMBRE, ETATS } from '../ui/marche';
import { SOMBRE, surChangementTheme } from '../ui/apparence';

export { SERIF, TAILLES, ESPACE, RAYON, TYPO, OMBRE, ETATS };

const construireT = () => ({
  brand: MARCHE.terra,
  brandDark: MARCHE.terraDark,
  brandSoft: MARCHE.terraSoft,
  bg: MARCHE.bg,
  card: MARCHE.card,
  subtle: MARCHE.subtle,
  ink: MARCHE.ink,
  noir: MARCHE.noir, // fond des boutons et pastilles pleins
  muted: MARCHE.muted,
  faint: MARCHE.faint,
  border: MARCHE.border,
  borderInput: MARCHE.borderInput,
  danger: ETATS.erreur.texte, // #B91C1C : 6,5:1 sur blanc
  dangerSoft: ETATS.erreur.fond,
  success: ETATS.succes.texte,
  successSoft: ETATS.succes.fond,
  warn: ETATS.alerte.texte,
  warnSoft: ETATS.alerte.fond,
  accent: MARCHE.terra,
  accentSoft: MARCHE.terraSoft,
  info: ETATS.info.texte,
  infoSoft: ETATS.info.fond,
  // Cartes à contour fin, sans ombre.
  shadow: { shadowOpacity: 0, elevation: 0 },
  shadowSm: { shadowOpacity: 0, elevation: 0 },
});
export const T = construireT();

// Teinte du visuel d'une recette selon son type (repli quand il n'y a pas de photo).
const teinteCourses = () => (SOMBRE
  ? { plat: MARCHE.subtle, entree: MARCHE.subtle, dessert: MARCHE.subtle, 'petit-dejeuner': MARCHE.subtle }
  : { plat: '#E8F6EA', entree: '#EEF5E3', dessert: '#E5F2EC', 'petit-dejeuner': '#F2F6E1' });
export const COURSE_TINT = teinteCourses();

// Changement de mode : mêmes objets, nouvelles valeurs.
surChangementTheme(() => { Object.assign(T, construireT()); Object.assign(COURSE_TINT, teinteCourses()); });
