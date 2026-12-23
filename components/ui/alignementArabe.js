// Arabe (droite à gauche) : React Native laisse à gauche un texte sans alignement précisé. L'alignement de début est
// posé ici pour toute l'app. Rien ne change dans les autres langues, et un alignement écrit dans un style garde la
// priorité (titres centrés, montants).
//
// Le composant est remplacé sur l'objet `react-native` lui-même, relu à chaque `import { Text } from 'react-native'` :
// l'export du fichier Text.js est en lecture seule dans l'app construite.
import React, { useContext } from 'react';
import { styleDebut } from '../../lib/sensEcriture';

let pose = false;

function remplacer(RN, nom, composant) {
  Object.defineProperty(RN, nom, { configurable: true, enumerable: true, get: () => composant });
}

export function poserAlignementArabe(RN = require('react-native')) {
  if (pose || !RN.I18nManager.isRTL || RN.Platform.OS === 'web') return false;
  pose = true;
  const TexteOrigine = RN.Text;
  const SaisieOrigine = RN.TextInput;
  const Parent = RN.unstable_TextAncestorContext;

  // « left » veut dire « début » pour un Text, donc à droite en arabe. Un texte placé dans un autre suit son parent.
  function Text(props) {
    const dansUnTexte = useContext(Parent);
    return React.createElement(TexteOrigine, dansUnTexte ? props : { ...props, style: styleDebut(props.style, 'left') });
  }
  Text.displayName = 'Text';
  remplacer(RN, 'Text', Text);

  // Champs de saisie : iOS ne retourne pas « left », l'alignement réel est donné. Android le fait déjà seul.
  if (RN.Platform.OS === 'ios') {
    function TextInput(props) {
      return React.createElement(SaisieOrigine, { ...props, style: styleDebut(props.style, 'right') });
    }
    // TextInput.State (champ actif, clavier) reste accessible.
    remplacer(RN, 'TextInput', Object.assign(TextInput, SaisieOrigine));
  }
  return true;
}

// Réservé aux tests.
export function _reinitialiserPourTests() {
  pose = false;
}
