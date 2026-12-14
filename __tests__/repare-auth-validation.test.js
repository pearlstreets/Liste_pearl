import { PASSWORD_RE, normalizeDob, caracteresRefuses, ageDepuisDob, AGE_MIN, cleMessageServeur } from '../screens/auth/validation';

describe('validation inscription (repare-auth)', () => {
  test('règle mot de passe inchangée (parité serveur)', () => {
    expect(PASSWORD_RE.test('Abcdef1!')).toBe(true);
    expect(PASSWORD_RE.test('Abcdef1#')).toBe(false);
  });

  test('caracteresRefuses liste les caractères hors règle, sans doublon', () => {
    expect(caracteresRefuses('Abcdef1!')).toEqual([]);
    expect(caracteresRefuses('Ab-cd_ef.1#-')).toEqual(['-', '_', '.', '#']);
    expect(caracteresRefuses('')).toEqual([]);
  });

  test('ageDepuisDob : âge révolu, futur négatif', () => {
    const now = new Date(2026, 11, 14); // 14/12/2026
    expect(ageDepuisDob('2010-12-14', now)).toBe(16);
    expect(ageDepuisDob('2010-12-15', now)).toBe(15);
    expect(ageDepuisDob('2018-01-01', now)).toBe(8);
    expect(ageDepuisDob('2027-01-01', now)).toBeLessThan(0);
    expect(ageDepuisDob('2026-12-15', now)).toBeLessThan(0);
    expect(ageDepuisDob('1990-05-12', now)).toBe(36);
    expect(ageDepuisDob(normalizeDob('15/12/2010'), now)).toBeLessThan(AGE_MIN);
    expect(ageDepuisDob('pas une date', now)).toBeNull();
  });

  test('cleMessageServeur : messages connus traduits, inconnus -> null', () => {
    expect(cleMessageServeur('Email already registered!')[0]).toBe('auth.errorEmailTaken');
    expect(cleMessageServeur('Username already exists!')[0]).toBe('auth.errorUsernameTaken');
    expect(cleMessageServeur('Invalid credentials')[0]).toBe('auth.errorWrongPassword');
    expect(cleMessageServeur('Registration failed')).toBeNull();
    expect(cleMessageServeur('Invalid input data!')).toBeNull();
    expect(cleMessageServeur(undefined)).toBeNull();
  });
});
