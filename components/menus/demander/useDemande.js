// Déroulé d'une demande : comprendre, répondre en local, puis (Pearl One) interroger le serveur. Ne lève jamais.
// Hors Pearl One, hors ligne, 402 ou 429 : la réponse locale reste affichée, avec une note discrète.
import { useCallback, useEffect, useRef, useState } from 'react';
import { interrogerAssistant } from '../../../services/assistantIA';
import { estPearlOne } from '../../../services/pearlOne';
import { questionPropre } from '../../../lib/menus/demanderIA';
import { reponseExacte } from '../../../lib/menus/ingredientsExacts';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Note affichée selon la raison de l'échec du serveur (null = rien à dire). */
export function noteDe(raison) {
  if (raison === 'quota') return 'quota';
  if (raison === 'pearl_one_requis') return 'upsell';
  if (raison === 'non_connecte') return null;
  return 'hors';
}

/**
 * local(phrase) -> { intention, rep } (rep : { cle, params, actions, meta, vide, avertir })
 * ia(intention, rep) -> { contexte, valid }
 */
export default function useDemande({ domaine, local, ia, langue, membre }) {
  const [etat, setEtat] = useState(null); // null = fermé ; { phase: 'charge'|'ok'|'erreur', question, resultat }
  const jeton = useRef(0);
  const vivant = useRef(true);
  const dernier = useRef('');
  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
      jeton.current += 1;
    };
  }, []);

  const lancer = useCallback(
    async (phrase) => {
      const question = questionPropre(phrase);
      if (!question) return;
      dernier.current = question;
      const mon = ++jeton.current;
      const actuel = () => vivant.current && jeton.current === mon;
      setEtat({ phase: 'charge', question });
      try {
        await pause(25); // laisse la feuille s'afficher avant le calcul
        if (!actuel()) return;
        const { intention, rep } = local(question);
        let resultat = {
          source: 'local',
          question,
          intention,
          texte: null,
          note: null,
          cle: rep.cle,
          params: rep.params || {},
          actions: rep.actions || [],
          meta: rep.meta || {},
          vide: !!rep.vide,
          avertir: !!rep.avertir,
        };
        // Ingrédients cités (« pâtes steak haché ») : la réponse exacte du moteur local est gardée telle quelle.
        const exacte = reponseExacte(intention, rep);
        if (membre && !intention.vide && !exacte) {
          const prep = ia(intention, rep);
          const r = await interrogerAssistant({
            domaine,
            question,
            langue,
            contexte: prep.contexte,
            valid: prep.valid,
          });
          if (!actuel()) return;
          if (r.ok) {
            const garde = r.actions.length ? r.actions : resultat.actions;
            resultat = {
              ...resultat,
              source: 'ia',
              texte: r.reponse || null,
              actions: garde,
              vide: !garde.length && !r.reponse,
              avertir: resultat.avertir && !r.actions.length,
            };
          } else {
            resultat.note = noteDe(r.raison);
            // abonnement expiré côté serveur : on relit le statut pour que l'écran suive
            if (r.raison === 'pearl_one_requis') estPearlOne({ forcer: true }).catch(() => null);
          }
        } else if (!membre && !exacte && intention.ouverte) {
          resultat.note = 'upsell';
        }
        if (actuel()) setEtat({ phase: 'ok', question, resultat });
      } catch {
        if (actuel()) setEtat({ phase: 'erreur', question });
      }
    },
    [domaine, local, ia, langue, membre]
  );

  const fermer = useCallback(() => {
    jeton.current += 1; // une réponse en route est ignorée
    setEtat(null);
  }, []);
  const reessayer = useCallback(() => lancer(dernier.current), [lancer]);
  return { etat, lancer, fermer, reessayer };
}
