// Profil sans connexion : une ligne « Pearl One · dès X/mois » qui ouvre le pop-up des 3 formules.
// Voir les formules ne demande pas de compte (plans/ est public) ; s'abonner se fait sur le site, connecté.
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { THEME } from '../../components/commun/theme';
import { profStyles } from './profStyles';
import { PopupFormules } from '../../components/menus/pearlOne/PopupFormules';
import { formaterPrix, prixDepart } from '../../components/menus/pearlOne/formulesLogique';
import { chargerFormules } from '../../services/pearlOne';

export default function CartePearlOne() {
  const { t, i18n } = useTranslation();
  const langue = (i18n && i18n.language) || 'fr';
  const [depart, setDepart] = useState(null);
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

  const valeur =
    depart !== null
      ? t('profile.pearlOneDes', { prix: formaterPrix(depart, langue) })
      : t('menus.formules.voir');

  return (
    <View style={[profStyles.section, { marginTop: 0 }]}>
      <View style={profStyles.settingsCard}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setOuvert(true)}
          style={profStyles.settingRow}
          accessibilityRole="button"
          accessibilityLabel={`Pearl One, ${valeur}`}
        >
          <View style={profStyles.settingIcon}>
            <Ionicons name="diamond-outline" size={19} color={THEME.ink} />
          </View>
          <View style={profStyles.settingBody}>
            <Text style={profStyles.settingLabel}>Pearl One</Text>
            <Text style={profStyles.settingValue} numberOfLines={1}>
              {valeur}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={THEME.faint} />
        </TouchableOpacity>
      </View>
      {ouvert ? <PopupFormules visible onClose={() => setOuvert(false)} /> : null}
    </View>
  );
}
