import React from 'react';
import { AppState } from 'react-native';
import { referencesCommande } from '../../../services/actionsCommande';

// Une action faite sur un encart fait relire les autres (retrait choisi : le code de retrait apparaît).
const abonnes = new Set();
export const relireActions = () => abonnes.forEach((f) => f());

/** Langue choisie dans l'app. */
export function langueApp() {
  try { return require('../../../i18n').default.language || 'fr'; } catch (_) { return 'fr'; }
}

/**
 * Lit `lire(ref)` pour chaque référence serveur de la commande, à l'ouverture, au retour au premier plan, quand un
 * statut change et après une action. Rend [{ ref, donnees }] : vide sans référence, hors connexion ou sans rien à faire.
 */
export function useLectureReferences(order, statuts, lire) {
  const refs = referencesCommande(order);
  const cle = refs.join('|');
  const repere = refs.map((r) => String((statuts && statuts[r] && statuts[r].status) || '')).join('|');
  const [lus, setLus] = React.useState([]);
  // Dernière lecture lancée : une réponse plus ancienne est ignorée.
  const numero = React.useRef(0);
  React.useEffect(() => {
    const relire = async () => {
      numero.current += 1;
      const n = numero.current;
      const liste = cle ? cle.split('|') : [];
      const reponses = await Promise.all(liste.map((r) => Promise.resolve(lire(r)).catch(() => undefined)));
      if (n !== numero.current) return;
      setLus((avant) => liste.map((ref, i) => {
        if (reponses[i] !== undefined) return { ref, donnees: reponses[i] };
        return avant.find((x) => x.ref === ref) || { ref, donnees: null };
      }));
    };
    relire();
    abonnes.add(relire);
    const sub = AppState.addEventListener('change', (etat) => { if (etat === 'active') relire(); });
    return () => {
      numero.current += 1;
      abonnes.delete(relire);
      if (sub && sub.remove) sub.remove();
    };
  }, [cle, repere, lire]);
  return lus.filter((x) => x.donnees && refs.includes(x.ref));
}
