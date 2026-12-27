// Google Play (27/12/2026) : la position précise demande une justification que
// Pearl List n'a pas. Android ne demande plus que l'approximative.
const fs = require('fs');
const path = require('path');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('position approximative sur Android', () => {
  const { android } = JSON.parse(lire('app.json')).expo;

  test('la position précise est bloquée, même ajoutée par un module', () => {
    expect(android.permissions).not.toContain('android.permission.ACCESS_FINE_LOCATION');
    expect(android.blockedPermissions).toContain('android.permission.ACCESS_FINE_LOCATION');
    expect(android.permissions).toContain('android.permission.ACCESS_COARSE_LOCATION');
    expect(android.blockedPermissions).not.toContain('android.permission.ACCESS_COARSE_LOCATION');
  });

  test('adresse : une position approximative ne remplit ni la rue ni le point exact', () => {
    const src = lire('screens/profile/modales/ModaleAdresses.js');
    expect(src).toContain("const approximative = android?.accuracy === 'coarse';");
    expect(src).toContain('house_building: r.street && !approximative ?');
    expect(src).toContain("house_building: '', lat: FORMULAIRE_ADRESSE_VIDE.lat");
  });
});
