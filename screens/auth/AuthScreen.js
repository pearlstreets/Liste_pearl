import React from "react";
import { View, Text, TextInput, TouchableOpacity, FlatList, ActivityIndicator, Image, ScrollView, Platform, KeyboardAvoidingView, Animated, Linking } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from 'react-i18next';
import AsyncStorage from "@react-native-async-storage/async-storage";
// Modal de react-native, sauf sur l'ecran deplie d'un pliable Android (voir le fichier).
import Modal from "../../components/DeuxEcrans";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, SERIF, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { loginUser, registerUser, checkEmailAvailable, checkUsernameAvailable } from "../../services/auth";
import { createAddress } from "../../services/addresses";
import { LEGAL_URLS } from "../../services/config";
import { COUNTRIES, findCountry } from "../../lib/countries";
import { LANGUAGES } from "../../lib/constants";
import { fetchPhotonSuggestions } from "../../lib/photon";
import { EMAIL_RE, PASSWORD_RE, PHONE_RE, USERNAME_MIN, normalizeDob, caracteresRefuses, AGE_MIN, ageDepuisDob, cleMessageServeur } from "./validation";
import { KEY_RESTER_CONNECTE } from "./session";
import WheelDatePicker from "./WheelDatePicker";
import MotDePasseOublie from "./MotDePasseOublie";
import BoutonPearlStreets from "../../components/auth/BoutonPearlStreets";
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

  // Progress steps (inscription 2 étapes)
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', marginHorizontal: 24, marginBottom: 24, marginTop: 4 },
  stepItem: { alignItems: 'center', width: 120 },
  stepDot: { width: 30, height: 30, flexShrink: 0, borderRadius: 15, backgroundColor: THEME.subtle, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: THEME.border },
  stepDotActive: { backgroundColor: THEME.card, borderColor: MARCHE.vert },
  stepDotTxt: { fontSize: 14, fontWeight: '600', color: THEME.muted },
  stepDotTxtActive: { color: THEME.ink },
  stepLabel: { fontSize: 12, fontWeight: '700', color: THEME.faint, marginTop: 6, textAlign: 'center' },
  stepLabelActive: { color: THEME.ink },
  stepLine: { flex: 0, width: 40, height: 1.5, backgroundColor: THEME.border, marginTop: 15 },

  // Genre (segmented)
  genderRow: { flexDirection: 'row', gap: 8 },
  genderChip: { flex: 1, height: TAILLES.champ, borderRadius: RAYON.bouton, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center' },
  genderChipActive: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  genderChipTxt: { ...TYPO.boutonPetit, color: THEME.muted },
  genderChipTxtActive: { color: MARCHE.blanc },

  // Téléphone + indicatif
  phoneRow: { flexDirection: 'row', alignItems: 'center' },
  dialBtn: { flexDirection: 'row', alignItems: 'center', height: TAILLES.champ, paddingHorizontal: 16, borderRadius: RAYON.champ, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, gap: 6 },
  dialFlag: { fontSize: 18 },
  dialTxt: { fontSize: 15, fontWeight: '700', color: THEME.ink },

  // Pays (adresse)
  countryBtn: { flexDirection: 'row', alignItems: 'center', height: TAILLES.champ, paddingHorizontal: 16, borderRadius: RAYON.champ, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, gap: 8 },
  countryBtnTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: THEME.ink },

  // Dropdown de suggestions d'adresse (autocomplétion Photon)
  suggestBox: { marginTop: 8, backgroundColor: THEME.card, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, overflow: 'hidden' },
  suggestRow: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 12 },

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
  const [pseudo, setPseudo] = React.useState('');
  const [prenom, setPrenom] = React.useState('');
  const [nom, setNom] = React.useState('');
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
  // Inscription en 2 étapes (comme AppUser)
  const [step, setStep] = React.useState(1);            // 1 = Authentification, 2 = Détails personnels
  const [confirmPwd, setConfirmPwd] = React.useState('');
  const [gender, setGender] = React.useState('');       // 'male' | 'female' | 'other'
  const [dob, setDob] = React.useState('');             // AAAA-MM-JJ
  const [dialCode, setDialCode] = React.useState('+33');
  const [dialCountryCode, setDialCountryCode] = React.useState('FR'); // ISO du pays choisi (désambigüe +1 US/CA)
  const [phone, setPhone] = React.useState('');
  const [addrCountry, setAddrCountry] = React.useState('France');
  const [addrLine, setAddrLine] = React.useState('');
  const [addrCity, setAddrCity] = React.useState('');
  const [addrPostal, setAddrPostal] = React.useState('');
  const [addrLat, setAddrLat] = React.useState(null);
  const [addrLng, setAddrLng] = React.useState(null);
  const [countryPickerFor, setCountryPickerFor] = React.useState(null); // 'phone' | 'address' | null
  // Feuilles Pays et Langue : toucher le haut ou glisser vers le bas les ferme (même geste partout).
  const glisserPays = useGlisserPourFermer(() => setCountryPickerFor(null));
  const glisserLangue = useGlisserPourFermer(() => setLangVisible(false));
  // Page ouverte par-dessus l'app : poignée entre la flèche et la croix, la toucher ou la glisser
  // vers le bas ferme la page (comme la croix). Sans croix (onClose absent) : rien ne change.
  const glisserPage = useGlisserPourFermer(() => { if (onClose) onClose(); });
  // Zone sûre lue au fournisseur racine (aussi dans la Modal, bord à bord sur Android) :
  // la croix et la flèche restent en dessous de l'encoche / de la barre d'état, la feuille au-dessus des boutons du bas.
  const insetsAuth = useSafeAreaInsets();
  const hautBarre = { paddingTop: insetsAuth.top + 8 };
  const basFeuille = { paddingBottom: Math.max(36, insetsAuth.bottom + 12) };
  const [dobPickerOpen, setDobPickerOpen] = React.useState(false);
  const [addrSuggestions, setAddrSuggestions] = React.useState([]);
  const addrDebounce = React.useRef(null);
  // Enchaînement des champs au clavier (touche « Suivant » puis « OK »).
  const mdpRef = React.useRef(null);
  const inscMdpRef = React.useRef(null);
  const inscConfirmRef = React.useRef(null);

  // Autocomplétion d'adresse (Photon) — comme AppUser, filtrée sur le pays choisi.
  const onAddrLineChange = (text) => {
    setAddrLine(text);
    clearFE('address');
    if (addrDebounce.current) clearTimeout(addrDebounce.current);
    const q = (text || '').trim();
    if (q.length < 2) { setAddrSuggestions([]); return; }
    const cc = (COUNTRIES.find(c => c.name === addrCountry)?.code || '').toUpperCase();
    addrDebounce.current = setTimeout(async () => {
      const s = await fetchPhotonSuggestions(q, cc, i18nAuth.language);
      setAddrSuggestions(s);
    }, 300);
  };
  const pickAddrSuggestion = (s) => {
    if (addrDebounce.current) clearTimeout(addrDebounce.current);
    setAddrLine(s.address || s.label);
    if (s.postcode) setAddrPostal(s.postcode);
    if (s.city) setAddrCity(s.city);
    if (s.lat != null) setAddrLat(s.lat);
    if (s.lng != null) setAddrLng(s.lng);
    setAddrSuggestions([]);
  };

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

  // Étape 1 (Authentification) -> étape 2 (Détails personnels)
  const goToStep2 = async () => {
    setError('');
    // On valide TOUS les champs d'un coup pour signaler chaque erreur sous son
    // champ, au lieu de s'arrêter à la première.
    const fe = {};
    if (!EMAIL_RE.test((email || '').trim())) fe.email = t('auth.errorInvalidEmail', 'Adresse e-mail invalide');
    if (!PASSWORD_RE.test((password || '').trim())) {
      // Règle identique au serveur : si des caractères spéciaux non acceptés
      // sont présents (# - _ . etc.), on le dit clairement.
      const refuses = caracteresRefuses((password || '').trim());
      fe.password = refuses.length
        ? t('auth.errorPasswordChars', { chars: refuses.join(' '), defaultValue: 'Caractères non acceptés : {{chars}}. Caractères spéciaux possibles : @ $ ! % * ? &' })
        : t('auth.errorPasswordRule', '8 caractères minimum, avec une minuscule, une majuscule, un chiffre et un caractère spécial (@$!%*?&).');
    }
    if (!confirmPwd) fe.confirmPwd = t('auth.errorConfirmRequired', 'Confirmez votre mot de passe');
    else if (password !== confirmPwd) fe.confirmPwd = t('auth.errorPwdMismatch', 'Les mots de passe ne correspondent pas');
    setFieldErr(fe);
    if (Object.keys(fe).length) return;

    // Disponibilité de l'email, comme l'inscription marketplace.
    setLoading(true);
    const free = await checkEmailAvailable(email.trim());
    setLoading(false);
    if (!free) { setFieldErr({ email: t('auth.errorEmailTaken', 'Cette adresse e-mail est déjà utilisée.') }); return; }
    noterEtape('inscription_commencee');
    setStep(2);
  };

  const handleSignup = async () => {
    setError('');
    // Mêmes règles que l'inscription marketplace (AppUser SignupTwo), chaque
    // erreur affichée sous son champ.
    const fe = {};
    if (!gender) fe.gender = t('auth.errorGender', 'Sélectionnez votre genre');
    if (pseudo.trim().length < USERNAME_MIN) fe.pseudo = t('auth.errorUsernameMin', 'Le pseudo doit contenir au moins 4 caractères');
    if (!prenom.trim()) fe.prenom = t('auth.errorFirstName', 'Renseignez votre prénom');
    if (!nom.trim()) fe.nom = t('auth.errorLastName', 'Renseignez votre nom');
    const dobIso = normalizeDob(dob);
    if (!dob.trim()) fe.dob = t('auth.errorDob', 'Renseignez votre date de naissance');
    else if (!dobIso) fe.dob = t('auth.errorDobFormat', 'Date de naissance invalide (ex : 1990-05-12)');
    else {
      const age = ageDepuisDob(dobIso);
      if (age === null || age < 0) fe.dob = t('auth.errorDobFuture', 'La date de naissance ne peut pas être dans le futur.');
      else if (age < AGE_MIN) fe.dob = t('auth.errorDobTooYoung', { age: AGE_MIN, defaultValue: 'Vous devez avoir au moins {{age}} ans pour créer un compte.' });
    }
    if (!PHONE_RE.test((phone || '').trim())) fe.phone = t('auth.errorPhone', 'Numéro de téléphone invalide (5 à 16 chiffres)');
    if (!addrLine.trim() || !addrCity.trim()) fe.address = t('auth.errorAddress', 'Renseignez votre adresse (rue et ville)');
    if (!cguAcceptees) fe.cgu = t('auth.cguErreur', "Pour créer votre compte, acceptez les Conditions d'utilisation et la Politique de confidentialité.");
    setFieldErr(fe);
    if (Object.keys(fe).length) return;

    setLoading(true);
    // Disponibilité du pseudo, comme l'inscription marketplace.
    const nameFree = await checkUsernameAvailable(pseudo.trim());
    if (!nameFree) { setLoading(false); setFieldErr({ pseudo: t('auth.errorUsernameTaken', 'Ce pseudo est déjà pris.') }); return; }
    // Inscription marketplace UNIQUEMENT — compte partagé avec l'app AppUser.
    const address = { address1: addrLine.trim(), address2: '', postalCode: addrPostal.trim(), city: addrCity.trim(), country: addrCountry, lat: addrLat ?? '', lang: addrLng ?? '' };
    // Suite d'une inscription réussie (directe, rattrapée par connexion, ou arrivée en retard).
    // `fini` : jamais deux fois (adresse créée une seule fois).
    // `delaiDepasse` : dès le délai dépassé, toute réponse réussie arrivant ensuite
    // (inscription ou connexion de rattrapage, dans n'importe quel ordre) termine l'inscription.
    let fini = false;
    let delaiDepasse = false;
    const finirInscription = async () => {
      if (fini) return;
      fini = true;
      noterEtape('inscription_finie');
      // Enregistre l'adresse saisie dans le carnet -> devient l'adresse de
      // livraison affichée directement dans le profil (best-effort, non bloquant).
      try {
        await createAddress({
          first_name: prenom.trim(), last_name: nom.trim(),
          phone_code: dialCode, phone_number: phone.trim(),
          house_building: addrLine.trim(), road_area_colony: '',
          pincode: addrPostal.trim(), city: addrCity.trim(), state: '',
          address_type: 'home',
          countryFlag: (COUNTRIES.find(c => c.name === addrCountry)?.code || 'FR'),
          lat: addrLat ?? null, lang: addrLng ?? null,
        });
      } catch (_) {}
      setLoading(false); setError(''); onLogin();
    };
    let apiPromise;
    try {
      apiPromise = registerUser({
        username: pseudo.trim(), email: email.trim(), password,
        firstName: prenom.trim(), lastName: nom.trim(),
        phone: phone.trim(), countryCode: dialCode, dob: dobIso, gender, address,
        termCondition: cguAcceptees === true,
      });
      // Compte créé après le délai (pendant la connexion de rattrapage ou après le message
      // d'erreur) : la session est enregistrée, on termine donc l'inscription au lieu de la laisser cachée.
      apiPromise.then((r) => { if (delaiDepasse && r && r.success) finirInscription(); }, () => {});
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => { delaiDepasse = true; reject(new Error('timeout')); }, 20000));
      const result = await Promise.race([apiPromise, timeoutPromise]);
      if (result && result.success) { await finirInscription(); return; }
      // Message serveur connu -> texte traduit ; inconnu -> message générique traduit (jamais brut).
      const connu = cleMessageServeur(result && result.message);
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

  // Touche retour d'Android : meme effet que la fleche en haut (etape 1, puis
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
        <View style={[authStyles.brandHeader, !isLogin && authStyles.brandHeaderSignup]}>
          <Image source={require('../../assets/icon.png')} style={[authStyles.brandLogo, !isLogin && authStyles.brandLogoSignup]} resizeMode="cover" />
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
        {isLogin && !oubli ? (
          <>
            <BoutonPearlStreets />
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
            {/* ---------- Inscription en 2 étapes (comme AppUser) ---------- */}
            <View style={authStyles.stepRow}>
              <View style={authStyles.stepItem}>
                <View style={[authStyles.stepDot, step >= 1 && authStyles.stepDotActive]}>
                  {step > 1 ? <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} /> : <Text style={[authStyles.stepDotTxt, step >= 1 && authStyles.stepDotTxtActive]}>1</Text>}
                </View>
                <Text numberOfLines={1} style={[authStyles.stepLabel, step === 1 && authStyles.stepLabelActive]}>{t('auth.stepAuth', 'Authentification')}</Text>
              </View>
              <View style={authStyles.stepLine} />
              <View style={authStyles.stepItem}>
                <View style={[authStyles.stepDot, step >= 2 && authStyles.stepDotActive]}>
                  <Text style={[authStyles.stepDotTxt, step >= 2 && authStyles.stepDotTxtActive]}>2</Text>
                </View>
                <Text numberOfLines={1} style={[authStyles.stepLabel, step === 2 && authStyles.stepLabelActive]}>{t('auth.stepDetails', 'Détails personnels')}</Text>
              </View>
            </View>

            {step === 1 ? (
              <>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('profile.email', 'Adresse e-mail')}</Text>
                  <TextInput value={email} onChangeText={(v) => { setEmail(v); clearFE('email'); }} placeholder={t('auth.emailPlaceholder')} placeholderTextColor={THEME.faint} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => inscMdpRef.current?.focus()} style={[authStyles.field, fieldErr.email && authStyles.fieldInvalid]} />
                  {fieldErr.email ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.email}</TexteEquilibre> : null}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('auth.password', 'Mot de passe')}</Text>
                  <View style={[authStyles.pwdRow, fieldErr.password && authStyles.fieldInvalid]}>
                    <TextInput ref={inscMdpRef} returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => inscConfirmRef.current?.focus()} value={password} onChangeText={(v) => { setPassword(v); clearFE('password'); }} placeholder={t('auth.passwordPlaceholder')} placeholderTextColor={THEME.faint} secureTextEntry={!showPwd} style={authStyles.pwdInput} />
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPwd ? t('auth.hidePassword', 'Masquer le mot de passe') : t('auth.showPassword', 'Afficher le mot de passe')} onPress={() => setShowPwd(!showPwd)} style={authStyles.pwdEye} activeOpacity={0.7}>
                      <Ionicons name={showPwd ? "eye-off-outline" : "eye-outline"} size={20} color={THEME.faint} />
                    </TouchableOpacity>
                  </View>
                  {fieldErr.password ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.password}</TexteEquilibre> : null}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('auth.confirmPassword', 'Confirmer le mot de passe')}</Text>
                  <View style={[authStyles.pwdRow, fieldErr.confirmPwd && authStyles.fieldInvalid]}>
                    <TextInput ref={inscConfirmRef} returnKeyType="go" onSubmitEditing={goToStep2} value={confirmPwd} onChangeText={(v) => { setConfirmPwd(v); clearFE('confirmPwd'); }} placeholder={t('auth.confirmPasswordPlaceholder', 'Retapez votre mot de passe')} placeholderTextColor={THEME.faint} secureTextEntry={!showConfirmPwd} style={authStyles.pwdInput} />
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={showConfirmPwd ? t('auth.hidePassword', 'Masquer le mot de passe') : t('auth.showPassword', 'Afficher le mot de passe')} onPress={() => setShowConfirmPwd(!showConfirmPwd)} style={authStyles.pwdEye} activeOpacity={0.7}>
                      <Ionicons name={showConfirmPwd ? "eye-off-outline" : "eye-outline"} size={20} color={THEME.faint} />
                    </TouchableOpacity>
                  </View>
                  {fieldErr.confirmPwd ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.confirmPwd}</TexteEquilibre> : null}
                </View>
                {/* Rappel de la règle : masqué si l'erreur rouge dit déjà la même chose. */}
                {!fieldErr.password ? (
                  <TexteEquilibre numberOfLines={2} style={{ fontSize: 12, color: THEME.faint, marginTop: -4, marginBottom: 12, lineHeight: 17 }}>
                    {t('auth.passwordRuleHint', '8 caractères minimum, avec une minuscule, une majuscule, un chiffre et un caractère spécial (@$!%*?&).')}
                  </TexteEquilibre>
                ) : null}
                <BoutonRessort onPress={goToStep2} disabled={loading} vibrer="leger" style={[authStyles.primaryBtn, loading && authStyles.primaryBtnDisabled]}>
                  {loading ? <ActivityIndicator color={MARCHE.blanc} /> : <Text numberOfLines={1} style={authStyles.primaryBtnTxt}>{t('auth.continue', 'Continuer')}</Text>}
                </BoutonRessort>
              </>
            ) : (
              <>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('profile.gender', 'Genre')}</Text>
                  <View style={authStyles.genderRow}>
                    {[
                      { key: 'male', label: t('auth.genderMale', 'Homme') },
                      { key: 'female', label: t('auth.genderFemale', 'Femme') },
                      { key: 'other', label: t('auth.genderOther', 'Autre') },
                    ].map(g => (
                      <TouchableOpacity key={g.key} accessibilityRole="radio" accessibilityState={{ checked: gender === g.key }} onPress={() => { setGender(g.key); clearFE('gender'); }} activeOpacity={0.8} style={[authStyles.genderChip, gender === g.key && authStyles.genderChipActive]}>
                        <Text numberOfLines={1} style={[authStyles.genderChipTxt, gender === g.key && authStyles.genderChipTxtActive]}>{g.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {fieldErr.gender ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.gender}</TexteEquilibre> : null}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('profile.pseudo', 'Pseudo utilisateur')}</Text>
                  <TextInput value={pseudo} onChangeText={(v) => { setPseudo(v); clearFE('pseudo'); }} placeholder={t('profile.pseudoPlaceholder')} placeholderTextColor={THEME.faint} autoCapitalize="none" style={[authStyles.field, fieldErr.pseudo && authStyles.fieldInvalid]} />
                  {fieldErr.pseudo ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.pseudo}</TexteEquilibre> : null}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('profile.firstName', 'Prénom')}</Text>
                  <TextInput value={prenom} onChangeText={(v) => { setPrenom(v); clearFE('prenom'); }} placeholder={t('profile.firstNamePlaceholder')} placeholderTextColor={THEME.faint} style={[authStyles.field, fieldErr.prenom && authStyles.fieldInvalid]} />
                  {fieldErr.prenom ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.prenom}</TexteEquilibre> : null}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('profile.lastName', 'Nom')}</Text>
                  <TextInput value={nom} onChangeText={(v) => { setNom(v); clearFE('nom'); }} placeholder={t('profile.lastNamePlaceholder')} placeholderTextColor={THEME.faint} style={[authStyles.field, fieldErr.nom && authStyles.fieldInvalid]} />
                  {fieldErr.nom ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.nom}</TexteEquilibre> : null}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('auth.dob', 'Date de naissance')}</Text>
                  <TouchableOpacity onPress={() => setDobPickerOpen(true)} activeOpacity={0.8} style={[authStyles.field, { justifyContent: 'center', flexDirection: 'row', alignItems: 'center' }, fieldErr.dob && authStyles.fieldInvalid]}>
                    <Text style={{ flex: 1, fontSize: 15, color: dob ? THEME.ink : THEME.faint }}>
                      {dob ? dob.split('-').reverse().join('/') : t('auth.dobPlaceholder', 'JJ/MM/AAAA')}
                    </Text>
                    <Ionicons name="calendar-outline" size={18} color={THEME.muted} />
                  </TouchableOpacity>
                  {fieldErr.dob ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.dob}</TexteEquilibre> : null}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('auth.phone', 'Téléphone')}</Text>
                  <View style={authStyles.phoneRow}>
                    <TouchableOpacity onPress={() => setCountryPickerFor('phone')} activeOpacity={0.8} style={authStyles.dialBtn}>
                      <Text style={authStyles.dialFlag}>{findCountry(dialCountryCode).flag}</Text>
                      <Text numberOfLines={1} style={authStyles.dialTxt}>{dialCode}</Text>
                      <Ionicons name="chevron-down" size={14} color={THEME.muted} />
                    </TouchableOpacity>
                    <TextInput value={phone} onChangeText={(v) => { setPhone(v); clearFE('phone'); }} placeholder={t('auth.phonePlaceholder', 'Numéro de téléphone')} placeholderTextColor={THEME.faint} keyboardType="phone-pad" style={[authStyles.field, { flex: 1, marginLeft: 8 }, fieldErr.phone && authStyles.fieldInvalid]} />
                  </View>
                  {fieldErr.phone ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.phone}</TexteEquilibre> : null}
                </View>
                <View style={authStyles.fieldGroup}>
                  <Text style={authStyles.fieldLabel}>{t('auth.address', 'Adresse')}</Text>
                  <TouchableOpacity onPress={() => setCountryPickerFor('address')} activeOpacity={0.8} style={authStyles.countryBtn}>
                    <Text style={authStyles.dialFlag}>{(COUNTRIES.find(c => c.name === addrCountry) || COUNTRIES[0]).flag}</Text>
                    <Text numberOfLines={1} style={authStyles.countryBtnTxt}>{t('countries.' + (COUNTRIES.find(c => c.name === addrCountry)?.code || ''), { defaultValue: addrCountry })}</Text>
                    <Ionicons name="chevron-down" size={14} color={THEME.muted} />
                  </TouchableOpacity>
                  <TextInput value={addrLine} onChangeText={onAddrLineChange} placeholder={t('auth.addressAutoPlaceholder', 'Commencez à taper votre adresse…')} placeholderTextColor={THEME.faint} style={[authStyles.field, { marginTop: 8 }]} />
                  {addrSuggestions.length > 0 && (
                    <View style={authStyles.suggestBox}>
                      {addrSuggestions.map((s, i) => (
                        <TouchableOpacity key={i} onPress={() => pickAddrSuggestion(s)} activeOpacity={0.7}
                          style={[authStyles.suggestRow, i < addrSuggestions.length - 1 && { borderBottomWidth: 1, borderBottomColor: THEME.border }]}>
                          <Ionicons name="location-outline" size={16} color={THEME.brandDark} style={{ marginRight: 8, marginTop: 2 }} />
                          <Text style={{ flex: 1, fontSize: 13, color: THEME.ink }} numberOfLines={2}>{s.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                  <View style={{ flexDirection: 'row', marginTop: 8 }}>
                    <TextInput value={addrPostal} onChangeText={setAddrPostal} placeholder={t('auth.postalCode', 'Code postal')} placeholderTextColor={THEME.faint} style={[authStyles.field, { width: 120, marginRight: 8 }]} />
                    <TextInput value={addrCity} onChangeText={(v) => { setAddrCity(v); clearFE('address'); }} placeholder={t('auth.city', 'Ville')} placeholderTextColor={THEME.faint} style={[authStyles.field, { flex: 1 }, fieldErr.address && authStyles.fieldInvalid]} />
                  </View>
                  {fieldErr.address ? <TexteEquilibre numberOfLines={2} style={authStyles.fieldError}>{fieldErr.address}</TexteEquilibre> : null}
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
            setConfirmPwd(''); setGender(''); setDob(''); setPhone(''); setCguAcceptees(false);
            setDialCode('+33'); setDialCountryCode('FR');
            setAddrCountry('France'); setAddrLine(''); setAddrCity(''); setAddrPostal('');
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

      {/* Roulette de date de naissance */}
      <WheelDatePicker
        visible={dobPickerOpen}
        value={dob}
        onCancel={() => setDobPickerOpen(false)}
        onConfirm={(iso) => { setDob(iso); setDobPickerOpen(false); }}
        t={t}
      />

      {/* Country / dial-code Picker Modal (inscription étape 2) */}
      <Modal onRequestClose={() => setCountryPickerFor(null)} visible={countryPickerFor !== null} animationType="none" transparent={true}>
        <View style={authStyles.langBackdrop}>
          <Animated.View style={[authStyles.langSheet, basFeuille, glisserPays.style]}>
            <ZoneFermer glisser={glisserPays} label={t('common.close')} poigneeStyle={authStyles.langHandle} style={authStyles.zoneFermer} />
            <View style={authStyles.langHeadRow}>
              <Text numberOfLines={1} style={authStyles.langHeadTitle}>{countryPickerFor === 'phone' ? t('auth.selectDialCode', 'Indicatif téléphonique') : t('auth.selectCountry', 'Pays')}</Text>
              <TouchableOpacity onPress={() => setCountryPickerFor(null)} style={authStyles.langClose} activeOpacity={0.7}>
                <Ionicons name="close" size={20} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={COUNTRIES}
              keyExtractor={(item) => item.code}
              contentContainerStyle={{paddingHorizontal:14, paddingVertical:10}}
              renderItem={({item: c}) => {
                const selected = countryPickerFor === 'phone' ? c.code === dialCountryCode : c.name === addrCountry;
                return (
                  <TouchableOpacity
                    onPress={() => {
                      if (countryPickerFor === 'phone') { setDialCode(c.dial); setDialCountryCode(c.code); }
                      else setAddrCountry(c.name);
                      setCountryPickerFor(null);
                    }}
                    activeOpacity={0.7}
                    style={[authStyles.langRow, selected && authStyles.langRowActive]}
                  >
                    <Text style={authStyles.langFlag}>{c.flag}</Text>
                    <Text numberOfLines={1} style={[authStyles.langLabel, selected && authStyles.langLabelActive]}>{t('countries.' + c.code, { defaultValue: c.name })}</Text>
                    {countryPickerFor === 'phone' && <Text numberOfLines={1} style={authStyles.dialTxt}>{c.dial}</Text>}
                    {selected && <Ionicons name="checkmark-circle" size={20} color={THEME.terra} style={{ marginLeft: 8 }} />}
                  </TouchableOpacity>
                );
              }}
            />
          </Animated.View>
        </View>
      </Modal>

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
