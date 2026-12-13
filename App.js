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
import { StatusBar } from "expo-status-bar";
import MargesCotes from "./app/MargesCotes";
import SqueletteDemarrage from "./components/ui/squelettes/SqueletteDemarrage";
import { SOMBRE } from "./components/ui/apparence";

let Racine = null;
// Une erreur au chargement remonte au rendu, comme avant (aucune n'est avalée).
const racine = () => {
  if (!Racine) Racine = require("./app/Racine").default;
  return Racine;
};

export default function App() {
  const [charger, setCharger] = React.useState(Racine !== null);
  React.useEffect(() => {
    if (charger) return undefined;
    // Image suivante : le squelette est déjà dessiné quand le chargement commence.
    let minuterie = null;
    const image = requestAnimationFrame(() => {
      minuterie = setTimeout(() => setCharger(true), 0);
    });
    return () => {
      cancelAnimationFrame(image);
      if (minuterie) clearTimeout(minuterie);
    };
  }, [charger]);

  if (charger) {
    const RacineApp = racine();
    return <RacineApp />;
  }
  return (
    <MargesCotes>
      <StatusBar style={SOMBRE ? "light" : "dark"} />
      <SqueletteDemarrage />
    </MargesCotes>
  );
}
