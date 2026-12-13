// Pop-up de proposition d'abonnement Pearl One : trois formules en onglets (la formule du milieu mise en avant), prix en grand,
// prix ensuite et garantie en petit, avantages clés, « Tout comparer » repliable, et un bouton qui ouvre la page d'abonnement du site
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
  lignesEnPlus,
  tableauComparaison,
  formuleRecommandee,
} from './formulesLogique';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const RAISONS = ['personnes', 'ia', 'photo', 'sante'];

const ouvrirUrl = (url) => {
  Promise.resolve()
    .then(() => Linking.openURL(url))
    .catch(() => null);
};

const MAX_CLES = 6; // avantages cités sous le prix : le reste est dans « Tout comparer »

function Coche({ l, t }) {
  return (
    <View style={s.ligne}>
      <Ionicons name="checkmark" size={15} color={T.ink} style={s.coche} />
      <TexteEquilibre style={s.ligneTxt}>{t(`formules.av.${l.cle}`, l.params)}</TexteEquilibre>
    </View>
  );
}

/** Formule choisie : prix en grand, prix ensuite et garantie en petit, 5 avantages clés. */
const Detail = memo(function Detail({ f, formules, langue, t, recommandee, actuelle }) {
  const duree = dureeGarantie(f.garantieMois);
  const lancement = f.lancementActif && f.prixBase > f.prix;
  const date = lancement ? formaterDate(f.lancementJusquAu, langue) : '';
  const mois = t('formules.moisCourt');
  // Formule plus chère : seulement ce qu'elle ajoute à la précédente, la différence se voit tout de suite.
  const enPlus = lignesEnPlus(formules, f.code, langue);
  const lignes = enPlus.lignes.slice(0, MAX_CLES);
  const garantie = duree
    ? t('formules.garantie', { duree: t(`formules.${duree.cle}`, { count: duree.count }) })
    : '';
  return (
    <View style={s.detail} accessibilityRole="tabpanel">
      <View style={s.entete}>
        <Text style={s.nom} numberOfLines={1} maxFontSizeMultiplier={1.3}>
          {f.nom}
        </Text>
        {actuelle ? (
          <View style={s.badge}>
            <Text style={s.badgeTxt} numberOfLines={1}>{t('formules.votreFormule')}</Text>
          </View>
        ) : recommandee ? (
          <View style={[s.badge, s.badgeNoir]}>
            <Text style={[s.badgeTxt, { color: MARCHE.surAccent }]} numberOfLines={1}>{t('formules.recommandee')}</Text>
          </View>
        ) : null}
      </View>
      <View style={s.prixLigne}>
        <Text style={s.prix} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {formaterPrix(f.prix, langue)}
        </Text>
        <Text style={s.mois}>{mois}</Text>
      </View>
      {lancement || garantie ? (
        <TexteEquilibre style={s.note}>
          {[lancement ? t('formules.puis', { base: `${formaterPrix(f.prixBase, langue)}${mois}`, date }) : '', garantie]
            .filter(Boolean)
            .join(' ')}
        </TexteEquilibre>
      ) : null}
      <View style={s.liste}>
        {enPlus.base ? <Text style={s.enPlus}>{t('formules.enPlus', { nom: enPlus.base })}</Text> : null}
        {lignes.map((l) => (
          <Coche key={l.cle} l={l} t={t} />
        ))}
      </View>
    </View>
  );
});

