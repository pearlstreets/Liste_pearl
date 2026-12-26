// Accueil Muscu : réglage système « réduire les animations » (lu une fois pour toute l'app, suivi ensuite),
// décision « jouer une fois par jour » prise seulement après la lecture du réglage, compteur animé de 0 à N et
// boucles de pulsation qui s'arrêtent au démontage ou hors focus.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

// Dernière valeur connue du réglage (null = pas encore lue) et lecture en cours, partagées par tous les écrans :
// un écran monté après la première lecture connaît la réponse dès son premier rendu.
let connu = null;
let lecture = null;

/** Lit le réglage une seule fois (échec ou absence de l'API : animations permises). */
function lire() {
  if (lecture) return lecture;
  lecture = new Promise((resolve) => {
    let demande = null;
    try {
      demande = AccessibilityInfo.isReduceMotionEnabled?.();
    } catch {
      demande = null;
    }
    if (demande && typeof demande.then === 'function')
      demande.then(
        (r) => resolve(!!r),
        () => resolve(false)
      );
    else resolve(false);
  }).then((r) => {
    connu = r;
    return r;
  });
  return lecture;
}

// Lecture lancée dès le chargement : au premier affichage de l'accueil, la réponse est en général déjà là.
try {
  lire();
} catch {}

/** Lecture du réglage partagée (promesse de true ou false ; jamais rejetée). */
export function lireMouvement() {
  return lire();
}

/** Oublie la lecture (tests). */
export function oublierMouvement() {
  connu = null;
  lecture = null;
}

/**
 * Réglage « réduire les animations » : true, false, ou null tant que la lecture n'a pas répondu.
 * Tant que null, rien ne s'anime (chaque composant affiche directement son état final).
 */
export default function useMouvementReduit() {
  const [reduit, setReduit] = useState(connu);
  useEffect(() => {
    let vivant = true;
    lire().then((r) => vivant && setReduit(r));
    let abo = null;
    try {
      abo = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (r) => {
        connu = !!r;
        if (vivant) setReduit(!!r);
      });
    } catch {
      abo = null;
    }
    return () => {
      vivant = false;
      try {
        if (abo && typeof abo.remove === 'function') abo.remove();
      } catch {}
    };
  }, []);
  return reduit;
}

// Animations déjà jouées (clé = jour + nom) : revenir sur l'onglet le même jour ne rejoue rien.
const joues = new Set();

/** Vrai la première fois que cette clé est demandée (puis faux jusqu'au redémarrage de l'app). */
export function unJourUneFois(cle) {
  if (!cle || joues.has(cle)) return false;
  if (joues.size > 200) joues.clear();
  joues.add(cle);
  return true;
}

/** Remet la mémoire des animations jouées à zéro (tests). */
export function oublierAnimations() {
  joues.clear();
}

/** Réglage lu trop tard (plus de 500 ms après l'affichage) : l'animation d'arrivée n'a plus de sens. */
export const DELAI_LECTURE_MS = 500;

/**
 * Décision pure « jouer maintenant » : seulement si le réglage est lu et faux (strict), à temps, et que la clé
 * du jour n'a pas encore été jouée. Réglage inconnu (null) ou vrai : la clé n'est PAS consommée.
 */
export function deciderJeu({ reduit, cle, actif = true, attenteMs = 0 } = {}) {
  if (reduit !== false || !actif || !cle) return false;
  if (attenteMs > DELAI_LECTURE_MS) return false;
  return unJourUneFois(cle);
}

/**
 * Vrai à partir du moment où l'animation « une fois par jour » (cle) doit se jouer. Rien n'est décidé au
 * premier rendu : la décision attend le réglage (reduit === false strict ; true ou null = attendre), puis est
 * prise une seule fois avant l'affichage (layout effect, aucun clignotement quand le réglage est déjà connu).
 */
export function useJouerUneFois(cle, reduit, actif = true) {
  const [jouer, setJouer] = useState(false);
  const decide = useRef(false);
  const monte = useRef(Date.now());
  useLayoutEffect(() => {
    if (decide.current || reduit !== false || !actif) return;
    decide.current = true;
    if (deciderJeu({ reduit, cle, actif, attenteMs: Date.now() - monte.current })) setJouer(true);
  }, [cle, reduit, actif]);
  // Passage à « réduire » en cours de route : on arrête de jouer.
  useLayoutEffect(() => {
    if (reduit === true && jouer) setJouer(false);
  }, [reduit, jouer]);
  return jouer;
}

