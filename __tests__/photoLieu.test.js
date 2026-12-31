// Image d'une salle : l'image quand elle existe, sinon le dessin de l'activité (31/12).
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PhotoLieu from '../components/menus/muscu/PhotoLieu';

jest.mock('react-native', () => {
  const R = require('react');
  return {
    View: ({ children }) => R.createElement('div', null, children),
    Image: ({ source }) => R.createElement('img', { src: source.uri }),
  };
});
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: ({ name }) => name }));

it('image, sinon dessin de l’activité', () => {
  const rendu = (p) => renderToStaticMarkup(<PhotoLieu genre="yoga" taille={52} {...p} />);
  expect(rendu({ uri: 'https://x.fr/a.png' })).toContain('src="https://x.fr/a.png"');
  expect(rendu({ uri: '' })).toContain('body-outline');
  expect(rendu({ genre: 'salle' })).toContain('barbell-outline');
});
