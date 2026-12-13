import { initialWindowMetrics } from "react-native-safe-area-context";
import { MARCHE, ETATS } from "../ui/marche";
import { surChangementTheme } from "../ui/apparence";

export let BRAND = MARCHE.ink; // encre (noire en clair, blanche en sombre)

// Design system tokens — "modern delivery marketplace" look.
// Barre de gestes / navigation Android : marge sous la derniere carte des pages.
export const INSET_BAS = (initialWindowMetrics && initialWindowMetrics.insets && initialWindowMetrics.insets.bottom) || 0;
// Barre d'état / encoche / Dynamic Island : repli quand la page ne lit pas useSafeAreaInsets().
export const INSET_HAUT = (initialWindowMetrics && initialWindowMetrics.insets && initialWindowMetrics.insets.top) || 0;

const construireTheme = () => ({
  brand: MARCHE.ink, brandDark: MARCHE.ink, brandSoft: MARCHE.subtle,
  bg: MARCHE.bg, card: MARCHE.card, subtle: MARCHE.subtle,
  ink: MARCHE.ink, muted: MARCHE.muted, faint: MARCHE.faint,
  border: MARCHE.border, borderInput: MARCHE.borderInput, danger: ETATS.erreur.texte, dangerSoft: ETATS.erreur.fond,
  success: ETATS.succes.texte, successSoft: ETATS.succes.fond, warn: ETATS.alerte.texte, warnSoft: ETATS.alerte.fond,
  accent: MARCHE.terra, accentSoft: MARCHE.terraSoft, info: ETATS.info.texte, infoSoft: ETATS.info.fond,
  terra: MARCHE.terra, terraDark: MARCHE.terraDark, terraSoft: MARCHE.terraSoft,
  // Cartes à contour fin, sans ombre.
  // Ombre très douce des boutons blancs, pour qu'ils ressortent sur le fond crème.
  shadow: { shadowColor: '#000', shadowOpacity: 0, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 0 },
  shadowSm: { shadowOpacity: 0, elevation: 0 },
});
// Objet unique mis à jour sur place au changement de mode.
export const THEME = construireTheme();
surChangementTheme(() => { Object.assign(THEME, construireTheme()); BRAND = MARCHE.ink; });
