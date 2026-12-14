// Connexion avec l'app Pearl Streets : PKCE, state, liens (lib/pkce.js).
const nodeCrypto = require('crypto');
const {
  sha256, enHex, base64url, challengeDe, chaineAleatoire, nouveauVerifier, nouveauState, AleaIndisponible,
  lienPearlStreets, lireRetour, stateValide, attenteValable, versionAuMoins, RETOUR_HTTPS,
} = require('../lib/pkce');

describe('SHA-256', () => {
  test('vecteurs connus (FIPS 180-2)', () => {
    expect(enHex(sha256(''))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(enHex(sha256('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(enHex(sha256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))
      .toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  });

  test('identique à node:crypto, longueurs autour des blocs et UTF-8', () => {
    for (const n of [55, 56, 63, 64, 65, 119, 128, 1000]) {
      const s = 'x'.repeat(n);
      expect(enHex(sha256(s))).toBe(nodeCrypto.createHash('sha256').update(s).digest('hex'));
    }
    const u = 'Café 東京 😀';
    expect(enHex(sha256(u))).toBe(nodeCrypto.createHash('sha256').update(u, 'utf8').digest('hex'));
  });
});

describe('PKCE', () => {
  test('challenge = base64url(SHA-256(verifier)) sans remplissage', () => {
    for (let i = 0; i < 20; i++) {
      const v = nouveauVerifier();
      expect(challengeDe(v)).toBe(nodeCrypto.createHash('sha256').update(v).digest('base64url'));
      expect(challengeDe(v)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });

  test('base64url sur 1, 2 et 3 octets', () => {
    expect(base64url([0xfb])).toBe('-w');
    expect(base64url([0xfb, 0xff])).toBe('-_8');
    expect(base64url([0xfb, 0xff, 0xbf])).toBe('-_-_');
  });

  test('verifier : 64 caractères non réservés, state : 32 alphanumériques', () => {
    const v = nouveauVerifier();
    expect(v).toMatch(/^[A-Za-z0-9\-._~]{64}$/);
    expect(nouveauState()).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(nouveauVerifier()).not.toBe(v);
  });

  test('jamais de repli Math.random : sans générateur sûr, refus', () => {
    expect(() => chaineAleatoire(64, 'ab', null)).toThrow(AleaIndisponible);
    expect(() => chaineAleatoire(10, 'abc', { getRandomValues: () => { throw new Error('x'); } })).toThrow(AleaIndisponible);
    expect(() => nouveauVerifier({})).toThrow(AleaIndisponible);
  });
});

describe('liens', () => {
  test('lien vers l app Pearl Streets', () => {
    expect(lienPearlStreets('abc-_', 'S1')).toBe('pearlstreets://connexion-list?challenge=abc-_&state=S1');
    expect(lienPearlStreets('abc-_', 'S1', true)).toBe('pearlstreets://connexion-list?challenge=abc-_&state=S1&retour=https');
    expect(lienPearlStreets('abc-_', 'S1', 'oui')).toBe('pearlstreets://connexion-list?challenge=abc-_&state=S1');
  });

  test('retour par lien universel https', () => {
    expect(RETOUR_HTTPS).toBe('https://pearlstreets.com/list-connexion/retour');
    expect(lireRetour('https://pearlstreets.com/list-connexion/retour?code=C0de_x&state=AbC')).toEqual({ code: 'C0de_x', erreur: null, state: 'AbC' });
    expect(lireRetour('https://www.pearlstreets.com/list-connexion/retour/?state=AbC&code=Z')).toEqual({ code: 'Z', erreur: null, state: 'AbC' });
    expect(lireRetour('http://pearlstreets.com/list-connexion/retour?code=a&state=b')).toBeNull();
    expect(lireRetour('https://pearlstreets.com.evil.test/list-connexion/retour?code=a&state=b')).toBeNull();
    expect(lireRetour('https://evil.test/list-connexion/retour?code=a&state=b')).toBeNull();
    expect(lireRetour('https://pearlstreets.com/list-connexion/retourx?code=a&state=b')).toBeNull();
    expect(lireRetour('https://pearlstreets.com/list/recette/12')).toBeNull();
  });

  test('versionAuMoins', () => {
    expect(versionAuMoins('1.0.21', '1.0.21')).toBe(true);
    expect(versionAuMoins('1.0.22', '1.0.21')).toBe(true);
    expect(versionAuMoins('1.1', '1.0.21')).toBe(true);
    expect(versionAuMoins('1.0.20', '1.0.21')).toBe(false);
    expect(versionAuMoins('1.0.3', '1.0.21')).toBe(false);
    expect(versionAuMoins(null, '1.0.21')).toBe(false);
    expect(versionAuMoins('abc', '1.0.21')).toBe(false);
  });

  test('retour avec code', () => {
    expect(lireRetour('pearl-list://connexion-pearlstreets?code=C0de_x&state=AbC')).toEqual({ code: 'C0de_x', erreur: null, state: 'AbC' });
    expect(lireRetour('pearl-list:///connexion-pearlstreets/?state=AbC&code=Z')).toEqual({ code: 'Z', erreur: null, state: 'AbC' });
  });

  test('retour avec erreur', () => {
    expect(lireRetour('pearl-list://connexion-pearlstreets?erreur=refus&state=s')).toEqual({ code: null, erreur: 'refus', state: 's' });
    expect(lireRetour('pearl-list://connexion-pearlstreets')).toEqual({ code: null, erreur: null, state: '' });
  });

  test('autres liens ignorés', () => {
    expect(lireRetour('pearl-list://partage')).toBeNull();
    expect(lireRetour('pearlstreets://connexion-pearlstreets?code=a')).toBeNull();
    expect(lireRetour('https://evil.test/pearl-list://connexion-pearlstreets?code=a')).toBeNull();
    expect(lireRetour(null)).toBeNull();
  });

  test('encodage malformé sans plantage', () => {
    expect(lireRetour('pearl-list://connexion-pearlstreets?code=%E0%A4%A&state=x')).toEqual({ code: null, erreur: null, state: 'x' });
  });
});

describe('state', () => {
  test('égalité exacte seulement', () => {
    expect(stateValide('abcd', 'abcd')).toBe(true);
    expect(stateValide('abcd', 'abce')).toBe(false);
    expect(stateValide('abcd', 'abc')).toBe(false);
    expect(stateValide('', '')).toBe(false);
    expect(stateValide(undefined, 'a')).toBe(false);
  });

  test('demande en attente valable 10 minutes', () => {
    const a = { verifier: 'v', state: 's', expiresAt: 1000 };
    expect(attenteValable(a, 999)).toBe(true);
    expect(attenteValable(a, 1000)).toBe(false);
    expect(attenteValable(null)).toBe(false);
  });
});
