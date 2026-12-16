// Style Pearl List repris de la maquette validée le 12/12/2026
// (docs/maquette-style-sombre) : mêmes formes, arrondis et typographie en clair
// et en sombre. Clair par défaut, sombre au choix (Profil > Apparence, voir
// apparence.js). Les boutons principaux sont en vert fluo avec un texte foncé
// (exception validée par le user à sa règle « boutons blancs ou noirs »).
// Sur fond clair, le vert fluo ne sert jamais de couleur de texte : les liens,
// prix et onglet actif passent en vert olive lisible (terra).
// Les clés gardent leurs anciens noms (terra, noir, blanc...) pour ne rien casser.
// Les vraies photos ne sont jamais remplacées.
import { Platform } from 'react-native';
import { SOMBRE, surChangementTheme } from './apparence';

const COMMUN = {
  noir: '#D7F25C', // fond des boutons et pastilles pleins : vert fluo
  blanc: '#14160A', // texte et icône posés sur le vert fluo
  accent: '#D7F25C',
  surAccent: '#14160A',
  jaune: '#FFC21F', // touche rare
};

const PALETTE_SOMBRE = {
  ...COMMUN,
  bg: '#0E0F11',
  card: '#1A1C1F',
  second: '#24262A', // bouton secondaire (anciens boutons blancs)
  subtle: '#24262A', // séparateur et fond secondaire (vignettes, pastilles de quantité)
  ink: '#FFFFFF',
  muted: '#8B9097',
  faint: '#6E737A', // texte désactivé
  border: '#2A2D31', // contour de carte 1 px
  borderInput: '#2A2D31',
  terra: '#D7F25C', // accent en texte (liens, prix, onglet actif)
  terraDark: '#D7F25C',
  terraSoft: '#1A2214', // fond d'un élément réussi ou actif
  vert: '#D7F25C',
  nuit: '#0E0F11', // fond du mode cuisine
  reussiFond: '#1A2214',
  reussiContour: '#55702A',
  anneau: '#2F3237', // piste d'anneau de progression
  caseVide: '#5A5F67', // contour d'une case à cocher vide
  ongletsFond: 'rgba(20,21,24,0.94)',
  ongletsContour: '#23252A',
  danger: '#EF4444',
  voile: 'transparent', // fond derrière une fenêtre : AUCUN voile, jamais (demande du 16/12)
};

const PALETTE_CLAIRE = {
  ...COMMUN,
  bg: '#FFFFFF', // fond blanc par défaut
  card: '#FFFFFF',
  second: '#FFFFFF',
  subtle: '#EEF0EC',
  ink: '#14160A',
  muted: '#5C626A', // 6:1 sur blanc
  faint: '#80868E',
  border: '#E3E6E1',
  borderInput: '#D3D7D1',
  terra: '#4F6B00', // vert olive : 6,4:1 sur blanc
  terraDark: '#4F6B00',
  terraSoft: '#F1F8D9',
  vert: '#7FA300',
  nuit: '#14160A',
  reussiFond: '#F1F8D9',
  reussiContour: '#B3CF45',
  anneau: '#E3E6E1',
  caseVide: '#B7BCC2',
  ongletsFond: 'rgba(255,255,255,0.96)',
  ongletsContour: '#E3E6E1',
  danger: '#D92D20',
  voile: 'transparent', // fond derrière une fenêtre : AUCUN voile, jamais (demande du 16/12)
};

// Objet unique mis à jour sur place au changement de mode (ne jamais copier une valeur au chargement d'un module).
export const MARCHE = { ...(SOMBRE ? PALETTE_SOMBRE : PALETTE_CLAIRE) };

// Titres à empattements sans police à télécharger (OTA possible).
// Titres en police système (plus d'empattements, comme la maquette).
export const SERIF = Platform.select ? Platform.select({ default: undefined }) : undefined;

