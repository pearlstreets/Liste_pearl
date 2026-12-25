// Profil > Modifier le profil : pseudo, prénom, nom, e-mail et mot de passe.
// Les champs sont repris du profil à chaque ouverture ; l'enregistrement
// (serveur puis appareil) reste dans ProfileScreen via `onEnregistrer`.
import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Platform, KeyboardAvoidingView, ActivityIndicator, Animated } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur } from '../../../components/ui/zonesSures';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { profStyles } from '../profStyles';
import EnTeteModale from './EnTeteModale';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import SecuriteCompte from './SecuriteCompte';

export default function ModaleEditionProfil({ visible, profile, onClose, onDismiss, onEnregistrer }) {
  const { t } = useTranslation();
  const [nom, setNom] = React.useState('');
  const [prenom, setPrenom] = React.useState('');
  const [pseudo, setPseudo] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [envoi, setEnvoi] = React.useState(false);
  const vivant = React.useRef(true);
  React.useEffect(() => () => { vivant.current = false; }, []);

  // Champs repris du profil à l'ouverture (comme avant).
  React.useEffect(() => {
    if (!visible) return;
    const p = profile || {};
    setNom(p.nom || ''); setPrenom(p.prenom || ''); setPseudo(p.pseudo || ''); setEmail(p.email || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const enregistrer = async () => {
    if (envoi || !onEnregistrer) return;
    setEnvoi(true);
    try {
      await onEnregistrer({ nom: nom.trim(), prenom: prenom.trim(), pseudo: pseudo.trim(), email: email.trim() });
    } catch {}
    if (vivant.current) setEnvoi(false);
  };

  // Haut de la page : toucher la poignée ou glisser vers le bas ferme (comme la flèche).
  const glisser = useGlisserPourFermer(onClose);
  // Boutons du bas au-dessus de la barre d'accueil / barre Android (zones lues dans la Modal).
  const zones = useSafeAreaInsets();

  return (
    <Modal figer onRequestClose={onClose} onDismiss={onDismiss} visible={visible} animationType="slide">
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <EnTeteModale titre={t('profile.editProfile')} onRetour={onClose} glisser={glisser} />
            <ScrollView contentContainerStyle={[profStyles.modalContenuForm, { paddingBottom: 20 + basSur(zones, 0) }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={profStyles.fieldGroup}>
                <Text style={profStyles.fieldLabel}>{t('profile.pseudo')}</Text>
                <TextInput value={pseudo} onChangeText={setPseudo} placeholder={t('profile.pseudoPlaceholder')}
                  placeholderTextColor={THEME.faint} style={profStyles.field} />
              </View>

              <View style={profStyles.fieldGroup}>
                <Text style={profStyles.fieldLabel}>{t('profile.firstName')}</Text>
                <TextInput value={prenom} onChangeText={setPrenom} placeholder={t('profile.firstNamePlaceholder')}
                  placeholderTextColor={THEME.faint} style={profStyles.field} />
              </View>

              <View style={profStyles.fieldGroup}>
                <Text style={profStyles.fieldLabel}>{t('profile.lastName')}</Text>
                <TextInput value={nom} onChangeText={setNom} placeholder={t('profile.lastNamePlaceholder')}
                  placeholderTextColor={THEME.faint} style={profStyles.field} />
              </View>

              <View style={profStyles.fieldGroup}>
                <Text style={profStyles.fieldLabel}>{t('profile.email')}</Text>
                <TextInput value={email} onChangeText={setEmail} placeholder={t('profile.emailPlaceholder')} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none"
                  placeholderTextColor={THEME.faint} style={profStyles.field} />
              </View>

              {visible ? <SecuriteCompte /> : null}

              <View style={profStyles.btnRow}>
                <TouchableOpacity activeOpacity={0.85} onPress={onClose} style={[profStyles.cancelBtn, profStyles.annulerSecondaire]}>
                  <Text numberOfLines={1} style={[profStyles.cancelBtnTxt, profStyles.annulerSecondaireTxt]}>{t('profile.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.85} onPress={enregistrer} disabled={envoi} style={profStyles.saveBtn}>
                  {envoi ? <ActivityIndicator color={MARCHE.blanc} /> : <Text numberOfLines={1} style={profStyles.saveBtnTxt}>{t('profile.save')}</Text>}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
