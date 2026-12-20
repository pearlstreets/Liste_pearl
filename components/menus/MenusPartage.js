// Données des Menus partagées par les onglets Menus et Muscu : UN seul MenusProvider pour les deux (une seule
// source de vérité, rien de lu ou d'écrit en double). Il est monté à la première ouverture de l'un des deux
// onglets, comme avant à la première ouverture de Menus (lectures, catalogue, effacement à la déconnexion),
// puis gardé. Le pop-up des formules Pearl One est monté une seule fois avec lui (Menus et Muscu l'ouvrent).
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
// MenusContext (tout le moteur des Menus et de Muscu) et le pop-up des formules sont chargés
// à la première ouverture de Menus, Muscu ou Acheter, pas avec la barre d'onglets.
const menus = () => require('./MenusContext');
const PopupFormulesHost = (props) => {
  const { PopupFormulesHost: Hote } = require('./pearlOne/PopupFormules');
  return <Hote {...props} />;
};

function MenusProviderParesseux(props) {
  const { MenusProvider } = menus();
  return <MenusProvider {...props} />;
}

const Relais = createContext(null);

// Valeur tant que le fournisseur partagé n'a rien publié (premier rendu de l'onglet) : écran de chargement.
const EN_ATTENTE = Object.freeze({ ready: false, localReady: false, loadError: false, onboarded: false });

function Publieur({ publier }) {
  const m = menus().useMenus();
  useLayoutEffect(() => {
    publier(m);
  }, [m, publier]);
  useEffect(() => () => publier(null), [publier]);
  return null;
}

/** Autour de la barre d'onglets : héberge le fournisseur partagé. */
export function MenusPartage({ children }) {
  const [actif, setActif] = useState(false);
  const [valeur, setValeur] = useState(null);
  const activer = useCallback(() => setActif(true), []);
  // Élément mémorisé : un nouveau rendu du relais ne redessine pas le fournisseur (pas de boucle de publication).
  const hote = useMemo(
    () =>
      actif ? (
        <>
          <MenusProviderParesseux>
            <Publieur publier={setValeur} />
          </MenusProviderParesseux>
          <PopupFormulesHost />
        </>
      ) : null,
    [actif]
  );
  const relais = useMemo(() => ({ valeur, activer }), [valeur, activer]);
  return (
    <Relais.Provider value={relais}>
      {children}
      {hote}
    </Relais.Provider>
  );
}

/** Dans un onglet (Menus, Muscu) : données partagées. Sans MenusPartage au-dessus, un fournisseur propre. */
export function AvecMenus({ children }) {
  const relais = useContext(Relais);
  const activer = relais ? relais.activer : null;
  useEffect(() => {
    if (activer) activer();
  }, [activer]);
  const { MenusContexte } = menus();
  if (!relais) {
    return (
      <>
        <MenusProviderParesseux>{children}</MenusProviderParesseux>
        <PopupFormulesHost />
      </>
    );
  }
  return (
    <MenusContexte.Provider value={relais.valeur || EN_ATTENTE}>{children}</MenusContexte.Provider>
  );
}
