// Bouton Scan de Ma Liste : code produit lu dans un QR, trois choix proposés.
import fs from 'fs';
import path from 'path';
import { codeDepuisQR } from '../lib/codeBarres';

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('codeDepuisQR', () => {
  test('lien GS1, forme (01) et chiffres seuls', () => {
    expect(codeDepuisQR('https://id.gs1.org/01/03017620422003/10/ABC')).toBe('03017620422003');
    expect(codeDepuisQR('(01)03017620422003(17)270101')).toBe('03017620422003');
    expect(codeDepuisQR(' 3017620422003 ')).toBe('3017620422003');
  });
  test('site, wifi, clé fausse ou vide : rien', () => {
    for (const s of ['https://exemple.fr/menu?id=3017620422003', 'WIFI:S:Maison;P:12345678;;', '3017620422004', '', null, undefined])
      expect(codeDepuisQR(s)).toBe('');
  });
});

test('Ma Liste : code, appareil photo et galerie', () => {
  const s = lire('screens/list/ListScreen.js');
  expect(s).toMatch(/onScanner=\{ouvrirScan\}/);
  expect(s).toMatch(/lancerScan\('camera'\)/);
  expect(s).toMatch(/lancerScan\('galerie'\)/);
  expect(s).toMatch(/avecQr/);
});
