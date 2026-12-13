// Recette demandée d'un autre onglet (recherche globale, lien, notification) : onglet où revenir à la fermeture.
import { ongletDOrigine } from '../app/onglets';

const routes = [
  { key: 'a', name: 'accueil' },
  { key: 'l', name: 'myList' },
  { key: 'm', name: 'menus' },
];

describe('ongletDOrigine', () => {
  it("rend l'onglet affiché quand la demande part avant le passage à Menus", () => {
    expect(ongletDOrigine({ index: 0, routes, history: [{ type: 'route', key: 'a' }] }, 'menus')).toBe('accueil');
  });

  it("rend le dernier autre onglet de l'historique quand Menus est déjà affiché", () => {
    const state = {
      index: 2,
      routes,
      history: [
        { type: 'route', key: 'a' },
        { type: 'route', key: 'l' },
        { type: 'route', key: 'm' },
      ],
    };
    expect(ongletDOrigine(state, 'menus')).toBe('myList');
  });

  it('rend null sans autre onglet connu ou sur un état invalide', () => {
    expect(ongletDOrigine({ index: 2, routes, history: [{ type: 'route', key: 'm' }] }, 'menus')).toBeNull();
    expect(ongletDOrigine({ index: 2, routes }, 'menus')).toBeNull();
    expect(ongletDOrigine(null, 'menus')).toBeNull();
    expect(ongletDOrigine({}, 'menus')).toBeNull();
  });

  it("ignore les entrées d'historique qui ne sont pas des routes", () => {
    const state = {
      index: 2,
      routes,
      history: [{ type: 'route', key: 'l' }, { type: 'drawer' }, { type: 'route', key: 'm' }],
    };
    expect(ongletDOrigine(state, 'menus')).toBe('myList');
  });
});
