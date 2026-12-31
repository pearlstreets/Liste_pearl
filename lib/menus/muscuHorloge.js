// Position dans la répétition (0 à 1), partagée entre l'horloge de la séance, la vidéo et les trois étapes du
// mouvement : chaque pièce s'abonne et ne redessine qu'elle-même, l'écran entier ne se redessine jamais à chaque image.
export function creerHorloge() {
  let p = 0;
  const abonnes = new Set();
  return {
    lire: () => p,
    poser(v) {
      p = Math.max(0, Math.min(0.9999, Number(v) || 0));
      abonnes.forEach((f) => f(p));
    },
    suivre(f) {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
  };
}
