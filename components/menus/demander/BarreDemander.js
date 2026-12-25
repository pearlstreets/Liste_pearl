// Barre « Demander » des recettes (domaine « recettes ») et de Muscu (domaine « muscu »).
// Gratuit : moteur local sans IA. Pearl One : réponses détaillées du serveur, converties en mêmes actions.
// Toute modification de la semaine ou du programme demande une confirmation.
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Demander from './Demander';
import FrigoPhoto from '../photo/FrigoPhoto';
import LignesRecettes from './LignesRecettes';
import LignesMuscu from './LignesMuscu';
import ExerciseDetail from '../muscu/ExerciseDetail';
import { useMenus } from '../MenusContext';
import { useMuscu } from '../muscu/MuscuContext';
import useT from '../useT';
import { useDroitsPearlOne } from '../../../services/pearlOne';
import {
  comprendre,
  construireLexique,
  repondreMuscu,
  materielDe,
  SUGGESTIONS,
} from '../../../lib/menus/demander';
import {
  repondreRecettes,
  candidatsRecettes,
  baseRecettes,
} from '../../../lib/menus/demanderRecettes';
import {
  contexteRecettes,
  contexteMuscu,
  exercicesCompacts,
  profilCompact,
} from '../../../lib/menus/demanderIA';
import { avecMesAliments } from '../../../lib/menus/ingredientsExacts';
import { dayIndexIn } from '../../../lib/menus/weeks';
import { lireCommande } from '../../../lib/menus/muscuCommandes';

const NON_COMPRIS = {
  cle: 'rep.nonCompris',
  params: {},
  actions: [],
  meta: {},
  vide: true,
  avertir: false,
};

function useLangue() {
  const { i18n } = useTranslation();
  return String((i18n && i18n.language) || 'fr').slice(0, 2);
}

// Suggestions de plus, par domaine : { id, après, défaut } (« Séance de 45 min » après celle de 20 minutes).
const SUGGESTIONS_PLUS = { muscu: [{ id: 'muscu45', apres: 'muscu2', def: 'Séance de 45 min' }] };

function useSuggestions(domaine, t) {
  return useMemo(() => {
    const ids = [...SUGGESTIONS[domaine]];
    for (const x of SUGGESTIONS_PLUS[domaine] || []) {
      const i = ids.indexOf(x.apres);
      ids.splice(i >= 0 ? i + 1 : ids.length, 0, x);
    }
    return ids.map((x) => {
      const id = typeof x === 'string' ? x : x.id;
      const label = typeof x === 'string' ? t(`demander.sug.${id}`) : t(`demander.sug.${id}`, x.def);
      return { id, label, phrase: label };
    });
  }, [domaine, t]);
}

/* ------------------------------------------------- recettes ------------------------------------------------- */

