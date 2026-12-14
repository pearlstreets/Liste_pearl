// Morceaux du récapitulatif avant paiement : ligne d'info avec « Changer »,
// code promo, détail des frais dépliable, case CGV, « Besoin d'aide ? » (chat) et
// gros bouton fixe « Payer · total » au-dessus de la barre système.
import React from 'react';
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator, Linking } from 'react-native';
import Modal from '../../../components/DeuxEcrans';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE, TAILLES, TYPO } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { LEGAL_URLS } from '../../../services/config';
import { ps } from './styles';
import ChatAide from './ChatAide';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';

export function LigneInfo({ icone, titre, texte, sous, onChanger, t }) {
  return (
    <View style={ps.section}>
      <View style={ps.sectionHead}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <Ionicons name={icone} size={18} color={THEME.ink} />
          <Text style={[ps.sectionTitre, { marginLeft: 8, fontSize: 16 }]}>{titre}</Text>
        </View>
        {onChanger ? (
          <TouchableOpacity onPress={onChanger} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button"
            accessibilityLabel={`${t('commande.changer')} ${titre}`}>
            <Text style={ps.lien}>{t('commande.changer')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {texte ? <Text style={ps.sectionTxt}>{texte}</Text> : null}
      {sous ? <TexteEquilibre style={ps.sectionSub}>{sous}</TexteEquilibre> : null}
    </View>
  );
}

// Code promo : champ + « Appliquer », « Voir mes codes » (liste des codes
// proposés par la boutique). `applique` = { code, remise } ou null.
export function CodePromo({ applique, verification, erreur, onAppliquer, onRetirer, codesDispo, onVoirCodes, chargementCodes, t, fmtPrice }) {
  const [code, setCode] = React.useState('');
  const [ouvert, setOuvert] = React.useState(false);
  if (applique) {
    return (
      <View style={ps.section}>
        <View style={ps.sectionHead}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <Ionicons name="pricetag" size={18} color={MARCHE.terraDark} />
            <Text style={[ps.sectionTxt, { marginTop: 0, marginLeft: 8, fontWeight: '700' }]}>{applique.code}</Text>
            {applique.remise > 0 ? <Text style={[ps.totalRemise, { marginLeft: 8 }]}>{'-' + fmtPrice(applique.remise)}</Text> : null}
          </View>
          <TouchableOpacity onPress={onRetirer} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button">
            <Text style={ps.lien}>{t('commande.retirerCode')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
  return (
    <View style={ps.section}>
      <Text style={[ps.sectionTitre, { fontSize: 16 }]}>{t('commande.codePromo')}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 }}>
        <TextInput value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false}
          placeholder={t('commande.codePromoExemple')} placeholderTextColor={THEME.faint} style={[ps.champ, { flex: 1 }]}
          returnKeyType="done" onSubmitEditing={() => code.trim() && onAppliquer(code.trim())} />
        <TouchableOpacity onPress={() => code.trim() && onAppliquer(code.trim())} disabled={verification || !code.trim()}
          activeOpacity={0.9} style={[ps.btnNoir, { height: TAILLES.champ }, (!code.trim() || verification) && ps.btnInactif]} accessibilityRole="button">
          {verification ? <ActivityIndicator color={MARCHE.blanc} /> : <Text style={[ps.btnNoirTxt, TYPO.boutonPetit]} numberOfLines={1}>{t('commande.appliquer')}</Text>}
        </TouchableOpacity>
      </View>
      {erreur ? <TexteEquilibre style={[ps.sectionSub, { color: THEME.danger }]}>{erreur}</TexteEquilibre> : null}
      <TouchableOpacity onPress={() => { setOuvert((o) => !o); if (!ouvert) onVoirCodes(); }} style={{ marginTop: 12 }} accessibilityRole="button">
        <Text style={ps.lien}>{t('commande.voirMesCodes')}</Text>
      </TouchableOpacity>
      {ouvert ? (
        chargementCodes ? <ActivityIndicator style={{ marginTop: 12 }} color={THEME.ink} /> : (codesDispo || []).length ? (
          (codesDispo || []).map((c) => (
            <TouchableOpacity key={c.code} activeOpacity={0.85} onPress={() => { setCode(c.code); onAppliquer(c.code); }}
              style={[ps.creneau, { marginTop: 8 }]} accessibilityRole="button">
              <Ionicons name="pricetag-outline" size={18} color={THEME.ink} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={ps.boutiqueNom}>{c.code}</Text>
                {c.nom ? <Text style={ps.sectionSub} numberOfLines={2}>{c.nom}</Text> : null}
              </View>
              <Text style={ps.lien}>{t('commande.appliquer')}</Text>
            </TouchableOpacity>
          ))
        ) : <TexteEquilibre style={ps.sectionSub}>{t('commande.aucunCode')}</TexteEquilibre>
      ) : null}
    </View>
  );
}

// Détail des frais, replié par défaut : « N articles » et total en gras,
// le détail (sous-total, livraison, pourboire, remise) s'ouvre d'un appui.
// `mentionEuros` : montant réellement débité en euros quand les prix sont
// affichés dans une autre devise (rien en euros).
export function DetailFrais({ nbArticles, lignes, total, mentionPaiement, mentionEuros, t }) {
  const [ouvert, setOuvert] = React.useState(false);
  return (
    <View style={ps.section}>
      <TouchableOpacity onPress={() => setOuvert((o) => !o)} activeOpacity={0.8} style={ps.sectionHead}
        accessibilityRole="button" accessibilityState={{ expanded: ouvert }}>
        <Text style={ps.totalLabel}>{t('counts.items', { count: nbArticles })}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[ps.lien, { marginRight: 4 }]}>{t('commande.detailFrais')}</Text>
          <Ionicons name={ouvert ? 'chevron-up' : 'chevron-down'} size={16} color={THEME.terraDark} />
        </View>
      </TouchableOpacity>
      {ouvert ? (lignes || []).map((l) => (
        <View key={l.cle} style={ps.ligneTotal}>
          <Text style={ps.totalLabel}>{l.label}</Text>
          <Text style={l.remise ? ps.totalRemise : ps.totalVal}>{l.valeur}</Text>
        </View>
      )) : null}
      <View style={[ps.ligneTotal, { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: THEME.border }]}>
        <Text style={ps.grandLabel}>{t('cart.total')}</Text>
        <Text style={ps.grandVal}>{total}</Text>
      </View>
      {mentionPaiement ? <TexteEquilibre style={[ps.sectionSub, { marginTop: 6 }]}>{mentionPaiement}</TexteEquilibre> : null}
      {mentionEuros ? <TexteEquilibre style={[ps.sectionSub, { marginTop: 6 }]}>{mentionEuros}</TexteEquilibre> : null}
    </View>
  );
}

// Information avant paiement : identité de chaque vendeur (« Vendu par …
// via Pearl Streets », adresse si connue) et droit de rétractation, avec
// lien vers les CGV. `boutiques` = [{ cle, nom, adresse }].
export function VendeursRetractation({ boutiques, t }) {
  const liste = (boutiques || []).filter((b) => b && b.nom);
  return (
    <View style={ps.section}>
      {liste.map((b) => (
        <View key={b.cle} style={{ marginBottom: 6 }}>
          <TexteEquilibre style={[ps.sectionSub, { marginTop: 0 }]}>
            {t('commande.venduParVia', { boutique: b.nom, defaultValue: 'Vendu par {{boutique}} via Pearl Streets' })}
          </TexteEquilibre>
          {b.adresse ? <Text style={[ps.sectionSub, { marginTop: 0 }]} numberOfLines={2}>{b.adresse}</Text> : null}
        </View>
      ))}
      <TexteEquilibre style={ps.sectionSub}>
        {t('commande.retractationInfo', 'Droit de rétractation de 14 jours pour les livraisons, sauf exceptions légales (produits frais ou périssables, biens personnalisés…).') + ' '}
        <Text style={[ps.sectionSub, { color: THEME.terraDark, fontWeight: '600' }]} onPress={() => Linking.openURL(LEGAL_URLS.terms).catch(() => {})} accessibilityRole="link">
          {t('commande.retractationDetailsCgv', 'Détails dans les CGV.')}
        </Text>
      </TexteEquilibre>
    </View>
  );
}

export function CaseCGV({ cochee, onBasculer, t }) {
  return (
    <View style={ps.caseLigne}>
      <TouchableOpacity onPress={onBasculer} activeOpacity={0.8} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!cochee }} accessibilityLabel={t('commande.accepteCgv')}>
        <View style={[ps.caseBoite, cochee && ps.caseBoiteOn]}>
          {cochee ? <Ionicons name="checkmark" size={15} color={MARCHE.blanc} /> : null}
        </View>
      </TouchableOpacity>
      <TexteEquilibre style={ps.caseTxt} onPress={onBasculer}>
        {t('commande.accepteCgvDebut')}
        <Text style={ps.lien} onPress={() => Linking.openURL(LEGAL_URLS.terms).catch(() => {})} accessibilityRole="link">
          {t('commande.cgv')}
        </Text>
      </TexteEquilibre>
    </View>
  );
}

