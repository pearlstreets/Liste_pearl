// Pop-up de proposition d'abonnement Pearl One : trois formules en cartes, la formule du milieu mise en avant,
// tarif de lancement, prix ensuite, garantie, et un bouton qui ouvre la page d'abonnement du site
// (paiement sur le site, même compte). Ouvert par ouvrirPopupFormules(raison) depuis une fonction réservée.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  AppState,
  DeviceEventEmitter,
  Linking,
  StyleSheet,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, SERIF, TAILLES } from '../theme';
import useT from '../useT';
import Feuille from '../demander/Feuille';
import {
  OUVRIR_POPUP_FORMULES,
  URL_ABONNEMENT,
  urlFormule,
  chargerFormules,
  lireDroitsPearlOne,
} from '../../../services/pearlOne';
import {
  formaterPrix,
  formaterDate,
  dureeGarantie,
  lignesAvantages,
  formuleRecommandee,
} from './formulesLogique';

const RAISONS = ['personnes', 'ia', 'photo', 'sante'];

const ouvrirUrl = (url) => {
  Promise.resolve()
    .then(() => Linking.openURL(url))
    .catch(() => null);
};

const Carte = memo(function Carte({ f, langue, t, choisie, recommandee, actuelle, onPress }) {
  const duree = dureeGarantie(f.garantieMois);
  const lancement = f.lancementActif && f.prixBase > f.prix;
  const date = lancement ? formaterDate(f.lancementJusquAu, langue) : '';
  const mois = t('formules.moisCourt');
  const lignes = lignesAvantages(f.avantages, langue);
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="radio"
      accessibilityState={{ selected: choisie }}
      accessibilityLabel={`${f.nom}, ${formaterPrix(f.prix, langue)}${mois}`}
      style={[s.carte, recommandee && s.carteReco, choisie && s.carteOn]}
    >
      <View style={s.entete}>
        <Text style={s.nom} numberOfLines={1} maxFontSizeMultiplier={1.3}>
          {f.nom}
        </Text>
        {actuelle ? (
          <View style={s.badge}>
            <Text style={s.badgeTxt}>{t('formules.votreFormule')}</Text>
          </View>
        ) : recommandee ? (
          <View style={[s.badge, s.badgeNoir]}>
            <Text style={[s.badgeTxt, { color: '#fff' }]}>{t('formules.recommandee')}</Text>
          </View>
        ) : null}
        <View style={[s.radio, choisie && s.radioOn]}>
          {choisie ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
        </View>
      </View>
      <View style={s.prixLigne}>
        <Text style={s.prix} maxFontSizeMultiplier={1.2}>
          {formaterPrix(f.prix, langue)}
        </Text>
        <Text style={s.mois}>{mois}</Text>
      </View>
      {lancement ? (
        <Text style={s.note}>
          {t('formules.lancement', {
            prix: `${formaterPrix(f.prix, langue)}${mois}`,
            base: `${formaterPrix(f.prixBase, langue)}${mois}`,
            date,
          })}
          {duree
            ? ` ${t('formules.garantie', { duree: t(`formules.${duree.cle}`, { count: duree.count }) })}`
            : ''}
        </Text>
      ) : null}
      <View style={s.liste}>
        {lignes.map((l) => (
          <View key={l.cle} style={s.ligne}>
            <Ionicons name="checkmark" size={15} color={T.ink} style={s.coche} />
            <Text style={s.ligneTxt}>{t(`formules.av.${l.cle}`, l.params)}</Text>
          </View>
        ))}
      </View>
    </TouchableOpacity>
  );
});

