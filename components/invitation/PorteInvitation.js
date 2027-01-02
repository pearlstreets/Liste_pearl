// Invitation à une liste reçue par un lien (lib/invitationEnAttente.js) : la feuille « X vous invite à sa liste »
// s'ouvre par-dessus n'importe quel onglet. Posée dans app/Racine.js ; la feuille n'est chargée que s'il y en a une.
import React from 'react';
import {
  lireInvitationEnAttente,
  onInvitation,
  oublierInvitation,
  reporterInvitation,
} from '../../lib/invitationEnAttente';

/**
 * occupe : connexion ouverte ou sur le point de l'être. onEtat(vrai | faux) : une invitation est montrée, ou il n'y
 * en a pas (la pop-up de connexion attend cette réponse). Sans compte, « Rejoindre » ouvre la connexion et la
 * feuille revient une fois connecté ; l'invitation reste gardée si l'app est fermée entre-temps.
 */
export default function PorteInvitation({ isAuth, occupe, onConnexion, onEtat }) {
  const [invitation, setInvitation] = React.useState(null);
  const [attendCompte, setAttendCompte] = React.useState(false);
  const signaler = React.useRef(onEtat);
  signaler.current = onEtat;

  React.useEffect(() => {
    let vivant = true;
    const montrer = (inv) => {
      if (!vivant) return;
      if (inv) {
        setInvitation(inv);
        setAttendCompte(false);
      }
      if (signaler.current) signaler.current(!!inv);
    };
    const fin = onInvitation(montrer);
    lireInvitationEnAttente().then(montrer).catch(() => montrer(null));
    return () => {
      vivant = false;
      fin();
    };
  }, []);

  React.useEffect(() => {
    if (isAuth === true) setAttendCompte(false);
  }, [isAuth]);

  if (!invitation || attendCompte || occupe) return null;
  const Feuille = require('./FeuilleInvitation').default;
  return (
    <Feuille
      key={`${invitation.code}-${invitation.at}`}
      code={invitation.code}
      connecte={isAuth === true}
      onCompte={() => {
        setAttendCompte(true);
        if (onConnexion) onConnexion();
      }}
      onPlusTard={() => {
        setInvitation(null);
        reporterInvitation().catch(() => {});
      }}
      onFini={() => {
        setInvitation(null);
        oublierInvitation().catch(() => {});
      }}
    />
  );
}
