// Règles de validation d'inscription — STRICTEMENT identiques à l'inscription
// marketplace (AppUser SignupOne/SignupTwo). Toute divergence ferait accepter
// ici un compte que le backend ou l'app mobile refuserait.
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
// À la création du compte, tout caractère spécial est accepté (même règle que la
// fenêtre « Se connecter » de l'app client).
export const PASSWORD_INSCRIPTION_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

// Messages serveur connus (backend en anglais) -> clé i18n. Tout message
// inconnu renvoie null : l'écran affiche alors un message générique traduit,
// jamais le texte brut du serveur.
const MESSAGES_SERVEUR = {
  'email already registered!': ['auth.errorEmailTaken', 'Cette adresse e-mail est déjà utilisée.'],
  'username already exists!': ['auth.errorUsernameTaken', 'Ce pseudo est déjà pris.'],
  // Refus de l'app elle-même (services/auth.js) : téléphone plein.
  stockage_plein: ['menus.muscu.planning_saveFailed', "Sauvegarde impossible, libérez de l'espace sur l'appareil."],
  'invalid credentials': ['auth.errorWrongPassword', 'Email ou mot de passe incorrect'],
};
export function cleMessageServeur(message) {
  const k = String(message || '').trim().toLowerCase();
  return MESSAGES_SERVEUR[k] || null;
}

// Refus de l'inscription (services/auth.js inscrireParEmail) -> [clé i18n, repli], ou null.
export function cleRefusInscription(res) {
  const { message, refus } = res || {};
  const d = refus || {};
  const texte = (champ) => [].concat(d[champ] || (d.errors && d.errors[champ]) || []).join(' ').toLowerCase();
  if (/already|exist|déjà/.test(texte('email'))) return MESSAGES_SERVEUR['email already registered!'];
  if (texte('email')) return ['auth.errorInvalidEmail', 'Adresse e-mail invalide'];
  if (texte('password')) return ['auth.forgotErrorWeak', "Ce mot de passe n'est pas accepté. Choisissez-en un autre, plus difficile à deviner."];
  // Le serveur limite le nombre de comptes créés depuis une même connexion.
  if (/throttled/.test(texte('detail'))) return ['auth.forgotTooMany', 'Trop de demandes. Veuillez réessayer plus tard.'];
  return cleMessageServeur(message);
}

// Refus de « Modifier le profil » (services/profile.js updateProfile) -> [clé i18n, repli].
// Le serveur répond « Invalid data » et met la vraie raison dans `errors`, en
// anglais ou en français selon le champ.
export function cleRefusProfil(res) {
  const { message, errors, code } = res || {};
  const texte = (champ) => [].concat((errors && errors[champ]) || []).join(' ').toLowerCase();
  const dejaPris = /already|exist|déjà/;
  const pseudo = texte('username');
  const email = texte('email');
  if (/at least 4/.test(pseudo)) return ['auth.errorUsernameMin', 'Le pseudo doit contenir au moins 4 caractères'];
  if (dejaPris.test(pseudo)) return MESSAGES_SERVEUR['username already exists!'];
  if (dejaPris.test(email)) return MESSAGES_SERVEUR['email already registered!'];
  if (/valid/.test(email)) return ['auth.errorInvalidEmail', 'Adresse e-mail invalide'];
  // Double sécurité : le serveur demande une preuve que cet écran ne sait pas saisir.
  if (['code_required', 'email_change_requires_code'].includes(code)) return ['profile.emailDoubleSecurite', "Ce compte est protégé par un code de sécurité. Pour changer son e-mail, passez par l'app ou le site Pearl Streets."];
  // Trois changements par jour au plus, ou trop d'essais : réessayer tout de suite ne sert à rien.
  if (/_quota$|too_many/.test(String(code || ''))) return ['auth.forgotTooMany', 'Trop de demandes. Veuillez réessayer plus tard.'];
  return cleMessageServeur(message)
    || ['profile.enregistrementErreurServeur', "Le serveur n'a pas pu enregistrer votre profil. Vos saisies sont conservées, réessayez dans un instant."];
}
