// Loupe de Ma Liste : seule entrée de la recherche globale depuis le retrait de l'onglet Accueil.
import fs from 'fs';
import path from 'path';

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const liste = lire('screens/list/ListScreen.js');
const entete = lire('screens/list/EnteteListe.js');
const recherche = lire('components/RechercheGlobale.js');

test('la loupe est dans l en-tête, nommée pour les lecteurs d écran, sans condition de modification', () => {
  const i = entete.indexOf('onPress={onRechercher}');
  expect(i).toBeGreaterThan(-1);
  expect(entete.slice(i - 60, i)).toContain('{onRechercher && (');
  expect(entete.slice(i, i + 260)).toContain("accessibilityLabel={t('accueil.rechercher')}");
});

test('Ma Liste ouvre la recherche et la garde montée', () => {
  expect(liste).toContain('setRechercheOuverte(true)');
  expect(liste).toMatch(
    /<RechercheGlobale visible=\{rechercheOuverte\}.*onAjouter=\{ajouterDepuisRecherche\}/
  );
});

test('la recherche n est chargée qu à la première ouverture', () => {
  expect(liste).not.toMatch(/^import .*RechercheGlobale/m);
  expect(liste).toMatch(
    /if \(rechercheOuverte && !rechercheRef\.current\).*require\('\.\.\/\.\.\/components\/RechercheGlobale'\)/
  );
});

test('l article va dans la liste affichée ; l exercice ouvre directement Muscu', () => {
  expect(recherche).toContain('onAjouter ? onAjouter(p.name) : await ajouterALaListe(p.name)');
  expect(recherche).toContain("navigation.navigate('muscu', { exo: id, n: Date.now() })");
});

test('le libellé existe dans toutes les langues', () => {
  const dossier = path.join(__dirname, '..', 'locales');
  const langues = fs.readdirSync(dossier).filter((f) => f.endsWith('.json'));
  expect(langues.length).toBeGreaterThanOrEqual(13);
  langues.forEach((f) => {
    const j = JSON.parse(fs.readFileSync(path.join(dossier, f), 'utf8'));
    expect(j.accueil.rechercher).toBeTruthy();
  });
});

test('« Voir tout » ne s’arrête plus à 40 résultats et les titres tiennent sur deux lignes', () => {
  const lire = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  const src = lire('components/RechercheGlobale.js');
  expect(src).not.toMatch(/MAX_VOIR_TOUT/);
  expect(src).toMatch(/onScroll=\{surDefilement\}/);
  expect(src).toMatch(/setLimite\(\(n\) => n \+ TRANCHE\)/);
  expect(lire('components/recherche/LigneResultat.js')).toMatch(/s\.titre\} numberOfLines=\{2\}/);
});

test('iPhone : fiche, boutique et recette attendent la fermeture de la recherche', () => {
  const src = require('fs').readFileSync(
    require('path').join(__dirname, '..', 'components/RechercheGlobale.js'),
    'utf8'
  );
  expect(src).toMatch(/Platform\.OS === 'ios'\) setTimeout\(fn, DELAI_FERMETURE\)/);
  expect(src.match(/fermer\(\);\s+apresFermeture\(/g)).toHaveLength(3);
});

test('une feuille de Ma Liste attend que la recherche soit refermée, puis s affiche', () => {
  jest.useFakeTimers();
  const scenario = (os, attente) => {
    // Petit moteur d'état (pas de moteur de rendu dans le projet) : le vrai code du hook est exécuté.
    let etat;
    let deps;
    let fin;
    let effet = null;
    const react = {
      useState: (v) => {
        if (etat === undefined) etat = v;
        return [etat, (x) => (etat = x)];
      },
      useEffect: (fn, d) => {
        if (!deps || deps[0] !== d[0]) effet = fn;
        deps = d;
      },
    };
    let mod;
    jest.isolateModules(() => {
      jest.doMock('react', () => react);
      jest.doMock('react-native', () => ({ Platform: { OS: os } }));
      mod = require('../lib/useFenetreLibre');
    });
    jest.dontMock('react');
    jest.dontMock('react-native');
    const rendre = (ouverte) => {
      mod.useFenetreLibre(ouverte);
      if (effet) {
        if (fin) fin();
        fin = effet();
        effet = null;
      }
      return mod.useFenetreLibre(ouverte);
    };
    expect(rendre(false)).toBe(true);
    expect(rendre(true)).toBe(false);
    expect(rendre(false)).toBe(!attente);
    // Rouverte pendant l'attente : la feuille ne s'affiche pas par-dessus.
    expect(rendre(true)).toBe(false);
    jest.advanceTimersByTime(mod.DELAI_FERMETURE);
    expect(rendre(true)).toBe(false);
    rendre(false);
    jest.advanceTimersByTime(mod.DELAI_FERMETURE);
    expect(rendre(false)).toBe(true);
  };
  try {
    scenario('ios', true);
    scenario('android', false);
  } finally {
    jest.useRealTimers();
  }
  expect(liste).toContain('visible={feuilleActive !== null && feuillePossible}');
  expect(liste).toContain('useFenetreLibre(rechercheOuverte || scanCodeOuvert)');
  expect(liste).toMatch(
    /setRechercheOuverte\(false\); setScanCodeOuvert\(false\);\s+setFeuilleActive\('partage'\)/
  );
});

test('arabe : chevrons de la recherche retournés', () => {
  [recherche, lire('components/recherche/LigneResultat.js')].forEach((src) => {
    expect(src).toMatch(/import \{ Ionicons \} from '\.\.?\/ui\/IoniconsSens'/);
  });
});
