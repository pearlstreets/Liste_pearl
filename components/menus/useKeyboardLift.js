// Hauteur dont une vue est cachée par le clavier, pour la remonter au-dessus (feuilles du bas posées en
// surimpression, hors Modal). iOS : événements « will » (en même temps que le clavier) ; Android : « did ».
// Si la fenêtre se redimensionne déjà (adjustResize), le recouvrement mesuré vaut 0 : pas de double décalage.
import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

export default function useKeyboardLift(ref) {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      const top = e && e.endCoordinates ? e.endCoordinates.screenY : NaN;
      const v = ref.current;
      if (!v || !v.measureInWindow || !Number.isFinite(top)) return;
      v.measureInWindow((x, y, w, h) => {
        if (Number.isFinite(y) && Number.isFinite(h)) setLift(Math.max(0, Math.round(y + h - top)));
      });
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setLift(0)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ref]);
  return lift;
}
