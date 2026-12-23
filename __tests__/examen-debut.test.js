// Examen « début » : sens d'écriture, refus du profil traduits, photo refusée, lecteur d'écran.
import { appliquerSensEcriture, CLE_RECHARGEMENT, _reinitialiserPourTests } from '../lib/sensEcriture';
import { cleRefusProfil } from '../screens/auth/validation';

const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('téléphone en arabe, app en français', () => {
  // Même calcul que React Native : forcé OU (autorisé ET appareil en droite à gauche).
  function telephoneArabe() {
    const natif = { autorise: true, force: false };
    const lireSens = () => natif.force || natif.autorise;
    const m = {
      isRTL: lireSens(),
      allowRTL: (v) => { natif.autorise = v; },
      forceRTL: (v) => { natif.force = v; },
    };
    return { m, recharger: jest.fn(async () => { m.isRTL = lireSens(); }) };
  }
  function stockage(data) {
    return {
      data,
      getItem: async (k) => (k in data ? data[k] : null),
      setItem: async (k, v) => { data[k] = v; },
      removeItem: async (k) => { delete data[k]; },
    };
  }
  beforeEach(() => _reinitialiserPourTests());

  test('un seul rechargement, puis gauche à droite, même avec l’ancienne trace', async () => {
    const { m, recharger } = telephoneArabe();
    const storage = stockage({ APP_RTL_RELOAD: 'ltr' });
    await appliquerSensEcriture('fr', { I18nManager: m, storage, recharger });
    expect(recharger).toHaveBeenCalledTimes(1);
    expect(m.isRTL).toBe(false);
    _reinitialiserPourTests();
    await appliquerSensEcriture('fr', { I18nManager: m, storage, recharger });
    expect(recharger).toHaveBeenCalledTimes(1);
    expect(storage.data[CLE_RECHARGEMENT]).toBeUndefined();
    // Retour à l'arabe : de nouveau en droite à gauche.
    await appliquerSensEcriture('ar', { I18nManager: m, storage, recharger });
    expect(m.isRTL).toBe(true);
  });
});

describe('refus de « Modifier le profil »', () => {
  const invalide = (errors) => ({ success: false, message: 'Invalid data', errors });
  test.each([
    [invalide({ username: ['users with this username already exists.'] }), 'auth.errorUsernameTaken'],
    [invalide({ username: ['Username already taken'] }), 'auth.errorUsernameTaken'],
    [invalide({ username: ['Username must be at least 4 characters'] }), 'auth.errorUsernameMin'],
    [invalide({ email: ['Cette adresse email est déjà utilisée par un autre compte.'] }), 'auth.errorEmailTaken'],
    [invalide({ email: ['Enter a valid email address.'] }), 'auth.errorInvalidEmail'],
    [{ message: 'Limite de 3 changements', code: 'email_change_quota' }, 'auth.forgotTooMany'],
    [{ message: 'Update failed' }, 'profile.enregistrementErreurServeur'],
    [undefined, 'profile.enregistrementErreurServeur'],
  ])('%j', (res, cle) => {
    expect(cleRefusProfil(res)[0]).toBe(cle);
  });

  test('l’écran n’affiche plus le message brut', () => {
    const src = lire('screens/profile/ProfileScreen.js');
    expect(src).toContain('t(...cleRefusProfil(res))');
    expect(src).not.toMatch(/Alert\.alert\([^;]*res\.message/);
  });
});

test('photo refusée en JSON : alerte seulement pour un compte connecté', () => {
  const src = lire('screens/profile/ProfileScreen.js');
  expect(src).toContain('envoyee = !isAuth || !!(res && (res.status || res.id));');
  expect(src).toMatch(/if \(!envoyee\) \{\s*Alert\.alert\([^;]*profile\.photoEnvoiErreur/);
});

test('inscription : genre et yeux annoncés au lecteur d’écran', () => {
  const auth = lire('screens/auth/AuthScreen.js');
  expect(auth).toContain('accessibilityRole="radio" accessibilityState={{ checked: gender === g.key }}');
  for (const src of [auth, lire('screens/auth/MotDePasseOublie.js')]) {
    const yeux = src.split('\n').filter((l) => /TouchableOpacity.*style=\{\w+\.pwdEye\}/.test(l));
    expect(yeux.length).toBeGreaterThan(0);
    yeux.forEach((l) => expect(l).toMatch(/accessibilityRole="button" accessibilityLabel=/));
  }
});

test('e-mail d’un compte à double sécurité : la vraie raison, jamais « réessayez »', () => {
  const { cleRefusProfil } = require('../screens/auth/validation');
  ['code_required', 'email_change_requires_code'].forEach((code) => {
    expect(cleRefusProfil({ message: 'Enter your password', code })[0]).toBe('profile.emailDoubleSecurite');
  });
});
