// Coupure des lignes de texte dans toute l'app : jamais un mot seul sur la
// dernière ligne (« Qu'est-ce qu'on mange ce / soir ? » devient « Qu'est-ce
// qu'on mange / ce soir ? »). iOS : stratégie « standard » (repousse un mot de
// plus sur la dernière ligne) ; Android : lignes équilibrées. Une prop passée
// explicitement à un <Text> garde la priorité.
//
// Arabe (droite à gauche) : React Native laisse à gauche un texte sans alignement précisé. L'alignement de début est
// donc posé ici pour toute l'app (« left » y veut dire « début », donc à droite). Rien ne change dans les autres
// langues, et un alignement écrit dans un style garde la priorité.
import React, { useContext } from 'react';
import { I18nManager, Platform } from 'react-native';
import { styleDebut } from '../../lib/sensEcriture';

let pose = false;

// Champs de saisie iOS : « left » n'y est pas retourné par React Native, l'alignement réel est donné.
function poserSaisieDroite() {
  const module = require('react-native/Libraries/Components/TextInput/TextInput');
  const Origine = module.default;
  if (!Origine) return;
  function TextInput(props) {
    return React.createElement(Origine, { ...props, style: styleDebut(props.style, 'right') });
  }
  // TextInput.State (champ actif, clavier) reste accessible.
  module.default = Object.assign(TextInput, Origine);
}

export function poserCoupureTexte() {
  if (pose) return;
  pose = true;
  const droite = I18nManager.isRTL;
  try {
    // `import { Text } from 'react-native'` relit ce module à chaque accès :
    // remplacer son export suffit, avant le premier rendu.
    const module = require('react-native/Libraries/Text/Text');
    const Origine = module.default;
    if (typeof Origine !== 'function' && typeof Origine !== 'object') return;
    const Parent = droite ? require('react-native/Libraries/Text/TextAncestorContext').default : null;
    function Text(props) {
      return React.createElement(Origine, { lineBreakStrategyIOS: 'standard', textBreakStrategy: 'balanced', ...props });
    }
    // Un texte dans un autre texte suit l'alignement de son parent.
    function TextDroite(props) {
      const dansUnTexte = useContext(Parent);
      return Text(dansUnTexte ? props : { ...props, style: styleDebut(props.style, 'left') });
    }
    TextDroite.displayName = 'Text';
    Text.displayName = 'Text';
    module.default = droite ? TextDroite : Text;
  } catch (_) {
    // Coupure par défaut du système : rien ne casse.
  }
  if (droite && Platform.OS === 'ios') {
    try {
      poserSaisieDroite();
    } catch (_) {
      // Alignement par défaut du système.
    }
  }
}
