import React from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Image, ScrollView, Platform, KeyboardAvoidingView, Animated, Linking } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from 'react-i18next';
import AsyncStorage from "@react-native-async-storage/async-storage";
// Modal de react-native, sauf sur l'ecran deplie d'un pliable Android (voir le fichier).
import Modal from "../../components/DeuxEcrans";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, SERIF, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { loginUser, inscrireParEmail, etatEmail } from "../../services/auth";
import { LEGAL_URLS } from "../../services/config";
import { LANGUAGES } from "../../lib/constants";
import { EMAIL_RE, PASSWORD_INSCRIPTION_RE, cleMessageServeur, cleRefusInscription } from "./validation";
import { KEY_RESTER_CONNECTE } from "./session";
import MotDePasseOublie from "./MotDePasseOublie";
import BoutonPearlStreets from "../../components/auth/BoutonPearlStreets";
import BoutonsSociaux, { sociauxDisponibles } from "../../components/auth/BoutonsSociaux";
import { BoutonRessort } from "../../components/ui/anim";
import SelecteurLangue, { estLangueCourante } from "../../components/commun/SelecteurLangue";
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from '../../components/ui/GlisserPourFermer';
import { noterEtape, useEcran } from '../../services/ecransUsage';

const authStyles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },

  // Top bar (back / close)
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingBottom: 4, minHeight: 46 },
  topBtn: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center' },

  // Scroll body
  // Pas de justifyContent:'center' : dès que le formulaire dépasse la hauteur
  // visible (messages d'erreur affichés), le centrage rognait le contenu en haut
  // ET en bas, donnant l'impression que le bouton était coupé. Le contenu part
  // du haut et défile normalement. paddingBottom : le sélecteur de langue est
  // FIXE en bas de l'écran, hors du ScrollView.
  scrollBody: { flexGrow: 1, paddingHorizontal: TAILLES.marge, paddingTop: 24, paddingBottom: 40 },

  // Brand header
  brandHeader: { alignItems: 'center', marginBottom: 24 },
  // Inscription : en-tete plus compact pour que « Continuer » tienne a l'ecran.
  scrollBodySignup: { paddingTop: 8 },
  brandHeaderSignup: { marginBottom: 16 },
  brandLogoSignup: { width: 52, height: 52, borderRadius: 16, marginBottom: 12 },
  brandLogo: { width: 72, height: 72, borderRadius: 24, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginBottom: 16, ...THEME.shadow },
  brandTitle: { fontSize: 34, fontWeight: '800', color: THEME.ink, letterSpacing: -0.68, lineHeight: 40, textAlign: 'center' },
  brandSubtitle: { fontSize: 13, color: THEME.muted, marginTop: 6, textAlign: 'center', lineHeight: 19, fontWeight: '600' },

  // Error banner
  errorBanner: { backgroundColor: THEME.dangerSoft, borderRadius: 16, padding: 16, marginBottom: 16, flexDirection: 'row', alignItems: 'center' },
  errorTxt: { color: THEME.danger, fontSize: 13, marginLeft: 8, flex: 1, fontWeight: '600' },
  successBanner: { backgroundColor: THEME.brandSoft, borderRadius: 16, padding: 16, marginBottom: 16, flexDirection: 'row', alignItems: 'center' },
  successTxt: { color: THEME.brandDark, fontSize: 13, marginLeft: 8, flex: 1, fontWeight: '600' },
  forgotLink: { alignSelf: 'flex-end', paddingVertical: 6, marginTop: 4 },

  // Form fields
  fieldGroup: { marginBottom: 16 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: THEME.muted, marginBottom: 6 },
  field: { height: TAILLES.champ, backgroundColor: THEME.card, borderRadius: RAYON.champ, paddingHorizontal: 16, fontSize: 15, color: THEME.ink, borderWidth: 1, borderColor: THEME.border },
  // Erreur affichée SOUS le champ concerné + bordure rouge sur le champ.
  fieldError: { color: THEME.danger, fontSize: 13, fontWeight: '600', marginTop: 6, lineHeight: 17 },
  fieldInvalid: { borderWidth: 1, borderColor: THEME.danger },
  pwdRow: { flexDirection: 'row', alignItems: 'center', height: TAILLES.champ, backgroundColor: THEME.card, borderRadius: RAYON.champ, borderWidth: 1, borderColor: THEME.border },
  pwdInput: { flex: 1, height: TAILLES.champ - 2, paddingHorizontal: 16, fontSize: 15, color: THEME.ink },
  pwdEye: { paddingHorizontal: 16, height: TAILLES.champ - 2, alignItems: 'center', justifyContent: 'center' },
  stayRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 12, minHeight: 44 },
  stayBox: { width: 26, height: 26, flexShrink: 0, borderRadius: 8, borderWidth: 2, borderColor: MARCHE.caseVide, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  stayBoxOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  stayTxt: { marginLeft: 10, fontSize: 14, color: THEME.ink },
  // Case CGU / confidentialité (inscription) : même case que « Rester connecté », texte sur plusieurs lignes.
  cguRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginTop: 4 },
  cguTxt: { flex: 1, marginLeft: 0, fontSize: 14, color: THEME.ink, lineHeight: 20 },
  cguLien: { color: THEME.terraDark, fontWeight: '600', textDecorationLine: 'underline' },

  // Primary button
  primaryBtn: { height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: MARCHE.noir, backgroundColor: MARCHE.noir, alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 4 },
  primaryBtnDisabled: { opacity: 0.45 },
  primaryBtnTxt: { ...TYPO.bouton, color: MARCHE.blanc },

  // Toggle-mode link
  toggleLink: { alignItems: 'center', paddingVertical: 16 },
  toggleTxt: { color: THEME.muted, fontSize: 15, fontWeight: '600' },
  toggleTxtBrand: { color: THEME.terraDark, fontWeight: '600', fontSize: 15 },

  // Inscription, 2e page : l'adresse saisie, qu'on touche pour la corriger.
  emailChoisi: { flexDirection: 'row', alignItems: 'center', minHeight: TAILLES.champ, backgroundColor: THEME.subtle, borderRadius: RAYON.champ, paddingHorizontal: 16, marginBottom: 16 },
  emailChoisiTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: THEME.ink, marginRight: 10 },
  regleMdp: { fontSize: 12, color: THEME.faint, marginTop: 6, lineHeight: 17 },

  // Language picker button
  langBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginHorizontal: 24, marginTop: 16, marginBottom: 24, height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border },
  langBtnTxt: { ...TYPO.boutonPetit, color: THEME.ink, marginLeft: 8 },
  // Android (pliable plie) : marges reduites pour que « Continuer » ne soit pas coupe
  // au-dessus de la barre de langue ; la marge basse (zone sure) ajoute deja la barre de navigation.
  langBtnAndroid: { marginTop: 8, marginBottom: 8 },

  // Language picker modal
  langBackdrop: { flex: 1, backgroundColor: MARCHE.voile, justifyContent: 'flex-end' },
  langSheet: { backgroundColor: THEME.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '62%', paddingBottom: 36 },
  langHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: THEME.border, alignSelf: 'center', marginTop: 10, marginBottom: 4 },
  zoneFermer: { marginTop: -8, marginBottom: -8 },
  zoneFermerLigne: { flex: 1, alignItems: 'center', marginHorizontal: 12 },
  zoneFermerPage: { width: 120, alignSelf: 'center', minHeight: TAILLES.icone },
  langHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: THEME.border },
  langHeadTitle: { fontSize: 18, fontWeight: '700', color: THEME.ink, letterSpacing: -0.3 },
  langClose: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center' },
  langRow: { flexDirection: 'row', alignItems: 'center', minHeight: TAILLES.champ, paddingVertical: 12, paddingHorizontal: 16, borderRadius: RAYON.bouton, marginBottom: 4 },
  langRowActive: { backgroundColor: THEME.subtle },
  langFlag: { fontSize: 24, marginRight: 12 },
  langLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: THEME.ink },
  langLabelActive: { fontWeight: '600', color: THEME.ink },
  // « Continuer avec Pearl Streets » puis séparateur avant le formulaire e-mail.
  psSeparateur: { flexDirection: 'row', alignItems: 'center', marginTop: 16, marginBottom: 8 },
  psTrait: { flex: 1, height: 1, backgroundColor: THEME.border },
  psOu: { marginHorizontal: 12, color: THEME.muted, fontSize: 13, fontWeight: '600' },
}));

