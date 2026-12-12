import { THEME } from "./theme";
import { GUTTER } from "../../lib/constants";
import { MARCHE, TAILLES, RAYON, TYPO } from '../ui/marche';
import { creerStyles } from '../ui/apparence';

// Styles partagés des écrans (ancien objet styles de App.js).
export const styles = creerStyles(() => ({
  screen:{ flex:1, backgroundColor:MARCHE.card },

  sectionHeader:{ flexDirection:"row", justifyContent:"space-between", alignItems:"center", paddingHorizontal:GUTTER, paddingTop:6, paddingBottom:4 },
  sectionTitle:{ fontSize: 20, fontWeight: '800', fontStyle: 'italic', letterSpacing: -0.2, lineHeight: 28, color:MARCHE.ink },

  inputRow:{ flexDirection:"row", alignItems:"center", paddingHorizontal:GUTTER, marginTop:8 },
  input:{ flex:1, height:TAILLES.champ, borderWidth:1, borderColor:MARCHE.border, borderRadius:RAYON.champ, paddingHorizontal:12, fontSize:15, color:MARCHE.ink },
  addBtn:{ width:TAILLES.champ, height:TAILLES.champ, flexShrink:0, borderRadius:TAILLES.champ / 2, borderWidth: 1, borderColor: MARCHE.border, backgroundColor:MARCHE.card, alignItems:"center", justifyContent:"center", marginLeft:8 },

  scanPill:{ height:TAILLES.boutonPetit, paddingHorizontal:12, borderRadius:RAYON.bouton, borderWidth:1, borderColor:MARCHE.border, backgroundColor:MARCHE.card, flexDirection:"row", alignItems:"center", justifyContent:"center" },
  scanText:{ color:MARCHE.ink, ...TYPO.boutonPetit, marginLeft:8 },

  dualRow:{ flexDirection:"row", justifyContent:"space-between", alignItems:"center", paddingHorizontal:GUTTER, marginTop:12 },
  dualLeft:{ flexDirection:"row", alignItems:"center" },
  dualRight:{ flexDirection:"row", alignItems:"center" },
  dualLabel:{ fontSize:15, color:MARCHE.ink, marginLeft:12 },

  row:{ flexDirection:"row", alignItems:"center", paddingVertical:12, paddingLeft:GUTTER, paddingRight:12 },
  qtyInline:{ flexDirection:"row", alignItems:"center", marginLeft:12 },
  qtyBtn:{ width:28, height:28, flexShrink:0, borderRadius:14, borderWidth:1, borderColor:MARCHE.border, alignItems:"center", justifyContent:"center" },
  qtyInput:{ minWidth:26, height:24, textAlign:"center", fontSize:13, fontWeight:'600', color:THEME.ink, fontVariant:['tabular-nums'], marginHorizontal:2, paddingVertical:0 },

  itemLabel:{ fontSize:16, color:MARCHE.ink, marginLeft:12 },
  crossed:{ textDecorationLine:"line-through", color:MARCHE.muted },
  trashBtn:{ paddingHorizontal:8, marginLeft:8 },

  square:{ width:26, height:26, flexShrink:0, borderRadius:13, borderWidth:2, borderColor:MARCHE.caseVide, alignItems:"center", justifyContent:"center" },
  squareOn:{ backgroundColor:MARCHE.accent, borderColor:MARCHE.accent },

  radioOuter:{ width:26, height:26, flexShrink:0, borderRadius:13, borderWidth:2, borderColor:MARCHE.caseVide, backgroundColor:'transparent', alignItems:"center", justifyContent:"center" },
  radioInner:{ width:10, height:10, flexShrink:0, borderRadius:5, backgroundColor:MARCHE.surAccent },

  h1:{ fontSize:20, fontWeight:'600', color:MARCHE.ink, marginTop:6, marginBottom:6 },
  muted:{ color:MARCHE.muted, fontSize:15 },
  empty:{ color:MARCHE.muted, fontSize:15 },

  bottomAreaWrap:{ position:"absolute", left:GUTTER, right:GUTTER, bottom:32 },
  switchCenterRow:{ flexDirection:"row", alignItems:"center", justifyContent:"center", marginBottom:12 },
  switchLabel:{ fontSize:15, color:MARCHE.ink, marginLeft:8 },

  bottomBtn:{ height:TAILLES.bouton, borderRadius:RAYON.bouton, borderWidth: 1, borderColor: MARCHE.accent, backgroundColor:MARCHE.accent, alignItems:"center", justifyContent:"center" },
  bottomBtnText:{ color:MARCHE.surAccent, ...TYPO.bouton },

  modalBackdrop:{ flex:1, backgroundColor:MARCHE.voile, justifyContent:"center", alignItems:"center" },
  modalBox:{ width:"80%", backgroundColor:MARCHE.card, borderRadius:24, padding:24, borderWidth:1, borderColor:MARCHE.border },
  modalTitle:{ fontSize:18, fontWeight:"700", marginBottom:12, textAlign:"center", color:MARCHE.ink },
  modalInput:{ borderWidth:1, borderColor:MARCHE.borderInput, borderRadius:RAYON.champ, height:TAILLES.champ, paddingHorizontal:16, fontSize:16, color:MARCHE.ink, marginBottom:16 },
  modalRow:{ flexDirection:"row", justifyContent:"flex-end" },
  modalBtnCancel:{ minHeight:TAILLES.boutonPetit, justifyContent:"center", paddingHorizontal:16, marginRight:12 },
  modalBtnSave:{ minHeight:TAILLES.boutonPetit, justifyContent:"center", paddingHorizontal:16, borderWidth: 1, borderColor: MARCHE.accent, backgroundColor:MARCHE.accent, borderRadius:RAYON.bouton },
  modalBtnText:{ ...TYPO.boutonPetit, color:MARCHE.ink },
  modalBtnTextSave:{ ...TYPO.boutonPetit, color:MARCHE.surAccent }
}));
