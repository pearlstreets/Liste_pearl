// Constats 69, 67, 85 (groupe p2-sante) : message « aucune donnée lue » dans les réglages Santé,
// mention santé sous le programme Muscu, politique de confidentialité du store resynchronisée.
const fs = require('fs');
const path = require('path');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const _L = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt', 'ru', 'sv', 'ar', 'ja', 'zh', 'th'];
const _loc = Object.fromEntries(_L.map((l) => [l, JSON.parse(lire(`locales/${l}.json`))]));
const _get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
const clesLocales = (keys) => Object.fromEntries(keys.map((k) => [k, Object.fromEntries(_L.map((l) => [l, _get(_loc[l], k)]).filter(([, v]) => v))]));
const LANGUES = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt', 'ru', 'sv', 'ar', 'ja', 'zh', 'th'];

describe('SanteSection : connecté sans donnée (69)', () => {
  const src = lire('components/menus/SanteSection.js');

  it('vérifie les lectures après la connexion et à l’ouverture', () => {
    expect(src).toMatch(/import \{[^}]*connecteSansDonnee[^}]*\} from '..\/..\/services\/sante'/);
    const connecter = src.slice(src.indexOf('const connecter'), src.indexOf('const arreter'));
    expect(connecter.indexOf('demanderAcces()')).toBeGreaterThan(-1);
    expect(connecter.indexOf('demanderAcces()')).toBeLessThan(
      connecter.indexOf('connecteSansDonnee()')
    );
    expect(src).toMatch(/if \(v\) connecteSansDonnee\(\)/);
  });

  it('affiche le message et le bouton vers les réglages, effacé à la déconnexion', () => {
    expect(src).toMatch(/sansDonnee \? \(/);
    expect(src).toMatch(/sante\.aucuneDonneeApple/);
    expect(src).toMatch(/sante\.aucuneDonneeAndroid/);
    expect(src).toMatch(/sante\.ouvrirReglages/);
    expect(src).toMatch(/Linking\.openSettings\(\)\.catch/);
    const arreter = src.slice(src.indexOf('const arreter'), src.indexOf('if (!moduleNatifPresent'));
    expect(arreter).toMatch(/setSansDonnee\(false\)/);
  });

  it('les trois clés sont fournies dans les 13 langues', () => {
    const cles = clesLocales(['sante.aucuneDonneeApple', 'sante.aucuneDonneeAndroid', 'sante.ouvrirReglages']);
    for (const k of [
      'sante.aucuneDonneeApple',
      'sante.aucuneDonneeAndroid',
      'sante.ouvrirReglages',
    ]) {
      expect(Object.keys(cles[k]).sort()).toEqual([...LANGUES].sort());
      for (const l of LANGUES) {
        expect(cles[k][l]).toBeTruthy();
        expect(cles[k][l]).not.toMatch(/[—;]/);
      }
    }
  });
});

describe('ProgramPanel : mention santé sous le programme (67)', () => {
  it('reprend la clé de l’onboarding', () => {
    expect(lire('components/menus/muscu/ProgramPanel.js')).toMatch(
      /t\('muscu\.avertissementSante'\)/
    );
  });
});

describe('Politique de confidentialité du store (85)', () => {
  it('suit la version du dépôt (docs), titre sans tiret cadratin', () => {
    const norm = (s) => s.replace(/Politique de confidentialité (—|:) Pearl List/g, 'TITRE');
    const store = lire('store-submission/privacy-policy.html');
    // Séances ajoutées à Apple Santé (1.0.23) : annoncées d'abord dans la version du store.
    const sansEcriture = store
      .replace('Pearl List lit vos pas', 'Pearl List lit, sans jamais rien y écrire, vos pas')
      .replace(/ Sur iPhone, si vous activez aussi cette option,.*? Les données lues servent/, ' Elles servent')
      .replace(/ Les séances ajoutées à Apple Santé y restent,.*?(?=<\/li>)/, '');
    expect(sansEcriture).not.toBe(store);
    expect(norm(sansEcriture)).toBe(norm(lire('docs/privacy-policy.html')));
    expect(store).not.toMatch(/—/);
    expect(store).toMatch(/contact@pearlstreets\.com/);
    expect(store).toMatch(/OpenAI/);
    expect(store).toMatch(/Health Connect/);
  });
});
