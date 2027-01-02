// Proposition de rappel dans les écrans des Menus et du Sport : le réglage passe par leurs données partagées.
import React from 'react';
import CarteProposition from './CarteProposition';
import { useMenus } from './MenusContext';

/** type : 'seance', 'repas' ou 'semaine'. actif : faux tant qu'une fête est possible. */
export default function CarteRappel(props) {
  const { updateReminders } = useMenus();
  return <CarteProposition {...props} updateReminders={updateReminders} />;
}
