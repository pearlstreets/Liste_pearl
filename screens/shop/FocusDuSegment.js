import React from 'react';
import { NavigationContext } from '@react-navigation/native';

// Écran monté dans un segment (le Panier dans l'onglet Acheter) : pour lui et ses
// enfants, « au premier plan » veut dire onglet affiché ET segment choisi. Ses
// useFocusEffect / useIsFocused reçoivent focus et blur au changement de segment
// comme avant au changement d'onglet (panier relu à l'arrivée, intention de
// connexion oubliée au départ). Tout le reste (navigate, paramètres, autres
// évènements) passe tel quel à la navigation de l'onglet.
export default function FocusDuSegment({ actif, children }) {
  const parent = React.useContext(NavigationContext);
  const actifRef = React.useRef(actif);
  actifRef.current = actif;
  const etat = React.useRef(null);
  if (!etat.current) etat.current = { focus: new Set(), blur: new Set(), auPremierPlan: false };

  const calcul = React.useCallback(() => {
    try { return !!actifRef.current && !!parent && parent.isFocused(); } catch { return false; }
  }, [parent]);

  const nav = React.useMemo(() => {
    if (!parent) return parent;
    const e = etat.current;
    e.auPremierPlan = calcul();
    const proxy = Object.create(parent);
    proxy.isFocused = calcul;
    proxy.addListener = (type, cb) => {
      if (type === 'focus' || type === 'blur') {
        e[type].add(cb);
        return () => { e[type].delete(cb); };
      }
      return parent.addListener(type, cb);
    };
    proxy.removeListener = (type, cb) => {
      if (type === 'focus' || type === 'blur') { e[type].delete(cb); return; }
      try { parent.removeListener(type, cb); } catch {}
    };
    return proxy;
  }, [parent, calcul]);

  const verifier = React.useCallback(() => {
    const e = etat.current;
    const maintenant = calcul();
    if (maintenant === e.auPremierPlan) return;
    e.auPremierPlan = maintenant;
    const type = maintenant ? 'focus' : 'blur';
    Array.from(e[type]).forEach((cb) => { try { cb({ type }); } catch {} });
  }, [calcul]);

  // Segment choisi ou quitté.
  React.useEffect(() => { verifier(); }, [actif, verifier]);
  // Onglet affiché ou quitté.
  React.useEffect(() => {
    if (!parent) return undefined;
    const a = parent.addListener('focus', verifier);
    const b = parent.addListener('blur', verifier);
    return () => { a(); b(); };
  }, [parent, verifier]);

  if (!nav) return children;
  return <NavigationContext.Provider value={nav}>{children}</NavigationContext.Provider>;
}
