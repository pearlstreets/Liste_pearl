// Recherche des articles cochés dans les autres boutiques (« Comparer ce panier »). Une seule recherche par
// contenu : changer une quantité ou un mode ne fait que recalculer. Rien n'interrompt le panier en cas d'échec.
import React from 'react';
import { InteractionManager } from 'react-native';
import { loadShops, enrichirBoutiques, filtrerEnLigne, loadInfosBoutiques } from '../../../lib/shopsCache';
import { termesDeRecherche } from '../../../lib/matchProduct';
import { driveActifPourCategorie } from '../../../lib/drive';
import { useInfosBoutiques } from './hooks';
import { articlesAComparer, chercherDansBoutique, candidates, classer, modesBoutique, occupes } from './comparaison';

const DELAI_MS = 700;
const RECHERCHE_MS = 15000;
const TTL_MS = 5 * 60 * 1000;
const MAX_MEMOIRE = 8;
const LOT = 20;
const memoire = new Map(); // contenu -> { at, resultats, lieux }

const souffler = () => new Promise((r) => { setTimeout(r, 0); });

async function rechercher(articles, vivant) {
  const base = await loadShops('product_purchase', { timeoutMs: 25000 });
  if (!Array.isArray(base) || !base.length) throw new Error('boutiques');
  const mots = articles.filter((a) => a.simple).flatMap((a) => termesDeRecherche(a.noms, 1));
  const debut = Date.now();
  let coupee = false;
  const [boutiques, lieux] = await Promise.all([
    enrichirBoutiques(base, mots, { timeoutMs: RECHERCHE_MS }).then((b) => { coupee = Date.now() - debut >= RECHERCHE_MS; return b; }),
    loadInfosBoutiques(),
  ]);
  const resultats = [];
  const liste = filtrerEnLigne(boutiques);
  // Par petits lots : le défilement et les touchers passent entre deux.
  for (let i = 0; i < liste.length; i += LOT) {
    if (!vivant()) return null;
    liste.slice(i, i + LOT).forEach((b) => {
      const r = chercherDansBoutique(b, articles);
      if (r) resultats.push(r);
    });
    await souffler();
  }
  // Réseau absent ou trop lent : « Aucune autre boutique » serait faux, on propose de réessayer.
  if (!resultats.length && (coupee || !lieux || !lieux.size)) throw new Error('reseau');
  return { at: Date.now(), resultats, lieux, coupee };
}

export function viderComparaisons() { memoire.clear(); }

/** { etat: 'rien' | 'recherche' | 'pret' | 'echec', offres, relancer }. */
export function useComparaisonPanier({ actif, panier, selection, mode, position }) {
  const articles = React.useMemo(() => articlesAComparer(panier, selection), [panier, selection]);
  const simples = articles.filter((a) => a.simple);
  const cle = actif && simples.length ? simples.map((a) => `${a.cle}#${a.noms.join('/')}`).sort().join('||') : '';
  const [res, setRes] = React.useState(null); // { cle, resultats, lieux } ou { cle, echec }
  const [essai, setEssai] = React.useState(0);
  const articlesRef = React.useRef(articles);
  articlesRef.current = articles;

  React.useEffect(() => {
    if (!cle) return undefined;
    const garde = memoire.get(cle);
    if (garde && Date.now() - garde.at < TTL_MS) { setRes({ cle, ...garde }); return undefined; }
    setRes((r) => (r && r.echec ? null : r));
    let vivant = true;
    let tache = null;
    const id = setTimeout(() => {
      tache = InteractionManager.runAfterInteractions(() => {
        rechercher(articlesRef.current, () => vivant).then((r) => {
          if (!vivant || !r) return;
          if (!r.coupee) { // recherche incomplète : montrée, jamais gardée
            if (memoire.size >= MAX_MEMOIRE) memoire.delete(memoire.keys().next().value);
            memoire.set(cle, r);
          }
          setRes({ cle, ...r });
        }).catch(() => { if (vivant) setRes({ cle, echec: true }); });
      });
    }, DELAI_MS);
    return () => { vivant = false; clearTimeout(id); if (tache && tache.cancel) tache.cancel(); };
  }, [cle, essai]);

  const aJour = !!cle && !!res && res.cle === cle;
  const trouvees = React.useMemo(() => (aJour && res.resultats ? candidates(res.resultats, articles, occupes(panier, selection)) : []), [aJour, res, articles, panier, selection]);
  const infos = useInfosBoutiques(trouvees.map((o) => o.id));
  const offres = React.useMemo(() => classer(trouvees.map((o) => {
    const info = infos[String(o.id)] || null;
    const lieu = res && res.lieux ? res.lieux.get(String(o.id)) : null;
    return { ...o, minimum: info ? info.minimum : null, modes: modesBoutique(info, position, lieu, driveActifPourCategorie(info, 'product_purchase')) };
  }), mode), [trouvees, infos, res, position, mode]);
  const relancer = React.useCallback(() => { setRes(null); setEssai((n) => n + 1); }, []);
  return { etat: !cle ? 'rien' : !aJour ? 'recherche' : res.echec ? 'echec' : 'pret', offres, relancer };
}
