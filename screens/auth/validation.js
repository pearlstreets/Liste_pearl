// Règles de validation d'inscription — STRICTEMENT identiques à l'inscription
// marketplace (AppUser SignupOne/SignupTwo). Toute divergence ferait accepter
// ici un compte que le backend ou l'app mobile refuserait.
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
export const PHONE_RE = /^\d{5,16}$/;
export const USERNAME_MIN = 4;

// Normalise une date de naissance vers l'ISO 'YYYY-MM-DD' exigé par le backend
// (DRF DateField iso-8601 uniquement). Accepte 'AAAA-MM-JJ' ET les habitudes FR
// 'JJ/MM/AAAA', 'JJ-MM-AAAA', 'JJ.MM.AAAA'. Retourne null si non parsable.
export function normalizeDob(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  let y, m, d;
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (iso) { y = +iso[1]; m = +iso[2]; d = +iso[3]; }
  else if (dmy) { d = +dmy[1]; m = +dmy[2]; y = +dmy[3]; }
  else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  return `${y}-${pad(m)}-${pad(d)}`;
}

// Caractères qui font refuser le mot de passe par la règle partagée avec le
// backend (ex. # - _ . espace). Sert seulement à expliquer le refus, la règle
// PASSWORD_RE ne change pas (parité serveur).
export function caracteresRefuses(pwd) {
  const s = String(pwd || '');
  const vus = [];
  for (const c of s) {
    if (!/[A-Za-z\d@$!%*?&]/.test(c) && !vus.includes(c)) vus.push(c);
  }
  return vus;
}

// Âge minimum pour créer un compte (politique de confidentialité : pas destinée
// aux moins de 16 ans).
export const AGE_MIN = 16;

// Âge en années révolues depuis une date ISO 'YYYY-MM-DD' (normalizeDob).
// Négatif si la date est dans le futur, null si non parsable.
export function ageDepuisDob(iso, now = new Date()) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const ny = now.getFullYear(), nm = now.getMonth() + 1, nd = now.getDate();
  if (y > ny || (y === ny && (mo > nm || (mo === nm && d > nd)))) return -1;
  let age = ny - y;
  if (nm < mo || (nm === mo && nd < d)) age -= 1;
  return age;
}

// Messages serveur connus (backend en anglais) -> clé i18n. Tout message
// inconnu renvoie null : l'écran affiche alors un message générique traduit,
// jamais le texte brut du serveur.
const MESSAGES_SERVEUR = {
  'email already registered!': ['auth.errorEmailTaken', 'Cette adresse e-mail est déjà utilisée.'],
  'username already exists!': ['auth.errorUsernameTaken', 'Ce pseudo est déjà pris.'],
  'invalid credentials': ['auth.errorWrongPassword', 'Email ou mot de passe incorrect'],
};
export function cleMessageServeur(message) {
  const k = String(message || '').trim().toLowerCase();
  return MESSAGES_SERVEUR[k] || null;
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
