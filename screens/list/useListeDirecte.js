import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { getVersionsListes } from '../../services/sharedLists';
import { changementsDirect } from './logiqueListe';

const INTERVALLE_MS = 3000;
const INTERVALLE_MIN_MS = 2000;
const INTERVALLE_MAX_MS = 60000;

// Liste en direct : tant que l'écran est affiché, l'app au premier plan et qu'un partage existe
// (`actif`), les versions des listes sont lues toutes les 3 s (réponse minuscule). La liste entière
// n'est relue que si une version a changé. Le rafraîchissement des 15 s de l'écran reste le secours.
//  - lireConnu() : { mine, listes } déjà à l'écran ; occupe() : une modification part, on attend ;
//  - onMaListe() : relire « Ma liste » ; onRecues() : relire les listes reçues (false = à refaire) ;
//  - onAcces() : une personne a gagné ou perdu l'accès à ma liste.
// Serveur plus ancien (404) ou intervalle 0 : arrêt. Erreurs : attente doublée, 60 s au plus.
export function useListeDirecte(actif, actions) {
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  useEffect(() => {
    if (!actif) return undefined;
    let vivant = true;
    let minuterie = null;
    let enCours = false;
    let echecs = 0;
    // Relectures des listes reçues ratées de suite : attente doublée à part, une lecture de versions réussie ne la remet pas à zéro.
    let echecsRecues = 0;
    let repriseRecues = 0;
    let intervalle = INTERVALLE_MS;
    let signature = null;
    let acces = null;
    let arrete = false;
    let premierPlan = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

    const programmer = (ms) => {
      if (minuterie) clearTimeout(minuterie);
      minuterie = null;
      if (vivant && !arrete && premierPlan) minuterie = setTimeout(lire, ms);
    };
    const lire = async () => {
      if (!vivant || enCours) return;
      if (actionsRef.current.occupe()) { programmer(intervalle); return; }
      enCours = true;
      try {
        const rep = await getVersionsListes();
        if (!vivant) return;
        if (rep && rep.status === 404) { arrete = true; return; }
        const c = rep && rep.ok ? changementsDirect(rep.data, actionsRef.current.lireConnu()) : null;
        if (!c) { echecs += 1; return; }
        echecs = 0;
        if (c.intervalle <= 0) { arrete = true; return; }
        intervalle = Math.min(INTERVALLE_MAX_MS, Math.max(INTERVALLE_MIN_MS, c.intervalle));
        if (acces !== null && acces !== c.donnees) actionsRef.current.onAcces();
        acces = c.donnees;
        // Même état du serveur que la fois d'avant : déjà traité (jamais deux relectures pour un changement).
        if (c.signature === signature || actionsRef.current.occupe()) return;
        signature = c.signature;
        if (c.maListe) actionsRef.current.onMaListe();
        if (!c.recues) { echecsRecues = 0; repriseRecues = 0; return; }
        if (Date.now() < repriseRecues) { signature = null; return; }
        if ((await actionsRef.current.onRecues()) !== false) { echecsRecues = 0; repriseRecues = 0; return; }
        signature = null;
        // Refus pour modification en cours : ce n'est pas un échec, réessayé au passage suivant.
        if (!actionsRef.current.occupe()) {
          echecsRecues += 1;
          repriseRecues = Date.now() + Math.min(INTERVALLE_MAX_MS, intervalle * 2 ** Math.min(5, echecsRecues - 1));
        }
      } catch {
        echecs += 1;
      } finally {
        enCours = false;
        programmer(Math.min(INTERVALLE_MAX_MS, intervalle * 2 ** Math.min(5, echecs)));
      }
    };

    const sub = AppState.addEventListener('change', (e) => {
      const avant = premierPlan;
      premierPlan = e === 'active';
      if (!premierPlan) { if (minuterie) clearTimeout(minuterie); minuterie = null; }
      else if (!avant) programmer(0); // retour dans l'app : lu tout de suite
    });
    programmer(INTERVALLE_MS);
    return () => {
      vivant = false;
      if (minuterie) clearTimeout(minuterie);
      sub.remove();
    };
  }, [actif]);
}
