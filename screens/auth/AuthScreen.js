import React from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Image, ScrollView, Platform, KeyboardAvoidingView, Animated, Linking } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from 'react-i18next';
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { loginUser, inscrireParEmail, etatEmail } from "../../services/auth";
import { LEGAL_URLS } from "../../services/config";
import { EMAIL_RE, PASSWORD_INSCRIPTION_RE, cleMessageServeur, cleRefusInscription } from "./validation";
import { KEY_RESTER_CONNECTE } from "./session";
import MotDePasseOublie from "./MotDePasseOublie";
import BoutonPearlStreets from "../../components/auth/BoutonPearlStreets";
import BoutonsSociaux, { BoutonChoix, sociauxDisponibles } from "../../components/auth/BoutonsSociaux";
import { BoutonRessort } from "../../components/ui/anim";
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { useGlisserPourFermer } from '../../components/ui/GlisserPourFermer';
import { annoncer } from '../../utils/annoncer';
import { noterEtape, useEcran } from '../../services/ecransUsage';

const authStyles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },

  // Top bar (back / close)
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingBottom: 4, minHeight: 46 },
  topBtn: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, alignItems: 'center', justifyContent: 'center' },

  // Même page que « Se connecter » de l'app client : logo entre le haut et le
  // titre, vides extensibles (repliés quand le clavier est ouvert).
  scrollBody: { flexGrow: 1, paddingHorizontal: TAILLES.marge },
  videHaut: { flexGrow: 1 },
  videLogo: { flexGrow: 2, minHeight: 24 },
  videBas: { flexGrow: 2.7 },
  logo: { width: 84, height: 84, borderRadius: 24, alignSelf: 'center' },
  titre: { fontSize: 24, fontWeight: '800', color: THEME.ink, letterSpacing: -0.4, lineHeight: 31, textAlign: 'center' },
  phrase: { fontSize: 15, color: THEME.muted, lineHeight: 21, textAlign: 'center', marginTop: 6 },
  sousEntete: { height: 24 },

  // Error banner
  errorBanner: { backgroundColor: THEME.dangerSoft, borderRadius: 16, padding: 16, marginBottom: 16, flexDirection: 'row', alignItems: 'center' },
  errorTxt: { color: THEME.danger, fontSize: 13, marginLeft: 8, flex: 1, fontWeight: '600' },
  successBanner: { backgroundColor: THEME.brandSoft, borderRadius: 16, padding: 16, marginBottom: 16, flexDirection: 'row', alignItems: 'center' },
  successTxt: { color: THEME.brandDark, fontSize: 13, marginLeft: 8, flex: 1, fontWeight: '600' },
  forgotLink: { minHeight: 44, justifyContent: 'center', marginLeft: 12, flexShrink: 1 },

  // Form fields
  fieldGroup: { marginBottom: 16 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: THEME.muted, marginBottom: 6 },
  field: { height: TAILLES.champ, backgroundColor: THEME.card, borderRadius: RAYON.champ, paddingHorizontal: 16, fontSize: 15, color: THEME.ink, borderWidth: 1, borderColor: THEME.border },
  // Erreur : bordure rouge sur le champ, phrase dessous (champErreur).
  fieldInvalid: { borderWidth: 1, borderColor: THEME.danger },
  pwdRow: { flexDirection: 'row', alignItems: 'center', height: TAILLES.champ, backgroundColor: THEME.card, borderRadius: RAYON.champ, borderWidth: 1, borderColor: THEME.border },
  pwdInput: { flex: 1, height: TAILLES.champ - 2, paddingHorizontal: 16, fontSize: 15, color: THEME.ink },
  pwdEye: { paddingHorizontal: 16, height: TAILLES.champ - 2, alignItems: 'center', justifyContent: 'center' },
  optionsMdp: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  stayRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, flexShrink: 1 },
  stayTxt: { marginLeft: 10, fontSize: 14, color: THEME.ink },
  // Conditions à accepter avant de continuer, sous les boutons.
  cguRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 8 },
  cguToucher: { paddingRight: 10, paddingVertical: 4 },
  cguRond: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: MARCHE.caseVide, alignItems: 'center', justifyContent: 'center' },
  cguRondOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  cguTxt: { flex: 1, fontSize: 13, color: THEME.muted, lineHeight: 19, paddingTop: 4 },
  cguLien: { color: THEME.terraDark, fontWeight: '600' },

  oubliTxt: { color: THEME.terraDark, fontSize: 14, fontWeight: '600', textAlign: 'right' },

  // Champ avec son icône.
  champ: { flexDirection: 'row', alignItems: 'center', height: TAILLES.bouton, backgroundColor: THEME.subtle, borderRadius: RAYON.champ, borderWidth: 1, borderColor: THEME.subtle, paddingLeft: 16, marginBottom: 12 },
  champTxt: { flex: 1, height: TAILLES.bouton - 2, paddingHorizontal: 12, fontSize: 15, color: THEME.ink },
  champErreur: { color: THEME.danger, fontSize: 13, fontWeight: '600', marginTop: -4, marginBottom: 12, lineHeight: 17 },

  // Primary button
  primaryBtn: { height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: MARCHE.noir, backgroundColor: MARCHE.noir, alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 4 },
  primaryBtnDisabled: { opacity: 0.45 },
  primaryBtnTxt: { ...TYPO.bouton, color: MARCHE.blanc },

  // Toggle-mode link
  toggleLink: { alignItems: 'center', paddingVertical: 16 },
  toggleTxt: { color: THEME.muted, fontSize: 15, fontWeight: '600' },
  toggleTxtBrand: { color: THEME.terraDark, fontWeight: '600', fontSize: 15 },

  // Page du mot de passe : l'adresse saisie, qu'on touche pour la corriger.
  emailChoisi: { flexDirection: 'row', alignItems: 'center', minHeight: TAILLES.bouton, backgroundColor: THEME.subtle, borderRadius: RAYON.champ, paddingHorizontal: 16, marginBottom: 12 },
  emailChoisiTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: THEME.ink, marginHorizontal: 12 },
  regleMdp: { fontSize: 12, color: THEME.muted, marginTop: -4, marginBottom: 12, lineHeight: 17 },
}));

