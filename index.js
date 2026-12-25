import React from 'react';
import { registerRootComponent } from 'expo';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import App from './App';
import { poserCoupureTexte } from './components/ui/coupureTexte';
import { poserAlignementArabe } from './components/ui/alignementArabe';
import { brancherClavierRemonteCases } from './utils/clavierRemonteCases';
import { poserAlertesMaison, HoteAlerte } from './components/ui/AlerteMaison';

poserCoupureTexte();
poserAlignementArabe();
poserAlertesMaison();
brancherClavierRemonteCases();

// Filet racine : une erreur d'affichage hors des filets des écrans (démarrage, choix de la langue,
// connexion) montre l'écran sobre de FiletErreur au lieu d'un écran blanc ; « Réessayer » remonte
// l'app. FiletErreur (textes, thème) n'est chargé qu'en cas d'erreur : première image inchangée.
class FiletRacine extends React.Component {
  constructor(props) {
    super(props);
    this.state = { erreur: false, essai: 0 };
    this.reessayer = this.reessayer.bind(this);
  }

  static getDerivedStateFromError() {
    return { erreur: true };
  }

  componentDidCatch(err) {
    try {
      require('./components/ui/FiletErreur').enregistrerErreur(err, 'racine');
    } catch {}
  }

  reessayer() {
    this.setState((s) => ({ erreur: false, essai: s.essai + 1 }));
  }

  render() {
    if (this.state.erreur) {
      const { EcranErreur } = require('./components/ui/FiletErreur');
      return <EcranErreur onReessayer={this.reessayer} />;
    }
    return <React.Fragment key={this.state.essai}>{this.props.children}</React.Fragment>;
  }
}

function Root() {
  return (
    <SafeAreaProvider>
      <FiletRacine>
        <App />
      </FiletRacine>
      <HoteAlerte />
    </SafeAreaProvider>
  );
}

registerRootComponent(Root);
