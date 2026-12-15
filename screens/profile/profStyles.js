import { Platform } from "react-native";
import { MARCHE, SERIF, TAILLES, ETATS, RAYON, TYPO } from "../../components/ui/marche";
import { INSET_BAS, INSET_HAUT, THEME } from "../../components/commun/theme";
import { creerStyles } from '../../components/ui/apparence';

export const profStyles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },

  // Custom in-screen header
  header: { paddingHorizontal: TAILLES.marge, paddingTop: 10, paddingBottom: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 34, fontWeight: '800', color: THEME.ink, letterSpacing: -0.68, lineHeight: 40 },
  subtitle: { fontSize: 13, color: THEME.muted, marginTop: 2, fontWeight: '600' },

  // Carte héros sombre (identité) : fond fixe '#14211A', texte blanc, avatar rond vert fluo.
  profileCard: { backgroundColor: '#14211A', borderRadius: 20, marginHorizontal: TAILLES.marge, marginTop: 8, paddingVertical: 22, paddingHorizontal: 20, alignItems: 'center', ...THEME.shadowSm },
  avatarWrap: { width: 72, height: 72, minWidth: 72, marginBottom: 12, flexShrink: 0 },
  // Anneau d'état autour de l'avatar (couleur selon les commandes), rond verrouillé.
  avatarAnneau: { width: 72, height: 72, minWidth: 72, borderRadius: 36, borderWidth: 3, padding: 3, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 60, height: 60, minWidth: 60, borderRadius: 30, backgroundColor: MARCHE.accent, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 },
  avatarImg: { width: 60, height: 60 },
  avatarInitials: { fontSize: 26, fontWeight: '800', color: '#14160A' },
  avatarBadge: { position: 'absolute', bottom: 0, right: 0, width: 26, height: 26, minWidth: 26, borderRadius: 13, flexShrink: 0, backgroundColor: '#14211A', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: MARCHE.accent, zIndex: 10 },
  profileName: { fontSize: 20, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3, textAlign: 'center' },
  profileHandle: { fontSize: 13, color: 'rgba(255,255,255,0.75)', marginTop: 3, fontWeight: '600', textAlign: 'center' },
  profileEmail: { fontSize: 13, color: 'rgba(255,255,255,0.75)', marginTop: 3, fontWeight: '600', textAlign: 'center' },
  editBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)', paddingHorizontal: 18, height: TAILLES.boutonPetit, borderRadius: 999, marginTop: 16 },
  editBtnTxt: { ...TYPO.boutonPetit, color: '#FFFFFF', marginLeft: 8 },

  // Section
  section: { marginTop: 24, paddingHorizontal: TAILLES.marge },
  sectionHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 20, fontWeight: '800', fontStyle: 'italic', letterSpacing: -0.2, lineHeight: 28, color: THEME.ink },
  sectionCount: { fontSize: 13, fontWeight: '600', color: THEME.muted, fontVariant: ['tabular-nums'] },

  // Verification banners
  banner: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 16, marginBottom: 12 },
  bannerWarn: { backgroundColor: ETATS.alerte.fond },
  bannerOk: { backgroundColor: THEME.brandSoft },
  bannerTxt: { flex: 1, fontSize: 13, fontWeight: '600', marginLeft: 10, lineHeight: 18 },

  // Document status card
  docCard: { backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 6, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  docRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 10 },
  docDivider: { borderBottomWidth: 1, borderBottomColor: THEME.border },
  docIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  docLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: THEME.ink, marginLeft: 10 },
  docStatusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  docStatusTxt: { fontSize: 12, fontWeight: '600' },

  // Order card
  orderCard: { backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  orderRow: { flexDirection: 'row', alignItems: 'center' },
  orderIcon: { width: 44, height: 44, borderRadius: 16, backgroundColor: THEME.brandSoft, alignItems: 'center', justifyContent: 'center' },
  orderBody: { flex: 1, marginLeft: 12, marginRight: 8 },
  orderTitle: { fontSize: 15, fontWeight: '700', color: THEME.ink },
  orderStatusRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  orderDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6, flexShrink: 0 },
  orderStatusTxt: { fontSize: 13, fontWeight: '700' },
  orderShops: { fontSize: 13, color: THEME.muted, marginTop: 3, fontWeight: '600' },
  orderDate: { fontSize: 12, color: THEME.faint, marginTop: 2, fontWeight: '600' },
  orderSide: { alignItems: 'flex-end' },
  modePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: THEME.subtle, marginBottom: 4 },
  modePillTxt: { fontSize: 12, fontWeight: '600', color: THEME.muted },
  orderPrice: { fontSize: 15, fontWeight: '600', color: THEME.ink, flexShrink: 0, fontVariant: ['tabular-nums'] },

  // Settings rows
  settingsCard: { backgroundColor: THEME.card, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm, overflow: 'hidden' },
  settingRow: { flexDirection: 'row', alignItems: 'center', minHeight: 62, paddingVertical: 12, paddingHorizontal: 16 },
  settingDivider: { borderBottomWidth: 1, borderBottomColor: THEME.border },
  settingIcon: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  settingBody: { flex: 1, marginLeft: 12, marginRight: 8 },
  // Icône de ligne dans un rond verrouillé : sombre + vert fluo (Mes achats) ou gris clair.
  rondIconeSombre: { flexShrink: 0, width: 38, height: 38, minWidth: 38, borderRadius: 19, backgroundColor: '#14211A', alignItems: 'center', justifyContent: 'center' },
  rondIconeClair: { flexShrink: 0, width: 38, height: 38, minWidth: 38, borderRadius: 19, backgroundColor: THEME.subtle, alignItems: 'center', justifyContent: 'center' },
  settingLabel: { fontSize: 15, fontWeight: '700', color: THEME.ink },
  settingValue: { fontSize: 13, color: THEME.muted, marginTop: 1, fontWeight: '600' },

  // Driver CTA card
  driverCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.brandSoft, borderRadius: RAYON.carte, padding: 16, borderWidth: 1, borderColor: THEME.border },
  driverIcon: { width: 44, height: 44, borderRadius: 16, borderWidth: 1, borderColor: MARCHE.border, backgroundColor: MARCHE.card, alignItems: 'center', justifyContent: 'center' },
  driverBody: { flex: 1, marginLeft: 12, marginRight: 8 },
  driverTitle: { fontSize: 15, fontWeight: '600', color: THEME.ink },
  driverSub: { fontSize: 13, color: THEME.muted, marginTop: 2, fontWeight: '600' },

  // Logout
  logoutBtn: { height: TAILLES.bouton, borderRadius: 999, backgroundColor: THEME.dangerSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  logoutTxt: { ...TYPO.bouton, color: THEME.danger, marginLeft: 8 },
  deleteAccountBtn: { height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  deleteAccountTxt: { ...TYPO.boutonPetit, color: THEME.danger, marginLeft: 8, textDecorationLine: 'underline' },

  // Empty state
  empty: { backgroundColor: THEME.card, borderRadius: RAYON.carte, paddingVertical: 16, paddingHorizontal: 24, alignItems: 'center', borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  emptyCircle: { width: 48, height: 48, flexShrink: 0, borderRadius: 24, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: THEME.ink, textAlign: 'center' },
  emptyHint: { fontSize: 13, color: THEME.muted, textAlign: 'center', marginTop: 6, lineHeight: 19 },

  // Guest screen
  guestWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  guestTitle: { fontSize: 17, fontWeight: '700', color: THEME.ink, textAlign: 'center' },
  guestHint: { fontSize: 13, color: THEME.muted, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  guestBtn: { height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', marginTop: 24 },
  guestBtnTxt: { ...TYPO.bouton, color: THEME.ink, marginLeft: 8 },
  // Guest hero (design soigné) + préférences accessibles sans connexion
  guestHero: { marginHorizontal: TAILLES.marge, marginTop: 8, borderRadius: 20, backgroundColor: '#14211A', paddingVertical: 24, paddingHorizontal: 22, alignItems: 'center', ...THEME.shadow },
  guestHeroIcon: { width: 72, height: 72, minWidth: 72, flexShrink: 0, borderRadius: 36, backgroundColor: MARCHE.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  guestHeroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF', textAlign: 'center', letterSpacing: -0.3 },
  guestHeroHint: { fontSize: 13, color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginTop: 8, lineHeight: 19, fontWeight: '600' },
  guestHeroBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', backgroundColor: MARCHE.noir, borderWidth: 1, borderColor: MARCHE.noir, paddingHorizontal: 24, height: TAILLES.bouton, borderRadius: RAYON.bouton, marginTop: 16 },
  guestHeroBtnTxt: { ...TYPO.bouton, color: MARCHE.blanc, marginLeft: 8 },
  guestHeroBtnAlt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.10)', paddingHorizontal: 24, height: TAILLES.bouton, borderRadius: RAYON.bouton, marginTop: 12 },
  guestHeroBtnAltTxt: { ...TYPO.bouton, color: '#FFFFFF', marginLeft: 8 },
  // Lien « Pas de compte ? S'inscrire » sous les boutons de l'invité.
  guestHeroLien: { marginTop: 16, alignSelf: 'center', paddingVertical: 4 },
  guestHeroLienTxt: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.75)', textAlign: 'center' },
  guestHeroLienFort: { color: '#FFFFFF', fontWeight: '700', textDecorationLine: 'underline' },
  guestPrefTitle: { fontSize: 12, fontWeight: '600', color: THEME.faint, marginBottom: 12, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },

  // Full-page modal header
  modalScreen: { flex: 1, backgroundColor: THEME.bg },
  // paddingTop de repli sous l'encoche ; les écrans le remplacent par useSafeAreaInsets().
  modalHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: Math.max(56, INSET_HAUT + 12), paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: THEME.border },
  modalBack: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  // Avec poignée (glisser vers le bas pour fermer) : poignée au-dessus de la ligne flèche + titre.
  modalHeaderPoignee: { flexDirection: 'column', alignItems: 'stretch' },
  modalPoigneeZone: { minHeight: 22, paddingVertical: 4, marginBottom: 4 },
  // Profil > Réglages des repas : attente ou erreur, centrées.
  reglagesRepasCentre: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 48 },
  reglagesRepasTexte: { fontSize: 15, color: THEME.muted, textAlign: 'center', lineHeight: 21 },
  modalGlisser: { flex: 1 },
  modalHeaderLigne: { flexDirection: 'row', alignItems: 'center' },
  modalTitle: { fontSize: 20, fontWeight: '700', color: THEME.ink, flex: 1, letterSpacing: -0.4 },
  modalHeaderPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: RAYON.puce, backgroundColor: THEME.terraSoft },
  modalHeaderPillTxt: { fontSize: 12, fontWeight: '600', color: THEME.terraDark },

  // Form fields
  fieldLabel: { fontSize: 13, fontWeight: '700', color: THEME.muted, marginBottom: 6 },
  field: { height: TAILLES.champ, backgroundColor: THEME.card, borderRadius: RAYON.champ, paddingHorizontal: 16, fontSize: 15, color: THEME.ink, borderWidth: 1, borderColor: THEME.border },
  fieldGroup: { marginBottom: 16 },
  fieldRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },

  // Generic white card inside modals
  modalCard: { backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },

  // Geolocation button
  geoBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.borderInput, marginBottom: 20 },
  geoBtnTxt: { ...TYPO.bouton, color: THEME.ink, marginLeft: 8 },

  // Password change collapsible
  pwdToggle: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, paddingVertical: 16, paddingHorizontal: 16, marginBottom: 24, ...THEME.shadowSm },
  pwdToggleTxt: { flex: 1, fontSize: 15, fontWeight: '700', color: THEME.ink, marginLeft: 10 },
  pwdPanel: { backgroundColor: THEME.card, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, padding: 16, marginBottom: 24, ...THEME.shadowSm },
  pwdPanelHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  pwdPanelTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: THEME.ink, marginLeft: 8 },
  pwdAlert: { borderRadius: 10, padding: 12, marginBottom: 12, flexDirection: 'row', alignItems: 'center' },
  pwdAlertTxt: { fontSize: 13, fontWeight: '600', marginLeft: 6, flex: 1 },

  // Button row (cancel / save)
  btnRow: { flexDirection: 'row', gap: 12 },
  saveBtn: { flex: 1, height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: MARCHE.noir, backgroundColor: MARCHE.noir, alignItems: 'center', justifyContent: 'center' },
  saveBtnTxt: { ...TYPO.bouton, color: MARCHE.blanc },

  // Primary full-width button
  primaryBtn: { height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', ...THEME.shadow },
  primaryBtnDisabled: { opacity: 0.45 },
  // Seule action d'une fenêtre (Confirmer la langue, Ouvrir Pearl Delivery) : bouton plein vert fluo.
  boutonPlein: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  boutonPleinTxt: { color: MARCHE.blanc },
  primaryBtnTxt: { ...TYPO.bouton, color: THEME.ink, marginLeft: 8 },

  // Picker rows (language / currency)
  pickerRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.carte, minHeight: 64, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  pickerRowOn: { backgroundColor: THEME.card, borderColor: MARCHE.vert },
  pickerFlag: { fontSize: 24, marginRight: 12 },
  pickerName: { fontSize: 15, fontWeight: '700', color: THEME.ink },
  pickerNameOn: { color: THEME.ink, fontWeight: '600' },
  pickerSub: { fontSize: 12, color: THEME.faint, marginTop: 2, fontWeight: '600' },

  // Sheet footer (confirm button area)
  sheetFooter: { paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 34 : 16 + INSET_BAS },

  // Driver info modal hero
  driverHero: { alignItems: 'center', marginBottom: 24 },
  driverHeroIcon: { width: 72, height: 72, borderRadius: 24, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  driverHeroTitle: { fontSize: 22, fontWeight: '700', color: THEME.ink, textAlign: 'center', letterSpacing: -0.4 },
  driverHeroSub: { fontSize: 14, color: THEME.muted, marginTop: 6, textAlign: 'center', lineHeight: 20, fontWeight: '600' },
  driverTypeCard: { backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  driverTypeHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  driverTypeIcon: { width: 36, height: 36, flexShrink: 0, borderRadius: 12, backgroundColor: THEME.brandSoft, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  driverTypeTitle: { fontSize: 15, fontWeight: '600', color: THEME.ink },
  driverTypeTxt: { fontSize: 13, color: THEME.muted, lineHeight: 20, fontWeight: '600' },
  limitRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  limitFlag: { fontSize: 22, marginRight: 12 },
  limitName: { fontSize: 14, fontWeight: '700', color: THEME.ink },
  limitInfo: { fontSize: 12, color: THEME.muted, marginTop: 1, fontWeight: '600' },
  limitValue: { fontSize: 13, fontWeight: '600' },
  legalNote: { fontSize: 12, color: THEME.faint, textAlign: 'center', marginTop: 12, lineHeight: 16, fontWeight: '600' },

  // Order detail rows
  detailInfoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  detailInfoLabel: { fontSize: 13, color: THEME.muted, marginLeft: 8, fontWeight: '600' },
  detailInfoValue: { fontSize: 13, fontWeight: '700', color: THEME.ink, marginLeft: 6 },
  driverChip: { backgroundColor: THEME.brandSoft, borderRadius: 16, padding: 12, marginBottom: 12, flexDirection: 'row', alignItems: 'center' },
  driverChipIcon: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  driverChipName: { fontSize: 13, fontWeight: '600', color: THEME.ink },
  driverChipSub: { fontSize: 12, color: THEME.muted, marginTop: 1, fontWeight: '600' },
  driverChipCall: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  costBlock: { borderTopWidth: 1, borderTopColor: THEME.border, paddingTop: 12, marginTop: 4 },
  costRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  costLabel: { fontSize: 13, color: THEME.muted, fontWeight: '600' },
  costValue: { fontSize: 13, fontWeight: '700', color: THEME.ink },
  costValueFree: { fontSize: 13, fontWeight: '700', color: THEME.terra },
  grandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: THEME.border, paddingTop: 10, marginTop: 4 },
  grandLabel: { fontSize: 16, fontWeight: '600', color: THEME.ink },
  grandValue: { fontSize: 16, fontWeight: '600', color: THEME.ink, flexShrink: 0, fontVariant: ['tabular-nums'] },
  statusCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.brandSoft, borderRadius: 16, padding: 16, marginBottom: 12 },
  // Annulation par le client (sous le suivi de commande)
  cancelWrap: { marginTop: -4, marginBottom: 12 },
  cancelMsg: { fontSize: 13, lineHeight: 19, color: THEME.muted, fontWeight: '600', marginBottom: 8 },
  cancelBtn: { height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: THEME.danger, alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.card },
  cancelBtnTxt: { ...TYPO.bouton, color: THEME.danger },
  statusCardIcon: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  statusCardLabel: { fontSize: 13, color: THEME.muted, fontWeight: '600' },
  statusCardValue: { fontSize: 16, fontWeight: '600', marginTop: 1 },
  shopBlock: { backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  shopBlockHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  shopBlockIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: THEME.brandSoft, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  shopBlockName: { fontSize: 15, fontWeight: '600', color: THEME.ink },
  detailItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  detailItemDivider: { borderTopWidth: 1, borderTopColor: THEME.border },
  detailItemBody: { flex: 1, marginLeft: 10 },
  detailItemName: { fontSize: 14, fontWeight: '700', color: THEME.ink },
  detailItemMeta: { fontSize: 12, color: THEME.muted, marginTop: 2, fontWeight: '600' },
  detailItemPrice: { fontSize: 14, fontWeight: '600', color: THEME.ink, flexShrink: 0, fontVariant: ['tabular-nums'] },
  detailFooter: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 34 : 16, borderTopWidth: 1, borderTopColor: THEME.border, backgroundColor: THEME.card },

  // Reorder bottom sheet
  sheetBackdrop: { flex: 1, backgroundColor: MARCHE.voile, justifyContent: 'flex-end' },
  sheet: { backgroundColor: THEME.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '78%', paddingBottom: Platform.OS === 'ios' ? 32 : 20, ...THEME.shadow, borderWidth: 1, borderColor: THEME.border },
  sheetGrabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: THEME.border, alignSelf: 'center', marginTop: 10, marginBottom: 2 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: THEME.ink, letterSpacing: -0.4 },
  selectAllPill: { paddingHorizontal: 16, height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  selectAllTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  closeBtn: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center' },
  reorderRow: { flexDirection: 'row', alignItems: 'center', padding: 16, marginBottom: 8, borderRadius: RAYON.carte, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  reorderRowOn: { backgroundColor: THEME.card, borderColor: MARCHE.vert },
  reorderBody: { flex: 1, marginLeft: 10 },
  reorderName: { fontSize: 14, fontWeight: '700', color: THEME.ink },
  reorderShop: { fontSize: 12, color: THEME.muted, marginTop: 2, fontWeight: '600' },
  reorderSide: { alignItems: 'flex-end' },
  reorderQty: { fontSize: 13, fontWeight: '700', color: THEME.muted },
  reorderPrice: { fontSize: 13, fontWeight: '600', color: THEME.ink, marginTop: 2, flexShrink: 0, fontVariant: ['tabular-nums'] },
  reorderTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  reorderTotalLabel: { fontSize: 15, fontWeight: '600', color: THEME.ink },
  reorderTotalValue: { fontSize: 17, fontWeight: '600', color: THEME.ink, flexShrink: 0, fontVariant: ['tabular-nums'] },

  // Delivery address — list, cards & form
  addrSectionTitle: { fontSize: 15, fontWeight: '700', color: THEME.ink, marginBottom: 12 },
  addrCard: { backgroundColor: THEME.card, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, padding: 16, marginBottom: 12, ...THEME.shadowSm },
  addrCardOn: { borderColor: THEME.brand, borderWidth: 2, padding: 13 },
  addrCardHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  addrTypeIcon: { width: 26, height: 26, borderRadius: 9, borderWidth: 1, borderColor: MARCHE.border, backgroundColor: MARCHE.card, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  addrType: { fontSize: 15, fontWeight: '600', color: THEME.ink },
  addrBadge: { backgroundColor: THEME.terraSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginLeft: 8 },
  addrBadgeTxt: { fontSize: 9.5, fontWeight: '600', color: THEME.terraDark, letterSpacing: 0.4, textTransform: 'uppercase' },
  addrCheck: { width: 24, height: 24, flexShrink: 0, borderRadius: 12, borderWidth: 1, borderColor: MARCHE.border, backgroundColor: MARCHE.card, alignItems: 'center', justifyContent: 'center' },
  addrName: { fontSize: 13, fontWeight: '700', color: THEME.ink, marginBottom: 3 },
  addrText: { fontSize: 13, color: THEME.muted, fontWeight: '600', lineHeight: 19 },
  addrDivider: { height: 1, backgroundColor: THEME.border, marginVertical: 12 },
  addrActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addrAction: { flexDirection: 'row', alignItems: 'center' },
  addrActionTxt: { ...TYPO.boutonPetit, color: THEME.ink, marginLeft: 8 },
  addrEmpty: { alignItems: 'center', paddingVertical: 44 },
  addrEmptyIcon: { width: 58, height: 58, borderRadius: 16, borderWidth: 1, borderColor: MARCHE.border, backgroundColor: MARCHE.card, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  addrEmptyTxt: { fontSize: 14, fontWeight: '700', color: THEME.muted },
  addrFooter: { paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 30 : 16 + INSET_BAS, borderTopWidth: 1, borderTopColor: THEME.border, backgroundColor: THEME.card },
  addrTypeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.champ, borderRadius: RAYON.bouton, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border },
  addrTypeBtnOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  addrTypeBtnTxt: { ...TYPO.boutonPetit, color: THEME.muted, marginLeft: 8 },
  addrTypeBtnTxtOn: { color: MARCHE.blanc, fontWeight: '600' },
  // Liste d'adresses vide : message centré verticalement dans la fenêtre.
  addrVideWrap: { flexGrow: 1, justifyContent: 'center' },

  // Pastille de compteur sur une ligne (demandes de partage)
  pastille: { backgroundColor: THEME.danger, borderRadius: 11, minWidth: 22, height: 22, flexShrink: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, marginRight: 6 },
  pastilleTxt: { color: MARCHE.blanc, fontWeight: '800', fontSize: 12, fontVariant: ['tabular-nums'] },

  // Contenu défilant des fenêtres plein écran
  modalContenu: { paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: 24 },
  modalContenuLong: { paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: 40 },
  modalContenuForm: { paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: 20 },
  modalContenuListe: { paddingHorizontal: TAILLES.marge, paddingTop: 16, paddingBottom: 20 },
  modalCentre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pickerIcone: { marginRight: 12 },
  pickerCorps: { flex: 1, minWidth: 0 },
  limitCorps: { flex: 1 },
  limitDroite: { alignItems: 'flex-end' },
  limitIcone: { marginTop: 2 },
  livreurCta: { marginTop: 16 },
  pwdAide: { fontSize: 12, color: THEME.faint, marginTop: 6, lineHeight: 17 },
  annulerSecondaire: { flex: 1, borderColor: MARCHE.border, backgroundColor: MARCHE.second },
  annulerSecondaireTxt: { color: MARCHE.ink },

  // Carte d'erreur avec Réessayer (chargement du profil, des adresses)
  erreurCarte: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.dangerSoft, borderRadius: RAYON.carte, padding: 16, marginHorizontal: TAILLES.marge, marginTop: 8 },
  erreurCarteDansModale: { marginHorizontal: 0, marginTop: 0, marginBottom: 12 },
  erreurTxt: { flex: 1, fontSize: 13, fontWeight: '600', color: THEME.danger, marginLeft: 10, lineHeight: 18 },
  erreurBtn: { marginLeft: 10, paddingHorizontal: 12, height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: THEME.danger, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  erreurBtnTxt: { ...TYPO.boutonPetit, color: THEME.danger },
}));
