// Profil : ligne « Pearl One · dès X/mois » qui ouvre le pop-up des 3 formules.
// Voir les formules ne demande pas de compte (plans/ est public) ; s'abonner se fait sur le site, connecté.
// Sans connexion : carte seule sous le hero. Connecté (`integre`) : ligne du groupe
// « Mon compte » ; le statut « Membre » n'apparaît que si le serveur l'a déjà donné
// (lireDroitsPearlOne, cache 6 h), sinon le prix de départ comme sans compte.
import React, { useEffect, useState } from 'react';
import { View, DeviceEventEmitter } from 'react-native';
import { useTranslation } from 'react-i18next';
import { profStyles } from './profStyles';
import RowReglage from './RowReglage';
import { PopupFormules } from '../../components/menus/pearlOne/PopupFormules';
import { formaterPrix, prixDepart } from '../../components/menus/pearlOne/formulesLogique';
import { chargerFormules, lireDroitsPearlOne, PEARL_ONE_CHANGE } from '../../services/pearlOne';

export default function CartePearlOne({ integre = false, connecte = false, separateur = false }) {
  const { t, i18n } = useTranslation();
  const langue = (i18n && i18n.language) || 'fr';
  const [depart, setDepart] = useState(null);
  const [membre, setMembre] = useState(false);
  const [ouvert, setOuvert] = useState(false);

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
      separateur={separateur}
      accessibilityLabel={`Pearl One, ${valeur}`}
    />
  );
  const popup = ouvert ? <PopupFormules visible onClose={() => setOuvert(false)} /> : null;

  if (integre) {
    return (
      <>
        {ligne}
        {popup}
      </>
    );
  }
  return (
    <View style={[profStyles.section, { marginTop: 0 }]}>
      <View style={profStyles.settingsCard}>{ligne}</View>
      {popup}
    </View>
  );
}
