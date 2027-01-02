// Feuille de la série : lignes à zéro absentes, texte partagé, étape notée seulement si le partage a eu lieu.
const mockShare = jest.fn();
const mockEtape = jest.fn(async () => {});
jest.mock('react-native', () => ({
  View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity', ScrollView: 'ScrollView',
  Share: { share: (...a) => mockShare(...a), sharedAction: 'sharedAction', dismissedAction: 'dismissedAction' },
}));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, TYPO: {} }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../components/commun/lstyles', () => ({ lstyles: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../services/ecransUsage', () => ({ noterEtape: (...a) => mockEtape(...a) }));
jest.mock('../screens/list/FeuilleListes', () => ({ TeteFeuille: 'TeteFeuille' }));

import fs from 'fs';
import path from 'path';
import { lignesBilan, partagerBilan, texteBilan, LIEN_BILAN } from '../screens/list/FeuilleSerie';

const fr = require('../locales/fr.json');
const t = (cle, o) => {
  const [e, k] = cle.split('.');
  return o ? fr[e][`${k}_${o.count === 1 ? 'one' : 'other'}`].replace('{{count}}', o.count) : fr[e][k];
};
const bilan = { passee: false, courses: 12, cuisine: 0, sport: 1 };
beforeEach(() => { mockShare.mockReset(); mockEtape.mockClear(); });

test('seulement les vrais nombres', () => {
  expect(lignesBilan(bilan, t).map((l) => l.texte)).toEqual(['12 articles cochés', '1 séance de sport']);
  expect(lignesBilan({ courses: 0, cuisine: 0, sport: 0 }, t)).toEqual([]);
  expect(lignesBilan(null, t)).toEqual([]);
});
test('texte partagé avec le lien', () => {
  expect(LIEN_BILAN).toBe('https://pearlstreets.com/liste');
  expect(texteBilan(bilan, t)).toBe('Ma semaine avec Pearl List :\n12 articles cochés\n1 séance de sport\n\nhttps://pearlstreets.com/liste');
  expect(texteBilan({ ...bilan, passee: true }, t)).toMatch(/^Ma semaine dernière/);
});
test('étape notée seulement après un vrai partage', async () => {
  mockShare.mockResolvedValueOnce({ action: 'dismissedAction' });
  expect(await partagerBilan(bilan, t)).toBe(false);
  mockShare.mockRejectedValueOnce(new Error('x'));
  expect(await partagerBilan(bilan, t)).toBe(false);
  expect(mockEtape).not.toHaveBeenCalled();
  mockShare.mockResolvedValueOnce({ action: 'sharedAction' });
  expect(await partagerBilan(bilan, t)).toBe(true);
  expect(mockEtape).toHaveBeenCalledWith('partage_bilan');
});
test('13 langues : mêmes textes, sans tiret long ni flèche', () => {
  const dossier = path.join(__dirname, '..', 'locales');
  const langues = fs.readdirSync(dossier).filter((f) => f.endsWith('.json'));
  expect(langues.length).toBe(13);
  for (const f of langues) {
    const l = JSON.parse(fs.readFileSync(path.join(dossier, f), 'utf8'));
    for (const e of ['serieJours', 'bilanSemaine', 'premierChoix']) {
      for (const k of Object.keys(fr[e])) expect(typeof l[e][k]).toBe('string');
      for (const v of Object.values(l[e])) expect(v).not.toMatch(/[–—→]/);
    }
  }
});
test('en-tête : flamme à partir de 2 jours seulement', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'screens/list/EnteteListe.js'), 'utf8');
  expect(s).toMatch(/onSerie && serie >= 2 \?/);
});