// Au plus une mise à jour du chiffre toutes les 90 ms (environ 10 par seconde).
const PAS_MS = 90;

/**
 * Chiffre compté de 0 à valeur en duree ms, après delai ms, une fois par jour (cle) ; sinon (déjà joué,
 * animations réduites ou réglage pas encore lu, cle absente) la valeur finale tout de suite.
 * reduit : booléen (vrai tant que le réglage est inconnu) ou null.
 */
export function useCompteur(valeur, { cle, duree = 600, delai = 0, reduit = false } = {}) {
  const fin = Number.isFinite(valeur) ? Math.max(0, Math.round(valeur)) : 0;
  const jouer = useJouerUneFois(cle, reduit, fin > 0);
  const [affiche, setAffiche] = useState(fin);
  const finRef = useRef(fin);
  finRef.current = fin;
  useLayoutEffect(() => {
    if (!jouer) return undefined;
    setAffiche(0);
    const v = new Animated.Value(0);
    let dernier = 0;
    const id = v.addListener(({ value }) => {
      const maintenant = Date.now();
      if (maintenant - dernier < PAS_MS) return;
      dernier = maintenant;
      setAffiche(Math.round(value));
    });
    const anim = Animated.timing(v, {
      toValue: finRef.current,
      duration: duree,
      delay: delai,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start(() => setAffiche(finRef.current));
    return () => {
      anim.stop();
      v.removeListener(id);
      setAffiche(finRef.current);
    };
    // Une seule fois quand la décision tombe ; la valeur finale suit ensuite sans animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jouer]);
  useEffect(() => {
    setAffiche(fin);
  }, [fin]);
  return affiche;
}

/**
 * Valeur 0 à fin animée une fois par jour (cle) pour un dessin non natif (anneau) : rend la valeur à afficher,
 * au plus 30 mises à jour par seconde. Sinon la valeur finale tout de suite.
 */
export function useProgresAnime(fin, { cle, duree = 700, reduit = false } = {}) {
  const cible = Number.isFinite(fin) ? Math.max(0, Math.min(1, fin)) : 0;
  const jouer = useJouerUneFois(cle, reduit, cible > 0);
  const [affiche, setAffiche] = useState(cible);
  const cibleRef = useRef(cible);
  cibleRef.current = cible;
  useLayoutEffect(() => {
    if (!jouer) return undefined;
    setAffiche(0);
    const v = new Animated.Value(0);
    let dernier = 0;
    const id = v.addListener(({ value }) => {
      const maintenant = Date.now();
      if (maintenant - dernier < 33) return;
      dernier = maintenant;
      setAffiche(value);
    });
    const anim = Animated.timing(v, {
      toValue: cibleRef.current,
      duration: duree,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start(() => setAffiche(cibleRef.current));
    return () => {
      anim.stop();
      v.removeListener(id);
      setAffiche(cibleRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jouer]);
  useEffect(() => {
    setAffiche(cible);
  }, [cible]);
  return affiche;
}

/**
 * Pulsation en boucle (native driver) : rend une Animated.Value qui va de 1 à haut et revient en periode ms.
 * actif faux (animations réduites ou réglage pas encore lu, hors focus) : valeur fixe, aucune boucle.
 */
export function usePulsation(actif, { haut = 1.08, periode = 1600, bas = 1 } = {}) {
  const v = useRef(new Animated.Value(bas)).current;
  useEffect(() => {
    if (!actif) {
      v.setValue(bas);
      return undefined;
    }
    const demi = Math.round(periode / 2);
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {
          toValue: haut,
          duration: demi,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(v, {
          toValue: bas,
          duration: demi,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ])
    );
    boucle.start();
    return () => {
      boucle.stop();
      v.setValue(bas);
    };
  }, [actif, haut, periode, bas, v]);
  return v;
}

/** Rebond unique (native driver) : de haut vers 1 en ressort. */
export function rebondir(v, haut = 1.12) {
  v.setValue(haut);
  Animated.spring(v, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }).start();
}