// « Besoin d'aide ? Commencer un chat » : ouvre le chat du support Pearl
// Streets (ChatAide), qui propose l'e-mail si le chat n'est pas possible.
export function BesoinAide({ t }) {
  const [chat, setChat] = React.useState(false);
  return (
    <View style={ps.aide}>
      <Ionicons name="help-buoy-outline" size={22} color={THEME.ink} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={ps.aideTitre}>{t('commande.besoinAide')}</Text>
        <TexteEquilibre style={ps.aideTxt}>{t('commande.besoinAideChat')}</TexteEquilibre>
      </View>
      <TouchableOpacity onPress={() => setChat(true)} activeOpacity={0.9}
        style={[ps.btnBlanc, { height: TAILLES.boutonPetit, paddingHorizontal: 16 }]} accessibilityRole="button">
        <Text style={[ps.btnBlancTxt, TYPO.boutonPetit]} numberOfLines={1}>{t('commande.commencerChat')}</Text>
      </TouchableOpacity>
      {chat ? (
        <Modal visible animationType="slide" onRequestClose={() => setChat(false)}>
          <ChatAide onFermer={() => setChat(false)} t={t} />
        </Modal>
      ) : null}
    </View>
  );
}

// Bouton fixe en bas de la feuille : la marge du bas vient de la zone sûre
// (barre système Android, barre d'accueil iPhone), jamais en double.
export function BoutonBasFixe({ libelle, onPress, chargement, inactif, secondaire, t: _t }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[ps.piedFixe, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <TouchableOpacity onPress={onPress} disabled={chargement} activeOpacity={0.9}
        style={[ps.btnNoir, inactif && ps.btnInactif]} accessibilityRole="button" accessibilityLabel={libelle}
        accessibilityState={{ disabled: !!inactif || !!chargement }}>
        {chargement ? <ActivityIndicator color={MARCHE.blanc} /> : <Text style={ps.btnNoirTxt} numberOfLines={1}>{libelle}</Text>}
      </TouchableOpacity>
      {secondaire || null}
    </View>
  );
}