// Mesures communes : mêmes hauteurs de boutons partout.
export const TAILLES = {
  bouton: 52,        // bouton principal (pleine largeur ou paire en bas d'écran)
  boutonPetit: 44,   // bouton secondaire en ligne, pastille d'action
  icone: 44,         // bouton rond d'icône (retour, partage, fermer)
  champ: 48,         // champ de saisie et barre de recherche
  rayonCarte: 20,
  rayonBouton: 14,   // bouton : coins arrondis, pas de pilule (demande du user 12/12)
  marge: 20,         // marge latérale des écrans
};

// Échelle d'espacements (multiples de 4) : jamais de valeur hors échelle dans les composants communs.
export const ESPACE = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 };

// Rayons : champ/carte, carte large, pilule.
// pilule : réservé aux pastilles de compteur et badges ; boutons, segments, champs et puces : bouton / champ / puce.
export const RAYON = { petit: 12, carte: 20, grand: 24, pilule: 999, bouton: 14, champ: 14, puce: 12, segment: 14, segmentInterieur: 10 };

// Typographie : tailles et graisses uniques (corps 15, détail 13, titre de section 20 en serif, titre d'écran 26).
export const TYPO = {
  titreEcran: { fontSize: 34, fontWeight: '800', letterSpacing: -0.68, lineHeight: 40 },
  titreSection: { fontSize: 20, fontWeight: '800', fontStyle: 'italic', letterSpacing: -0.2, lineHeight: 28 },
  corps: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  corpsGras: { fontSize: 15, fontWeight: '600' },
  detail: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  bouton: { fontSize: 16, fontWeight: '600' },
  boutonPetit: { fontSize: 14, fontWeight: '600' },
};

// Boutons retour et fermer des écrans et feuilles (14/12) : le même rond partout, comme RoundIcon.
// Fonction : lue au rendu, elle suit le mode clair ou sombre.
export const rondNav = () => ({
  width: TAILLES.icone,
  height: TAILLES.icone,
  borderRadius: TAILLES.icone / 2,
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  backgroundColor: MARCHE.second,
  borderWidth: 1,
  borderColor: MARCHE.border,
});
export const ICONE_NAV = 22;

// Ombres : une seule, très légère, réservée aux éléments flottants (barre d'action, toast). Les cartes restent à contour fin.
export const OMBRE = {
  aucune: { shadowOpacity: 0, elevation: 0 },
  flottante: { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
};

// États (texte AA sur leur fond doux) : succès, alerte, erreur, information.
const ETATS_SOMBRE = {
      succes: { texte: '#D7F25C', fond: '#1A2214' },
      alerte: { texte: '#F2B630', fond: '#2A2312' },
      erreur: { texte: '#EF4444', fond: '#2A1617' },
      info: { texte: '#7FA8FF', fond: '#161E2C' },
    };
const ETATS_CLAIRS = {
      succes: { texte: '#3F5A00', fond: '#F1F8D9' },
      alerte: { texte: '#8A5300', fond: '#FFF1D0' },
      erreur: { texte: '#B91C1C', fond: '#FEE2E2' },
      info: { texte: '#1D4ED8', fond: '#DBEAFE' },
    };
export const ETATS = {
  succes: { ...(SOMBRE ? ETATS_SOMBRE : ETATS_CLAIRS).succes },
  alerte: { ...(SOMBRE ? ETATS_SOMBRE : ETATS_CLAIRS).alerte },
  erreur: { ...(SOMBRE ? ETATS_SOMBRE : ETATS_CLAIRS).erreur },
  info: { ...(SOMBRE ? ETATS_SOMBRE : ETATS_CLAIRS).info },
};

// Changement de mode : mêmes objets, nouvelles valeurs.
surChangementTheme((sombre) => {
  Object.assign(MARCHE, sombre ? PALETTE_SOMBRE : PALETTE_CLAIRE);
  const e = sombre ? ETATS_SOMBRE : ETATS_CLAIRS;
  for (const k of Object.keys(e)) Object.assign(ETATS[k], e[k]);
  OMBRE.flottante.shadowOpacity = 0.06;
});
