import { analyserPartage } from '../lib/partageEntrant';

describe('analyserPartage : texte avec un lien', () => {
  it('lien seul ou titre + lien : recette sans choix de liste', () => {
    expect(analyserPartage({ text: 'Tarte https://cuisine.fr/tarte' })).toEqual({ type: 'recette', url: 'https://cuisine.fr/tarte' });
    expect(analyserPartage({ webUrl: 'https://cuisine.fr/a', text: 'Tarte aux pommes\nhttps://cuisine.fr/a' }))
      .toEqual({ type: 'recette', url: 'https://cuisine.fr/a' });
  });
  it('liste de plusieurs lignes avec un lien : texteListe garde les articles', () => {
    const d = analyserPartage({ text: 'lait\npain\nvoir https://cuisine.fr/b' });
    expect(d.type).toBe('recette');
    expect(d.url).toBe('https://cuisine.fr/b');
    expect(d.texteListe).toBe('lait\npain\nvoir');
  });
  it('sans lien : liste inchangée', () => {
    expect(analyserPartage({ text: 'lait\npain' })).toEqual({ type: 'liste', texte: 'lait\npain' });
  });
});
