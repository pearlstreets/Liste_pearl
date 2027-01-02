import { PASSWORD_INSCRIPTION_RE, cleMessageServeur } from '../screens/auth/validation';

describe('validation inscription (repare-auth)', () => {
  test('mot de passe : tout caractère spécial accepté, comme le serveur', () => {
    ['Abcdef1!', 'Abcdef1#', 'Bonjour-2027!', 'Abcdef_1', 'Abcdef.1', 'Abc def1'].forEach((m) => expect(PASSWORD_INSCRIPTION_RE.test(m)).toBe(true));
    ['Abcdefg1', 'abcdef1#', 'Ab1#'].forEach((m) => expect(PASSWORD_INSCRIPTION_RE.test(m)).toBe(false));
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
