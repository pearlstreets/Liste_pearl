// Lecture à voix haute de l'étape en cours (mode cuisine) : une fois activée, chaque nouvelle étape est
// relue d'elle-même ; désactivée ou écran quitté, la lecture s'arrête. Sans effet sans le module natif.
import { useCallback, useEffect, useState } from 'react';
import { voixDisponible, lireAVoixHaute, arreterVoix } from '../../lib/natif/voix';

export default function useLectureVoix(texte, lang) {
  const [actif, setActif] = useState(false);
  const dispo = voixDisponible();
  useEffect(() => {
    if (actif && texte) lireAVoixHaute(texte, lang);
  }, [actif, texte, lang]);
  useEffect(() => () => arreterVoix(), []);
  const basculer = useCallback(() => {
    setActif((a) => !a);
  }, []);
  useEffect(() => {
    if (!actif) arreterVoix();
  }, [actif]);
  return { dispo, actif, basculer };
}
