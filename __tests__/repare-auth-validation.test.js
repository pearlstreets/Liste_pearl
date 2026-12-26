import { PASSWORD_RE, cleMessageServeur } from '../screens/auth/validation';

describe('validation inscription (repare-auth)', () => {
  test('règle mot de passe inchangée (parité serveur)', () => {
    expect(PASSWORD_RE.test('Abcdef1!')).toBe(true);
    expect(PASSWORD_RE.test('Abcdef1#')).toBe(false);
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
