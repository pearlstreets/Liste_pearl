// Clavier ouvert ou non (iOS : événements « will », en même temps que le clavier ; Android : « did »).
import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

export default function useClavierOuvert() {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const ouvre = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setOuvert(true));
    const ferme = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setOuvert(false));
    return () => {
      ouvre.remove();
      ferme.remove();
    };
  }, []);
  return ouvert;
}
