// Feuille « X vous invite à sa liste » : Rejoindre ou Plus tard. Calque et non fenêtre native : iOS n'en affiche
// pas deux à la fois. Chaque refus du serveur a son message.
import React from 'react';
import { ActivityIndicator, BackHandler, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { THEME } from '../commun/theme';
import { lstyles } from '../commun/lstyles';
import { MARCHE } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import { Ionicons } from '../ui/IoniconsSens';
import ImageCache from '../ui/ImageCache';
import TexteEquilibre from '../ui/TexteEquilibre';
import { lireInvitation, rejoindreInvitation } from '../../services/invitationListe';
import { noterPartage } from '../../services/partageApp';

// Réponses définitives : la feuille n'a plus qu'un bouton, l'invitation est oubliée.
export const MESSAGE_FIN = {
  expire: 'invitationLien.expire',
  own: 'invitationLien.own',
  blocked: 'invitationLien.blocked',
  full: 'invitationLien.full',
  compte: 'invitationLien.compteClient',
};

export default function FeuilleInvitation({ code, connecte, onCompte, onPlusTard, onFini }) {
  const { t } = useTranslation();
  const [info, setInfo] = React.useState(null); // null = lecture en cours
  const [envoi, setEnvoi] = React.useState(false);
  const [fin, setFin] = React.useState(''); // clé de MESSAGE_FIN
  const [echec, setEchec] = React.useState(''); // 'horsLigne' | 'erreur'
  const vivant = React.useRef(true);
  const enCours = React.useRef(false);

  const lire = React.useCallback(async () => {
    setInfo(null);
    setEchec('');
    const r = await lireInvitation(code);
    if (!vivant.current) return;
    if (r.etat === 'expire') setFin('expire');
    else if (r.etat !== 'ok') setEchec(r.etat);
    setInfo(r);
  }, [code]);

  React.useEffect(() => {
    vivant.current = true;
    lire();
    return () => {
      vivant.current = false;
    };
  }, [lire]);

  const fermer = fin ? onFini : onPlusTard;
  const fermerRef = React.useRef(fermer);
  fermerRef.current = fermer;
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!enCours.current) fermerRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const rejoindre = async () => {
    if (enCours.current) return;
    if (!connecte) {
      onCompte();
      return;
    }
    enCours.current = true;
    setEnvoi(true);
    setEchec('');
    const r = await rejoindreInvitation(code);
    enCours.current = false;
    if (r.etat === 'ok') {
      noterPartage('invitation_acceptee');
      onFini();
      require('../../services/pushToucher').ouvrirListeDe(r.proprietaire);
      return;
    }
    if (!vivant.current) return;
    setEnvoi(false);
    if (r.etat === 'auth') onCompte();
    else if (MESSAGE_FIN[r.etat]) setFin(r.etat);
    else setEchec(r.etat);
  };

  const lu = !!info && info.etat === 'ok';
  const titre = fin
    ? t('invitationLien.titreFin')
    : lu && info.nom
      ? t('invitationLien.titre', { nom: info.nom })
      : t('invitationLien.titreSansNom');
  const message = fin
    ? t(MESSAGE_FIN[fin])
    : echec
      ? t(echec === 'horsLigne' ? 'common.erreurReseau' : 'invitationLien.erreur')
      : t(connecte ? 'invitationLien.explication' : 'invitationLien.explicationCompte');
  const principal = fin
    ? { label: t('common.ok'), faire: onFini }
    : lu
      ? { label: t('invitationLien.rejoindre'), faire: rejoindre }
      : { label: t('common.reessayer'), faire: lire };
  const charge = envoi || (!info && !fin);

  return (
    <View style={s.voile} accessibilityViewIsModal>
      <View style={[lstyles.modalBox, s.carte]}>
        {lu && info.photo && !fin ? (
          // image-taille-ok: rond fixe de 64 points
          <ImageCache source={{ uri: info.photo }} style={s.rond} />
        ) : (
          <View style={[s.rond, s.rondVide]}>
            <Ionicons name={fin ? 'link-outline' : 'people-outline'} size={28} color={THEME.ink} />
          </View>
        )}
        <TexteEquilibre style={s.titre} accessibilityRole="header">
          {titre}
        </TexteEquilibre>
        <View accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch' }}>
          <TexteEquilibre style={s.message}>{message}</TexteEquilibre>
        </View>
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={principal.faire}
          disabled={charge}
          style={[lstyles.cta, s.bouton]}
          accessibilityRole="button"
          accessibilityLabel={principal.label}
          accessibilityState={{ busy: charge, disabled: charge }}
        >
          {charge ? (
            <ActivityIndicator size="small" color={MARCHE.surAccent} />
          ) : (
            <Text style={[lstyles.ctaTxt, { marginLeft: 0 }]} numberOfLines={1}>
              {principal.label}
            </Text>
          )}
        </TouchableOpacity>
        {fin ? null : (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onPlusTard}
            disabled={envoi}
            style={s.plusTard}
            accessibilityRole="button"
          >
            <Text style={s.plusTardTxt} numberOfLines={1}>
              {t('shops.plusTard')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  voile: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 900,
    elevation: 900,
    backgroundColor: MARCHE.voile,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  carte: { width: '100%', maxWidth: 440, alignItems: 'center' },
  rond: { width: 64, height: 64, borderRadius: 32, marginBottom: 16 },
  rondVide: { backgroundColor: THEME.subtle, alignItems: 'center', justifyContent: 'center' },
  titre: { fontSize: 20, fontWeight: '700', color: THEME.ink, textAlign: 'center' },
  message: { fontSize: 15, lineHeight: 21, color: THEME.muted, textAlign: 'center', marginTop: 8 },
  bouton: { alignSelf: 'stretch', marginTop: 24 },
  plusTard: { minHeight: 44, minWidth: 88, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  plusTardTxt: { fontSize: 15, fontWeight: '600', color: THEME.muted },
}));
