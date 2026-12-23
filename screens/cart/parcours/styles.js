// Styles du parcours de commande : jetons Pearl List (components/ui/marche),
// boutons pleins noirs ou blancs, accent vert de l'app (clé `terra`).
import { MARCHE, SERIF, TAILLES, RAYON, TYPO } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { creerStyles } from '../../../components/ui/apparence';

// Carte produit des listes à faire glisser : la photo tient exactement dans la carte
// (largeur moins les deux marges et le trait de 1 de chaque côté), donc toujours centrée.
const LARGEUR_CARTE = 164;
const MARGE_CARTE = 8;
export const IMAGE_CARTE = LARGEUR_CARTE - 2 * MARGE_CARTE - 2;

export const ps = creerStyles(() => ({
  // Sections du récapitulatif et de la livraison
  section: { backgroundColor: THEME.card, borderRadius: TAILLES.rayonCarte, borderWidth: 1, borderColor: THEME.border, padding: 16, marginTop: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  sectionTitre: { fontSize: 20, fontWeight: '800', fontStyle: 'italic', letterSpacing: -0.2, lineHeight: 28, color: THEME.ink },
  sectionTxt: { fontSize: 14, color: THEME.ink, marginTop: 6, lineHeight: 20 },
  sectionSub: { fontSize: 13, color: THEME.muted, marginTop: 2, lineHeight: 18 },
  lien: { fontSize: 15, fontWeight: '600', color: THEME.terraDark },
  titreEtape: { fontWeight: '700', fontSize: 19, color: THEME.ink, marginTop: 24, marginBottom: 4 },

  // Bandeau minimum de commande
  bandeau: { flexDirection: 'row', alignItems: 'center', backgroundColor: MARCHE.terraSoft, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 12, marginTop: 12 },
  bandeauTxt: { flex: 1, fontSize: 13, color: THEME.ink, marginLeft: 8, lineHeight: 18 },
  jauge: { height: 4, borderRadius: 2, backgroundColor: MARCHE.second, marginTop: 6, overflow: 'hidden' },
  jaugePleine: { height: 4, borderRadius: 2, backgroundColor: MARCHE.terra },

  // Ligne produit
  ligne: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12 },
  ligneCorps: { flex: 1, marginLeft: 12 },
  ligneNom: { fontSize: 15, fontWeight: '700', color: THEME.ink, lineHeight: 20 },
  ligneMarque: { fontSize: 12.5, color: THEME.muted, marginTop: 2 },
  ligneFormat: { fontSize: 12.5, color: THEME.faint, marginTop: 1 },
  ligneMotif: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: THEME.muted, marginTop: 6 },
  caseInactive: { opacity: 0.35 },
  ligneBas: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  // Vignette ronde (style Muscu) : la photo est rognée en cercle.
  vignetteRonde: { width: 60, height: 60, minWidth: 60, borderRadius: 30, flexShrink: 0, overflow: 'hidden' },
  // −/+ ronds verrouillés ; le + en rond sombre à symbole vert fluo.
  stepper: { flexDirection: 'row', alignItems: 'center', height: 34 },
  stepBtn: { width: 32, height: 32, minWidth: 32, borderRadius: 16, flexShrink: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.subtle },
  stepBtnPlus: { backgroundColor: '#14211A' },
  stepQty: { minWidth: 26, textAlign: 'center', fontSize: 15, fontWeight: '800', color: THEME.ink },
  changer: { marginLeft: 12, paddingHorizontal: 12, height: 34, borderRadius: RAYON.puce, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center', backgroundColor: MARCHE.second },
  changerTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  ligneCote: { alignItems: 'flex-end', marginLeft: 8 },
  lignePrix: { fontSize: 16, fontWeight: '800', color: THEME.ink },
  ligneUnite: { fontSize: 11.5, color: THEME.faint, marginTop: 2 },
  corbeille: { marginTop: 8, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.dangerSoft },

  // Boutons
  btnNoir: { height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.noir, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnNoirTxt: { color: MARCHE.blanc, ...TYPO.bouton, flexShrink: 1 },
  btnBlanc: { height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.second, borderWidth: 1, borderColor: THEME.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnBlancTxt: { color: THEME.ink, ...TYPO.bouton },
  btnInactif: { opacity: 0.45 },
  piedFixe: { paddingHorizontal: TAILLES.marge, paddingTop: 12, borderTopWidth: 1, borderTopColor: THEME.border, backgroundColor: THEME.card },

  // Mode de livraison : choix en pastilles (style Muscu), fond gris clair, actif vert fluo.
  modes: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, gap: 8 },
  mode: { alignItems: 'center', flex: 1, minWidth: 0 },
  modePastille: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, backgroundColor: THEME.subtle, paddingHorizontal: 10 },
  modePastilleOn: { backgroundColor: MARCHE.accent },
  modeTxt: { marginLeft: 6, fontSize: 14, fontWeight: '700', color: THEME.ink, textAlign: 'center', flexShrink: 1 },
  modeTxtOn: { color: MARCHE.surAccent },
  modeSub: { marginTop: 6, fontSize: 12, color: THEME.muted, textAlign: 'center' },
  boutiqueLigne: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: THEME.border },
  boutiqueNom: { flex: 1, fontSize: 13.5, fontWeight: '700', color: THEME.ink },
  boutiqueInfo: { fontSize: 12.5, color: THEME.muted, marginLeft: 8 },

  // Créneaux
  // Jours et créneaux en pastilles (style Muscu) : fond gris clair, actif vert fluo.
  jour: { paddingHorizontal: 16, height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, marginRight: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.subtle },
  jourOn: { backgroundColor: MARCHE.accent },
  jourTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  jourTxtOn: { color: MARCHE.surAccent },
  creneau: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 12, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: THEME.border, backgroundColor: MARCHE.second, marginTop: 8 },
  creneauOn: { borderColor: MARCHE.terra, borderWidth: 1.5 },
  // Créneau horaire de Creneaux.js : pastille (ListeRetrait et Recapitulatif gardent creneau).
  creneauPastille: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderRadius: RAYON.bouton, backgroundColor: THEME.subtle, marginTop: 8 },
  creneauPastilleOn: { backgroundColor: MARCHE.accent },
  creneauTxt: { flex: 1, fontSize: 14.5, fontWeight: '600', color: THEME.ink, marginLeft: 8 },
  creneauTxtOn: { color: MARCHE.surAccent, fontWeight: '700' },
  creneauPrix: { fontSize: 13.5, fontWeight: '700', color: THEME.ink },
  creneauGratuit: { fontSize: 13.5, fontWeight: '700', color: THEME.terraDark },
  periode: { fontSize: 12.5, fontWeight: '700', color: THEME.muted, marginTop: 16, textTransform: 'uppercase', letterSpacing: 0.4 },

  // Champs
  label: { fontSize: 12.5, fontWeight: '700', color: THEME.muted, marginBottom: 8, marginTop: 12 },
  champ: { height: TAILLES.champ, borderRadius: RAYON.champ, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: MARCHE.second, paddingHorizontal: 12, fontSize: 15, color: THEME.ink },
  champMulti: { minHeight: 76, paddingTop: 12, textAlignVertical: 'top' },

  // Totaux
  ligneTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  totalLabel: { fontSize: 14, color: THEME.muted },
  totalVal: { fontSize: 14, fontWeight: '600', color: THEME.ink },
  totalRemise: { fontSize: 14, fontWeight: '700', color: THEME.terraDark },
  grandLabel: { fontSize: 17, fontWeight: '800', color: THEME.ink },
  grandVal: { fontSize: 19, fontWeight: '800', color: THEME.ink },

  // Case à cocher
  caseLigne: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 12 },
  caseBoite: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: THEME.borderInput, alignItems: 'center', justifyContent: 'center', backgroundColor: MARCHE.second, marginTop: 1 },
  caseBoiteOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  caseTxt: { flex: 1, fontSize: 13.5, color: THEME.ink, marginLeft: 12, lineHeight: 19 },

  // Feuilles
  fond: { flex: 1, backgroundColor: MARCHE.voile, justifyContent: 'flex-end' },
  feuille: { backgroundColor: THEME.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '86%' },
  poignee: { width: 40, height: 4, borderRadius: 2, backgroundColor: THEME.border, alignSelf: 'center', marginTop: 8 },
  // Zone « toucher / glisser pour fermer » autour de la poignée : même espacement qu'avant.
  zoneFermer: { marginTop: -8, marginBottom: -8 },
  feuilleHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: 8 },
  feuilleTitre: { flex: 1, fontWeight: '700', fontSize: 21, color: THEME.ink },
  fermer: { width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.subtle, alignItems: 'center', justifyContent: 'center' },
  // Carte produit : la photo remplit la largeur, à la même marge des trois côtés (IMAGE_CARTE).
  carteProduit: { width: LARGEUR_CARTE, marginRight: 12, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, backgroundColor: MARCHE.second, padding: MARGE_CARTE },
  carteTextes: { paddingHorizontal: 4, paddingBottom: 4 },
  // Dernière carte d'une liste : « Voir plus ».
  carteVoirPlus: { alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.subtle },
  voirPlusRond: { width: 48, height: 48, borderRadius: 24, backgroundColor: MARCHE.accent, alignItems: 'center', justifyContent: 'center' },
  voirPlusTxt: { ...TYPO.boutonPetit, color: THEME.ink, textAlign: 'center', marginTop: 12 },
  carteNom: { fontSize: 13.5, fontWeight: '700', color: THEME.ink, marginTop: 8, minHeight: 36 },
  cartePrix: { fontSize: 14, fontWeight: '800', color: THEME.ink, marginTop: 4 },
  plus: { position: 'absolute', right: 14, top: 14, width: 32, height: 32, borderRadius: 16, backgroundColor: MARCHE.noir, alignItems: 'center', justifyContent: 'center' },
  plusOn: { backgroundColor: MARCHE.terra },

  // Panier flottant
  flottant: { position: 'absolute', left: 16, right: 16, height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.noir, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, ...THEME.shadow },
  flottantNb: { minWidth: 26, height: 26, borderRadius: 13, backgroundColor: MARCHE.second, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  flottantNbTxt: { fontSize: 13, fontWeight: '800', color: MARCHE.ink },
  flottantTxt: { flex: 1, color: MARCHE.blanc, ...TYPO.bouton, marginLeft: 12 },
  flottantTotal: { color: MARCHE.blanc, ...TYPO.bouton },

  // Aide
  aide: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.subtle, borderRadius: TAILLES.rayonCarte, padding: 16, marginTop: 12 },
  aideTitre: { fontSize: 14.5, fontWeight: '700', color: THEME.ink },
  aideTxt: { fontSize: 12.5, color: THEME.muted, marginTop: 2 },
}));
