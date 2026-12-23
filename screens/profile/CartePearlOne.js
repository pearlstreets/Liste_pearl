// Profil : ligne « Pearl One · dès X/mois » qui ouvre le pop-up des 3 formules.
// Voir les formules ne demande pas de compte (plans/ est public) ; s'abonner se fait sur le site, connecté.
// Avec ou sans compte : ligne (`integre`) du groupe « Mes achats » ; connecté, le statut « Membre » n'apparaît que si le serveur l'a déjà donné
// (lireDroitsPearlOne, cache 6 h), sinon le prix de départ comme sans compte.
// Connecté avec un solde de cagnotte Pearl Streets : une ligne « Ma cagnotte » sous Pearl One,
// relue après chaque paiement (CAGNOTTE_CHANGE). Hors ligne ou solde nul : aucune ligne.
import React, { useEffect, useState } from 'react';
import { View, DeviceEventEmitter } from 'react-native';
import { useTranslation } from 'react-i18next';
import { profStyles } from './profStyles';
import RowReglage from './RowReglage';
import { PopupFormules } from '../../components/menus/pearlOne/PopupFormules';
import { useRelectureAuRetour } from '../../components/menus/pearlOne/useRelectureAuRetour';
import { formaterPrix, prixDepart } from '../../components/menus/pearlOne/formulesLogique';
import { chargerFormules, lireDroitsPearlOne, PEARL_ONE_CHANGE } from '../../services/pearlOne';
import { lireCagnotte, CAGNOTTE_CHANGE } from '../../services/cagnotte';
import { useCurrency } from '../../components/commun/devise';

export default function CartePearlOne({ integre = false, connecte = false, separateur = false }) {
  const { t, i18n } = useTranslation();
  const langue = (i18n && i18n.language) || 'fr';
  const [depart, setDepart] = useState(null);
  const [membre, setMembre] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [solde, setSolde] = useState(0);
  const { fmtPrice } = useCurrency();
  // Abonnement payé sur le site : au retour, statut relu et pop-up fermé.
  useRelectureAuRetour(ouvert, () => setOuvert(false));

  useEffect(() => {
    let vivant = true;
    chargerFormules()
      .then((l) => vivant && setDepart(prixDepart(l)))
      .catch(() => null);
    return () => {
      vivant = false;
    };
  }, []);

  useEffect(() => {
    if (!connecte) {
      setMembre(false);
      return undefined;
    }
    let vivant = true;
    lireDroitsPearlOne()
      .then((d) => vivant && setMembre(!!(d && d.membre)))
      .catch(() => null);
    const sub = DeviceEventEmitter.addListener(PEARL_ONE_CHANGE, (estMembre) => {
      if (vivant) setMembre(!!estMembre);
    });
    return () => {
      vivant = false;
      sub.remove();
    };
  }, [connecte]);

  useEffect(() => {
    if (!connecte) {
      setSolde(0);
      return undefined;
    }
    let vivant = true;
    lireCagnotte()
      .then((c) => vivant && setSolde(c ? c.solde : 0))
      .catch(() => null);
    const sub = DeviceEventEmitter.addListener(CAGNOTTE_CHANGE, (c) => {
      if (vivant && c) setSolde(c.solde);
    });
    return () => {
      vivant = false;
      sub.remove();
    };
  }, [connecte]);

  const valeur = membre
    ? t('profile.pearlOneMembre', 'Membre')
    : depart !== null
      ? t('profile.pearlOneDes', { prix: formaterPrix(depart, langue) })
      : t('menus.formules.voir');

  const ligne = (
    <RowReglage
      icone="diamond-outline"
      libelle="Pearl One"
      valeur={valeur}
      onPress={() => setOuvert(true)}
      separateur={separateur || (connecte && solde > 0)}
      accessibilityLabel={`Pearl One, ${valeur}`}
    />
  );
  const ligneCagnotte = connecte && solde > 0 ? (
    <RowReglage
      icone="wallet-outline"
      libelle={t('profile.cagnotte', 'Ma cagnotte')}
      valeur={fmtPrice(solde)}
      chevron={null}
      accessibilityRole="text"
      separateur={separateur}
    />
  ) : null;
  const popup = ouvert ? <PopupFormules visible onClose={() => setOuvert(false)} /> : null;

  if (integre) {
    return (
      <>
        {ligne}
        {ligneCagnotte}
        {popup}
      </>
    );
  }
  return (
    <View style={[profStyles.section, { marginTop: 0 }]}>
      <View style={profStyles.settingsCard}>
        {ligne}
        {ligneCagnotte}
      </View>
      {popup}
    </View>
  );
}
