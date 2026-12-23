// « Comparer ce panier », sous les boutiques du panier : 3 autres boutiques au plus, avec le total des mêmes
// articles, l'écart de prix et les modes de réception. Toucher une ligne ouvre le détail article par article.
import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE, TAILLES, RAYON, TYPO } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { creerStyles } from '../../../components/ui/apparence';
import { formatDistance } from '../../../lib/shopsCache';

const MODES = [['delivery', 'bicycle', 'cart.delivery'], ['collect', 'storefront', 'cart.collect'], ['drive', 'car', 'drive.titre']];

/** Écart de prix en clair : « 2,10 € de moins », « 1,00 € de plus » ou « Même prix ». */
export function texteEcart(ecart, fmtPrice, t) {
  if (Math.abs(ecart) < 0.005) return t('panierCmp.memePrix');
  return t(ecart < 0 ? 'panierCmp.moins' : 'panierCmp.plus', { montant: fmtPrice(Math.abs(ecart)) });
}

/** Modes proposés pour sûr par la boutique ; le mode choisi au panier ressort. */
export function ModesOffre({ modes, mode, t }) {
  const connus = MODES.filter(([cle]) => modes && modes[cle] === true);
  if (!connus.length) return null;
  return (
    <View style={s.modes}>
      {connus.map(([cle, icone, texte]) => (
        <View key={cle} style={[s.mode, cle === mode && s.modeOn]}>
          <Ionicons name={icone} size={12} color={cle === mode ? MARCHE.terraDark : THEME.muted} />
          <Text style={[s.modeTxt, cle === mode && s.modeTxtOn]} numberOfLines={1}>{t(texte)}</Text>
        </View>
      ))}
    </View>
  );
}

function LigneOffre({ offre, mode, premiere, onPress, fmtPrice, t, langue }) {
  const d = offre.modes && offre.modes.km != null ? formatDistance(offre.modes.km, langue) : null;
  const sous = [t('panierCmp.trouves', { n: offre.trouves, total: offre.total }), d ? `${d.valeur} ${d.unite}` : ''].filter(Boolean).join(' · ');
  const ecart = texteEcart(offre.ecart, fmtPrice, t);
  return (
    <TouchableOpacity activeOpacity={0.75} onPress={onPress} style={[s.offre, !premiere && s.trait]} accessibilityRole="button"
      accessibilityLabel={`${offre.nom}, ${sous}, ${fmtPrice(offre.labas)}, ${ecart}`} accessibilityHint={t('panierCmp.detail')}>
      <View style={s.corps}>
        <Text style={s.nom} numberOfLines={1}>{offre.nom}</Text>
        <Text style={s.sous} numberOfLines={1}>{sous}</Text>
        <ModesOffre modes={offre.modes} mode={mode} t={t} />
      </View>
      <View style={s.cote}>
        <Text style={s.prix} numberOfLines={1}>{fmtPrice(offre.labas)}</Text>
        <Text style={[s.ecart, offre.ecart < -0.004 && s.ecartMoins]} numberOfLines={1}>{ecart}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={THEME.faint} style={s.chevron} />
    </TouchableOpacity>
  );
}

function CarteComparaison({ etat, offres, mode, onOuvrir, onRelancer, fmtPrice }) {
  const { t, i18n } = useTranslation();
  if (etat === 'rien') return null;
  return (
    <View style={s.carte}>
      <Text style={s.titre} accessibilityRole="header">{t('panierCmp.titre')}</Text>
      {etat === 'recherche' ? (
        <View style={s.etat}>
          <ActivityIndicator size="small" color={THEME.muted} />
          <Text style={[s.etatTxt, { marginLeft: 10 }]}>{t('panierCmp.recherche')}</Text>
        </View>
      ) : etat === 'echec' ? (
        <TouchableOpacity activeOpacity={0.7} onPress={onRelancer} style={s.etat} accessibilityRole="button">
          <Ionicons name="refresh" size={18} color={THEME.ink} />
          <Text style={[s.etatTxt, { marginLeft: 10 }]}>{t('panierCmp.echec')}</Text>
        </TouchableOpacity>
      ) : offres.length ? (
        <>
          <Text style={s.intro}>{t('panierCmp.intro')}</Text>
          {offres.map((o, i) => (
            <LigneOffre key={String(o.id)} offre={o} mode={mode} premiere={i === 0} onPress={() => onOuvrir(o.id)} fmtPrice={fmtPrice} t={t} langue={i18n.language} />
          ))}
        </>
      ) : (
        <Text style={[s.etatTxt, { marginTop: 6 }]}>{t('panierCmp.aucune')}</Text>
      )}
    </View>
  );
}

export default React.memo(CarteComparaison);

const s = creerStyles(() => ({
  carte: { backgroundColor: THEME.card, borderRadius: TAILLES.rayonCarte, borderWidth: 1, borderColor: THEME.border, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, marginHorizontal: TAILLES.marge, marginTop: 12 },
  titre: { fontSize: 17, fontWeight: '800', color: THEME.ink },
  intro: { ...TYPO.detail, color: THEME.muted, marginTop: 2, marginBottom: 4 },
  etat: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  etatTxt: { ...TYPO.detail, color: THEME.muted, flexShrink: 1 },
  offre: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 64 },
  trait: { borderTopWidth: 1, borderTopColor: THEME.border },
  corps: { flex: 1, minWidth: 0 },
  nom: { fontSize: 15, fontWeight: '700', color: THEME.ink },
  sous: { fontSize: 13, color: THEME.muted, marginTop: 2 },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  mode: { flexDirection: 'row', alignItems: 'center', height: 24, paddingHorizontal: 8, borderRadius: 8, backgroundColor: THEME.subtle, gap: 4 },
  modeOn: { backgroundColor: MARCHE.terraSoft },
  modeTxt: { fontSize: 12, fontWeight: '600', color: THEME.muted },
  modeTxtOn: { color: MARCHE.terraDark },
  cote: { alignItems: 'flex-end', marginLeft: 12, flexShrink: 0, maxWidth: '45%' },
  prix: { fontSize: 16, fontWeight: '800', color: THEME.ink },
  ecart: { fontSize: 12, fontWeight: '700', color: THEME.muted, marginTop: 2 },
  ecartMoins: { color: MARCHE.terraDark },
  chevron: { marginLeft: 6, borderRadius: RAYON.petit },
}));