/** Contenu et feuille. `raison` : pourquoi le pop-up s'ouvre (phrase d'introduction). */
export function PopupFormules({ visible, raison, onClose }) {
  const t = useT();
  const { i18n } = useTranslation();
  const langue = (i18n && i18n.language) || 'fr';
  const [formules, setFormules] = useState(null); // null = chargement
  const [actuelle, setActuelle] = useState(null);
  const [code, setCode] = useState(null);

  useEffect(() => {
    if (!visible) return undefined;
    let vivant = true;
    setFormules(null);
    chargerFormules()
      .then((l) => {
        if (!vivant) return;
        setFormules(l);
        setCode((c) => (c && l.some((f) => f.code === c) ? c : formuleRecommandee(l)));
      })
      .catch(() => vivant && setFormules([]));
    lireDroitsPearlOne()
      .then((d) => vivant && setActuelle(d && d.membre ? d.formule : null))
      .catch(() => null);
    return () => {
      vivant = false;
    };
  }, [visible]);

  const reco = useMemo(() => formuleRecommandee(formules), [formules]);
  const choisie = formules && formules.find((f) => f.code === code);
  const intro = RAISONS.includes(raison) ? t(`formules.raison.${raison}`) : t('formules.intro');
  const liste = formules || [];

  const valider = useCallback(() => {
    ouvrirUrl(choisie ? urlFormule(choisie.code) : URL_ABONNEMENT);
  }, [choisie]);

  const pied = (
    <View style={s.pied}>
      {formules && formules.length && choisie ? (
        <TouchableOpacity
          onPress={choisie.code === actuelle ? undefined : valider}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={t('formules.choisir', { nom: choisie.nom })}
          accessibilityState={{ disabled: choisie.code === actuelle }}
          style={[s.bouton, choisie.code === actuelle && { opacity: 0.4 }]}
        >
          <Text style={s.boutonTxt} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {t('formules.choisir', { nom: choisie.nom })}
          </Text>
        </TouchableOpacity>
      ) : formules ? (
        <TouchableOpacity
          onPress={valider}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={t('formules.voir')}
          style={s.bouton}
        >
          <Text style={s.boutonTxt} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {t('formules.voir')}
          </Text>
        </TouchableOpacity>
      ) : null}
      <Text style={s.paiement}>{t('formules.paiement')}</Text>
    </View>
  );

  return (
    <Feuille visible={visible} onClose={onClose} titre={t('formules.titre')} pied={pied}>
      <Text style={s.intro}>{intro}</Text>
      {formules === null ? (
        <View style={s.centre}>
          <ActivityIndicator size="small" color={T.ink} />
          <Text style={s.muet}>{t('formules.chargement')}</Text>
        </View>
      ) : null}
      {formules && !formules.length ? <Text style={s.muet}>{t('formules.erreur')}</Text> : null}
      <View accessibilityRole="radiogroup">
        {liste.map((f) => (
          <Carte
            key={f.code}
            f={f}
            langue={langue}
            t={t}
            choisie={f.code === code}
            recommandee={f.code === reco && liste.length > 1}
            actuelle={f.code === actuelle}
            onPress={() => setCode(f.code)}
          />
        ))}
      </View>
    </Feuille>
  );
}

/** À monter une fois dans l'onglet Menus : ouvre le pop-up sur ouvrirPopupFormules(raison). */
export function PopupFormulesHost() {
  const [etat, setEtat] = useState({ visible: false, raison: null });
  const parti = useRef(false); // la page d'abonnement a été ouverte : au retour, on relit le statut
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(OUVRIR_POPUP_FORMULES, (e) => {
      parti.current = false;
      setEtat({ visible: true, raison: (e && e.raison) || null });
    });
    const app = AppState.addEventListener('change', (st) => {
      if (st === 'background' || st === 'inactive') {
        if (etat.visible) parti.current = true;
        return;
      }
      if (st === 'active' && parti.current) {
        parti.current = false;
        lireDroitsPearlOne({ forcer: true })
          .then((d) => d && d.membre && setEtat((x) => ({ ...x, visible: false })))
          .catch(() => null);
      }
    });
    return () => {
      sub.remove();
      app.remove();
    };
  }, [etat.visible]);
  const fermer = useCallback(() => setEtat((x) => ({ ...x, visible: false })), []);
  if (!etat.visible) return null;
  return <PopupFormules visible raison={etat.raison} onClose={fermer} />;
}

export default PopupFormules;

const s = StyleSheet.create({
  intro: { fontSize: 14, lineHeight: 20, color: T.muted, marginBottom: 14 },
  centre: { alignItems: 'center', paddingVertical: 28 },
  muet: { marginTop: 10, fontSize: 13, lineHeight: 19, color: T.muted },
  carte: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginBottom: 12,
  },
  carteReco: { backgroundColor: T.subtle },
  carteOn: { borderWidth: 2, borderColor: T.noir, padding: 15 },
  entete: { flexDirection: 'row', alignItems: 'center' },
  nom: { flexShrink: 1, fontSize: 19, fontWeight: '700', color: T.ink, fontFamily: SERIF },
  badge: {
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: 10,
  },
  badgeNoir: { backgroundColor: T.noir, borderColor: T.noir },
  badgeTxt: { fontSize: 11, fontWeight: '700', color: T.ink, letterSpacing: 0.3 },
  radio: {
    marginLeft: 'auto',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: T.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: T.noir, borderColor: T.noir },
  prixLigne: { flexDirection: 'row', alignItems: 'baseline', marginTop: 8 },
  prix: { fontSize: 28, fontWeight: '700', color: T.ink, fontFamily: SERIF },
  mois: { fontSize: 14, color: T.muted, marginLeft: 4 },
  note: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginTop: 6 },
  liste: { marginTop: 12 },
  ligne: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 6 },
  coche: { marginTop: 2, marginRight: 8 },
  ligneTxt: { flex: 1, fontSize: 13.5, lineHeight: 19, color: T.ink },
  pied: { paddingTop: 10 },
  bouton: {
    minHeight: TAILLES.bouton,
    borderRadius: TAILLES.bouton / 2,
    backgroundColor: T.noir,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  boutonTxt: { fontSize: 15, fontWeight: '700', color: '#fff' },
  paiement: { fontSize: 12, lineHeight: 17, color: T.muted, textAlign: 'center', marginTop: 8 },
});
