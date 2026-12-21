// Coachs de l'accueil Muscu : adresse de la page du coach (règle du site) et tri par proximité.
import { urlCoach, villeDe, proximite } from '../lib/menus/coachs';

describe('urlCoach', () => {
  it('suit buildShopUrl du site : sans accent, espaces en _, 3 car. du ref_code', () => {
    expect(urlCoach('Coach Institut', 'abc12')).toBe(
      'https://pearlstreets.com/experiences/coach_institut_ABC'
    );
    expect(urlCoach("L'Atelier Salle de Sport Valentine", 'K7M9P')).toBe(
      'https://pearlstreets.com/experiences/latelier_salle_de_sport_valentine_K7M'
    );
    expect(urlCoach('Énergie Forme', '')).toBe(
      'https://pearlstreets.com/experiences/energie_forme'
    );
  });
  it('nom avec tiret et espace : poignée en tirets comme le site', () => {
    expect(urlCoach('Body-Fit Club', 'XYZ99')).toBe(
      'https://pearlstreets.com/experiences/body-fit-club_XYZ'
    );
  });
});

describe('villeDe et proximite', () => {
  const adr = '12 rue de Rome, 13008 Marseille, France';
  it('lit la ville après le code postal', () => {
    expect(villeDe(adr)).toBe('Marseille');
    expect(villeDe('')).toBe('');
    // Format réel de l'API (après sansMotRepete) : ville puis pays, sans virgule.
    expect(villeDe('48 bis rue de Colmar, 94170 Le Perreux-sur-Marne France')).toBe(
      'Le Perreux-sur-Marne'
    );
  });
  it('même ville 2, même département 1, sinon 0', () => {
    expect(proximite(adr, { city: 'marseille', postalCode: '' })).toBe(2);
    expect(proximite(adr, { city: 'Aubagne', postalCode: '13400' })).toBe(1);
    expect(proximite(adr, { city: 'Lyon', postalCode: '69007' })).toBe(0);
    expect(proximite(adr, null)).toBe(0);
  });
});