// Pliable : au pliage, la page de connexion est rendue ailleurs dans l'arbre
// (moitie droite ou Modal plein ecran) et donc remontee. Le choix connexion /
// inscription est garde ici, en memoire, jusqu'a la fermeture de la page.
let modeAuthGarde = null;
export const oublierModeAuth = () => { modeAuthGarde = null; };

export default function AuthScreen({ onLogin, onClose, initialIsLogin = true, retourRef }) {
  const { t, i18n: i18nAuth } = useTranslation();
  const [isLogin, setIsLogin] = React.useState(() => (modeAuthGarde !== null ? modeAuthGarde : initialIsLogin));
  React.useEffect(() => { modeAuthGarde = isLogin; }, [isLogin]);
  useEcran(isLogin ? 'connexion' : 'inscription');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  // Mot de passe oublié : 0 = fermé, 1 e-mail, 2 code, 3 nouveau mot de passe.
  const [oubli, setOubli] = React.useState(0);
  const [succes, setSucces] = React.useState('');
  const [showPwd, setShowPwd] = React.useState(false);
  const [resterConnecte, setResterConnecte] = React.useState(true);
  React.useEffect(() => {
    AsyncStorage.getItem(KEY_RESTER_CONNECTE).then((v) => { if (v === 'false') setResterConnecte(false); }).catch(() => {});
  }, []);
  const basculerResterConnecte = () => {
    const v = !resterConnecte;
    setResterConnecte(v);
    AsyncStorage.setItem(KEY_RESTER_CONNECTE, v ? 'true' : 'false').catch(() => {});
  };
  const [showConfirmPwd, setShowConfirmPwd] = React.useState(false);
  // Acceptation des CGU et de la politique de confidentialité : NON cochée par défaut.
  const [cguAcceptees, setCguAcceptees] = React.useState(false);
  const ouvrirLienLegal = (url) => { try { Linking.openURL(url).catch(() => {}); } catch (_) {} };
  // Erreurs PAR CHAMP, affichées sous le champ concerné (comme l'inscription
  // AppUser) plutôt qu'en un seul bandeau en haut, loin du champ fautif.
  const [fieldErr, setFieldErr] = React.useState({});
  const clearFE = (k) => setFieldErr((p) => (p[k] ? { ...p, [k]: '' } : p));
  const [loading, setLoading] = React.useState(false);
  // Google et Apple : présents seulement dans les versions de l'app qui les embarquent.
  const [sociaux] = React.useState(sociauxDisponibles);
  const avecSociaux = sociaux.apple || sociaux.google;
  const [langVisible, setLangVisible] = React.useState(false);
  // Sélecteur de langue partagé avec le Profil (components/commun/SelecteurLangue) :
  // choix immédiat ici, comme avant.
  const estLangueAuth = React.useCallback((code) => estLangueCourante(i18nAuth.language, code), [i18nAuth.language]);
  const choisirLangueAuth = React.useCallback(async (code) => {
    try {
      await i18nAuth.changeLanguage(code);
      await AsyncStorage.setItem('APP_LANGUAGE', code);
    } catch {}
    setLangVisible(false);
  }, [i18nAuth]);
  const stylesLangueAuth = { row: authStyles.langRow, rowOn: authStyles.langRowActive, flag: authStyles.langFlag, label: authStyles.langLabel, labelOn: authStyles.langLabelActive };
  // Inscription : 1 = adresse e-mail, 2 = mot de passe. Rien d'autre n'est demandé
  // (comme l'app client) : nom et téléphone sont saisis avec l'adresse de livraison.
  const [step, setStep] = React.useState(1);
  const [confirmPwd, setConfirmPwd] = React.useState('');
  // Feuille Langue : toucher le haut ou glisser vers le bas la ferme (même geste partout).
  const glisserLangue = useGlisserPourFermer(() => setLangVisible(false));
  // Page ouverte par-dessus l'app : poignée entre la flèche et la croix, la toucher ou la glisser
  // vers le bas ferme la page (comme la croix). Sans croix (onClose absent) : rien ne change.
  const glisserPage = useGlisserPourFermer(() => { if (onClose) onClose(); });
  // Zone sûre lue au fournisseur racine (aussi dans la Modal, bord à bord sur Android) :
  // la croix et la flèche restent en dessous de l'encoche / de la barre d'état, la feuille au-dessus des boutons du bas.
  const insetsAuth = useSafeAreaInsets();
  const hautBarre = { paddingTop: insetsAuth.top + 8 };
  const basFeuille = { paddingBottom: Math.max(36, insetsAuth.bottom + 12) };
  // Enchaînement des champs au clavier (touche « Suivant » puis « OK »).
  const mdpRef = React.useRef(null);
  const inscMdpRef = React.useRef(null);
  const inscConfirmRef = React.useRef(null);

  const handleLogin = async () => {
    setError(''); setSucces('');
    if (!email.trim() && !password.trim()) { setError(t('auth.errorBothEmpty', 'Veuillez saisir votre email et mot de passe')); return; }
    if (!email.trim()) { setError(t('auth.errorNoEmail', 'Veuillez saisir votre email')); return; }
    if (!password.trim()) { setError(t('auth.errorNoPassword', 'Veuillez saisir votre mot de passe')); return; }
    // Rate limiting: max 5 attempts per minute
    const { checkRateLimit } = require('../../services/security');
    const rateCheck = checkRateLimit('login', 5, 60000);
    if (!rateCheck.allowed) { setError((t('auth.errorRateLimit', 'Trop de tentatives. Réessayez dans')) + ' ' + rateCheck.waitSeconds + 's'); return; }
    setLoading(true);
    // Compte marketplace UNIQUEMENT — mêmes identifiants que l'app mobile
    // AppUser / le site. Plus de fallback vers des comptes locaux divergents.
    const finirConnexion = async () => {
      try { await AsyncStorage.setItem(KEY_RESTER_CONNECTE, resterConnecte ? 'true' : 'false'); } catch (_) {}
      setLoading(false); onLogin();
    };
    let tropTard = false;
    try {
      const apiPromise = loginUser(email.trim(), password);
      // Connexion aboutie après le délai (message « impossible » déjà affiché) : la session est
      // enregistrée, on termine donc la connexion au lieu de la laisser cachée.
      apiPromise.then((r) => { if (tropTard && r && r.success) finirConnexion(); }, () => {});
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => { tropTard = true; reject(new Error('timeout')); }, 15000));
      const result = await Promise.race([apiPromise, timeoutPromise]);
      if (result && result.success) { await finirConnexion(); return; }
      const statut = result && result.accountStatus;
      const brut = result && result.message;
      // Message serveur inattendu : jamais affiché brut (anglais), repli traduit.
      const connu = cleMessageServeur(brut);
      setError(
        statut === 'suspended' ? t('auth.errorAccountSuspended', 'Ce compte est suspendu.')
          : statut === 'banned' ? t('auth.errorAccountBanned', 'Ce compte est banni.')
          : !brut ? t('auth.errorWrongPassword', 'Email ou mot de passe incorrect')
          : connu ? t(connu[0], connu[1])
          : t('auth.errorRetry', 'Erreur, veuillez réessayer')
      );
    } catch (e) {
      setError(t('auth.errorNetwork', 'Connexion au serveur impossible. Vérifiez votre connexion et réessayez.'));
    }
    setLoading(false);
  };

  const connexionSocialeFinie = async (r) => {
    if (r.nouveau) { noterEtape('inscription_commencee'); noterEtape('inscription_finie'); }
    try { await AsyncStorage.setItem(KEY_RESTER_CONNECTE, resterConnecte ? 'true' : 'false'); } catch (_) {}
    onLogin();
  };

  // Adresse e-mail -> mot de passe. Adresse déjà connue : on passe à la connexion,
  // e-mail rempli (même enchaînement que l'app client).
  const continuerAvecEmail = async () => {
    if (loading) return;
    setError(''); setSucces('');
    const adresse = (email || '').trim();
    const fe = {};
    if (!EMAIL_RE.test(adresse)) fe.email = t('auth.errorInvalidEmail', 'Adresse e-mail invalide');
    if (!cguAcceptees) fe.cgu = t('auth.cguErreur', "Pour créer votre compte, acceptez les Conditions d'utilisation et la Politique de confidentialité.");
    setFieldErr(fe);
    if (Object.keys(fe).length) return;

    setLoading(true);
    const { etat, methode } = await etatEmail(adresse);
    setLoading(false);
    if (etat === 'compte') {
      setPassword(''); setConfirmPwd(''); setStep(1); setIsLogin(true);
      setSucces(methode
        ? t('auth.compteSocial', { methode: methode === 'apple' ? 'Apple' : 'Google', defaultValue: 'Ce compte a été créé avec {{methode}}. Pour vous connecter ici, choisissez un mot de passe avec « Mot de passe oublié ? ».' })
        : t('auth.compteExiste', 'Vous avez déjà un compte avec cette adresse. Saisissez votre mot de passe.'));
      return;
    }
    // Adresse d'un compte pro : le serveur refuse l'inscription client.
    if (etat === 'pris') { setFieldErr({ email: t('auth.errorEmailTaken', 'Cette adresse e-mail est déjà utilisée.') }); return; }
    noterEtape('inscription_commencee');
    setStep(2);
  };

  const handleSignup = async () => {
    if (loading) return;
    setError('');
    const fe = {};
    if (!PASSWORD_INSCRIPTION_RE.test(password)) fe.password = t('auth.errorPasswordRule', '8 caractères minimum, avec une minuscule, une majuscule, un chiffre et un caractère spécial (@$!%*?&).');
    if (!confirmPwd) fe.confirmPwd = t('auth.errorConfirmRequired', 'Confirmez votre mot de passe');
    else if (password !== confirmPwd) fe.confirmPwd = t('auth.errorPwdMismatch', 'Les mots de passe ne correspondent pas');
    setFieldErr(fe);
    if (Object.keys(fe).length) return;

    setLoading(true);
    // Suite d'une inscription réussie (directe, rattrapée par connexion, ou arrivée en retard).
    // `fini` : jamais deux fois.
    // `delaiDepasse` : dès le délai dépassé, toute réponse réussie arrivant ensuite
    // (inscription ou connexion de rattrapage, dans n'importe quel ordre) termine l'inscription.
    let fini = false;
    let delaiDepasse = false;
    const finirInscription = async () => {
      if (fini) return;
      fini = true;
      noterEtape('inscription_finie');
      setLoading(false); setError(''); onLogin();
    };
    let apiPromise;
    try {
      apiPromise = inscrireParEmail({ email: email.trim(), password, termCondition: cguAcceptees === true, langue: i18nAuth.language });
      // Compte créé après le délai (pendant la connexion de rattrapage ou après le message
      // d'erreur) : la session est enregistrée, on termine donc l'inscription au lieu de la laisser cachée.
      apiPromise.then((r) => { if (delaiDepasse && r && r.success) finirInscription(); }, () => {});
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => { delaiDepasse = true; reject(new Error('timeout')); }, 20000));
      const result = await Promise.race([apiPromise, timeoutPromise]);
      if (result && result.success) { await finirInscription(); return; }
      // Message serveur connu -> texte traduit ; inconnu -> message générique traduit (jamais brut).
      const connu = cleRefusInscription(result);
      setError(connu ? t(connu[0], connu[1]) : t('auth.errorSignupGeneric', 'Impossible de créer le compte. Réessayez dans un instant.'));
    } catch (e) {
      if (e && e.message === 'timeout') {
        // Délai dépassé : le serveur a peut-être créé le compte quand même. On tente
        // une connexion avec les mêmes identifiants (jamais une deuxième inscription).
        let connecte = false;
        try {
          const loginPromise = loginUser(email.trim(), password);
          // Connexion de rattrapage aboutie après son propre délai : on termine quand même.
          loginPromise.then((r) => { if (r && r.success) finirInscription(); }, () => {});
          const essai = await Promise.race([
            loginPromise,
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 15000)),
          ]);
          connecte = !!(essai && essai.success);
        } catch (_) {}
        if (connecte) { await finirInscription(); return; }
        if (fini) return;
        setError(t('auth.signupTimeoutRetry', 'Le serveur met du temps à répondre. Votre compte a peut-être été créé : essayez de vous connecter, ou réessayez dans un instant.'));
      } else {
        setError(t('auth.errorNetwork', 'Connexion au serveur impossible. Vérifiez votre connexion et réessayez.'));
      }
    }
    if (fini) return;
    setLoading(false);
  };

  // Touche retour d'Android : meme effet que la fleche en haut (e-mail, puis
  // connexion) ; en connexion, la page se ferme.
  if (retourRef) {
    retourRef.current = () => {
      if (isLogin && oubli) { setOubli(oubli === 2 ? 1 : oubli === 3 ? 1 : 0); return true; }
      if (isLogin) return false;
      if (step === 2) { setStep(1); } else { setIsLogin(true); }
      setError('');
      return true;
    };
  }

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: THEME.bg }, onClose ? glisserPage.style : null]}>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <SafeAreaView style={authStyles.screen} edges={[]}>
      <View style={[authStyles.topBar, hautBarre]}>
        {isLogin && oubli ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back', 'Retour')} onPress={() => setOubli(oubli === 1 ? 0 : 1)} style={authStyles.topBtn} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={22} color={THEME.ink} />
          </TouchableOpacity>
        ) : !isLogin ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back', 'Retour')} onPress={() => { if (step === 2) { setStep(1); setFieldErr({}); } else { setIsLogin(true); } setError(''); }} style={authStyles.topBtn} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={22} color={THEME.ink} />
          </TouchableOpacity>
        ) : <View style={{ width: TAILLES.icone, height: TAILLES.icone }} />}
        {/* Zone étroite autour de la poignée : un toucher perdu sur la ligne ne ferme pas la page. */}
        {onClose ? (
          <View style={authStyles.zoneFermerLigne}>
            <ZoneFermer glisser={glisserPage} label={t('common.close', 'Fermer')} style={authStyles.zoneFermerPage} />
          </View>
        ) : null}
        {onClose ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')} onPress={onClose} style={authStyles.topBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={22} color={THEME.ink} />
          </TouchableOpacity>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={[authStyles.scrollBody, !isLogin && authStyles.scrollBodySignup, isLogin && { paddingBottom: 40 + insetsAuth.bottom }]} keyboardShouldPersistTaps="handled">
        <View style={[authStyles.brandHeader, (!isLogin || (avecSociaux && !oubli)) && authStyles.brandHeaderSignup]}>
          <Image source={require('../../assets/icon.png')} style={[authStyles.brandLogo, (!isLogin || (avecSociaux && !oubli)) && authStyles.brandLogoSignup]} resizeMode="cover" />
          <Text numberOfLines={1} style={authStyles.brandTitle}>Pearl List</Text>
          <TexteEquilibre style={authStyles.brandSubtitle}>
            {isLogin && oubli ? t('auth.forgotTitle', 'Réinitialiser votre mot de passe') : isLogin ? (t('auth.pearlLoginHint', 'Connectez-vous avec votre compte Pearl Streets ou Marketplace')) : (t('auth.pearlSignupHint', 'Créez un compte, utilisable sur l\'app et le site Marketplace'))}
          </TexteEquilibre>
        </View>
        {error && !(isLogin && oubli) ? (
          <View style={authStyles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color={THEME.danger} />
            <TexteEquilibre style={authStyles.errorTxt}>{error}</TexteEquilibre>
          </View>
        ) : null}
        {succes && isLogin && !oubli ? (
          <View style={authStyles.successBanner}>
            <Ionicons name="checkmark-circle" size={18} color={THEME.brandDark} />
            <TexteEquilibre style={authStyles.successTxt}>{succes}</TexteEquilibre>
          </View>
        ) : null}
        {(isLogin && !oubli) || (!isLogin && step === 1 && avecSociaux) ? (
          <>
            {isLogin ? <BoutonPearlStreets style={avecSociaux ? { marginBottom: 12 } : null} /> : null}
            <BoutonsSociaux disponibles={sociaux} onConnecte={connexionSocialeFinie} />
            <View style={authStyles.psSeparateur}>
              <View style={authStyles.psTrait} />
              <Text style={authStyles.psOu}>{t('auth.psOu', 'ou avec votre e-mail')}</Text>
              <View style={authStyles.psTrait} />
            </View>
          </>
        ) : null}
        {isLogin && oubli ? (
          <>
            {/* ---------- Mot de passe oublié ---------- */}
            <MotDePasseOublie
              styles={authStyles}
              t={t}
              emailInitial={email}
              etape={oubli}
              setEtape={setOubli}
              onTermine={(e, mdpRecu) => {
                setOubli(0); setEmail(e); setPassword(mdpRecu || ''); setError('');
                setSucces(t('auth.forgotSuccess', 'Votre mot de passe a été modifié. Vous pouvez vous connecter.'));
              }}
            />
            <TouchableOpacity onPress={() => setOubli(0)} style={authStyles.toggleLink} activeOpacity={0.7}>
              <Text style={authStyles.toggleTxt}>{t('auth.forgotBackToLogin', 'Retour à la connexion')}</Text>
            </TouchableOpacity>
          </>
        ) : isLogin ? (
          <>
            {/* ---------- Connexion ---------- */}
            <View style={authStyles.fieldGroup}>
              <Text style={authStyles.fieldLabel}>{t('auth.emailOrPseudo')}</Text>
              <TextInput value={email} onChangeText={setEmail} placeholder={t('auth.emailOrPseudoPlaceholder')} placeholderTextColor={THEME.faint} keyboardType="email-address" autoCapitalize="none" textContentType="username" autoComplete="email" importantForAutofill="yes" returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => mdpRef.current?.focus()} style={authStyles.field} />
            </View>
            <View style={authStyles.fieldGroup}>
              <Text style={authStyles.fieldLabel}>{t('auth.password')}</Text>
              <View style={authStyles.pwdRow}>
                <TextInput ref={mdpRef} returnKeyType="go" onSubmitEditing={handleLogin} value={password} onChangeText={setPassword} placeholder={t('auth.passwordPlaceholder')} placeholderTextColor={THEME.faint} secureTextEntry={!showPwd} textContentType="password" autoComplete="password" importantForAutofill="yes" style={authStyles.pwdInput} />
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPwd ? t('auth.hidePassword', 'Masquer le mot de passe') : t('auth.showPassword', 'Afficher le mot de passe')} onPress={() => setShowPwd(!showPwd)} style={authStyles.pwdEye} activeOpacity={0.7}>
                  <Ionicons name={showPwd ? "eye-off-outline" : "eye-outline"} size={20} color={THEME.faint} />
                </TouchableOpacity>
              </View>
              <TouchableOpacity onPress={basculerResterConnecte} style={authStyles.stayRow} activeOpacity={0.7} accessibilityRole="checkbox" accessibilityState={{ checked: resterConnecte }}>
                <View style={[authStyles.stayBox, resterConnecte && authStyles.stayBoxOn]}>
                  {resterConnecte ? <Ionicons name="checkmark" size={16} color={MARCHE.surAccent} /> : null}
                </View>
                <Text numberOfLines={1} style={authStyles.stayTxt}>{t('auth.stayConnected', 'Rester connecté')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setError(''); setSucces(''); setOubli(1); }} style={authStyles.forgotLink} activeOpacity={0.7} hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}>
                <Text style={authStyles.toggleTxtBrand}>{t('auth.forgotPassword', 'Mot de passe oublié ?')}</Text>
              </TouchableOpacity>
            </View>
            <BoutonRessort onPress={handleLogin} disabled={loading} vibrer="leger" style={[authStyles.primaryBtn, loading && authStyles.primaryBtnDisabled]}>
              {loading ? <ActivityIndicator color={MARCHE.blanc} /> : <Text numberOfLines={1} style={authStyles.primaryBtnTxt}>{t('auth.loginBtn')}</Text>}
            </BoutonRessort>
          </>
        ) : (
          <>
            {/* ---------- Inscription : e-mail, puis mot de passe (comme l'app client) ---------- */}
            {step === 1 ? (
              <>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('profile.email', 'Adresse e-mail')}</Text>
                  <TextInput value={email} onChangeText={(v) => { setEmail(v); clearFE('email'); }} placeholder={t('auth.emailPlaceholder')} placeholderTextColor={THEME.faint} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" returnKeyType="go" onSubmitEditing={continuerAvecEmail} style={[authStyles.field, fieldErr.email && authStyles.fieldInvalid]} />
                  {fieldErr.email ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.email}</TexteEquilibre> : null}
                </View>
                {/* Acceptation des CGU et de la politique de confidentialité (case non cochée par défaut). */}
                <View style={authStyles.fieldGroup}>
                  <View style={authStyles.cguRow}>
                    <TouchableOpacity
                      onPress={() => { setCguAcceptees(!cguAcceptees); clearFE('cgu'); }}
                      activeOpacity={0.7}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: cguAcceptees }}
                      accessibilityLabel={t('auth.cguAccepteDebut', "J'accepte les ") + t('auth.cguLienConditions', "Conditions d'utilisation") + t('auth.cguEt', ' et la ') + t('auth.cguLienConfidentialite', 'Politique de confidentialité')}
                      style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}
                    >
                      <View style={[authStyles.stayBox, cguAcceptees && authStyles.stayBoxOn, fieldErr.cgu && { borderColor: THEME.danger }]}>
                        {cguAcceptees ? <Ionicons name="checkmark" size={16} color={MARCHE.surAccent} /> : null}
                      </View>
                    </TouchableOpacity>
                    <Text style={authStyles.cguTxt}>
                      <Text onPress={() => { setCguAcceptees(!cguAcceptees); clearFE('cgu'); }}>{t('auth.cguAccepteDebut', "J'accepte les ")}</Text>
                      <Text accessibilityRole="link" style={authStyles.cguLien} onPress={() => ouvrirLienLegal(LEGAL_URLS.terms)}>{t('auth.cguLienConditions', "Conditions d'utilisation")}</Text>
                      <Text onPress={() => { setCguAcceptees(!cguAcceptees); clearFE('cgu'); }}>{t('auth.cguEt', ' et la ')}</Text>
                      <Text accessibilityRole="link" style={authStyles.cguLien} onPress={() => ouvrirLienLegal(LEGAL_URLS.privacy)}>{t('auth.cguLienConfidentialite', 'Politique de confidentialité')}</Text>
                    </Text>
                  </View>
                  {fieldErr.cgu ? <TexteEquilibre numberOfLines={3} style={authStyles.fieldError}>{fieldErr.cgu}</TexteEquilibre> : null}
                </View>
                <BoutonRessort onPress={continuerAvecEmail} disabled={loading} vibrer="leger" style={[authStyles.primaryBtn, loading && authStyles.primaryBtnDisabled]}>
                  {loading ? <ActivityIndicator color={MARCHE.blanc} /> : <Text numberOfLines={1} style={authStyles.primaryBtnTxt}>{t('auth.continue', 'Continuer')}</Text>}
                </BoutonRessort>
              </>
            ) : (
              <>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('profile.email', 'Adresse e-mail') + ' : ' + email.trim()} onPress={() => { setStep(1); setFieldErr({}); setError(''); }} style={authStyles.emailChoisi} activeOpacity={0.7}>
                  <Text numberOfLines={1} style={authStyles.emailChoisiTxt}>{email.trim()}</Text>
                  <Ionicons name="pencil" size={16} color={THEME.muted} />
                </TouchableOpacity>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('auth.password', 'Mot de passe')}</Text>
                  <View style={[authStyles.pwdRow, fieldErr.password && authStyles.fieldInvalid]}>
                    <TextInput ref={inscMdpRef} autoFocus returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => inscConfirmRef.current?.focus()} value={password} onChangeText={(v) => { setPassword(v); clearFE('password'); }} placeholder={t('auth.passwordPlaceholder')} placeholderTextColor={THEME.faint} secureTextEntry={!showPwd} style={authStyles.pwdInput} />
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPwd ? t('auth.hidePassword', 'Masquer le mot de passe') : t('auth.showPassword', 'Afficher le mot de passe')} onPress={() => setShowPwd(!showPwd)} style={authStyles.pwdEye} activeOpacity={0.7}>
                      <Ionicons name={showPwd ? "eye-off-outline" : "eye-outline"} size={20} color={THEME.faint} />
                    </TouchableOpacity>
                  </View>
                  {fieldErr.password ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.password}</TexteEquilibre> : (
                    <TexteEquilibre numberOfLines={2} style={authStyles.regleMdp}>
                      {t('auth.passwordRuleHint', '8 caractères minimum, avec une minuscule, une majuscule, un chiffre et un caractère spécial (@$!%*?&).')}
                    </TexteEquilibre>
                  )}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('auth.confirmPassword', 'Confirmer le mot de passe')}</Text>
                  <View style={[authStyles.pwdRow, fieldErr.confirmPwd && authStyles.fieldInvalid]}>
                    <TextInput ref={inscConfirmRef} returnKeyType="go" onSubmitEditing={handleSignup} value={confirmPwd} onChangeText={(v) => { setConfirmPwd(v); clearFE('confirmPwd'); }} placeholder={t('auth.confirmPasswordPlaceholder', 'Retapez votre mot de passe')} placeholderTextColor={THEME.faint} secureTextEntry={!showConfirmPwd} style={authStyles.pwdInput} />
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={showConfirmPwd ? t('auth.hidePassword', 'Masquer le mot de passe') : t('auth.showPassword', 'Afficher le mot de passe')} onPress={() => setShowConfirmPwd(!showConfirmPwd)} style={authStyles.pwdEye} activeOpacity={0.7}>
                      <Ionicons name={showConfirmPwd ? "eye-off-outline" : "eye-outline"} size={20} color={THEME.faint} />
                    </TouchableOpacity>
                  </View>
                  {fieldErr.confirmPwd ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.confirmPwd}</TexteEquilibre> : null}
                </View>
                <BoutonRessort onPress={handleSignup} disabled={loading} vibrer="leger" style={[authStyles.primaryBtn, loading && authStyles.primaryBtnDisabled]}>
                  {loading ? <ActivityIndicator color={MARCHE.blanc} /> : <Text numberOfLines={1} style={authStyles.primaryBtnTxt}>{t('auth.signupBtn')}</Text>}
                </BoutonRessort>
                {/* Retour à l'étape 1 : la flèche en haut (un seul geste pour la même chose). */}
              </>
            )}
          </>
        )}
        {!(isLogin && oubli) ? <TouchableOpacity onPress={() => {
            setIsLogin(!isLogin); setError(''); setSucces(''); setStep(1); setFieldErr({});
            // Repart d'un formulaire propre (pas d'état d'inscription périmé).
            setConfirmPwd(''); setCguAcceptees(false);
          }} style={authStyles.toggleLink} activeOpacity={0.7}>
          <Text style={authStyles.toggleTxt}>
            {isLogin ? (t('auth.noAccountPearl', 'Pas de compte ? ')) : (t('auth.hasAccountPearl', 'Déjà un compte ? '))}
            <Text style={authStyles.toggleTxtBrand}>{isLogin ? t('auth.signupBtn') : t('auth.loginBtn')}</Text>
          </Text>
        </TouchableOpacity> : null}
      </ScrollView>
    </SafeAreaView>
    </KeyboardAvoidingView>

      {/* Langue : FIXE en bas de page — hors du KeyboardAvoidingView pour qu'elle
          ne remonte PAS au-dessus du clavier et ne suive pas le scroll. */}
      {!isLogin && (
        <View style={{ backgroundColor: THEME.bg, paddingBottom: insetsAuth.bottom }}>
          <TouchableOpacity onPress={() => setLangVisible(true)} style={[authStyles.langBtn, Platform.OS === 'android' && authStyles.langBtnAndroid]} activeOpacity={0.7}>
            <Ionicons name="globe-outline" size={16} color={THEME.muted} />
            <Text numberOfLines={1} style={authStyles.langBtnTxt}>{LANGUAGES.find(l => l.code === i18nAuth.language)?.flag || '🌐'} {LANGUAGES.find(l => l.code === i18nAuth.language)?.label || 'Language'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Language Picker Modal */}
      <Modal onRequestClose={() => setLangVisible(false)} visible={langVisible} animationType="none" transparent={true}>
        <View style={authStyles.langBackdrop}>
          <Animated.View style={[authStyles.langSheet, basFeuille, glisserLangue.style]}>
            <ZoneFermer glisser={glisserLangue} label={t('common.close')} poigneeStyle={authStyles.langHandle} style={authStyles.zoneFermer} />
            <View style={authStyles.langHeadRow}>
              <Text numberOfLines={1} style={authStyles.langHeadTitle}>{t('profile.language', 'Langue')}</Text>
              <TouchableOpacity onPress={() => setLangVisible(false)} style={authStyles.langClose} activeOpacity={0.7}>
                <Ionicons name="close" size={20} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <SelecteurLangue
              estChoisie={estLangueAuth}
              onChoisir={choisirLangueAuth}
              styles={stylesLangueAuth}
              tailleCoche={20}
              contentContainerStyle={{paddingHorizontal:14, paddingVertical:10}}
            />
          </Animated.View>
        </View>
      </Modal>
    </Animated.View>
  );
}
