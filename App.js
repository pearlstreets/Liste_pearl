// Point d'entrée de l'app : la racine (session, langue, devise, push, OTA,
// navigation) est dans app/Racine.js. Voir docs/ORGANISATION.md.
//
// Première image instantanée : ce fichier n'importe presque rien (react-native,
// zones sûres, squelette de démarrage), si bien que le squelette de l'Accueil
// s'affiche dès la fin du logo, sans écran blanc. Le reste de l'app (tous les
// écrans, les textes, les services) n'est chargé qu'ensuite, une fois cette
// première image à l'écran ; Racine montre le même squelette pendant ses
// lectures (session, langue, devise), sans saut.
import React from "react";
import { View } from "react-native";
import { StatusBar } from "expo-status-bar";
import MargesCotes from "./app/MargesCotes";
import OuverturePerle, { ouverturePartie, avantMontage } from "./components/ui/OuverturePerle";
import SqueletteDemarrage from "./components/ui/squelettes/SqueletteDemarrage";
import { SOMBRE } from "./components/ui/apparence";

// Écran de lancement natif (expo-splash-screen) gardé jusqu'au dessin du squelette :
// aucune image blanche entre le logo et l'Accueil. Module chargé dans un try/catch :
// sur un binaire sans expo-splash-screen, le lancement se fait comme avant.
let Lancement = null;
try {
  Lancement = require("expo-splash-screen");
  Lancement.preventAutoHideAsync().catch(() => {});
  if (typeof Lancement.setOptions === "function") Lancement.setOptions({ fade: true, duration: 200 });
} catch {
  Lancement = null;
}
let lancementCache = false;
const cacherLancement = () => {
  if (lancementCache || !Lancement) return;
  lancementCache = true;
  Lancement.hideAsync().catch(() => {});
};

let Racine = null;
// Metro inline les require (metro.config.js) : un module n'est évalué qu'à sa première utilisation.
// Ceux-ci ont un effet à leur chargement (réglage lu, écouteur posé, langue initialisée) que le
// démarrage attendait : ils sont chargés ici, juste avant la racine, comme avant.
const modulesAEffetDeChargement = () => {
  require("./utils/evitementClavier");
  require("./i18n");
  require("./lib/natif/sons");
  require("./lib/natif/haptique");
  require("./services/menusSync");
  require("./services/provenanceInstall");
};
// Une erreur au chargement remonte au rendu, comme avant (aucune n'est avalée).
const racine = () => {
  if (!Racine) {
    modulesAEffetDeChargement();
    Racine = require("./app/Racine").default;
  }
  return Racine;
};

export default function App() {
  const [charger, setCharger] = React.useState(Racine !== null);
  React.useEffect(() => {
    if (charger) return undefined;
    // Image suivante : le squelette est déjà dessiné et l'ouverture partie quand le chargement commence.
    let annule = false;
    let image = null;
    let minuterie = null;
    ouverturePartie.then(() => {
      if (annule) return;
      image = requestAnimationFrame(() => {
        minuterie = setTimeout(() => {
          try { racine(); } catch { /* relancée au rendu, voir racine() */ }
          // Code prêt ; les écrans sont montés une fois le logo dessiné, avant qu'il s'efface.
          minuterie = setTimeout(() => setCharger(true), avantMontage());
        }, 0);
      });
    });
    return () => {
      annule = true;
      if (image) cancelAnimationFrame(image);
      if (minuterie) clearTimeout(minuterie);
    };
  }, [charger]);

  if (charger) {
    // Filet : si le squelette n'a pas été mis en page, l'écran de lancement part ici.
    cacherLancement();
  }
  const RacineApp = charger ? racine() : null;
  // L'ouverture reste montée au-dessus pendant que la racine remplace le squelette.
  return (
    <View style={{ flex: 1 }}>
      {RacineApp ? (
        <RacineApp />
      ) : (
        <MargesCotes>
          <StatusBar style={SOMBRE ? "light" : "dark"} />
          <View style={{ flex: 1 }} onLayout={cacherLancement}>
            <SqueletteDemarrage />
          </View>
        </MargesCotes>
      )}
      <OuverturePerle />
    </View>
  );
}
