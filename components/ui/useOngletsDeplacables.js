// Onglets d'une barre que l'on range au doigt : un appui ouvre l'onglet ; un appui long le soulève, on le
// glisse à la place voulue et on le dépose. L'ordre est gardé sur l'appareil sous `cle`.
import { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react';
import { Animated, PanResponder } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ordreValable, deplacer } from '../../lib/ordreOnglets';
import { leger, selection } from '../../lib/natif/haptique';

const APPUI_LONG = 250;
const REPOS = { tenu: null, glisse: false, dx: 0 };

/**
 * `onglets` : tableau constant. Rend { ordre, tenu, barre (props de la barre), place(x) (props d'une
 * Animated.View autour de l'onglet, style compris), bouton(x) (props à ajouter au bouton) }.
 */
export default function useOngletsDeplacables(cle, onglets) {
  const [ordre, setOrdre] = useState(onglets);
  const [tenu, setTenu] = useState(null);
  const [decalages] = useState(() =>
    Object.fromEntries(onglets.map((x) => [x, new Animated.Value(0)]))
  );
  const places = useRef({});
  const geste = useRef(REPOS);
  const range = useRef(false); // rangé au doigt : la lecture tardive ne l'écrase pas
  const ordreRef = useRef(ordre);

  useEffect(() => {
    let vivant = true;
    AsyncStorage.getItem(cle)
      .then((v) => {
        if (vivant && v && !range.current) setOrdre(ordreValable(v, onglets));
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [cle, onglets]);

  // Nouvel ordre affiché : chaque onglet est à sa vraie place, les décalages repartent de zéro.
  useLayoutEffect(() => {
    ordreRef.current = ordre;
    Object.values(decalages).forEach((v) => v.setValue(0));
  }, [ordre, decalages]);

  const { barre, deposer } = useMemo(() => {
    const glisser = (x, toValue, fin) =>
      Animated.timing(decalages[x], { toValue, duration: 140, useNativeDriver: false }).start(fin);
    const calcul = (x, dx) => deplacer(ordreRef.current, places.current, x, dx);
    const poser = (garder) => {
      const { tenu: x, dx } = geste.current;
      geste.current = REPOS;
      if (!x) return;
      const r = calcul(x, garder ? dx : 0);
      onglets.forEach((y) => {
        if (y !== x) glisser(y, r.decalages[y] || 0);
      });
      glisser(x, r.fin, () => {
        setTenu(null);
        if (r.ordre === ordreRef.current) return;
        range.current = true;
        setOrdre(r.ordre);
        AsyncStorage.setItem(cle, JSON.stringify(r.ordre)).catch(() => {});
      });
    };
    const pan = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      // Seulement après l'appui long : un appui simple reste à l'onglet, un défilement à l'écran.
      onMoveShouldSetPanResponderCapture: () => !!geste.current.tenu,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        geste.current = { ...geste.current, glisse: true };
      },
      onPanResponderMove: (_e, g) => {
        const { tenu: x, dx } = geste.current;
        if (!x) return;
        const avant = calcul(x, dx);
        const r = calcul(x, g.dx);
        geste.current = { ...geste.current, dx: g.dx };
        decalages[x].setValue(r.dx);
        if (r.fin === avant.fin) return;
        selection();
        onglets.forEach((y) => {
          if (y !== x && (r.decalages[y] || 0) !== (avant.decalages[y] || 0))
            glisser(y, r.decalages[y] || 0);
        });
      },
      onPanResponderRelease: () => poser(true),
      onPanResponderTerminate: () => poser(false),
    });
    return { barre: pan.panHandlers, deposer: poser };
  }, [cle, onglets, decalages]);

  return {
    ordre,
    tenu,
    barre,
    place: (x) => ({
      onLayout: (e) => {
        places.current[x] = e.nativeEvent.layout;
      },
      style: { transform: [{ translateX: decalages[x] }], zIndex: tenu === x ? 2 : 0 },
    }),
    bouton: (x) => ({
      delayLongPress: APPUI_LONG,
      onLongPress: () => {
        if (tenu) return;
        geste.current = { tenu: x, glisse: false, dx: 0 };
        setTenu(x);
        leger();
      },
      // Doigt levé sans avoir glissé : l'onglet se repose. Pendant un glissement, c'est le geste qui dépose.
      onPressOut: () => {
        if (geste.current.tenu && !geste.current.glisse) deposer(false);
      },
    }),
  };
}
