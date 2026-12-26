// Inscription courte (26/12/2026) : adresse e-mail puis mot de passe, comme la
// fenêtre « Se connecter » de l'app client. Le compte est créé tout de suite.
jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: 'fr', languageTag: 'fr-FR' }] }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/api', () => ({
  apiPost: jest.fn(),
  apiPut: jest.fn(),
  apiGet: jest.fn(),
  apiUpload: jest.fn(),
  apiDeleteWithStatus: jest.fn(),
  saveTokens: jest.fn(async () => {}),
  clearTokens: jest.fn(async () => {}),
  getTokens: jest.fn(async () => ({})),
}));
jest.mock('../services/menusSync', () => ({
  flushMenusSync: jest.fn(),
  resetMenusSyncSession: jest.fn(),
  requestMenusSync: jest.fn(),
}));

const fs = require('fs');
const path = require('path');
const { apiPost, saveTokens } = require('../services/api');
const { inscrireParEmail, etatEmail } = require('../services/auth');
const { PASSWORD_INSCRIPTION_RE, cleRefusInscription } = require('../screens/auth/validation');
const { pseudoAutomatique } = require('../lib/pseudoAuto');

const REUSSITE = {
  status: true,
  access_token: 'a',
  refresh_token: 'r',
  user: { id: 7, username: 'pearl123456', email: 'lea@example.com', firstName: null, lastName: null },
};

beforeEach(() => {
  apiPost.mockReset();
  saveTokens.mockClear();
});

describe('inscrireParEmail', () => {
  test('envoie seulement le nécessaire, puis connecte', async () => {
    apiPost.mockResolvedValue(REUSSITE);
    const r = await inscrireParEmail({ email: ' Lea@Example.com ', password: 'Abcdef1#', termCondition: true, langue: 'fr-FR' });
    expect(r.success).toBe(true);
    expect(r.user).toMatchObject({ id: 7, pseudo: 'pearl123456', prenom: '', nom: '' });
    expect(saveTokens).toHaveBeenCalledWith('a', 'r');
    const [route, corps] = apiPost.mock.calls[0];
    expect(route).toBe('/users/register/');
    expect(corps).toMatchObject({
      email: 'lea@example.com',
      password: 'Abcdef1#',
      confirmPassword: 'Abcdef1#',
      termCondition: true,
      inscription_fenetre: true,
      signupCountry: 'FR',
      language: 'fr',
    });
    expect(corps.username).toMatch(/^pearl\d{6}$/);
    ['phone', 'dob', 'gender', 'firstName', 'lastName', 'manualAddress'].forEach((c) => expect(corps).not.toHaveProperty(c));
  });

  test('case non cochée : le consentement envoyé est faux', async () => {
    apiPost.mockResolvedValue({ status: false });
    await inscrireParEmail({ email: 'a@b.fr', password: 'x' });
    expect(apiPost.mock.calls[0][1].termCondition).toBe(false);
  });

  test('pseudo déjà pris : réessaie seul ; autre refus : une seule demande', async () => {
    apiPost.mockResolvedValueOnce({ username: ['Username already exists!'] }).mockResolvedValueOnce(REUSSITE);
    expect((await inscrireParEmail({ email: 'a@b.fr', password: 'x', termCondition: true })).success).toBe(true);
    expect(apiPost).toHaveBeenCalledTimes(2);

    apiPost.mockReset();
    apiPost.mockResolvedValue({ email: ['Email already registered!'] });
    const refus = await inscrireParEmail({ email: 'a@b.fr', password: 'x', termCondition: true });
    expect(refus.success).toBe(false);
    expect(apiPost).toHaveBeenCalledTimes(1);
    expect(cleRefusInscription(refus)[0]).toBe('auth.errorEmailTaken');
  });
});

test('etatEmail : compte, compte Google, adresse pro, libre, réseau coupé', async () => {
  apiPost.mockResolvedValueOnce({ email_exists: true });
  expect(await etatEmail('a@b.fr')).toEqual({ etat: 'compte', methode: '' });
  apiPost.mockResolvedValueOnce({ email_exists: true, methode_connexion: 'google' });
  expect(await etatEmail('a@b.fr')).toEqual({ etat: 'compte', methode: 'google' });
  apiPost.mockResolvedValueOnce({ email_exists: false, reason: 'email_taken' });
  expect((await etatEmail('a@b.fr')).etat).toBe('pris');
  apiPost.mockResolvedValueOnce({ email_exists: false });
  expect((await etatEmail('a@b.fr')).etat).toBe('libre');
  apiPost.mockRejectedValueOnce(new Error('réseau'));
  expect((await etatEmail('a@b.fr')).etat).toBe('inconnu');
});

test('refus du serveur : toujours une phrase traduite', () => {
  expect(cleRefusInscription({ refus: { password: ['This password is too common.'] } })[0]).toBe('auth.forgotErrorWeak');
  expect(cleRefusInscription({ refus: { detail: 'Request was throttled. Expected available in 3000 seconds.' } })[0]).toBe('auth.forgotTooMany');
  expect(cleRefusInscription({ message: 'Email already registered!', refus: {} })[0]).toBe('auth.errorEmailTaken');
  expect(cleRefusInscription({ message: '', refus: {} })).toBeNull();
  expect(cleRefusInscription(null)).toBeNull();
});

test('mot de passe : tout caractère spécial est accepté', () => {
  ['Abcdef1!', 'Abcdef1#', 'Abcdef1-'].forEach((m) => expect(PASSWORD_INSCRIPTION_RE.test(m)).toBe(true));
  ['abcdef1!', 'ABCDEF1!', 'Abcdefg!', 'Abcdefg1', 'Ab1!'].forEach((m) => expect(PASSWORD_INSCRIPTION_RE.test(m)).toBe(false));
});

test('pseudo automatique : prénom sans accent, sinon « pearl »', () => {
  expect(pseudoAutomatique('Élodie-Anne', () => 0.000042)).toBe('elodieanne000042');
  expect(pseudoAutomatique('', () => 0.5)).toBe('pearl500000');
});

test('l’écran ne demande plus ni genre, ni naissance, ni téléphone, ni adresse', () => {
  const src = fs.readFileSync(path.join(__dirname, '../screens/auth/AuthScreen.js'), 'utf8');
  expect(src).not.toMatch(/setGender|setDob|setPhone|setAddrLine|setPseudo|setPrenom/);
  expect(src).toContain('continuerAvecEmail)}');
  expect(src).toContain('handleSignup)}');
});

test('page de connexion : conditions à accepter avant chaque bouton, sans trait en haut', () => {
  const src = fs.readFileSync(path.join(__dirname, '../screens/auth/AuthScreen.js'), 'utf8');
  expect(src).toContain('if (accordDonne()) setVue(\'email\')');
  expect(src.match(/autoriser=\{accordDonne\}/g)).toHaveLength(2);
  expect(src).not.toContain('ZoneFermer');
  for (const f of ['BoutonsSociaux', 'BoutonPearlStreets']) {
    expect(fs.readFileSync(path.join(__dirname, `../components/auth/${f}.js`), 'utf8')).toContain('autoriser && !autoriser()');
  }
});
