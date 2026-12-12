import { estUrlPartageEntrant, lienPourNavigation } from '../lib/partageEntrant';

describe('URL du partage entrant (expo-share-intent)', () => {
  test('reconnaît pearl-list://dataUrl=...', () => {
    expect(estUrlPartageEntrant('pearl-list://dataUrl=pearlListShareKey')).toBe(true);
    expect(estUrlPartageEntrant('pearl-list://dataUrl=pearlListShareKey#text')).toBe(true);
    expect(estUrlPartageEntrant('PEARL-LIST:///dataUrl=cle')).toBe(true);
  });
  test('ignore les autres liens', () => {
    expect(estUrlPartageEntrant('pearl-list://partage')).toBe(false);
    expect(estUrlPartageEntrant('pearl-list://recette/12')).toBe(false);
    expect(estUrlPartageEntrant('https://pearlstreets.com/list/recette/1?dataUrl=x')).toBe(false);
    expect(estUrlPartageEntrant(null)).toBe(false);
    expect(estUrlPartageEntrant(undefined)).toBe(false);
    expect(estUrlPartageEntrant(42)).toBe(false);
  });
  test('filtre de la navigation : refuse seulement le partage entrant', () => {
    expect(lienPourNavigation('pearl-list://dataUrl=pearlListShareKey')).toBe(false);
    expect(lienPourNavigation('pearl-list://recette/12')).toBe(true);
    expect(lienPourNavigation('pearl-list://partage')).toBe(true);
  });
});
