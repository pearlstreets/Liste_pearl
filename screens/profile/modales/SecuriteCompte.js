// Changement de mot de passe (fenêtre « Modifier le profil ») : uniquement par
// le serveur Marketplace, aucun mot de passe gardé ni comparé en local.
import React from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { updatePassword as apiUpdatePassword } from '../../../services/auth';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';
import { PASSWORD_INSCRIPTION_RE } from '../../auth/validation';
import { annoncer } from '../../../utils/annoncer';
import { profStyles } from '../profStyles';

export default function SecuriteCompte() {
  const { t } = useTranslation();
  const [ouvert, setOuvert] = React.useState(false);
  const [oldPassword, setOldPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [pwdError, setPwdError] = React.useState('');
  const [pwdSuccess, setPwdSuccess] = React.useState('');
  const [envoi, setEnvoi] = React.useState(false);
  const vivant = React.useRef(true);
  const minuteur = React.useRef(null);
  React.useEffect(() => () => {
    vivant.current = false;
    if (minuteur.current) clearTimeout(minuteur.current);
  }, []);

  const ouvrir = () => {
    setOuvert(true); setPwdError(''); setPwdSuccess('');
    setOldPassword(''); setNewPassword(''); setConfirmPassword('');
  };

  const refuser = (texte) => { setPwdError(texte); annoncer(texte); };

  const valider = async () => {
    if (envoi) return;
    setPwdError(''); setPwdSuccess('');
    if (!oldPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) { refuser(t('profile.pwdErrorEmpty')); return; }
    if (newPassword !== confirmPassword) { refuser(t('profile.pwdErrorMismatch')); return; }
    if (!PASSWORD_INSCRIPTION_RE.test(newPassword.trim())) { refuser(t('auth.errorPasswordRule')); return; }
    setEnvoi(true);
    try {
      const apiResult = await apiUpdatePassword(oldPassword, newPassword);
      if (!vivant.current) return;
      if (apiResult && apiResult.status) {
        setPwdSuccess(t('profile.pwdSuccess')); annoncer(t('profile.pwdSuccess'));
        setOldPassword(''); setNewPassword(''); setConfirmPassword('');
        if (minuteur.current) clearTimeout(minuteur.current);
        minuteur.current = setTimeout(() => {
          minuteur.current = null;
          if (vivant.current) { setOuvert(false); setPwdSuccess(''); }
        }, 1500);
        return;
      }
      const oldWrong = !!(apiResult && apiResult.errors && apiResult.errors.old_password);
      refuser(oldWrong ? t('profile.pwdErrorOld') : t('profile.pwdErrorGeneral'));
    } catch (e) {
      if (vivant.current) refuser(t('profile.pwdErrorGeneral'));
    } finally {
      if (vivant.current) setEnvoi(false);
    }
  };

  if (!ouvert) {
    return (
      <TouchableOpacity activeOpacity={0.8} onPress={ouvrir} style={profStyles.pwdToggle} accessibilityRole="button">
        <View style={profStyles.settingIcon}>
          <Ionicons name="lock-closed-outline" size={18} color={MARCHE.ink} />
        </View>
        <Text numberOfLines={1} style={profStyles.pwdToggleTxt}>{t('profile.changePassword')}</Text>
        <Ionicons name="chevron-forward" size={18} color={THEME.faint} />
      </TouchableOpacity>
    );
  }

  return (
    <View style={profStyles.pwdPanel}>
      <View style={profStyles.pwdPanelHead}>
        <Ionicons name="lock-closed-outline" size={18} color={THEME.brand} />
        <TexteEquilibre style={profStyles.pwdPanelTitle}>{t('profile.changePassword')}</TexteEquilibre>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')} onPress={() => setOuvert(false)} style={profStyles.closeBtn}>
          <Ionicons name="close" size={18} color={THEME.muted} />
        </TouchableOpacity>
      </View>

      {pwdError ? (
        <View style={[profStyles.pwdAlert, { backgroundColor: THEME.dangerSoft }]}>
          <Ionicons name="alert-circle" size={16} color={THEME.danger} />
          <TexteEquilibre style={[profStyles.pwdAlertTxt, { color: THEME.danger }]}>{pwdError}</TexteEquilibre>
        </View>
      ) : null}
      {pwdSuccess ? (
        <View style={[profStyles.pwdAlert, { backgroundColor: THEME.brandSoft }]}>
          <Ionicons name="checkmark-circle" size={16} color={THEME.brandDark} />
          <TexteEquilibre style={[profStyles.pwdAlertTxt, { color: THEME.brandDark }]}>{pwdSuccess}</TexteEquilibre>
        </View>
      ) : null}

      <View style={profStyles.fieldGroup}>
        <Text style={profStyles.fieldLabel}>{t('profile.oldPassword')}</Text>
        <TextInput value={oldPassword} onChangeText={setOldPassword} placeholder={t('profile.currentPasswordPlaceholder')} secureTextEntry
          placeholderTextColor={THEME.faint} style={profStyles.field} />
      </View>

      <View style={profStyles.fieldGroup}>
        <Text style={profStyles.fieldLabel}>{t('profile.newPassword')}</Text>
        <TextInput value={newPassword} onChangeText={setNewPassword} placeholder={t('profile.newPassword')} secureTextEntry
          placeholderTextColor={THEME.faint} style={profStyles.field} />
        <TexteEquilibre numberOfLines={2} style={profStyles.pwdAide}>{t('auth.passwordRuleHint')}</TexteEquilibre>
      </View>

      <View style={[profStyles.fieldGroup, { marginBottom: 4 }]}>
        <Text style={profStyles.fieldLabel}>{t('profile.confirmPassword')}</Text>
        <TextInput value={confirmPassword} onChangeText={setConfirmPassword} placeholder={t('profile.confirmPassword')} secureTextEntry
          placeholderTextColor={THEME.faint} style={profStyles.field} />
      </View>

      <TouchableOpacity activeOpacity={0.85} onPress={valider} disabled={envoi} style={[profStyles.primaryBtn, { marginTop: 12 }]}>
        <Text numberOfLines={1} style={[profStyles.primaryBtnTxt, { marginLeft: 0 }]}>{t('profile.validate')}</Text>
      </TouchableOpacity>
    </View>
  );
}
