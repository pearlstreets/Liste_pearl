// Style Pearl List (piste A choisie par le user le 23/11/2026, reprend les
// couleurs de l'icône) : fond blanc cassé, encre anthracite, vert de l'icône
// pour les accents (texte vert un peu plus foncé pour rester lisible), jaune en
// touche rare. Les boutons pleins restent NOIRS ou BLANCS (règle du user).
// Les clés gardent leurs anciens noms (terra...) pour ne rien casser ailleurs.
// Les vraies photos ne sont jamais remplacées.
import { Platform } from 'react-native';

export const MARCHE = {
  bg: '#F6FAF5',
  card: '#FFFFFF',
  subtle: '#F1F4F0',
  ink: '#1F2421',
  muted: '#4A524C',
  faint: '#6B736D', // 4,9:1 sur blanc (AA) ; l'ancien #8A928C n'atteignait que 3,2:1
  border: '#E3E7E2',
  borderInput: '#D5DBD4',
  terra: '#4AA552', // vert lisible (texte, prix, onglet actif),
  terraDark: '#237A2E',
  terraSoft: '#E8F6EA',
  noir: '#1C1917',
  blanc: '#FFFFFF',
  vert: '#4AA552', // vert exact de l'icône (pastilles, puces)
  jaune: '#FFC21F', // touche rare
  nuit: '#3B2418', // fond du mode cuisine
};

// Titres à empattements sans police à télécharger (OTA possible).
export const SERIF = Platform.select
  ? Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' })
  : 'Georgia';

// Mesures communes : mêmes hauteurs de boutons partout.
export const TAILLES = {
  bouton: 50,        // bouton principal (pleine largeur ou paire en bas d'écran)
  boutonPetit: 40,   // bouton secondaire en ligne, pastille d'action
  icone: 40,         // bouton rond d'icône (retour, partage, fermer)
  champ: 48,         // champ de saisie et barre de recherche
  rayonCarte: 16,
  rayonBouton: 25,   // bouton en pilule
  marge: 18,         // marge latérale des écrans
};

// Échelle d'espacements (multiples de 4) : jamais de valeur hors échelle dans les composants communs.
export const ESPACE = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 };

// Rayons : champ/carte, carte large, pilule.
export const RAYON = { petit: 10, carte: 16, grand: 22, pilule: 999 };

// Typographie : tailles et graisses uniques (corps 15, détail 13, titre de section 20 en serif, titre d'écran 26).
export const TYPO = {
  titreEcran: { fontFamily: SERIF, fontSize: 26, fontWeight: '400', letterSpacing: -0.3 },
  titreSection: { fontFamily: SERIF, fontSize: 20, fontWeight: '600' },
  corps: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  corpsGras: { fontSize: 15, fontWeight: '600' },
  detail: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  bouton: { fontSize: 16, fontWeight: '600' },
};

// Ombres : une seule, très légère, réservée aux éléments flottants (barre d'action, toast). Les cartes restent à contour fin.
export const OMBRE = {
  aucune: { shadowOpacity: 0, elevation: 0 },
  flottante: { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
};

// États (texte AA sur leur fond doux) : succès, alerte, erreur, information.
export const ETATS = {
  succes: { texte: '#1B6B27', fond: '#E8F6EA' },
  alerte: { texte: '#8A5300', fond: '#FFF1D0' },
  erreur: { texte: '#B91C1C', fond: '#FEE2E2' },
  info: { texte: '#1D4ED8', fond: '#DBEAFE' },
};
