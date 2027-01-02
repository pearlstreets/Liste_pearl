// Bouton « … » de l'avis d'une autre personne : la signaler (4 motifs) ou la bloquer, après confirmation.
import React, { memo } from 'react';
import { Alert } from 'react-native';
import { FeuilleActions } from '../Sheets';
import useT from '../useT';
import { MOTIFS_SIGNALEMENT } from '../../../lib/menus/avis';

const TEXTE_MOTIF = {
  spam: { icon: 'megaphone-outline', cle: 'avis.signalerSpam' },
  injurieux: { icon: 'warning-outline', cle: 'avis.signalerInjurieux' },
  hors_sujet: { icon: 'help-circle-outline', cle: 'avis.signalerHorsSujet' },
  autre: { icon: 'ellipsis-horizontal', cle: 'avis.signalerAutre' },
};

export default memo(function AvisActions({ avis }) {
  const t = useT();
  const m = avis.menu;
  if (!m) return null;
  const dire = (code, reussi) => {
    if (code === 'auth') return; // la connexion s'ouvre
    const cle = !code
      ? reussi
      : code === 'customer_account_required'
        ? 'avis.erreurCompte'
        : 'avis.signalerErreur';
    Alert.alert(t(cle));
  };
  if (m.motifs) {
    return (
      <FeuilleActions
        key="motifs"
        titre={t('avis.signalerMotif')}
        actions={MOTIFS_SIGNALEMENT.map((motif) => ({
          key: motif,
          icon: TEXTE_MOTIF[motif].icon,
          label: t(TEXTE_MOTIF[motif].cle),
          onPress: () => avis.signaler(m.avis, motif).then((code) => dire(code, 'avis.signalerMerci')),
        }))}
        onClose={avis.fermerMenu}
      />
    );
  }
  const confirmerBlocage = () =>
    Alert.alert(t('avis.bloquerTitre'), t('avis.bloquerTexte'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('avis.bloquerConfirmer'),
        style: 'destructive',
        onPress: () => avis.bloquer(m.avis).then((code) => dire(code, 'avis.bloquerFait')),
      },
    ]);
  return (
    <FeuilleActions
      key="menu"
      titre={m.avis.prenom || t('avis.anonyme')}
      actions={[
        { key: 'signaler', icon: 'flag-outline', label: t('avis.signaler'), onPress: () => avis.choisirMotif(m.avis) },
        { key: 'bloquer', icon: 'ban-outline', label: t('avis.bloquer'), danger: true, onPress: confirmerBlocage },
      ]}
      onClose={avis.fermerMenu}
    />
  );
});
