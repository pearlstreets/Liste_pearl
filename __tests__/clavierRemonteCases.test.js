import React from 'react';
import {
  MARGE, calculerDecalage, classeDeListe, positionDeRepos, suivreListes,
} from '../utils/clavierRemonteCases';

describe('clavierRemonteCases', () => {
  it('ne bouge pas une case déjà dégagée', () => {
    expect(calculerDecalage({ caseHaut: 300, caseBas: 345, clavier: 500, listeHaut: 60 })).toBe(0);
  });
  it('monte juste ce qu’il faut, avec un petit espace', () => {
    expect(calculerDecalage({ caseHaut: 460, caseBas: 505, clavier: 500, listeHaut: 60 })).toBe(5 + MARGE);
  });
  it('ne cache jamais le haut de la case', () => {
    expect(calculerDecalage({ caseHaut: 80, caseBas: 700, clavier: 500, listeHaut: 60 })).toBe(12);
  });
  it('clavier fermé : revient à la fin du contenu seulement si la page a dépassé', () => {
    const l = { listeHaut: 60, listeHauteur: 700 };
    expect(positionDeRepos({ ...l, contenuHaut: -300, contenuHauteur: 1000 })).toBe(300);
    expect(positionDeRepos({ ...l, contenuHaut: 40, contenuHauteur: 500 })).toBe(0);
    expect(positionDeRepos({ ...l, contenuHaut: -100, contenuHauteur: 1000 })).toBeNull();
    expect(positionDeRepos({ ...l, contenuHaut: 60, contenuHauteur: 500 })).toBeNull();
  });
  it('retrouve la vraie classe de ScrollView derrière son enveloppe', () => {
    class Liste extends React.Component {
      componentDidMount() {}
      componentWillUnmount() {}
      render() { return null; }
    }
    expect(classeDeListe((p) => <Liste {...p} />)).toBe(Liste);
    expect(classeDeListe(() => null)).toBeNull();
    const monter = Liste.prototype.componentDidMount;
    suivreListes(Liste);
    const suivi = Liste.prototype.componentDidMount;
    expect(suivi).not.toBe(monter);
    suivreListes(Liste);
    expect(Liste.prototype.componentDidMount).toBe(suivi);
  });
});
