// « Inviter par un lien » : crée le lien de « Ma liste » et ouvre la feuille de partage du téléphone. Une fois créé,
// le lien peut être désactivé ici. Sans compte : connexion, puis la feuille de partage revient (ListScreen).
// `onInvite` : le lien vient d'être partagé.
import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { MARCHE, TYPO } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { lstyles } from '../../components/commun/lstyles';
import { Ionicons } from '../../components/ui/IoniconsSens';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { creerLienInvitation, desactiverLienInvitation, lienCreeActif } from '../../services/invitationListe';
import { partager } from '../../services/partageApp';
import { withLink } from '../../lib/menus/partage';

const MESSAGE = {
  horsLigne: 'common.erreurReseau',
  compte: 'invitationLien.compteClient',
  erreur: 'invitationLien.erreur',
  desactive: 'invitationLien.desactive',
};

export default function InviterParLien({ t, isLoggedIn, onConnexion, onInvite }) {
  const [occupe, setOccupe] = React.useState(''); // 'creer' | 'desactiver'
  const [actif, setActif] = React.useState(false);
  const [retour, setRetour] = React.useState(''); // clé de MESSAGE
  const vivant = React.useRef(true);
  React.useEffect(() => {
    vivant.current = true;
    if (isLoggedIn) lienCreeActif().then((v) => vivant.current && setActif(v));
    else setActif(false);
    return () => {
      vivant.current = false;
    };
  }, [isLoggedIn]);

  const inviter = async () => {
    if (occupe) return;
    if (!isLoggedIn) {
      onConnexion();
      return;
    }
    setOccupe('creer');
    setRetour('');
    const r = await creerLienInvitation();
    if (!vivant.current) return;
    setOccupe('');
    if (r.etat === 'auth') {
      onConnexion();
      return;
    }
    if (r.etat !== 'ok') {
      setRetour(r.etat);
      return;
    }
    setActif(true);
    const envoye = await partager({ message: withLink(t('invitationLien.message'), r.url) });
    if (envoye && vivant.current && onInvite) onInvite();
  };

  const desactiver = async () => {
    if (occupe) return;
    setOccupe('desactiver');
    setRetour('');
    const r = await desactiverLienInvitation();
    if (!vivant.current) return;
    setOccupe('');
    if (r.etat === 'auth') {
      onConnexion();
      return;
    }
    if (r.etat === 'ok') setActif(false);
    setRetour(r.etat === 'ok' ? 'desactive' : r.etat);
  };

  return (
    <View style={{ marginBottom: 20 }}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={inviter}
        disabled={!!occupe}
        style={[lstyles.cta, occupe === 'creer' && { opacity: 0.5 }]}
        accessibilityRole="button"
        accessibilityState={{ busy: occupe === 'creer', disabled: !!occupe }}
      >
        {occupe === 'creer' ? (
          <ActivityIndicator size="small" color={MARCHE.surAccent} />
        ) : (
          <Ionicons name="link-outline" size={18} color={MARCHE.surAccent} />
        )}
        <Text style={lstyles.ctaTxt} numberOfLines={1}>{t('invitationLien.inviter')}</Text>
      </TouchableOpacity>
      <TexteEquilibre style={{ color: THEME.faint, marginTop: 8 }}>{t('invitationLien.aide')}</TexteEquilibre>
      {retour ? (
        <View accessibilityLiveRegion="polite">
          <TexteEquilibre style={{ color: retour === 'desactive' ? THEME.ink : THEME.danger, marginTop: 8 }}>
            {t(MESSAGE[retour] || MESSAGE.erreur)}
          </TexteEquilibre>
        </View>
      ) : null}
      {actif ? (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={desactiver}
          disabled={!!occupe}
          style={{ minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' }}
          accessibilityRole="button"
          accessibilityState={{ busy: occupe === 'desactiver', disabled: !!occupe }}
        >
          {occupe === 'desactiver' ? (
            <ActivityIndicator size="small" color={THEME.muted} />
          ) : (
            <Text style={{ color: THEME.muted, ...TYPO.boutonPetit }} numberOfLines={1}>{t('invitationLien.desactiver')}</Text>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
