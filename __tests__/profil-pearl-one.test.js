// Profil sans connexion : ligne Pearl One (prix de départ lu dans les formules, texte dans les 13 langues).
import { prixDepart } from '../components/menus/pearlOne/formulesLogique';

const LANGUES = ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'ru', 'sv', 'ja', 'zh', 'ar', 'th'];

describe('CartePearlOne', () => {
  it('prend le prix le plus bas des formules', () => {
    expect(prixDepart([{ prix: 1499 }, { prix: 499 }, { prix: 999 }])).toBe(499);
  });

  it('renvoie null sans formule exploitable', () => {
    expect(prixDepart([])).toBeNull();
    expect(prixDepart(null)).toBeNull();
    expect(prixDepart([{ prix: 0 }, {}])).toBeNull();
  });

  it.each(LANGUES)('texte « dès » présent en %s avec le prix', (l) => {
    const loc = require(`../locales/${l}.json`);
    const v = loc.profile && loc.profile.pearlOneDes;
    expect(typeof v).toBe('string');
    expect(v).toContain('{{prix}}');
    expect(v).not.toMatch(/\u2014/);
  });
});
