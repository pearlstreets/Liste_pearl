import i18n from 'i18next';

// useT : t(['menus.' + clé, clé]) ; vérifie le comportement d'i18next sur ce tableau de clés.
describe('useT, repli sur la clé racine', () => {
  beforeAll(async () => {
    await i18n.init({
      lng: 'fr',
      resources: { fr: { translation: { menus: { a: 'menus a' }, photo: { repasBouton: 'Photographier mon repas' } } } },
    });
  });
  const tMenus = (k, o) => i18n.t([`menus.${k}`, k], o);
  test('clé du namespace menus', () => expect(tMenus('a')).toBe('menus a'));
  test('clé racine photo.*', () => expect(tMenus('photo.repasBouton')).toBe('Photographier mon repas'));
});