/** « Comparer » : tableau, une colonne par formule, une ligne par avantage (coche, valeur ou tiret). */
const VALEUR = {
  personnes: (p) => String(p.n),
  livraison: (p) => String(p.n),
  xp: (p) => `x${p.n}`,
  avantPremiereH: (p) => `${p.n} h`,
};
const Comparaison = memo(function Comparaison({ formules, langue, t, code }) {
  const { colonnes, lignes } = tableauComparaison(formules, langue);
  const mois = t('formules.moisCourt');
  const valeur = (v) => {
    if (VALEUR[v.cle]) return VALEUR[v.cle](v.params);
    if (v.cle === 'sejourJour') return t('formules.parJour', { n: v.params.n });
    if (v.cle === 'sejourMois') return `${v.params.n}${mois}`;
    return String(v.params.n);
  };
  return (
    <View style={s.compare}>
      <View style={s.tLigne}>
        <View style={s.tLib} />
        {colonnes.map((f) => (
          <View key={f.code} style={[s.tCol, f.code === code && s.tColOn]}>
            <Text style={s.tNom} numberOfLines={1} maxFontSizeMultiplier={1.2}>{f.nom}</Text>
            <Text style={s.tPrix} numberOfLines={1} maxFontSizeMultiplier={1.2}>{formaterPrix(f.prix, langue)}</Text>
          </View>
        ))}
      </View>
      {lignes.map((l) => (
        <View key={l.famille} style={[s.tLigne, s.tLigneBord]}>
          <Text style={[s.tLib, s.tLibTxt]} maxFontSizeMultiplier={1.3}>{t(`formules.ligne.${l.famille}`)}</Text>
          {l.cellules.map((c, i) => (
            <View key={colonnes[i].code} style={[s.tCol, colonnes[i].code === code && s.tColOn]}>
              {c && c.oui ? (
                <Ionicons name="checkmark" size={17} color={T.ink} accessibilityLabel={t(`formules.ligne.${l.famille}`)} />
              ) : c && c.val ? (
                <Text style={s.tVal} numberOfLines={1} maxFontSizeMultiplier={1.2}>{valeur(c.val)}</Text>
              ) : (
                <Text style={s.tVide}>–</Text>
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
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
  const [tout, setTout] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;
    let vivant = true;
    setFormules(null);
    setTout(false);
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
      <TexteEquilibre style={s.paiement}>{t('formules.paiement')}</TexteEquilibre>
    </View>
  );

  return (
    <Feuille visible={visible} onClose={onClose} titre={t('formules.titre')} pied={pied} titreCentre>
      <TexteEquilibre style={s.intro}>{intro}</TexteEquilibre>
      {formules === null ? (
        <View style={s.centre}>
          <ActivityIndicator size="small" color={T.ink} />
          <Text style={s.muet}>{t('formules.chargement')}</Text>
        </View>
      ) : null}
      {formules && !formules.length ? <TexteEquilibre style={s.muet}>{t('formules.erreur')}</TexteEquilibre> : null}
      {liste.length ? (
        <View style={s.onglets} accessibilityRole="tablist">
          {liste.map((f) => {
            const on = f.code === code;
            return (
              <TouchableOpacity
                key={f.code}
                onPress={() => setCode(f.code)}
                activeOpacity={0.85}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${f.nom}, ${formaterPrix(f.prix, langue)}${t('formules.moisCourt')}`}
                style={[s.onglet, on && s.ongletOn]}
              >
                <Text
                  style={[s.ongletNom, on && s.ongletTxtOn]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  {f.nom}
                </Text>
                <Text
                  style={[s.ongletPrix, on && s.ongletTxtOn]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  {formaterPrix(f.prix, langue)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
      {choisie ? (
        <Detail
          f={choisie}
          formules={liste}
          langue={langue}
          t={t}
          recommandee={choisie.code === reco && liste.length > 1}
          actuelle={choisie.code === actuelle}
        />
      ) : null}
      {liste.length > 1 ? (
        <TouchableOpacity
          onPress={() => setTout((v) => !v)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: tout }}
          style={s.toutBtn}
        >
          <Text style={s.toutTxt} numberOfLines={1}>{tout ? t('formules.reduire') : t('formules.comparerN', { count: liste.length })}</Text>
          <Ionicons name={tout ? 'chevron-up' : 'chevron-down'} size={16} color={T.ink} />
        </TouchableOpacity>
      ) : null}
      {tout && liste.length > 1 ? <Comparaison formules={liste} langue={langue} t={t} code={code} /> : null}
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

const s = creerStyles(() => ({
  intro: { fontSize: 14, lineHeight: 20, color: T.muted, marginBottom: 12 },
  centre: { alignItems: 'center', paddingVertical: 28 },
  muet: { marginTop: 12, fontSize: 13, lineHeight: 19, color: T.muted },
  onglets: {
    flexDirection: 'row',
    backgroundColor: T.subtle,
    borderRadius: RAYON.segment,
    padding: 4,
  },
  onglet: {
    flex: 1,
    minHeight: 52,
    borderRadius: RAYON.segmentInterieur,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  ongletOn: { backgroundColor: T.noir },
  ongletNom: { ...TYPO.boutonPetit, color: T.ink },
  ongletPrix: { fontSize: 12, color: T.muted, marginTop: 1, fontVariant: ['tabular-nums'] },
  ongletTxtOn: { color: MARCHE.surAccent },
  detail: { paddingTop: 16, paddingBottom: 4 },
  toutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginTop: 4,
  },
  toutTxt: { ...TYPO.boutonPetit, color: T.ink, marginRight: 8 },
  compare: { borderTopWidth: 1, borderTopColor: T.border, paddingTop: 4, marginBottom: 8 },
  tLigne: { flexDirection: 'row', alignItems: 'center' },
  tLigneBord: { borderTopWidth: 1, borderTopColor: T.border },
  tLib: { flex: 1.6, paddingVertical: 10, paddingRight: 6 },
  tLibTxt: { fontSize: 13, lineHeight: 17, color: T.ink },
  tCol: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, alignSelf: 'stretch' },
  tColOn: { backgroundColor: T.subtle },
  tNom: { fontSize: 13, fontWeight: '700', color: T.ink },
  tPrix: { fontSize: 12, color: T.muted, marginTop: 1 },
  tVal: { fontSize: 13.5, fontWeight: '700', color: T.ink },
  tVide: { fontSize: 14, color: T.muted },
  entete: { flexDirection: 'row', alignItems: 'center' },
  nom: { flexShrink: 1, fontSize: 19, fontWeight: '700', color: T.ink },
  badge: {
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginLeft: 8,
    flexShrink: 0,
  },
  badgeNoir: { backgroundColor: T.noir, borderColor: T.noir },
  badgeTxt: { fontSize: 11, fontWeight: '700', color: T.ink, letterSpacing: 0.3 },
  prixLigne: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4 },
  prix: { fontSize: 36, fontWeight: '700', color: T.ink, flexShrink: 0, fontVariant: ['tabular-nums'] },
  mois: { fontSize: 14, color: T.muted, marginLeft: 4, flexShrink: 0 },
  note: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginTop: 2 },
  liste: { marginTop: 12 },
  ligne: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 7 },
  coche: { marginTop: 2, marginRight: 8 },
  ligneTxt: { flex: 1, fontSize: 13.5, lineHeight: 19, color: T.ink },
  enPlus: { fontSize: 13.5, lineHeight: 19, fontWeight: '700', color: T.ink, marginBottom: 2 },
  pied: { paddingTop: 12 },
  bouton: {
    minHeight: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: T.noir,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  boutonTxt: { ...TYPO.bouton, color: MARCHE.surAccent },
  paiement: { fontSize: 12, lineHeight: 17, color: T.muted, textAlign: 'center', marginTop: 8 },
}));