function BarreRecettes({
  onOpenRecipe,
  style,
  valeur,
  onChangeValeur,
  placeholder,
  icone,
}) {
  const t = useT();
  const m = useMenus();
  const langue = useLangue();
  const { iaAutorisee, pret } = useDroitsPearlOne();
  const lexique = useMemo(() => construireLexique(t), [t]);
  const suggestions = useSuggestions('recettes', t);
  const [photo, setPhoto] = useState(false);
  const noms = useRef({ cle: null, liste: [] });
  const mRef = useRef(m);
  mRef.current = m;
  const valeurRef = useRef(valeur);
  valeurRef.current = valeur;
  const phraseFrigo = t('demander.sug.recettes1');

  // Noms des ingrédients dans la langue, construits à la première demande seulement.
  const nomsIngredients = () => {
    const cur = mRef.current;
    const cle = `${cur.lang}|${cur.ingredients ? Object.keys(cur.ingredients).length : 0}`;
    if (noms.current.cle !== cle) {
      const liste = [];
      for (const key of Object.keys(cur.ingredients || {})) {
        try {
          liste.push({ key, name: cur.texts.ingredientName(key) });
        } catch {
          /* ingrédient sans nom : ignoré */
        }
      }
      noms.current = { cle, liste };
    }
    return noms.current.liste;
  };
  const contexte = () => {
    const cur = mRef.current;
    return {
      catalog: cur.recipeById,
      recipes: cur.recipes,
      myRecipes: cur.myRecipes,
      ingredients: cur.ingredients,
      profile: cur.profile,
      texts: cur.texts,
      lang: cur.texts.lang || cur.lang,
      fridge: cur.fridge,
      plan: cur.plan,
      aujourdhui: cur.plan && cur.plan.weekStart ? Math.max(0, dayIndexIn(cur.plan.weekStart)) : 0,
    };
  };

  const local = useCallback(
    (phrase) => {
      const c = contexte();
      c.base = baseRecettes(c);
      const lire = (texte) =>
        comprendre(texte, {
          domaine: 'recettes',
          lexique,
          ingredients: nomsIngredients(),
          mois: new Date().getMonth(),
          aujourdhui: c.aujourdhui,
        });
      let intention = lire(phrase);
      // « Recettes avec ce que j'ai » : les aliments écrits dans la barre, sinon ceux du frigo.
      if (phrase === phraseFrigo) {
        const ecrit = String(valeurRef.current || '').trim();
        intention = avecMesAliments(intention, { saisie: ecrit ? lire(ecrit) : null, fridge: c.fridge });
      }
      if (intention.vide) return { intention, rep: NON_COMPRIS };
      return { intention, rep: repondreRecettes(intention, c) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lexique, phraseFrigo]
  );
  const ia = useCallback((intention) => {
    const c = contexte();
    c.base = baseRecettes(c);
    const candidats = candidatsRecettes(intention, c, 80);
    return {
      contexte: contexteRecettes({
        profil: profilCompact(null),
        plan: c.plan,
        texts: c.texts,
        fridge: c.fridge,
        candidats,
      }),
      valid: { plan: c.plan, existeRecette: (id) => !!c.catalog.get(id), programme: null },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rendre = useCallback(
    ({ resultat, fait, marquerFait, fermer }) => (
      <LignesRecettes
        actions={resultat.actions}
        meta={resultat.meta}
        fait={fait}
        marquerFait={marquerFait}
        onVoir={
          onOpenRecipe
            ? (id) => {
                fermer();
                onOpenRecipe(id);
              }
            : null
        }
      />
    ),
    [onOpenRecipe]
  );

  // Contexte du moteur local pour la recherche « avec ce que j'ai » après une photo du frigo.
  const contextePhoto = useCallback(() => {
    const c = contexte();
    c.base = baseRecettes(c);
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <Demander
        domaine="recettes"
        placeholder={placeholder || t('demander.placeholderRecettes')}
        suggestions={suggestions}
        local={local}
        ia={ia}
        langue={langue}
        membre={iaAutorisee && pret}
        onPhoto={() => setPhoto(true)}
        rendreLignes={rendre}
        style={style}
        valeur={valeur}
        onChangeValeur={onChangeValeur}
        icone={icone}
      />
      <FrigoPhoto
        visible={photo}
        onClose={() => setPhoto(false)}
        langue={langue}
        membre={iaAutorisee && pret}
        lexique={lexique}
        noms={nomsIngredients}
        contexte={contextePhoto}
        fridge={m.fridge}
        setFridge={m.setFridge}
        onOpenRecipe={onOpenRecipe}
      />
    </>
  );
}

/* --------------------------------------------------- muscu --------------------------------------------------- */

function BarreMuscu({ style, onOuvert, sombre }) {
  const t = useT();
  const mu = useMuscu();
  const langue = useLangue();
  const { iaAutorisee, pret } = useDroitsPearlOne();
  const lexique = useMemo(() => construireLexique(t), [t]);
  const suggestions = useSuggestions('muscu', t);
  const [detail, setDetail] = useState(null);
  const muRef = useRef(mu);
  muRef.current = mu;

  const materiels = () => {
    const cur = muRef.current;
    const lieux = { maison: cur.ownedFor('maison'), salle: cur.ownedFor('salle') };
    const usuel = cur.ownedFor(cur.whereOf(null));
    return { lieux, usuel };
  };

  const local = useCallback(
    (phrase) => {
      const cur = muRef.current;
      // Commande rapide (« séance de 45 min », « plus de bras »…) : réglée sur place, sans réseau
      // (intention vide = pas d'appel au serveur), appliquée seulement après « Appliquer ».
      let cmd = null;
      try {
        cmd = lireCommande(phrase);
      } catch {
        cmd = null;
      }
      if (cmd)
        return {
          intention: { vide: true, commande: true },
          rep: {
            cle: 'rep.commande',
            params: { defaultValue: 'Voici ce que je peux régler pour vous.' },
            actions: [{ type: 'commande', cmd }],
            meta: {},
            vide: false,
            avertir: false,
          },
        };
      const intention = comprendre(phrase, { domaine: 'muscu', lexique });
      if (intention.vide) return { intention, rep: NON_COMPRIS };
      const { lieux, usuel } = materiels();
      return {
        intention,
        rep: repondreMuscu(intention, { owned: usuel, lieux, programme: cur.program }),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lexique]
  );
  const ia = useCallback((intention) => {
    const cur = muRef.current;
    const { lieux, usuel } = materiels();
    const owned = materielDe(intention, usuel, lieux);
    return {
      contexte: contexteMuscu({
        profil: profilCompact(cur.profile),
        exercices: exercicesCompacts(intention, { owned, nomDe: cur.exName }),
        programme: cur.program,
      }),
      valid: { plan: null, existeRecette: () => false, programme: cur.program },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rendre = useCallback(
    ({ resultat, fait, marquerFait }) => (
      <LignesMuscu
        actions={resultat.actions}
        fait={fait}
        marquerFait={marquerFait}
        onVoir={setDetail}
      />
    ),
    []
  );

  return (
    <>
      <Demander
        domaine="muscu"
        placeholder={t('demander.placeholderMuscu')}
        suggestions={suggestions}
        local={local}
        ia={ia}
        langue={langue}
        membre={iaAutorisee && pret}
        masque={!!detail}
        rendreLignes={rendre}
        style={style}
        onOuvert={onOuvert}
        sombre={sombre}
        titreIdees={sombre ? t('muscu.surMesure_idees', 'Ou choisissez une idée') : undefined}
      />
      <ExerciseDetail exId={detail} visible={!!detail} onClose={() => setDetail(null)} />
    </>
  );
}

/**
 * Barre « Demander ». domaine : 'recettes' | 'muscu'. onOpenRecipe : ouvre la fiche d'une recette (recettes).
 * Recettes, barre unique de l'écran : valeur + onChangeValeur font du même champ la recherche par mots-clés
 * (la flèche envoie la phrase à l'assistant) ; placeholder et icone l'habillent.
 */
export default function BarreDemander({
  domaine,
  onOpenRecipe,
  style,
  valeur,
  onChangeValeur,
  placeholder,
  icone,
  onOuvert,
  sombre,
}) {
  if (domaine === 'muscu') return <BarreMuscu style={style} onOuvert={onOuvert} sombre={sombre} />;
  return (
    <BarreRecettes
      onOpenRecipe={onOpenRecipe}
      style={style}
      valeur={valeur}
      onChangeValeur={onChangeValeur}
      placeholder={placeholder}
      icone={icone}
    />
  );
}
