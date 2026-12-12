// Coupure des lignes de texte dans toute l'app : jamais un mot seul sur la
// dernière ligne (« Qu'est-ce qu'on mange ce / soir ? » devient « Qu'est-ce
// qu'on mange / ce soir ? »). iOS : stratégie « standard » (repousse un mot de
// plus sur la dernière ligne) ; Android : lignes équilibrées. Une prop passée
// explicitement à un <Text> garde la priorité.
import React from 'react';

let pose = false;

export function poserCoupureTexte() {
  if (pose) return;
  pose = true;
  try {
    // `import { Text } from 'react-native'` relit ce module à chaque accès :
    // remplacer son export suffit, avant le premier rendu.
    const module = require('react-native/Libraries/Text/Text');
    const Origine = module.default;
    if (typeof Origine !== 'function' && typeof Origine !== 'object') return;
    function Text(props) {
      return React.createElement(Origine, { lineBreakStrategyIOS: 'standard', textBreakStrategy: 'balanced', ...props });
    }
    Text.displayName = 'Text';
    module.default = Text;
  } catch (_) {
    // Coupure par défaut du système : rien ne casse.
  }
}
