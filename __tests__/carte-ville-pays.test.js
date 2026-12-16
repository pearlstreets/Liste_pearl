import { villePays, villePaysDrapeau, drapeauPays } from '../lib/adresse';

describe('villePays : ligne « Ville, Pays » des cartes boutique', () => {
  test.each([
    ['28 rue Étienne Richerand, 69003 Lyon Lyon France', 'Lyon, France'],
    ['48 bis rue de Colmar, 94170 Le Perreux-sur-Marne Le Perreux-sur-Marne France', 'Le Perreux-sur-Marne, France'],
    ['60 rue François 1er, 75008 Paris Paris France', 'Paris, France'],
    ['12 rue Notre-Dame de Lorette, 75009 Paris Paris France', 'Paris, France'],
    ['33A avenue Jules Cantini, 13006 Marseille Marseille France', 'Marseille, France'],
  ])('%s', (adresse, attendu) => {
    expect(villePays(adresse, 'fr')).toBe(attendu);
  });

  test('sans code postal : adresse gardée telle quelle', () => {
    expect(villePays('107 Bd Chave Marseille France', 'fr')).toBe('107 Bd Chave Marseille France');
  });

  test('pays en plusieurs mots et virgules', () => {
    expect(villePays('1 Sheikh Zayed Rd, 00000 Dubai United Arab Emirates', 'en')).toBe('Dubai, United Arab Emirates');
    expect(villePays('5 rue X, 69003 Lyon, France', 'fr')).toBe('Lyon, France');
  });

  test('vide', () => {
    expect(villePays('', 'fr')).toBe('');
  });
});

describe('drapeau après le pays (cartes boutique)', () => {
  test('nom français, anglais, code, accents', () => {
    expect(drapeauPays('France')).toBe('🇫🇷');
    expect(drapeauPays('United Arab Emirates')).toBe('🇦🇪');
    expect(drapeauPays('BE')).toBe('🇧🇪');
    expect(drapeauPays('Émirats arabes unis')).toBe('🇦🇪');
    expect(drapeauPays('Atlantide')).toBe('');
  });
  test('drapeau à part du texte, texte inchangé', () => {
    expect(villePaysDrapeau('48 bis rue de Colmar, 94170 Le Perreux-sur-Marne Le Perreux-sur-Marne France', 'fr'))
      .toEqual({ texte: 'Le Perreux-sur-Marne, France', drapeau: '🇫🇷' });
    expect(villePaysDrapeau('Office 5, 00000 Dubai AE', 'fr').drapeau).toBe('🇦🇪');
    expect(villePaysDrapeau('Paris', 'fr')).toEqual({ texte: 'Paris', drapeau: '' });
    expect(villePays('60 rue François 1er, 75008 Paris Paris France', 'fr')).toBe('Paris, France');
  });
});
