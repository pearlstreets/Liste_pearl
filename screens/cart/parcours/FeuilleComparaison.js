// Détail d'une boutique comparée : chaque article du panier face à son équivalent, les deux totaux, puis un
// bouton qui y passe les articles trouvés (les autres restent dans leur boutique, « Annuler » proposé).
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { TAILLES, TYPO, MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { creerStyles } from '../../../components/ui/apparence';
import { VignetteProduit } from '../../shop/ImageProduit';
import { useGlisserPourFermer, ZoneFermer } from '../../../components/ui/GlisserPourFermer';
import BandeauMinimum from './BandeauMinimum';
import { etatMinimum } from './logique';
import { raisonRefus } from './comparaison';
import { ModesOffre, texteEcart } from './CarteComparaison';
import { ps } from './styles';

function LigneArticle({ ligne, fmtPrice, t, premiere }) {
  const { article, produit, deja, prixIci, prixLabas } = ligne;
  const qte = Number(article.qty) > 1 ? ` × ${article.qty}` : '';
  const absent = prixLabas === null;
  const sous = deja ? t('panierCmp.deja') : absent ? t('panierCmp.absent') : t('panierCmp.actuel', { nom: article.name, prix: fmtPrice(prixIci) });
  return (
    <View style={[s.ligne, !premiere && s.trait, absent && s.absent]}>
      <View style={ps.vignetteRonde}>
        <VignetteProduit uri={produit ? produit.image : article.image} name={produit ? produit.name : article.name} size={60} />
      </View>
      <View style={s.corps}>
        <Text style={s.nom} numberOfLines={2}>{(produit ? produit.name : article.name) + qte}</Text>
        <Text style={s.sous} numberOfLines={2}>{sous}</Text>
      </View>
      {absent ? null : <Text style={s.prix} numberOfLines={1}>{fmtPrice(prixLabas)}</Text>}
    </View>
  );
}

export default function FeuilleComparaison({ offre: ouverte, mode, onFermer, onPrendre, fmtPrice }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const glisser = useGlisserPourFermer(onFermer);
  // Fermeture animée : la dernière offre reste affichée jusqu'au bout.
  const derniere = React.useRef(null);
  if (ouverte) derniere.current = ouverte;
  const offre = ouverte || derniere.current;
  const refus = offre && offre.modes ? raisonRefus(mode, [{
    nom: offre.nom, connu: offre.modes.drive !== null, livraisonPossible: offre.modes.delivery, retraitPossible: offre.modes.collect, driveActif: offre.modes.drive === true,
  }], offre.modes.drive === true, t) : '';
  return (
    <Modal visible={!!ouverte} transparent animationType="slide" onRequestClose={onFermer}>
      {offre ? (
      <View style={ps.fond}>
        <TouchableOpacity activeOpacity={1} style={{ flex: 1 }} onPress={onFermer} accessibilityLabel={t('profile.close', 'Fermer')} />
        <Animated.View style={[ps.feuille, { paddingBottom: Math.max(insets.bottom, 12) }, glisser.style]}>
          <ZoneFermer glisser={glisser} label={t('profile.close', 'Fermer')} poigneeStyle={ps.poignee} style={ps.zoneFermer} />
          <View style={ps.feuilleHead}>
            <View style={s.corpsTete}>
              <Text style={s.titre} numberOfLines={1}>{offre.nom}</Text>
              <ModesOffre modes={offre.modes} mode={mode} t={t} />
            </View>
            <TouchableOpacity onPress={onFermer} style={ps.fermer} accessibilityRole="button" accessibilityLabel={t('profile.close', 'Fermer')}>
              <Ionicons name="close" size={20} color={THEME.muted} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: TAILLES.marge, paddingBottom: 8 }}>
            {offre.lignes.map((l, i) => <LigneArticle key={l.cle + i} ligne={l} premiere={i === 0} fmtPrice={fmtPrice} t={t} />)}
            <BandeauMinimum etat={etatMinimum(offre.minimum, offre.labas)} fmtPrice={fmtPrice} t={t} />
            <Text style={s.note}>{t('panierCmp.note')}</Text>
          </ScrollView>
          <View style={s.pied}>
            <View style={s.rangee}>
              <Text style={s.label} numberOfLines={1}>{t('panierCmp.ici')}</Text>
              <Text style={s.valeur}>{fmtPrice(offre.ici)}</Text>
            </View>
            <View style={s.rangee}>
              <Text style={s.labelFort} numberOfLines={1}>{offre.nom}</Text>
              <Text style={s.total}>{fmtPrice(offre.labas)}</Text>
            </View>
            <Text style={[s.ecart, offre.ecart < -0.004 && { color: MARCHE.terraDark }]}>{texteEcart(offre.ecart, fmtPrice, t)}</Text>
            {refus ? <Text style={s.refus} numberOfLines={2}>{refus}</Text> : null}
            <TouchableOpacity onPress={() => { if (ouverte) onPrendre(ouverte); }} activeOpacity={0.9} style={[ps.btnNoir, s.bouton]} accessibilityRole="button">
              <Text style={[ps.btnNoirTxt, { color: MARCHE.surAccent }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{t('panierCmp.prendre')}</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
      ) : <View />}
    </Modal>
  );
}

const s = creerStyles(() => ({
  corpsTete: { flex: 1, minWidth: 0, marginRight: 12 },
  titre: { fontSize: 21, fontWeight: '700', color: THEME.ink },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  trait: { borderTopWidth: 1, borderTopColor: THEME.border },
  absent: { opacity: 0.55 },
  corps: { flex: 1, minWidth: 0, marginLeft: 12 },
  nom: { fontSize: 15, fontWeight: '700', lineHeight: 20, color: THEME.ink },
  sous: { fontSize: 13, lineHeight: 18, color: THEME.muted, marginTop: 2 },
  prix: { marginLeft: 12, flexShrink: 0, fontSize: 16, fontWeight: '800', color: THEME.ink },
  note: { ...TYPO.detail, color: THEME.muted, marginTop: 12 },
  pied: { paddingHorizontal: TAILLES.marge, paddingTop: 12, borderTopWidth: 1, borderTopColor: THEME.border },
  rangee: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 26 },
  label: { fontSize: 14, color: THEME.muted, flexShrink: 1, marginRight: 12 },
  valeur: { fontSize: 14, fontWeight: '600', color: THEME.muted },
  labelFort: { fontSize: 16, fontWeight: '700', color: THEME.ink, flexShrink: 1, marginRight: 12 },
  total: { fontSize: 18, fontWeight: '800', color: THEME.ink },
  ecart: { fontSize: 13, fontWeight: '700', color: THEME.muted, textAlign: 'right' },
  refus: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: THEME.ink, marginTop: 8 },
  bouton: { marginTop: 12, backgroundColor: MARCHE.accent },
}));
