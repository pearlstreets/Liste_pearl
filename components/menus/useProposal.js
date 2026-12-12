// Une carte de partage est proposée au plus une fois par événement : la clé est consommée à l'affichage.
import { useEffect, useState } from 'react';
import { claimProposal } from '../../services/partageMenus';

export default function useProposal(key, enabled = true) {
  const [offer, setOffer] = useState(false);
  useEffect(() => {
    if (!enabled || !key) return undefined;
    let vivant = true;
    claimProposal(key).then((ok) => vivant && ok && setOffer(true));
    return () => {
      vivant = false;
    };
  }, [key, enabled]);
  return offer;
}