// Pliable : au pliage, la page de connexion est rendue ailleurs dans l'arbre
// (moitie droite ou Modal plein ecran) et donc remontee. L'étape et les
// conditions acceptées sont gardées ici, en memoire, jusqu'a la fermeture.
let etapeGardee = null;
export const oublierModeAuth = () => { etapeGardee = null; };

export default function AuthScreen({ onLogin, onClose, retourRef }) {
  const { t, i18n: i18nAuth } = useTranslation();
  // Une seule page pour se connecter ou s'inscrire (comme l'app client) :
  // 'accueil' (choix), 'email', puis 'mdp' (compte existant) ou 'inscription'.
  const [vue, setVue] = React.useState(() => (etapeGardee ? etapeGardee.vue : 'accueil'));
  // Conditions d'utilisation et confidentialité : NON cochées par défaut.
  const [cguAcceptees, setCguAcceptees] = React.useState(() => !!(etapeGardee && etapeGardee.cgu));
  // Adresse et mot de passe ne sont pas gardés : on reprend à l'adresse.
  React.useEffect(() => { etapeGardee = { vue: vue === 'accueil' ? 'accueil' : 'email', cgu: cguAcceptees }; }, [vue, cguAcceptees]);
  useEcran(vue === 'inscription' ? 'inscription' : 'connexion');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setErrorBrut] = React.useState('');
  // Chaque refus est aussi dit par le lecteur d'écran, même s'il se répète.
  const setError = (texte) => { setErrorBrut(texte); annoncer(texte); };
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
  const ouvrirLienLegal = (url) => { try { Linking.openURL(url).catch(() => {}); } catch (_) {} };
  // Erreurs PAR CHAMP, affichées sous le champ concerné (comme l'inscription
  // AppUser) plutôt qu'en un seul bandeau en haut, loin du champ fautif.
  const [fieldErr, setFieldErr] = React.useState({});
  const montrerErreursChamps = (fe) => { setFieldErr(fe); annoncer(Object.values(fe).filter(Boolean).join(' ')); };
  const clearFE = (k) => setFieldErr((p) => (p[k] ? { ...p, [k]: '' } : p));
  const [loading, setLoading] = React.useState(false);
  // Google et Apple : présents seulement dans les versions de l'app qui les embarquent.
  const [sociaux] = React.useState(sociauxDisponibles);
  // Case non cochée : rien ne s'ouvre, la phrase tremble et le lecteur d'écran dit quoi faire.
  const secousse = React.useRef(new Animated.Value(0)).current;
  const accordDonne = () => {
    if (cguAcceptees) return true;
    annoncer(t('auth.cguErreur'));
    secousse.setValue(0);
    Animated.sequence([8, -8, 6, -6, 3, 0].map((toValue) => Animated.timing(secousse, { toValue, duration: 60, useNativeDriver: true }))).start();
    return false;
  };
  const [confirmPwd, setConfirmPwd] = React.useState('');
  // Glisser le haut de la page vers le bas la ferme, comme la croix.
  const glisserPage = useGlisserPourFermer(() => { if (onClose) onClose(); });
  // Zone sûre lue au fournisseur racine (aussi dans la Modal, bord à bord sur Android) :
  // la croix et la flèche restent en dessous de l'encoche / de la barre d'état.
  const insetsAuth = useSafeAreaInsets();
  const hautBarre = { paddingTop: insetsAuth.top + 8 };
  // Le serveur a confirmé que l'adresse a un compte : inutile de le revérifier.
  const compteConnu = React.useRef(false);
  // Touche « Suivant » du clavier.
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
      // Vérification de l'adresse restée sans réponse à l'étape d'avant : sans compte, on propose de le créer.
      if (!statut && !compteConnu.current && EMAIL_RE.test(email.trim()) && (await etatEmail(email.trim())).etat === 'libre') { setLoading(false); ouvrirInscription(); return; }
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
    // Case absente avec ces boutons : un ancien « non » ne doit pas fermer cette nouvelle session.
    try { await AsyncStorage.setItem(KEY_RESTER_CONNECTE, 'true'); } catch (_) {}
    onLogin();
  };

  const ouvrirInscription = () => {
    noterEtape('inscription_commencee');
    setPassword(''); setConfirmPwd(''); setError(''); setVue('inscription');
  };

  // Adresse e-mail -> mot de passe : celui du compte s'il existe, sinon celui à
  // choisir. Pseudo ou serveur muet : le mot de passe est demandé (comme l'app client).
  const continuerAvecEmail = async () => {
    if (loading) return;
    setError(''); setSucces(''); setFieldErr({});
    const saisie = (email || '').trim();
    if (!saisie) { montrerErreursChamps({ email: t('auth.errorNoEmail', 'Veuillez saisir votre email') }); return; }
    if (saisie.includes('@') && !EMAIL_RE.test(saisie)) { montrerErreursChamps({ email: t('auth.errorInvalidEmail', 'Adresse e-mail invalide') }); return; }
    let r = { etat: 'inconnu', methode: '' };
    if (saisie.includes('@')) {
      setLoading(true);
      r = await etatEmail(saisie);
      setLoading(false);
    }
    compteConnu.current = r.etat === 'compte';
    // Adresse d'un compte pro : le serveur refuse l'inscription client.
    if (r.etat === 'pris') { montrerErreursChamps({ email: t('auth.errorEmailTaken', 'Cette adresse e-mail est déjà utilisée.') }); return; }
    if (r.etat === 'libre') { ouvrirInscription(); return; }
    if (r.methode) setSucces(t('auth.compteSocial', { methode: r.methode === 'apple' ? 'Apple' : 'Google', defaultValue: 'Ce compte a été créé avec {{methode}}. Pour vous connecter ici, choisissez un mot de passe avec « Mot de passe oublié ? ».' }));
    setPassword(''); setVue('mdp');
  };

  const handleSignup = async () => {
    if (loading) return;
    setError('');
    const fe = {};
    if (!PASSWORD_INSCRIPTION_RE.test(password)) fe.password = t('auth.errorPasswordRule', '8 caractères minimum, avec une minuscule, une majuscule, un chiffre et un caractère spécial.');
    if (!confirmPwd) fe.confirmPwd = t('auth.errorConfirmRequired', 'Confirmez votre mot de passe');
    else if (password !== confirmPwd) fe.confirmPwd = t('auth.errorPwdMismatch', 'Les mots de passe ne correspondent pas');
    montrerErreursChamps(fe);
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
      // Case absente à l'inscription : un ancien « non » ne doit pas fermer cette nouvelle session.
      try { await AsyncStorage.setItem(KEY_RESTER_CONNECTE, 'true'); } catch (_) {}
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

  // Flèche en haut et touche retour d'Android : mot de passe oublié, puis mot de
  // passe, puis adresse, puis accueil ; à l'accueil, la page se ferme.
  const reculer = () => {
    if (oubli) { setOubli(oubli === 1 ? 0 : 1); return true; }
    if (vue === 'accueil') return false;
    setError(''); setSucces(''); setFieldErr({}); setPassword(''); setConfirmPwd('');
    setVue(vue === 'email' ? 'accueil' : 'email');
    return true;
  };
  if (retourRef) retourRef.current = reculer;

  const ouvrirEmail = () => { if (accordDonne()) setVue('email'); };
  const basculerCgu = () => setCguAcceptees((v) => !v);
  const [titre, phrase] = oubli ? [t('auth.forgotTitle', 'Réinitialiser votre mot de passe'), '']
    : vue === 'email' ? [t('auth.emailTitre', 'Votre adresse e-mail'), t('auth.emailPhrase', 'Pour vous connecter ou vous inscrire.')]
    : vue === 'mdp' ? [t('auth.retourTitre', 'Bon retour parmi nous'), '']
    : vue === 'inscription' ? [t('auth.inscriptionTitre', 'Créez votre compte'), t('auth.inscriptionPhrase', 'Aucun compte avec cette adresse. Choisissez un mot de passe pour créer le vôtre.')]
    : [t('auth.accueilTitre', 'Bienvenue sur Pearl List'), t('auth.accueilPhrase', 'Connectez-vous ou créez votre compte.')];

  const boutonPrincipal = (libelle, onPress) => (
    <BoutonRessort onPress={onPress} disabled={loading} vibrer="leger" style={[authStyles.primaryBtn, loading && authStyles.primaryBtnDisabled]}>
      {loading ? <ActivityIndicator color={MARCHE.blanc} /> : <Text numberOfLines={1} style={authStyles.primaryBtnTxt}>{libelle}</Text>}
    </BoutonRessort>
  );
  const adresseChoisie = (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('profile.email', 'Adresse e-mail') + ' : ' + email.trim()} onPress={reculer} style={authStyles.emailChoisi} activeOpacity={0.7}>
      <Ionicons name="mail-outline" size={20} color={THEME.muted} />
      <Text numberOfLines={1} style={authStyles.emailChoisiTxt}>{email.trim()}</Text>
      <Ionicons name="pencil" size={16} color={THEME.muted} />
    </TouchableOpacity>
  );

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: THEME.bg }, onClose ? glisserPage.style : null]}>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <SafeAreaView style={authStyles.screen} edges={[]}>
      <View style={[authStyles.topBar, hautBarre]} {...(onClose ? glisserPage.handlersGlisse : null)}>
        {vue !== 'accueil' ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back', 'Retour')} onPress={reculer} style={authStyles.topBtn} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={24} color={THEME.ink} />
          </TouchableOpacity>
        ) : <View style={authStyles.topBtn} />}
        {onClose ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')} onPress={onClose} style={authStyles.topBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={26} color={THEME.ink} />
          </TouchableOpacity>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={[authStyles.scrollBody, { paddingBottom: 24 + insetsAuth.bottom }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={authStyles.videHaut} />
        {/* Deux mots de passe à saisir : pas de logo, tout reste visible au-dessus du clavier. */}
        {vue === 'inscription' ? null : (
          <>
            <Image source={require('../../assets/icon.png')} style={authStyles.logo} resizeMode="cover" accessibilityLabel="Pearl List" />
            <View style={authStyles.videLogo} />
          </>
        )}
        <TexteEquilibre accessibilityRole="header" style={authStyles.titre}>{titre}</TexteEquilibre>
        {phrase ? <TexteEquilibre style={authStyles.phrase}>{phrase}</TexteEquilibre> : null}
        <View style={authStyles.sousEntete} />

        {error && !oubli ? (
          <View style={authStyles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color={THEME.danger} />
            <TexteEquilibre style={authStyles.errorTxt}>{error}</TexteEquilibre>
          </View>
        ) : null}
        {succes && vue === 'mdp' && !oubli ? (
          <View style={authStyles.successBanner}>
            <Ionicons name="checkmark-circle" size={18} color={THEME.brandDark} />
            <TexteEquilibre style={authStyles.successTxt}>{succes}</TexteEquilibre>
          </View>
        ) : null}

        {oubli ? (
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
        ) : vue === 'accueil' ? (
          <>
            {/* ---------- Accueil : un choix, puis les conditions ---------- */}
            <BoutonChoix icone={<Ionicons name="mail-outline" size={22} color={THEME.ink} />} texte={t('auth.emailContinuer', "Continuer avec l'e-mail")} onPress={ouvrirEmail} />
            <BoutonsSociaux disponibles={sociaux} autoriser={accordDonne} onConnecte={connexionSocialeFinie} />
            <BoutonPearlStreets blanc autoriser={accordDonne} />
            <Animated.View style={[authStyles.cguRow, { transform: [{ translateX: secousse }] }]}>
              <TouchableOpacity
                onPress={basculerCgu}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 14, left: 14, right: 4 }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: cguAcceptees }}
                accessibilityLabel={t('auth.cguAccepteDebut', "J'accepte les ") + t('auth.cguLienConditions', "Conditions d'utilisation") + t('auth.cguEt', ' et la ') + t('auth.cguLienConfidentialite', 'Politique de confidentialité')}
                style={authStyles.cguToucher}
              >
                <View style={[authStyles.cguRond, cguAcceptees && authStyles.cguRondOn]}>
                  {cguAcceptees ? <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} /> : null}
                </View>
              </TouchableOpacity>
              <Text style={authStyles.cguTxt}>
                <Text onPress={basculerCgu}>{t('auth.cguAccepteDebut', "J'accepte les ")}</Text>
                <Text accessibilityRole="link" style={authStyles.cguLien} onPress={() => ouvrirLienLegal(LEGAL_URLS.terms)}>{t('auth.cguLienConditions', "Conditions d'utilisation")}</Text>
                <Text onPress={basculerCgu}>{t('auth.cguEt', ' et la ')}</Text>
                <Text accessibilityRole="link" style={authStyles.cguLien} onPress={() => ouvrirLienLegal(LEGAL_URLS.privacy)}>{t('auth.cguLienConfidentialite', 'Politique de confidentialité')}</Text>
              </Text>
            </Animated.View>
          </>
        ) : vue === 'email' ? (
          <>
            {/* ---------- Adresse e-mail (ou pseudo d'un compte existant) ---------- */}
            <View style={[authStyles.champ, fieldErr.email && authStyles.fieldInvalid]}>
              <Ionicons name="mail-outline" size={20} color={THEME.muted} />
              <TextInput autoFocus value={email} onChangeText={(v) => { setEmail(v); clearFE('email'); }} placeholder={t('auth.emailOrPseudoPlaceholder')} placeholderTextColor={THEME.faint} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="email" importantForAutofill="yes" returnKeyType="go" onSubmitEditing={continuerAvecEmail} style={authStyles.champTxt} />
            </View>
            {fieldErr.email ? <TexteEquilibre numberOfLines={2} style={authStyles.champErreur}>{fieldErr.email}</TexteEquilibre> : null}
            {boutonPrincipal(t('auth.continue', 'Continuer'), continuerAvecEmail)}
          </>
        ) : vue === 'mdp' ? (
          <>
            {/* ---------- Compte existant : mot de passe ---------- */}
            {adresseChoisie}
            <View style={authStyles.champ}>
              <Ionicons name="lock-closed-outline" size={20} color={THEME.muted} />
              <TextInput autoFocus returnKeyType="go" onSubmitEditing={handleLogin} value={password} onChangeText={setPassword} placeholder={t('auth.passwordPlaceholder')} placeholderTextColor={THEME.faint} secureTextEntry={!showPwd} textContentType="password" autoComplete="password" importantForAutofill="yes" style={authStyles.champTxt} />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPwd ? t('auth.hidePassword', 'Masquer le mot de passe') : t('auth.showPassword', 'Afficher le mot de passe')} onPress={() => setShowPwd(!showPwd)} style={authStyles.pwdEye} activeOpacity={0.7}>
                <Ionicons name={showPwd ? "eye-off-outline" : "eye-outline"} size={20} color={THEME.faint} />
              </TouchableOpacity>
            </View>
            {boutonPrincipal(t('auth.loginBtn'), handleLogin)}
            <View style={authStyles.optionsMdp}>
              <TouchableOpacity onPress={basculerResterConnecte} style={authStyles.stayRow} activeOpacity={0.7} accessibilityRole="checkbox" accessibilityState={{ checked: resterConnecte }}>
                <View style={[authStyles.cguRond, resterConnecte && authStyles.cguRondOn]}>
                  {resterConnecte ? <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} /> : null}
                </View>
                <Text numberOfLines={2} style={authStyles.stayTxt}>{t('auth.stayConnected', 'Rester connecté')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setError(''); setSucces(''); setOubli(1); }} style={authStyles.forgotLink} activeOpacity={0.7}>
                <Text numberOfLines={2} style={authStyles.oubliTxt}>{t('auth.forgotPassword', 'Mot de passe oublié ?')}</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            {/* ---------- Nouvelle adresse : mot de passe à choisir ---------- */}
            {adresseChoisie}
            <View style={[authStyles.champ, fieldErr.password && authStyles.fieldInvalid]}>
              <Ionicons name="lock-closed-outline" size={20} color={THEME.muted} />
              <TextInput autoFocus returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => inscConfirmRef.current?.focus()} value={password} onChangeText={(v) => { setPassword(v); clearFE('password'); }} placeholder={t('auth.passwordPlaceholder')} placeholderTextColor={THEME.faint} secureTextEntry={!showPwd} style={authStyles.champTxt} />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPwd ? t('auth.hidePassword', 'Masquer le mot de passe') : t('auth.showPassword', 'Afficher le mot de passe')} onPress={() => setShowPwd(!showPwd)} style={authStyles.pwdEye} activeOpacity={0.7}>
                <Ionicons name={showPwd ? "eye-off-outline" : "eye-outline"} size={20} color={THEME.faint} />
              </TouchableOpacity>
            </View>
            {fieldErr.password ? <TexteEquilibre numberOfLines={3} style={authStyles.champErreur}>{fieldErr.password}</TexteEquilibre> : (
              <TexteEquilibre numberOfLines={3} style={authStyles.regleMdp}>
                {t('auth.passwordRuleHint', '8 caractères minimum, avec une minuscule, une majuscule, un chiffre et un caractère spécial.')}
              </TexteEquilibre>
            )}
            <View style={[authStyles.champ, fieldErr.confirmPwd && authStyles.fieldInvalid]}>
              <Ionicons name="lock-closed-outline" size={20} color={THEME.muted} />
              <TextInput ref={inscConfirmRef} returnKeyType="go" onSubmitEditing={handleSignup} value={confirmPwd} onChangeText={(v) => { setConfirmPwd(v); clearFE('confirmPwd'); }} placeholder={t('auth.confirmPasswordPlaceholder', 'Retapez votre mot de passe')} placeholderTextColor={THEME.faint} secureTextEntry={!showConfirmPwd} style={authStyles.champTxt} />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={showConfirmPwd ? t('auth.hidePassword', 'Masquer le mot de passe') : t('auth.showPassword', 'Afficher le mot de passe')} onPress={() => setShowConfirmPwd(!showConfirmPwd)} style={authStyles.pwdEye} activeOpacity={0.7}>
                <Ionicons name={showConfirmPwd ? "eye-off-outline" : "eye-outline"} size={20} color={THEME.faint} />
              </TouchableOpacity>
            </View>
            {fieldErr.confirmPwd ? <TexteEquilibre numberOfLines={2} style={authStyles.champErreur}>{fieldErr.confirmPwd}</TexteEquilibre> : null}
            {boutonPrincipal(t('auth.creerCompte', 'Créer mon compte'), handleSignup)}
          </>
        )}
        <View style={authStyles.videBas} />
      </ScrollView>
    </SafeAreaView>
    </KeyboardAvoidingView>
    </Animated.View>
  );
}
